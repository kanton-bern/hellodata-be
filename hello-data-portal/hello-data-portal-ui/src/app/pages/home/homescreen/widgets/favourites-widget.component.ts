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

import {Component, computed, inject, OnInit} from '@angular/core';
import {toSignal} from "@angular/core/rxjs-interop";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Tooltip} from "primeng/tooltip";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../../store/app/app.state";
import {
  selectAllDataDomainNames,
  selectAllExternalDashboards,
  selectAllLineageDocs,
  selectAllMyDashboards,
  selectHomescreenFavourites,
  selectSelectedDomainKey
} from "../../../../store/homescreen/homescreen.selector";
import {removeFavourite, reorderFavourites} from "../../../../store/homescreen/homescreen.action";
import {loadExternalDashboards} from "../../../../store/external-dashboards/external-dasboards.action";
import {Favourite} from "../../../../store/homescreen/homescreen.model";
import {navigate} from "../../../../store/app/app.action";
import {MenuService} from "../../../../store/menu/menu.service";
import {ICON_REGISTRY} from "../../../../shared/icons";
import {DATA_MARTS_LINK, externalUrl, ItemLink, lineageLink} from "./homescreen-links";
import {homescreenEvent} from "../homescreen-tracking";

export interface FavouriteView {
  favourite: Favourite;
  /** null when the item is not (yet) in the loaded lists; it is then shown generically and can only be removed */
  title: string | null;
  domainName: string;
  icon: string;
  link: ItemLink | null;
}

/** The user's starred items. The server only returns favourites the user may still see; titles come from the loaded lists. */
@Component({
  selector: 'app-favourites-widget',
  templateUrl: './favourites-widget.component.html',
  styleUrls: ['./homescreen-widget.scss'],
  imports: [Button, Tooltip, TranslocoPipe]
})
export class FavouritesWidgetComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly menuService = inject(MenuService);

  private readonly favourites = toSignal(this.store.select(selectHomescreenFavourites), {initialValue: []});
  private readonly dashboards = toSignal(this.store.select(selectAllMyDashboards), {initialValue: []});
  private readonly externals = toSignal(this.store.select(selectAllExternalDashboards), {initialValue: []});
  private readonly lineageDocs = toSignal(this.store.select(selectAllLineageDocs), {initialValue: []});
  private readonly domainKey = toSignal(this.store.select(selectSelectedDomainKey), {initialValue: null});
  private readonly domainNames = toSignal(this.store.select(selectAllDataDomainNames), {initialValue: new Map<string, string>()});

  /** The favourites of the data domain picked at the top of the page, or all of them. */
  readonly items = computed<FavouriteView[]>(() => {
    const domainKey = this.domainKey();
    return this.favourites()
      .filter(favourite => !domainKey || favourite.contextKey === domainKey)
      .map(favourite => this.toView(favourite));
  });
  /** Some favourites are hidden because another data domain is picked. */
  readonly filteredOut = computed(() => this.items().length < this.favourites().length);

  ngOnInit(): void {
    this.store.dispatch(loadExternalDashboards());
  }

  open(item: FavouriteView): void {
    this.store.dispatch(homescreenEvent('[Open favourite] - ' + item.favourite.type));
    if (item.link?.kind === 'route') {
      this.store.dispatch(navigate({url: item.link.url}));
    } else if (item.link?.kind === 'external') {
      window.open(item.link.url, '_blank', 'noopener');
    }
  }

  remove(item: FavouriteView): void {
    this.store.dispatch(homescreenEvent('[Remove favourite] - ' + item.favourite.type));
    this.store.dispatch(removeFavourite({id: item.favourite.id}));
  }

  move(index: number, delta: -1 | 1): void {
    const ids = this.items().map(item => item.favourite.id);
    const target = index + delta;
    if (target >= 0 && target < ids.length) {
      [ids[index], ids[target]] = [ids[target], ids[index]];
      this.store.dispatch(reorderFavourites({ids}));
    }
  }

  private toView(favourite: Favourite): FavouriteView {
    const domainName = this.domainNames().get(favourite.contextKey) ?? favourite.contextKey;
    const view: FavouriteView = {favourite, title: null, domainName, icon: this.icons.CONTENT_DASHBOARD.class, link: null};
    switch (favourite.type) {
      case 'DASHBOARD': {
        const dashboard = this.dashboards().find(candidate => candidate.contextKey === favourite.contextKey
          && candidate.instanceName?.toLowerCase() === favourite.instanceName?.toLowerCase() && String(candidate.id) === favourite.refId);
        return dashboard ? {...view, title: dashboard.dashboardTitle, link: {kind: 'route', url: this.menuService.createDashboardLink(dashboard)}} : view;
      }
      case 'EXTERNAL_DASHBOARD': {
        const external = this.externals().find(candidate => candidate.id === favourite.refId);
        return external ? {...view, title: external.title, icon: this.icons.ACTION_EXTERNAL_LINK.class, link: {kind: 'external', url: externalUrl(external.url)}} : view;
      }
      case 'LINEAGE': {
        const doc = this.lineageDocs().find(candidate => candidate.contextKey === favourite.contextKey && candidate.name === favourite.refId);
        return doc ? {...view, title: doc.name, icon: this.icons.CONTENT_LINEAGE.class, link: {kind: 'route', url: lineageLink(doc.contextKey, doc.name, doc.path)}} : view;
      }
      case 'DATA_MART':
        return {...view, title: domainName, icon: this.icons.CONTENT_DATAMART.class, link: {kind: 'route', url: DATA_MARTS_LINK}};
      case 'DOCUMENTATION':
        return {...view, title: domainName, icon: 'fa-solid fa-book'};
    }
  }
}
