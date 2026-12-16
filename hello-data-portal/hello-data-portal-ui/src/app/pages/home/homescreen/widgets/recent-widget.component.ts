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

import {Component, computed, inject} from '@angular/core';
import {toSignal} from "@angular/core/rxjs-interop";
import {DatePipe} from "@angular/common";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../../store/app/app.state";
import {
  selectAllDataDomainNames,
  selectAllLineageDocs,
  selectAllMyDashboards,
  selectHomescreenRecents,
  selectHomescreenSettings,
  selectSelectedDomainKey
} from "../../../../store/homescreen/homescreen.selector";
import {clearRecents, setRecentOptOut} from "../../../../store/homescreen/homescreen.action";
import {RecentItem} from "../../../../store/homescreen/homescreen.model";
import {navigate} from "../../../../store/app/app.action";
import {MenuService} from "../../../../store/menu/menu.service";
import {ICON_REGISTRY} from "../../../../shared/icons";
import {DATA_MART_STATE_KEY, DATA_MARTS_LINK, lineageLink} from "./homescreen-links";
import {homescreenEvent} from "../homescreen-tracking";

export interface RecentView {
  recent: RecentItem;
  /** unique within the list, for tracking */
  key: string;
  title: string;
  domainName: string;
  icon: string;
  url: string | null;
  /** navigation extras for the url, e.g. the data domain of a data mart */
  extras?: { state: Record<string, string> };
}

/**
 * Recently opened dashboards, from the Superset access log the portal syncs hourly, and data marts and lineage
 * projects the user opened in the portal.
 */
@Component({
  selector: 'app-recent-widget',
  templateUrl: './recent-widget.component.html',
  styleUrls: ['./homescreen-widget.scss'],
  imports: [Button, DatePipe, TranslocoPipe]
})
export class RecentWidgetComponent {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly menuService = inject(MenuService);

  private readonly recents = toSignal(this.store.select(selectHomescreenRecents), {initialValue: []});
  private readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  private readonly lineageDocs = toSignal(this.store.select(selectAllLineageDocs), {initialValue: []});
  private readonly domainNames = toSignal(this.store.select(selectAllDataDomainNames), {initialValue: new Map<string, string>()});
  private readonly domainKey = toSignal(this.store.select(selectSelectedDomainKey), {initialValue: null});
  readonly settings = toSignal(this.store.select(selectHomescreenSettings), {initialValue: null});

  /** The recent items of the data domain picked at the top of the page, or all of them. */
  readonly items = computed<RecentView[]>(() => this.recents()
    .filter(recent => !this.domainKey() || recent.contextKey === this.domainKey())
    .map(recent => this.toView(recent)));

  open(item: RecentView): void {
    if (item.url) {
      this.store.dispatch(homescreenEvent('[Open recently used] - ' + item.recent.type));
      this.store.dispatch(navigate({url: item.url, extras: item.extras}));
    }
  }

  clear(): void {
    this.store.dispatch(homescreenEvent('[Click] - Clear recently used'));
    this.store.dispatch(clearRecents());
  }

  setOptOut(recentOptOut: boolean): void {
    this.store.dispatch(homescreenEvent(recentOptOut ? '[Click] - Turn off recently used' : '[Click] - Turn on recently used'));
    this.store.dispatch(setRecentOptOut({recentOptOut}));
  }

  private toView(recent: RecentItem): RecentView {
    const domainName = this.domainNames().get(recent.contextKey) ?? recent.contextKey;
    const type = recent.type ?? 'DASHBOARD';
    const view: RecentView = {
      recent,
      key: `${type}/${recent.contextKey}/${recent.dashboardId ?? recent.refId}`,
      title: recent.title ?? recent.dashboardTitle ?? recent.refId,
      domainName,
      icon: this.icons.CONTENT_DASHBOARD.class,
      url: null
    };
    switch (type) {
      case 'DASHBOARD': {
        const dashboard = this.dashboards().find(candidate => candidate.contextKey === recent.contextKey && candidate.id === recent.dashboardId);
        return dashboard ? {...view, url: this.menuService.createDashboardLink(dashboard)} : view;
      }
      case 'LINEAGE': {
        const doc = this.lineageDocs().find(candidate => candidate.contextKey === recent.contextKey && candidate.name === recent.refId);
        return {...view, icon: this.icons.CONTENT_LINEAGE.class, url: doc ? lineageLink(doc.contextKey, doc.name, doc.path) : null};
      }
      case 'DATA_MART':
        return {
          ...view, title: domainName, icon: this.icons.CONTENT_DATAMART.class, url: DATA_MARTS_LINK,
          extras: {state: {[DATA_MART_STATE_KEY]: recent.contextKey}}
        };
      case 'DOCUMENTATION':
        return {...view, title: domainName, icon: 'fa-solid fa-book'};
      default:
        return view;
    }
  }
}
