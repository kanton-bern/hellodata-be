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

import {GRID_COLUMNS, HomescreenWidget, WIDGET_SIZES, WidgetCatalogueEntry, WidgetSize} from "../../../store/homescreen/homescreen.model";

/** Pure layout rules of the edit mode; the server validates the same rules again on save. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function sizeOf(widget: Box): WidgetSize | undefined {
  return (Object.keys(WIDGET_SIZES) as WidgetSize[]).find(size => WIDGET_SIZES[size].cols === widget.w && WIDGET_SIZES[size].rows === widget.h);
}

/** The top-most, then left-most free spot of the given size, scanning below every widget if needed. */
export function findFreeSpot(widgets: Box[], w: number, h: number): { x: number, y: number } {
  const bottom = widgets.reduce((max, widget) => Math.max(max, widget.y + widget.h), 0);
  for (let y = 0; y <= bottom; y++) {
    for (let x = 0; x + w <= GRID_COLUMNS; x++) {
      const candidate = {x, y, w, h};
      if (!widgets.some(widget => overlaps(widget, candidate))) {
        return {x, y};
      }
    }
  }
  return {x: 0, y: bottom};
}

/** A new widget of the catalogue entry, placed in the first free spot. Its id is the type, which is unique per layout. */
export function newWidget(entry: WidgetCatalogueEntry, widgets: HomescreenWidget[]): HomescreenWidget {
  const {cols, rows} = WIDGET_SIZES[entry.defaultSize];
  const spot = findFreeSpot(widgets.filter(widget => !widget.hidden), cols, rows);
  return {id: entry.type.toLowerCase(), type: entry.type, x: spot.x, y: spot.y, w: cols, h: rows, hidden: false};
}

/** The widget at a new size: it stays where it is if it fits there, otherwise it moves to the first free spot. */
export function resizeWidget(widget: HomescreenWidget, size: WidgetSize, others: HomescreenWidget[]): HomescreenWidget {
  const {cols, rows} = WIDGET_SIZES[size];
  const inPlace = {...widget, x: Math.min(widget.x, GRID_COLUMNS - cols), w: cols, h: rows};
  const visibleOthers = others.filter(other => other.id !== widget.id && !other.hidden);
  if (!visibleOthers.some(other => overlaps(other, inPlace))) {
    return inPlace;
  }
  return {...inPlace, ...findFreeSpot(visibleOthers, cols, rows)};
}

/** Catalogue entries the user may still add: not yet on the homescreen. */
export function addableEntries(catalogue: WidgetCatalogueEntry[], widgets: HomescreenWidget[]): WidgetCatalogueEntry[] {
  // charts are pinned from the pin dialog, not added from the catalogue
  return catalogue.filter(entry => entry.type !== 'CHART' && !widgets.some(widget => widget.type === entry.type));
}
