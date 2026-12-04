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

import {Component, inject, OnInit, viewChild} from '@angular/core';
import {Store} from "@ngrx/store";
import {AppState} from "../../store/app/app.state";
import {combineLatest, distinctUntilChanged, map, Observable, tap} from "rxjs";
import {SupersetDashboard} from "../../store/my-dashboards/my-dashboards.model";
import {FavouriteStarComponent} from "../../shared/components/favourite-star/favourite-star.component";
import {SupersetDashboardWithMetadata} from "../../store/start-page/start-page.model";
import {MenuService} from "../../store/menu/menu.service";
import {Table, TableModule, TablePageEvent} from "primeng/table";
import {naviElements} from "../../app-navi-elements";
import {
  selectFilteredBy,
  selectMyDashboardsFiltered,
  selectSelectedDataDomain
} from "../../store/my-dashboards/my-dashboards.selector";
import {BaseComponent} from "../../shared/components/base/base.component";
import {navigate, trackEvent} from "../../store/app/app.action";
import {createBreadcrumbs} from "../../store/breadcrumb/breadcrumb.action";
import {updateDashboardMetadata} from "../../store/start-page/start-page.action";
import {loadMyDashboards} from "../../store/my-dashboards/my-dashboards.action";
import {AsyncPipe, DatePipe, NgClass} from '@angular/common';
import {PrimeTemplate} from 'primeng/api';
import {IconField} from 'primeng/iconfield';
import {InputIcon} from 'primeng/inputicon';
import {InputText} from 'primeng/inputtext';
import {Button} from 'primeng/button';
import {Ripple} from 'primeng/ripple';
import {Tooltip} from 'primeng/tooltip';
import {Dialog} from 'primeng/dialog';
import {FormsModule} from '@angular/forms';
import {Tag} from 'primeng/tag';
import {Card} from 'primeng/card';
import {TranslocoPipe} from '@jsverse/transloco';
import {ICON_REGISTRY} from '../../shared/icons';

@Component({
  templateUrl: 'my-dashboards.component.html',
  styleUrls: ['./my-dashboards.component.scss'],
  imports: [TableModule, PrimeTemplate, IconField, InputIcon, InputText, Button, Ripple, Tooltip, Dialog, FormsModule, Tag, AsyncPipe, DatePipe, TranslocoPipe, Card, NgClass, FavouriteStarComponent]
})
export class MyDashboardsComponent extends BaseComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  readonly dt = viewChild.required<Table | undefined>('dt');
  dashboards$: Observable<SupersetDashboard[]>;
  editDashboardMetadataDialog = false;
  viewDashboardDataDialog = false;
  selectedDashboard!: SupersetDashboardWithMetadata;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly menuService = inject(MenuService);
  private filterTimer: any;
  filterValue = '';
  paginatorFirst = 0;

  constructor() {
    super();
    this.dashboards$ =
      combineLatest([
        this.store.select(selectMyDashboardsFiltered),
        this.store.select(selectFilteredBy),
        this.store.select(selectSelectedDataDomain),
      ]).pipe(
        tap(([myDashboards, filteredBy, selectedDataDomain]) => {
          this.createBreadcrumbs(filteredBy, myDashboards);
        }),
        map(([myDashboards, filteredBy, selectedDataDomain]) => {
          if (!selectedDataDomain) {
            return [];
          }
          return myDashboards;
        }),
        distinctUntilChanged((prev, curr) => JSON.stringify(prev) === JSON.stringify(curr)),
      )

  }

  override ngOnInit(): void {
    super.ngOnInit();
    this.store.dispatch(loadMyDashboards());
  }

  hideEditMetadataDialog() {
    this.editDashboardMetadataDialog = false;
  }

  updateDashboard(dashboard: SupersetDashboardWithMetadata) {
    this.selectedDashboard = {...dashboard};
    this.store.dispatch(updateDashboardMetadata({dashboard: this.selectedDashboard}))
    this.hideEditMetadataDialog();
  }

  createImageLink(dashboard: SupersetDashboardWithMetadata): string {
    return dashboard.instanceUrl + dashboard.thumbnailPath;
  }

  editDashboard(dashboard: SupersetDashboardWithMetadata) {
    this.selectedDashboard = {...dashboard};
    this.editDashboardMetadataDialog = true;
  }

  onRowSelect($event: any) {
    const dashboardLink = this.menuService.createDashboardLink($event.data);
    this.store.dispatch(navigate({url: dashboardLink}));
  }

  applyFilterGlobal($event: any, stringVal: string) {
    const dt = this.dt();
    if (dt) {
      dt.filterGlobal(($event.target as HTMLInputElement).value, stringVal);
    }
    clearTimeout(this.filterTimer);
    // debounce
    this.filterTimer = setTimeout(() => {
      const val = ($event.target as HTMLInputElement).value || '(cleared)';
      this.store.dispatch(trackEvent({
        eventCategory: 'Dashboard',
        eventAction: '[Search] - Searched for ' + val
      }));
    }, 400);
  }

  openDashboard(dashboard: SupersetDashboardWithMetadata) {
    const dashboardLink = this.menuService.createDashboardLink(dashboard);
    this.store.dispatch(navigate({url: dashboardLink}));
  }

  openInfoPanel(dashboard: any) {
    this.selectedDashboard = {...dashboard};
    this.viewDashboardDataDialog = true;
  }

  hideInfoPanel() {
    this.viewDashboardDataDialog = false;
  }

  onPageChange($event: TablePageEvent) {
    this.paginatorFirst = $event.first;
    const pageIndex = $event.first / $event.rows;   // 0-based
    const pageNumber = pageIndex + 1;

    this.store.dispatch(trackEvent({
      eventCategory: 'Dashboard',
      eventAction: '[Click Paging] - Moved to page ' + pageNumber
    }));
  }

  private createBreadcrumbs(filteredBy: string | string[] | undefined, myDashboards: SupersetDashboardWithMetadata[]) {
    if (filteredBy && myDashboards && myDashboards.length > 0 && myDashboards.filter(dashboard => dashboard.contextId === filteredBy).length > 0) {
      this.store.dispatch(createBreadcrumbs({
        breadcrumbs: [
          {
            label: naviElements.myDashboards.label,
            routerLink: naviElements.myDashboards.path
          },
          {
            label: myDashboards.filter(dashboard => dashboard.contextId === filteredBy)[0].contextName,
            routerLink: naviElements.myDashboards.path,
            queryParams: {
              filteredBy
            }
          },
        ]
      }));
    } else {
      this.store.dispatch(createBreadcrumbs({
        breadcrumbs: [
          {
            label: naviElements.myDashboards.label,
            routerLink: naviElements.myDashboards.path
          }
        ]
      }));
    }
  }

  clearFilter(table: Table): void {
    this.filterValue = '';
    table.clear();
    table.clearState();
  }
}
