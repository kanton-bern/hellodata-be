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

import {Component, computed, DestroyRef, effect, inject, input, OnInit, signal, untracked} from "@angular/core";
import {takeUntilDestroyed, toSignal} from "@angular/core/rxjs-interop";
import {interval} from "rxjs";
import {HttpErrorResponse} from "@angular/common/http";
import {DatePipe} from "@angular/common";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../../store/app/app.state";
import {navigate} from "../../../../store/app/app.action";
import {MenuService} from "../../../../store/menu/menu.service";
import {HomescreenService} from "../../../../store/homescreen/homescreen.service";
import {selectAllMyDashboards} from "../../../../store/homescreen/homescreen.selector";
import {ChartPreview, HomescreenWidget} from "../../../../store/homescreen/homescreen.model";
import {ICON_REGISTRY} from "../../../../shared/icons";

/** Why a chart image is missing: busy and failed can be retried, the others cannot. */
export type ChartProblem = "busy" | "unavailable" | "forbidden" | "failed";

export function problemOf(error: unknown): ChartProblem {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  switch (status) {
    case 503:
      // 503 is also a full render queue; only the THUMBNAILS message means "never"
      return isUnavailableMessage(error) ? "unavailable" : "busy";
    case 504:
      return "busy";
    case 403:
    case 404:
      return "forbidden";
    default:
      return "failed";
  }
}

function isUnavailableMessage(error: unknown): boolean {
  const body = error instanceof HttpErrorResponse ? error.error : null;
  return typeof body?.detail === "string" && body.detail.includes("not available");
}

/** One pinned chart (US-02): its image, rendered as the user, with the source dashboard and render time. */
@Component({
  selector: "app-pinned-chart-widget",
  templateUrl: "./pinned-chart-widget.component.html",
  styleUrls: ["./homescreen-widget.scss", "./pinned-chart-widget.component.scss"],
  imports: [Button, DatePipe, TranslocoPipe]
})
export class PinnedChartWidgetComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly homescreenService = inject(HomescreenService);
  private readonly menuService = inject(MenuService);
  private readonly destroyRef = inject(DestroyRef);

  readonly widget = input.required<HomescreenWidget>();
  /** While editing, a new size is only a draft: the server renders the stored size until the save. */
  readonly editing = input(false);

  readonly preview = signal<ChartPreview | null>(null);
  readonly loading = signal(false);
  readonly problem = signal<ChartProblem | null>(null);

  private readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  readonly dashboard = computed(() => {
    const chart = this.widget().chart;
    return chart ? this.dashboards().find(candidate => candidate.id === chart.dashboardId
      && candidate.instanceName?.toLowerCase() === chart.instanceName.toLowerCase()) ?? null : null;
  });
  readonly imageUrl = computed(() => {
    const preview = this.preview();
    return preview ? "data:image/png;base64," + preview.image : null;
  });

  readonly refreshMinutes = computed(() => this.widget().chart?.refreshMinutes ?? null);

  /** The image is rendered for the size of the tile, so a new size needs a new render. */
  private readonly size = computed(() => `${this.widget().w}x${this.widget().h}`);
  private renderedSize?: string;

  constructor() {
    // the first render, and a new one once a changed size is saved
    effect(() => {
      const size = this.size();
      if (!this.editing() && size !== this.renderedSize) {
        this.renderedSize = size;
        untracked(() => this.load());
      }
    });
  }

  ngOnInit(): void {
    const minutes = this.refreshMinutes();
    if (minutes) {
      // Superset renders the chart again, with fresh data; the old image stays until the new one is there
      interval(minutes * 60_000).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.load(true));
    }
  }

  load(refresh = false): void {
    this.loading.set(true);
    this.problem.set(null);
    this.homescreenService.chartPreview(this.widget().id, refresh).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: preview => {
        this.preview.set(preview);
        this.loading.set(false);
      },
      error: error => {
        this.problem.set(problemOf(error));
        this.loading.set(false);
      }
    });
  }

  openDashboard(): void {
    const dashboard = this.dashboard();
    if (dashboard) {
      this.store.dispatch(navigate({url: this.menuService.createDashboardLink(dashboard)}));
    }
  }
}
