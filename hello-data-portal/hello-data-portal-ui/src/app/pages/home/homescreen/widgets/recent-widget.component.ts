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
  selectAllMyDashboards,
  selectHomescreenRecents,
  selectHomescreenSettings
} from "../../../../store/homescreen/homescreen.selector";
import {clearRecents, setRecentOptOut} from "../../../../store/homescreen/homescreen.action";
import {RecentItem} from "../../../../store/homescreen/homescreen.model";
import {navigate} from "../../../../store/app/app.action";
import {MenuService} from "../../../../store/menu/menu.service";
import {ICON_REGISTRY} from "../../../../shared/icons";

export interface RecentView {
  recent: RecentItem;
  domainName: string;
  url: string | null;
}

/** Recently opened dashboards, from the Superset access log the portal syncs hourly. */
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
  private readonly domainNames = toSignal(this.store.select(selectAllDataDomainNames), {initialValue: new Map<string, string>()});
  readonly settings = toSignal(this.store.select(selectHomescreenSettings), {initialValue: null});

  readonly items = computed<RecentView[]>(() => this.recents().map(recent => {
    const dashboard = this.dashboards().find(candidate => candidate.contextKey === recent.contextKey && candidate.id === recent.dashboardId);
    return {
      recent,
      domainName: this.domainNames().get(recent.contextKey) ?? recent.contextKey,
      url: dashboard ? this.menuService.createDashboardLink(dashboard) : null
    };
  }));

  open(item: RecentView): void {
    if (item.url) {
      this.store.dispatch(navigate({url: item.url}));
    }
  }

  clear(): void {
    this.store.dispatch(clearRecents());
  }

  setOptOut(recentOptOut: boolean): void {
    this.store.dispatch(setRecentOptOut({recentOptOut}));
  }
}
