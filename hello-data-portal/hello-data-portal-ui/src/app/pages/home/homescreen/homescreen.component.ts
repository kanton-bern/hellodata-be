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

import {Component, computed, DestroyRef, effect, inject, OnInit, signal} from '@angular/core';
import {takeUntilDestroyed, toSignal} from "@angular/core/rxjs-interop";
import {Store} from "@ngrx/store";
import {Actions, ofType} from "@ngrx/effects";
import {CompactType, DisplayGrid, Gridster, GridsterConfig, GridsterItem, GridsterItemConfig, GridType} from "angular-gridster2";
import {Button} from "primeng/button";
import {Select} from "primeng/select";
import {Dialog} from "primeng/dialog";
import {ConfirmDialog} from "primeng/confirmdialog";
import {ConfirmationService} from "primeng/api";
import {FormsModule} from "@angular/forms";
import {TranslocoPipe, TranslocoService} from "@jsverse/transloco";
import {AppState} from "../../../store/app/app.state";
import {
  homescreenLayoutChanged,
  loadHomescreen,
  resetHomescreenLayout,
  saveHomescreenLayout,
  undoHomescreenLayout
} from "../../../store/homescreen/homescreen.action";
import {selectHomescreen, selectHomescreenConflict, selectHomescreenSaving} from "../../../store/homescreen/homescreen.selector";
import {
  GRID_COLUMNS,
  HomescreenLayout,
  HomescreenWidget,
  WidgetCatalogueEntry,
  WidgetSize
} from "../../../store/homescreen/homescreen.model";
import {addableEntries, newWidget, resizeWidget} from "./homescreen-grid";
import {PinChartDialogComponent} from "./pin-chart-dialog.component";
import {WidgetHostComponent} from "./widget-host.component";
import {ICON_REGISTRY} from "../../../shared/icons";

/** A gridster cell for one widget. Gridster moves cells by changing x/y in place. */
type Cell = GridsterItemConfig & { widget: HomescreenWidget };

const ROW_HEIGHT_PX = 80;
const MARGIN_PX = 12;
/** Free rows below the last widget while editing, so a widget can be dragged there; the grid grows after a drop. */
const EDIT_ROOM_ROWS = 3;

@Component({
  selector: 'app-homescreen',
  templateUrl: './homescreen.component.html',
  styleUrls: ['./homescreen.component.scss'],
  imports: [Gridster, GridsterItem, WidgetHostComponent, PinChartDialogComponent, Button, Select, Dialog, ConfirmDialog, FormsModule, TranslocoPipe]
})
export class HomescreenComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly confirmationService = inject(ConfirmationService);
  private readonly transloco = inject(TranslocoService);

  readonly homescreen = toSignal(this.store.select(selectHomescreen), {initialValue: null});
  readonly saving = toSignal(this.store.select(selectHomescreenSaving), {initialValue: false});
  readonly conflict = toSignal(this.store.select(selectHomescreenConflict), {initialValue: false});

  readonly editing = signal(false);
  /** What the grid shows: the stored layout, or the draft while editing. */
  readonly cells = signal<Cell[]>([]);
  readonly widgetToAdd = signal<WidgetCatalogueEntry | null>(null);
  private readonly cellsMoved = signal(0);
  /**
   * The grid is as high as its rows, so the page scrolls and not the grid (gridster would otherwise be a box of its
   * min-height that scrolls on its own; its setGridSize also sets a width, wider than the page).
   */
  readonly gridHeight = computed(() => {
    this.cellsMoved();
    const rows = Math.max(0, ...this.cells().map(cell => cell.y + cell.rows)) + (this.editing() ? EDIT_ROOM_ROWS : 0);
    return Math.max(0, rows * ROW_HEIGHT_PX + (rows - 1) * MARGIN_PX);
  });
  readonly pinDialogOpen = signal(false);

  readonly catalogue = computed(() => this.homescreen()?.catalogue ?? []);
  readonly canPinCharts = computed(() => this.catalogue().some(entry => entry.type === 'CHART'));
  readonly addable = computed(() => addableEntries(this.catalogue(), this.cells().map(cell => cell.widget)));

  readonly options = computed<GridsterConfig>(() => ({
    gridType: GridType.VerticalFixed,
    fixedRowHeight: ROW_HEIGHT_PX,
    minCols: GRID_COLUMNS,
    maxCols: GRID_COLUMNS,
    minRows: 1,
    maxRows: 500,
    margin: MARGIN_PX,
    outerMargin: false,
    // gridster moves the cells in place; recount the rows so the grid height follows a drag
    itemChangeCallback: () => this.cellsMoved.update(count => count + 1),
    // the mobile view is the legacy home; the grid itself never stacks
    mobileBreakpoint: 0,
    compactType: CompactType.None,
    displayGrid: this.editing() ? DisplayGrid.OnDragAndResize : DisplayGrid.None,
    pushItems: true,
    swap: true,
    // widgets only come in preset sizes (see the size picker), so free resizing is off
    resizable: {enabled: false},
    draggable: {enabled: this.editing(), dragHandleClass: 'widget-drag-handle', ignoreContent: true},
    disableWarnings: true,
  }));

  constructor() {
    // show the stored layout whenever it changes, unless the user is editing a draft
    effect(() => {
      const homescreen = this.homescreen();
      if (homescreen && !this.editing()) {
        this.cells.set(toCells(homescreen.layout.widgets));
      }
    });
    inject(Actions).pipe(ofType(homescreenLayoutChanged), takeUntilDestroyed(inject(DestroyRef)))
      .subscribe(() => this.editing.set(false));
  }

  ngOnInit(): void {
    this.store.dispatch(loadHomescreen());
  }

  entryFor(widget: HomescreenWidget): WidgetCatalogueEntry | undefined {
    return this.catalogue().find(entry => entry.type === widget.type);
  }

  startEditing(): void {
    this.cells.set(toCells(this.homescreen()?.layout.widgets ?? []));
    this.editing.set(true);
  }

  cancelEditing(): void {
    this.editing.set(false);
    this.cells.set(toCells(this.homescreen()?.layout.widgets ?? []));
  }

  save(): void {
    this.store.dispatch(saveHomescreenLayout({layout: this.draftLayout()}));
  }

  addWidget(): void {
    const entry = this.widgetToAdd();
    if (entry) {
      this.cells.update(cells => [...cells, ...toCells([newWidget(entry, this.draftWidgets())])]);
      this.widgetToAdd.set(null);
    }
  }

  removeWidget(widget: HomescreenWidget): void {
    if (!this.entryFor(widget)?.mandatory) {
      this.cells.update(cells => cells.filter(cell => cell.widget.id !== widget.id));
    }
  }

  resize(widget: HomescreenWidget, size: WidgetSize): void {
    const widgets = this.draftWidgets();
    const current = widgets.find(candidate => candidate.id === widget.id);
    if (current) {
      const resized = resizeWidget(current, size, widgets);
      this.cells.update(cells => cells.map(cell => cell.widget.id === widget.id ? toCell(resized) : cell));
    }
  }

  confirmReset(): void {
    this.confirmationService.confirm({
      key: 'resetHomescreen',
      header: this.transloco.translate('@Reset homescreen'),
      message: this.transloco.translate('@Reset homescreen question'),
      icon: this.icons.DIALOG_WARNING.class,
      accept: () => this.store.dispatch(resetHomescreenLayout()),
    });
  }

  undo(): void {
    this.store.dispatch(undoHomescreenLayout());
  }

  reloadAfterConflict(): void {
    this.editing.set(false);
    this.store.dispatch(loadHomescreen());
  }

  /** The draft as widgets, with the positions gridster moved the cells to. */
  private draftWidgets(): HomescreenWidget[] {
    return this.cells().map(cell => ({...cell.widget, x: cell.x, y: cell.y, w: cell.cols, h: cell.rows}));
  }

  private draftLayout(): HomescreenLayout {
    return {schemaVersion: this.homescreen()?.layout.schemaVersion ?? 1, widgets: this.draftWidgets()};
  }
}

function toCells(widgets: HomescreenWidget[]): Cell[] {
  return widgets.filter(widget => !widget.hidden).map(toCell);
}

function toCell(widget: HomescreenWidget): Cell {
  return {x: widget.x, y: widget.y, cols: widget.w, rows: widget.h, widget};
}
