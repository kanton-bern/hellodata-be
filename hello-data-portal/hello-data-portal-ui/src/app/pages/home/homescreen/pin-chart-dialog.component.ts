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

import {Component, computed, DestroyRef, effect, inject, input, model, output, signal} from "@angular/core";
import {takeUntilDestroyed, toSignal} from "@angular/core/rxjs-interop";
import {FormsModule} from "@angular/forms";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Dialog} from "primeng/dialog";
import {Select} from "primeng/select";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../store/app/app.state";
import {selectAllMyDashboards} from "../../../store/homescreen/homescreen.selector";
import {CHART_REFRESH_MINUTES, isSameChart, MAX_PINNED_CHARTS, PinnedChart} from "../../../store/homescreen/homescreen.model";
import {PdfExportService} from "../../../store/pdf-export/pdf-export.service";
import {PdfChartRef} from "../../../store/pdf-export/pdf-export.model";
import {SupersetDashboard} from "../../../store/my-dashboards/my-dashboards.model";
import {ICON_REGISTRY} from "../../../shared/icons";

interface RefreshOption {
  minutes: number | null;
  label: string;
}

/** How often a newly pinned chart is rendered again, unless the user picks another interval. */
const DEFAULT_REFRESH_MINUTES = 60;

/**
 * Picks a dashboard, one of its charts and how often it is rendered again, and hands that chart to the edit mode,
 * which adds it to the draft; it is stored with the next save (US-02).
 */
@Component({
  selector: "app-pin-chart-dialog",
  templateUrl: "./pin-chart-dialog.component.html",
  imports: [Dialog, Select, Button, FormsModule, TranslocoPipe]
})
export class PinChartDialogComponent {
  protected readonly icons = ICON_REGISTRY;
  protected readonly maxCharts = MAX_PINNED_CHARTS;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly pdfExportService = inject(PdfExportService);
  private readonly destroyRef = inject(DestroyRef);

  readonly visible = model(false);
  /** The charts already on the draft, pinned or not yet saved. */
  readonly pinned = input<PinnedChart[]>([]);
  readonly pin = output<PinnedChart>();

  readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  /**
   * The same intervals as the clock button of a pinned chart. Objects, as the select cannot hold a null option
   * (null: never rendered again, only on a page load).
   */
  readonly refreshOptions: RefreshOption[] = [...CHART_REFRESH_MINUTES, null]
    .map(minutes => ({minutes, label: '@Chart refresh ' + (minutes ?? 'never')}));
  readonly refreshMinutes = signal<number | null>(DEFAULT_REFRESH_MINUTES);
  readonly refreshOption = computed(() => this.refreshOptions.find(option => option.minutes === this.refreshMinutes()) ?? null);

  readonly dashboard = signal<SupersetDashboard | null>(null);
  readonly charts = signal<PdfChartRef[]>([]);
  readonly chartsLoading = signal(false);
  readonly chartsFailed = signal(false);
  readonly chart = signal<PdfChartRef | null>(null);

  readonly sortedDashboards = computed(() => [...this.dashboards()]
    .sort((a, b) => (a.contextName + a.dashboardTitle).localeCompare(b.contextName + b.dashboardTitle)));
  readonly full = computed(() => this.pinned().length >= MAX_PINNED_CHARTS);
  readonly alreadyPinned = computed(() => {
    const candidate = this.candidate();
    return !!candidate && this.pinned().some(chart => isSameChart(chart, candidate));
  });
  readonly canPin = computed(() => !!this.candidate() && !this.full() && !this.alreadyPinned());

  private readonly candidate = computed<PinnedChart | null>(() => {
    const dashboard = this.dashboard();
    const chart = this.chart();
    return dashboard && chart ? {instanceName: dashboard.instanceName, dashboardId: dashboard.id, chartId: chart.id} : null;
  });

  constructor() {
    // start over every time the dialog opens
    effect(() => {
      if (this.visible()) {
        this.selectDashboard(null);
        this.refreshMinutes.set(DEFAULT_REFRESH_MINUTES);
      }
    });
  }

  selectDashboard(dashboard: SupersetDashboard | null): void {
    this.dashboard.set(dashboard);
    this.chart.set(null);
    this.charts.set([]);
    this.chartsFailed.set(false);
    if (!dashboard) {
      return;
    }
    this.chartsLoading.set(true);
    this.pdfExportService.getCharts(dashboard.instanceName, dashboard.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: charts => {
        if (this.dashboard() === dashboard) {
          this.charts.set([...charts].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")));
          this.chartsLoading.set(false);
        }
      },
      error: () => {
        this.chartsFailed.set(true);
        this.chartsLoading.set(false);
      }
    });
  }

  confirm(): void {
    const candidate = this.candidate();
    if (candidate && this.canPin()) {
      this.pin.emit({...candidate, refreshMinutes: this.refreshMinutes()});
      this.visible.set(false);
    }
  }
}
