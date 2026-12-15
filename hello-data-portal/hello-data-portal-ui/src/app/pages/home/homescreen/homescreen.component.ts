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

import {Component, computed, DestroyRef, effect, inject, OnInit, signal, untracked} from '@angular/core';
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
import {homescreenEvent} from "./homescreen-tracking";
import {
  DEFAULT_MAX_VISIBLE_CHARTS,
  GRID_COLUMNS,
  HomescreenLayout,
  HomescreenWidget,
  PinnedChart,
  WIDGET_SIZES,
  WidgetCatalogueEntry,
  WidgetSize
} from "../../../store/homescreen/homescreen.model";
import {addableEntries, Direction, findFreeSpot, moveWidget, newWidget, placeWidgets, resizeWidget, stepTowards} from "./homescreen-grid";
import {PinChartDialogComponent} from "./pin-chart-dialog.component";
import {WidgetHostComponent} from "./widget-host.component";
import {ICON_REGISTRY} from "../../../shared/icons";

/** A gridster cell for one widget. Gridster moves cells by changing x/y in place. */
type Cell = GridsterItemConfig & { widget: HomescreenWidget };

const ROW_HEIGHT_PX = 80;
const MARGIN_PX = 12;
/** Free rows below the last widget while editing, so a widget can be dragged there; the grid grows after a drop. */
const EDIT_ROOM_ROWS = 3;
/** The draft while editing, so a page reload keeps the edit mode and the changes (per browser tab). */
const DRAFT_KEY = 'hd-homescreen-draft';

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
  /** What changed the stored layout last: a save or reset ends the edit mode, an undo does not. */
  private lastLayoutRequest?: string;
  /** Whether a draft kept by a reload was looked for; only on the first load. */
  private draftChecked = false;
  /** The draft as it was when the current drag started. */
  private dragStart?: { id: string, widgets: HomescreenWidget[] };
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
  /** How many pinned charts can be shown at once; the server says so. */
  readonly maxVisibleCharts = computed(() => this.homescreen()?.maxVisibleCharts ?? DEFAULT_MAX_VISIBLE_CHARTS);
  /**
   * Charts the server hid because of that limit (a layout from before it). The draft holds only shown widgets, so a save
   * drops them; the edit mode says so.
   */
  readonly hiddenCharts = computed(() => (this.homescreen()?.layout.widgets ?? []).filter(widget => widget.type === 'CHART' && widget.hidden).length);
  /** The charts on the draft, saved or not, so the pin dialog does not offer one twice. */
  readonly draftCharts = computed(() => this.cells().map(cell => cell.widget.chart).filter((chart): chart is PinnedChart => !!chart));
  /** The widgets of the stored layout; the others on the draft are new and only work after a save. */
  private readonly storedIds = computed(() => new Set((this.homescreen()?.layout.widgets ?? []).map(widget => widget.id)));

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
    itemChangeCallback: (item: GridsterItemConfig) => this.cellChanged(item as Cell),
    // the mobile view is the legacy home; the grid itself never stacks
    mobileBreakpoint: 0,
    compactType: CompactType.None,
    displayGrid: this.editing() ? DisplayGrid.OnDragAndResize : DisplayGrid.None,
    // a dragged widget floats over the others; on drop, the widgets in its way make room (see cellChanged)
    pushItems: false,
    swap: false,
    allowMultiLayer: true,
    // widgets only come in preset sizes (see the size picker), so free resizing is off
    resizable: {enabled: false},
    draggable: {
      enabled: this.editing(), dragHandleClass: 'widget-drag-handle', ignoreContent: true,
      start: (item: GridsterItemConfig, itemComponent: GridsterItem) => {
        this.dragStart = {id: (item as Cell).widget.id, widgets: this.draftWidgets()};
        // on a layer above the others, so gridster neither pushes nor swaps while dragging
        itemComponent.bringToFront(1);
      },
    },
    disableWarnings: true,
  }));

  constructor() {
    // show the stored layout whenever it changes, unless the user is editing a draft
    effect(() => {
      const homescreen = this.homescreen();
      if (homescreen && !this.editing()) {
        const draft = untracked(() => this.takeStoredDraft());
        if (draft) {
          this.cells.set(toCells(draft));
          this.editing.set(true);
        } else {
          this.cells.set(toCells(homescreen.layout.widgets));
        }
      }
    });
    // keep the draft, so a reload does not lose it
    effect(() => {
      this.cellsMoved();
      if (this.editing()) {
        const widgets = this.draftWidgets();
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify(widgets));
      }
    });
    const actions = inject(Actions);
    const destroyRef = inject(DestroyRef);
    actions.pipe(ofType(saveHomescreenLayout, resetHomescreenLayout, undoHomescreenLayout), takeUntilDestroyed(destroyRef))
      .subscribe(action => this.lastLayoutRequest = action.type);
    actions.pipe(ofType(homescreenLayoutChanged), takeUntilDestroyed(destroyRef))
      .subscribe(({homescreen}) => this.layoutChanged(homescreen.layout.widgets));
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
    this.store.dispatch(homescreenEvent('[Click] - Customise'));
  }

  cancelEditing(): void {
    this.store.dispatch(homescreenEvent('[Click] - Cancel'));
    this.stopEditing();
    this.cells.set(toCells(this.homescreen()?.layout.widgets ?? []));
  }

  save(): void {
    this.store.dispatch(homescreenEvent('[Click] - Save'));
    this.store.dispatch(saveHomescreenLayout({layout: this.draftLayout()}));
  }

  addWidget(): void {
    const entry = this.widgetToAdd();
    if (entry) {
      this.cells.update(cells => [...cells, ...toCells([newWidget(entry, this.draftWidgets())])]);
      this.widgetToAdd.set(null);
      this.store.dispatch(homescreenEvent('[Add widget] - ' + entry.type));
    }
  }

  isStored(widget: HomescreenWidget): boolean {
    return this.storedIds().has(widget.id);
  }

  /** A chart from the pin dialog joins the draft at the first free spot; the save stores it. */
  addPinnedChart(chart: PinnedChart): void {
    const {cols, rows} = WIDGET_SIZES[this.catalogue().find(entry => entry.type === 'CHART')?.defaultSize ?? 'MEDIUM'];
    const widgets = this.draftWidgets();
    const id = 'chart-' + crypto.randomUUID().substring(0, 8);
    const widget: HomescreenWidget = {id, type: 'CHART', ...findFreeSpot(widgets, cols, rows), w: cols, h: rows, hidden: false, chart};
    this.cells.update(cells => [...cells, toCell(widget)]);
    this.store.dispatch(homescreenEvent('[Pin chart]'));
  }

  removeWidget(widget: HomescreenWidget): void {
    if (!this.entryFor(widget)?.mandatory) {
      this.cells.update(cells => cells.filter(cell => cell.widget.id !== widget.id));
      this.store.dispatch(homescreenEvent('[Remove widget] - ' + widget.type));
    }
  }

  resize(widget: HomescreenWidget, size: WidgetSize): void {
    const widgets = this.draftWidgets();
    const current = widgets.find(candidate => candidate.id === widget.id);
    if (current) {
      this.cells.set(toCells(resizeWidget(current, size, widgets)));
      this.store.dispatch(homescreenEvent('[Resize widget] - ' + widget.type + ' ' + size));
    }
  }

  /** The directions the widget can still move in, for the move pad. */
  movesOf(widget: HomescreenWidget): Record<Direction, boolean> {
    this.cellsMoved();
    const current = this.draftWidgets().find(candidate => candidate.id === widget.id);
    const can = (direction: Direction) => !!current && !!stepTowards(current, direction);
    return {UP: can('UP'), DOWN: can('DOWN'), LEFT: can('LEFT'), RIGHT: can('RIGHT')};
  }

  move(widget: HomescreenWidget, direction: Direction): void {
    const widgets = this.draftWidgets();
    const current = widgets.find(candidate => candidate.id === widget.id);
    if (current) {
      this.cells.set(toCells(moveWidget(current, direction, widgets)));
    }
  }

  confirmReset(): void {
    this.confirmationService.confirm({
      key: 'resetHomescreen',
      header: this.transloco.translate('@Reset homescreen'),
      message: this.transloco.translate('@Reset homescreen question'),
      icon: this.icons.DIALOG_WARNING.class,
      acceptLabel: this.transloco.translate('@Yes'),
      rejectLabel: this.transloco.translate('@No'),
      accept: () => {
        this.store.dispatch(homescreenEvent('[Click] - Reset to default'));
        this.store.dispatch(resetHomescreenLayout());
      },
    });
  }

  undo(): void {
    this.store.dispatch(homescreenEvent('[Click] - Undo last change'));
    this.store.dispatch(undoHomescreenLayout());
  }

  reloadAfterConflict(): void {
    this.stopEditing();
    this.store.dispatch(loadHomescreen());
  }

  /** The stored layout changed. A save or reset ends the edit mode; while editing, an undo shows the restored layout. */
  private layoutChanged(stored: HomescreenWidget[]): void {
    if (this.editing() && this.lastLayoutRequest === undoHomescreenLayout.type) {
      this.cells.set(toCells(stored));
    } else {
      this.stopEditing();
    }
  }

  private stopEditing(): void {
    sessionStorage.removeItem(DRAFT_KEY);
    this.editing.set(false);
  }

  /** The draft kept by a reload in the edit mode, once; only widgets the user may still use. */
  private takeStoredDraft(): HomescreenWidget[] | null {
    if (this.draftChecked) {
      return null;
    }
    this.draftChecked = true;
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null');
      if (!Array.isArray(draft)) {
        return null;
      }
      const types = new Set(this.catalogue().map(entry => entry.type));
      return (draft as HomescreenWidget[]).filter(widget => types.has(widget.type));
    } catch {
      sessionStorage.removeItem(DRAFT_KEY);
      return null;
    }
  }

  /**
   * Gridster moved a cell. After a drop, the dropped widget stays where it landed and the widgets in its way move to
   * the spot it came from if they fit there, otherwise to free space.
   */
  private cellChanged(cell: Cell): void {
    const start = this.dragStart;
    const before = start?.widgets.find(widget => widget.id === cell.widget.id);
    if (start && before) {
      this.dragStart = undefined;
      this.cells.set(toCells(placeWidgets([{...before, x: cell.x, y: cell.y}], start.widgets, before)));
    }
    // recount the rows so the grid height follows
    this.cellsMoved.update(count => count + 1);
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
