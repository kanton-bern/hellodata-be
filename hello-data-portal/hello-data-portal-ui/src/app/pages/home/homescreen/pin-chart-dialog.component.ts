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

import {Component, computed, DestroyRef, effect, inject, model, signal} from "@angular/core";
import {takeUntilDestroyed, toSignal} from "@angular/core/rxjs-interop";
import {FormsModule} from "@angular/forms";
import {Actions, ofType} from "@ngrx/effects";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Dialog} from "primeng/dialog";
import {Select} from "primeng/select";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../store/app/app.state";
import {homescreenLayoutChanged, pinChart} from "../../../store/homescreen/homescreen.action";
import {selectAllMyDashboards, selectHomescreen, selectHomescreenSaving} from "../../../store/homescreen/homescreen.selector";
import {isSameChart, MAX_PINNED_CHARTS, PinnedChart, pinnedCharts} from "../../../store/homescreen/homescreen.model";
import {PdfExportService} from "../../../store/pdf-export/pdf-export.service";
import {PdfChartRef} from "../../../store/pdf-export/pdf-export.model";
import {SupersetDashboard} from "../../../store/my-dashboards/my-dashboards.model";
import {ICON_REGISTRY} from "../../../shared/icons";

/** Picks a dashboard, then one of its charts, and pins that chart to the homescreen (US-02). */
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

  readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  readonly saving = toSignal(this.store.select(selectHomescreenSaving), {initialValue: false});
  private readonly homescreen = toSignal(this.store.select(selectHomescreen), {initialValue: null});

  readonly dashboard = signal<SupersetDashboard | null>(null);
  readonly charts = signal<PdfChartRef[]>([]);
  readonly chartsLoading = signal(false);
  readonly chartsFailed = signal(false);
  readonly chart = signal<PdfChartRef | null>(null);

  readonly sortedDashboards = computed(() => [...this.dashboards()]
    .sort((a, b) => (a.contextName + a.dashboardTitle).localeCompare(b.contextName + b.dashboardTitle)));
  readonly pinned = computed(() => pinnedCharts(this.homescreen()));
  readonly full = computed(() => this.pinned().length >= MAX_PINNED_CHARTS);
  readonly alreadyPinned = computed(() => {
    const candidate = this.candidate();
    return !!candidate && this.pinned().some(chart => isSameChart(chart, candidate));
  });
  readonly canPin = computed(() => !!this.candidate() && !this.full() && !this.alreadyPinned() && !this.saving());

  private readonly candidate = computed<PinnedChart | null>(() => {
    const dashboard = this.dashboard();
    const chart = this.chart();
    return dashboard && chart ? {instanceName: dashboard.instanceName, dashboardId: dashboard.id, chartId: chart.id} : null;
  });

  constructor() {
    const actions = inject(Actions);
    actions.pipe(ofType(homescreenLayoutChanged), takeUntilDestroyed()).subscribe(() => this.visible.set(false));
    // start over every time the dialog opens
    effect(() => {
      if (this.visible()) {
        this.selectDashboard(null);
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

  pin(): void {
    const candidate = this.candidate();
    if (candidate && this.canPin()) {
      this.store.dispatch(pinChart({chart: candidate}));
    }
  }
}
