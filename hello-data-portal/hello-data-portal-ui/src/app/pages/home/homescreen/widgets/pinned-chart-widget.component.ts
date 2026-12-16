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

import {Component, computed, DestroyRef, effect, inject, input, signal, untracked} from "@angular/core";
import {takeUntilDestroyed, toSignal} from "@angular/core/rxjs-interop";
import {map, Subscription, switchMap} from "rxjs";
import {HttpErrorResponse} from "@angular/common/http";
import {DomSanitizer, SafeResourceUrl} from "@angular/platform-browser";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Tooltip} from "primeng/tooltip";
import {TranslocoPipe, TranslocoService} from "@jsverse/transloco";
import {AppState} from "../../../../store/app/app.state";
import {navigate} from "../../../../store/app/app.action";
import {MenuService} from "../../../../store/menu/menu.service";
import {HomescreenService} from "../../../../store/homescreen/homescreen.service";
import {selectAllDataDomainNames, selectAllMyDashboards, selectSelectedDomainKey} from "../../../../store/homescreen/homescreen.selector";
import {ChartInfo, HomescreenWidget} from "../../../../store/homescreen/homescreen.model";
import {ICON_REGISTRY} from "../../../../shared/icons";
import {SupersetSessionService} from "../../../../shared/services/superset-session.service";
import {homescreenEvent} from "../homescreen-tracking";

/** Why a chart is missing: a failed load can be retried, a forbidden chart cannot. */
export type ChartProblem = "forbidden" | "failed";

/** A chart that lost its Superset session again this soon after logging in again shows a problem instead. */
const RENEW_AGAIN_AFTER_MS = 60_000;

/**
 * A load of the empty page a new frame starts with, before Superset's page. The portal can read the address of that page
 * but never of a Superset page, which is on another domain.
 */
export function isBlankLoad(frame: HTMLIFrameElement | null | undefined): boolean {
  try {
    return frame?.contentWindow?.location.href === 'about:blank';
  } catch {
    return false;
  }
}

export function problemOf(error: unknown): ChartProblem {
  const status = error instanceof HttpErrorResponse ? error.status : 0;
  return status === 403 || status === 404 ? "forbidden" : "failed";
}

/**
 * The Superset page that shows only the chart, in the portal language. Null for an instance URL that is not http(s),
 * so nothing but a Superset page can end up in the frame. With a reload number, Superset runs the query again instead
 * of answering from its cache, like "Force refresh" on a dashboard chart; the number makes each reload a new URL, so
 * the frame loads again.
 */
export function chartFrameUrl(info: ChartInfo, lang: string, reload = 0): string | null {
  if (!/^https?:\/\//i.test(info.instanceUrl)) {
    return null;
  }
  const base = info.instanceUrl.endsWith('/') ? info.instanceUrl : info.instanceUrl + '/';
  const url = `${base}explore/?slice_id=${encodeURIComponent(info.chartId)}&standalone=1&_l_=${encodeURIComponent(lang.slice(0, 2))}`;
  return reload > 0 ? `${url}&force=1&_r_=${reload}` : url;
}

/**
 * One pinned chart (US-02), shown live from Superset in a frame, so the data is as fresh as the chart's own cache
 * setting in Superset and the user's row level security applies. The server checks access again first (D11); the
 * frame loads after the Superset session of the instance is there.
 */
@Component({
  selector: "app-pinned-chart-widget",
  templateUrl: "./pinned-chart-widget.component.html",
  styleUrls: ["./homescreen-widget.scss", "./pinned-chart-widget.component.scss"],
  imports: [Button, Tooltip, TranslocoPipe]
})
export class PinnedChartWidgetComponent {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly homescreenService = inject(HomescreenService);
  private readonly supersetSession = inject(SupersetSessionService);
  private readonly menuService = inject(MenuService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);

  readonly widget = input.required<HomescreenWidget>();

  readonly info = signal<ChartInfo | null>(null);
  /** The Superset session of the chart's instance is there (or waiting for it gave up). */
  readonly sessionReady = signal(false);
  readonly frameLoaded = signal(false);
  readonly problem = signal<ChartProblem | null>(null);
  /** How often the user reloaded the chart. */
  readonly reloads = signal(0);

  private readonly lang = toSignal(inject(TranslocoService).langChanges$, {initialValue: 'de'});

  private readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  readonly dashboard = computed(() => {
    const chart = this.widget().chart;
    return chart ? this.dashboards().find(candidate => candidate.id === chart.dashboardId
      && candidate.instanceName?.toLowerCase() === chart.instanceName.toLowerCase()) ?? null : null;
  });
  private readonly domainNames = toSignal(this.store.select(selectAllDataDomainNames), {initialValue: new Map<string, string>()});
  private readonly domainKey = toSignal(this.store.select(selectSelectedDomainKey), {initialValue: null});
  readonly domainName = computed(() => {
    const dashboard = this.dashboard();
    return dashboard ? this.domainNames().get(dashboard.contextKey) ?? dashboard.contextName ?? dashboard.contextKey : null;
  });
  /** The chart is from another data domain than the one picked at the top of the page; it is then not loaded. */
  readonly otherDomain = computed(() => {
    const domainKey = this.domainKey();
    const dashboard = this.dashboard();
    return !!domainKey && !!dashboard && dashboard.contextKey !== domainKey;
  });

  /** A new language loads the chart again, so Superset shows it in that language. */
  readonly frameUrl = computed<SafeResourceUrl | null>(() => {
    const info = this.info();
    const url = info && this.sessionReady() ? chartFrameUrl(info, this.lang(), this.reloads()) : null;
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  /** Moving or resizing the tile keeps its id, so the chart is not loaded again; the frame just takes the new size. */
  private readonly widgetId = computed(() => this.widget().id);
  private loading$?: Subscription;
  private lastRenew = 0;

  constructor() {
    effect(() => {
      this.widgetId();
      if (!this.otherDomain()) {
        untracked(() => this.load());
      }
    });
    // a new frame URL (another language) is a new page load
    effect(() => {
      this.frameUrl();
      untracked(() => this.frameLoaded.set(false));
    });
  }

  /** With renewSession (the Retry button), it logs in to Superset again instead of counting on the last login. */
  load(renewSession = false): void {
    this.lastRenew = 0;
    this.loading$?.unsubscribe();
    this.problem.set(null);
    this.sessionReady.set(false);
    this.loading$ = this.homescreenService.chartInfo(this.widgetId()).pipe(
      switchMap(info => {
        this.info.set(info);
        if (!chartFrameUrl(info, this.lang())) {
          throw new Error("Superset instance URL is not http(s): " + info.instanceUrl);
        }
        const session$ = renewSession ? this.supersetSession.renew(info.instanceUrl) : this.supersetSession.ready(info.instanceUrl);
        return session$.pipe(map(() => info));
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.sessionReady.set(true),
      error: error => this.problem.set(problemOf(error))
    });
  }

  /**
   * The chart page is a single page app, so its frame loads once. Another load means Superset sent it to its login
   * page: the session ended (a logout of the portal, or Superset's own timeout while the page was open). Log in again
   * and show the chart again; if that does not help, show a problem the user can retry instead of the login page.
   */
  frameLoad(frame?: HTMLIFrameElement): void {
    if (isBlankLoad(frame)) {
      return;
    }
    if (!this.frameLoaded()) {
      this.frameLoaded.set(true);
      return;
    }
    const info = this.info();
    if (!info || Date.now() - this.lastRenew < RENEW_AGAIN_AFTER_MS) {
      this.problem.set("failed");
      return;
    }
    this.lastRenew = Date.now();
    this.loading$?.unsubscribe();
    this.sessionReady.set(false);
    this.loading$ = this.supersetSession.renew(info.instanceUrl).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.sessionReady.set(true),
      error: () => this.problem.set("failed")
    });
  }

  /**
   * Loads the chart again with the latest data: Superset runs its query instead of answering from its cache, the same
   * as "Force refresh" on a dashboard chart. Only once the chart has loaded, so clicks cannot pile up queries. It logs in
   * to Superset again first (a quick redirect), so a reload also brings back a chart whose session ended.
   */
  reload(): void {
    const info = this.info();
    if (!info || !this.frameUrl() || !this.frameLoaded()) {
      return;
    }
    this.store.dispatch(homescreenEvent('[Reload chart]'));
    this.loading$?.unsubscribe();
    this.sessionReady.set(false);
    this.reloads.update(count => count + 1);
    this.loading$ = this.supersetSession.renew(info.instanceUrl).pipe(
      takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: () => this.sessionReady.set(true),
      error: () => this.problem.set("failed")
    });
  }

  openDashboard(): void {
    const dashboard = this.dashboard();
    if (dashboard) {
      this.store.dispatch(homescreenEvent('[Open dashboard from chart]'));
      this.store.dispatch(navigate({url: this.menuService.createDashboardLink(dashboard)}));
    }
  }
}
