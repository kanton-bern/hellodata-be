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

import {Component, computed, ElementRef, inject, input, output} from '@angular/core';
import {Card} from "primeng/card";
import {Button} from "primeng/button";
import {Tooltip} from "primeng/tooltip";
import {Popover} from "primeng/popover";
import {TranslocoPipe} from "@jsverse/transloco";
import {CHART_REFRESH_MINUTES, GRID_COLUMNS, HomescreenWidget, WIDGET_SIZES, WidgetCatalogueEntry, WidgetSize} from "../../../store/homescreen/homescreen.model";
import {Direction, sizeOf} from "./homescreen-grid";
import {DashboardsComponent} from "../dashboards/dashboards.component";
import {ExternalComponent} from "../external/external.component";
import {DmComponent} from "../datamarts/dm.component";
import {LineageComponent} from "../lineage/lineage.component";
import {FaqComponent} from "../faq/faq.component";
import {HomeDocumentationComponent} from "../documentation/home-documentation.component";
import {FavouritesWidgetComponent} from "./widgets/favourites-widget.component";
import {RecentWidgetComponent} from "./widgets/recent-widget.component";
import {PinnedChartWidgetComponent} from "./widgets/pinned-chart-widget.component";
import {PipelineStatusWidgetComponent} from "./widgets/pipeline-status-widget.component";
import {ICON_REGISTRY} from "../../../shared/icons";

/**
 * Frame of one homescreen widget: the existing home tile (or a new widget) inside a card, plus the
 * drag handle, size picker and remove button while editing. While editing, the content is inert so a
 * drag never clicks into a table row.
 */
@Component({
  selector: 'app-widget-host',
  templateUrl: './widget-host.component.html',
  styleUrls: ['./widget-host.component.scss'],
  imports: [Card, Button, Tooltip, Popover, TranslocoPipe, DashboardsComponent, ExternalComponent, DmComponent, LineageComponent,
    FaqComponent, HomeDocumentationComponent, FavouritesWidgetComponent, RecentWidgetComponent, PipelineStatusWidgetComponent, PinnedChartWidgetComponent]
})
export class WidgetHostComponent {
  protected readonly icons = ICON_REGISTRY;
  /** Each size as a small rectangle in its proportions, for the size buttons. */
  protected readonly shapes = sizeShapes();

  readonly widget = input.required<HomescreenWidget>();
  readonly entry = input<WidgetCatalogueEntry | undefined>();
  readonly editing = input(false);
  /** In the stored layout; a widget added in the edit mode is not until the save. */
  readonly stored = input(true);
  /** The directions the widget can still move in. */
  readonly moves = input<Record<Direction, boolean>>({UP: false, DOWN: false, LEFT: false, RIGHT: false});
  /** Move one step in the direction; the widgets in the way make room. */
  readonly move = output<Direction>();
  readonly remove = output<void>();
  readonly sizeChange = output<WidgetSize>();
  /** A pinned chart's refresh interval in minutes; null: only when the page loads. */
  readonly refreshChange = output<number | null>();
  protected readonly refreshOptions: (number | null)[] = [...CHART_REFRESH_MINUTES, null];

  readonly size = computed(() => sizeOf(this.widget()));
  readonly sizes = computed(() => this.entry()?.sizes ?? []);
  readonly removable = computed(() => !this.entry()?.mandatory);
  /** The move pad: a cross of arrows, in grid order. */
  protected readonly pad: { direction: Direction, icon: string, area: string }[] = [
    {direction: 'UP', icon: 'fa-solid fa-arrow-up', area: 'up'},
    {direction: 'LEFT', icon: 'fa-solid fa-arrow-left', area: 'left'},
    {direction: 'RIGHT', icon: 'fa-solid fa-arrow-right', area: 'right'},
    {direction: 'DOWN', icon: 'fa-solid fa-arrow-down', area: 'down'},
  ];

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** Moves the widget and keeps the pad next to it while it slides, scrolling it into view if it left the screen. */
  moveAndFollow(direction: Direction, popover: Popover): void {
    this.move.emit(direction);
    const end = performance.now() + MOVE_ANIMATION_MS;
    const follow = () => {
      popover.align();
      if (performance.now() < end) {
        requestAnimationFrame(follow);
      } else {
        this.host.nativeElement.scrollIntoView({block: 'nearest', behavior: 'smooth'});
        // the page scrolls smoothly too; follow that as well
        requestAnimationFrame(() => this.followScroll(popover, performance.now() + MOVE_ANIMATION_MS));
      }
    };
    requestAnimationFrame(follow);
  }

  private followScroll(popover: Popover, end: number): void {
    popover.align();
    if (performance.now() < end) {
      requestAnimationFrame(() => this.followScroll(popover, end));
    }
  }
}

/** Gridster slides a moved widget to its place in .3s; a little more to land. */
const MOVE_ANIMATION_MS = 400;
const SHAPE_MAX_WIDTH_PX = 24;
const SHAPE_MAX_HEIGHT_PX = 16;

function sizeShapes(): Record<WidgetSize, { width: number, height: number }> {
  const maxRows = Math.max(...Object.values(WIDGET_SIZES).map(size => size.rows));
  return Object.fromEntries(Object.entries(WIDGET_SIZES).map(([size, {cols, rows}]) => [size, {
    width: Math.round(cols / GRID_COLUMNS * SHAPE_MAX_WIDTH_PX),
    height: Math.round(rows / maxRows * SHAPE_MAX_HEIGHT_PX),
  }])) as Record<WidgetSize, { width: number, height: number }>;
}
