///
/// Copyright © 2024, Kanton Bern
/// All rights reserved.
///
/// Redistribution and use in source and binary forms, with or without
/// modification, are permitted provided that the following conditions are met:
///     * Redistributions of source code must retain the above copyright
///       notice, this list of conditions and the following disclaimer.
///     * Redistributions in binary form must reproduce the above copyright
///       notice, this list of conditions and the following disclaimer in the
///       documentation and/or other materials provided with the distribution.
///     * Neither the name of the <organization> nor the
///       names of its contributors may be used to endorse or promote products
///       derived from this software without specific prior written permission.
///
/// THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND
/// ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED
/// WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
/// DISCLAIMED. IN NO EVENT SHALL <COPYRIGHT HOLDER> BE LIABLE FOR ANY
/// DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES
/// (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES;
/// LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND
/// ON ANY THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
/// (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
/// SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
///

export type WidgetType = 'DASHBOARDS' | 'EXTERNAL_DASHBOARDS' | 'DATA_MARTS' | 'LINEAGE' | 'FAQ' | 'DOCUMENTATION'
  | 'FAVOURITES' | 'RECENT' | 'PIPELINE_STATUS' | 'CHART';

export type WidgetCategory = 'CONTENT' | 'HELP' | 'PERSONAL' | 'DATA_STATUS' | 'CHARTS';

/** Same cap as the backend: each pinned chart is rendered on every home visit. */
export const MAX_PINNED_CHARTS = 8;

export type WidgetSize = 'SMALL' | 'MEDIUM' | 'TALL' | 'WIDE';

/** Same presets as the backend WidgetSize; a widget is always one of these, never freely resized. */
export const WIDGET_SIZES: Record<WidgetSize, { cols: number, rows: number }> = {
  SMALL: {cols: 4, rows: 3},
  MEDIUM: {cols: 6, rows: 4},
  TALL: {cols: 6, rows: 6},
  WIDE: {cols: 12, rows: 4},
};

export const GRID_COLUMNS = 12;

export interface HomescreenWidget {
  id: string;
  type: WidgetType;
  x: number;
  y: number;
  w: number;
  h: number;
  hidden: boolean;
  /** only set for CHART widgets */
  chart?: PinnedChart | null;
}

/** A chart pinned to the homescreen; the name and image are fetched as the viewing user. */
export interface PinnedChart {
  instanceName: string;
  dashboardId: number;
  chartId: number;
  /** How often the image is rendered again, in minutes; null or missing: never, only on a page load. */
  refreshMinutes?: number | null;
}

/** The refresh intervals a pinned chart can have, in minutes; the server accepts these only. */
export const CHART_REFRESH_MINUTES = [15, 60, 240, 1440] as const;

export interface ChartPreview {
  chartName: string | null;
  /** PNG, base64 encoded */
  image: string;
  renderedAt: string;
}

export interface HomescreenLayout {
  schemaVersion: number;
  widgets: HomescreenWidget[];
}

export interface HomescreenSettings {
  recentOptOut: boolean;
  recentClearedAt: string | null;
}

export type FavouriteItemType = 'DASHBOARD' | 'EXTERNAL_DASHBOARD' | 'DATA_MART' | 'LINEAGE' | 'DOCUMENTATION';

export interface FavouriteRequest {
  type: FavouriteItemType;
  contextKey: string;
  instanceName?: string | null;
  refId: string;
}

export interface Favourite extends FavouriteRequest {
  id: string;
  position: number;
}

/** A data mart, lineage project or documentation the user opened; dashboards come from the Superset access log instead. */
export interface RecentVisitRequest {
  type: 'DATA_MART' | 'LINEAGE' | 'DOCUMENTATION';
  contextKey: string;
  /** like the favourite of the same type: the project name for lineage, the context key otherwise */
  refId: string;
  title: string | null;
}

export interface RecentItem {
  type: FavouriteItemType;
  contextKey: string;
  refId: string;
  /** only set for dashboards */
  dashboardId: number | null;
  title: string | null;
  /** only set for dashboards */
  dashboardTitle: string | null;
  dashboardSlug: string | null;
  lastAccessed: string;
}

export interface WidgetCatalogueEntry {
  type: WidgetType;
  category: WidgetCategory;
  mandatory: boolean;
  defaultSize: WidgetSize;
  sizes: WidgetSize[];
}

export interface Homescreen {
  layout: HomescreenLayout;
  /** null until the user saved for the first time */
  version: number | null;
  customised: boolean;
  undoAvailable: boolean;
  catalogue: WidgetCatalogueEntry[];
  favourites: Favourite[];
  recents: RecentItem[];
  settings: HomescreenSettings;
}

export function pinnedCharts(homescreen: Homescreen | null): PinnedChart[] {
  return (homescreen?.layout.widgets ?? []).filter(widget => widget.type === 'CHART' && !!widget.chart).map(widget => widget.chart as PinnedChart);
}

export function isSameChart(a: PinnedChart, b: PinnedChart): boolean {
  return a.instanceName.toLowerCase() === b.instanceName.toLowerCase() && a.dashboardId === b.dashboardId && a.chartId === b.chartId;
}

export function isSameFavourite(a: FavouriteRequest, b: FavouriteRequest): boolean {
  const instance = (f: FavouriteRequest) => f.type === 'DASHBOARD' ? (f.instanceName ?? '').toLowerCase() : '';
  return a.type === b.type && a.contextKey === b.contextKey && a.refId === b.refId && instance(a) === instance(b);
}
