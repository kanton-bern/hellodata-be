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

import {beforeEach, describe, expect, it, jest} from '@jest/globals';
import {TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {TranslocoTestingModule} from '@jsverse/transloco';
import {RecentWidgetComponent} from './recent-widget.component';
import {RecentItem} from '../../../../store/homescreen/homescreen.model';
import {MenuService} from '../../../../store/menu/menu.service';
import {navigate, trackEvent} from '../../../../store/app/app.action';
import {DATA_MART_STATE_KEY} from './homescreen-links';

const domainOne = {id: '1', name: 'Domain One', key: 'dd01'};
const domainTwo = {id: '2', name: 'Domain Two', key: 'dd02'};

const dashboard: RecentItem = {
  type: 'DASHBOARD', contextKey: 'dd01', refId: '5', dashboardId: 5, title: 'Sales', dashboardTitle: 'Sales', dashboardSlug: null,
  lastAccessed: '2026-12-03T10:00:00Z'
};
const lineage: RecentItem = {
  type: 'LINEAGE', contextKey: 'dd01', refId: 'project-a', dashboardId: null, title: 'project-a', dashboardTitle: null, dashboardSlug: null,
  lastAccessed: '2026-12-03T09:00:00Z'
};
const dataMart: RecentItem = {
  type: 'DATA_MART', contextKey: 'dd02', refId: 'dd02', dashboardId: null, title: 'Old name', dashboardTitle: null, dashboardSlug: null,
  lastAccessed: '2026-12-03T08:00:00Z'
};

function storeState(selectedDataDomain: typeof domainOne | null, recents: RecentItem[]) {
  return {
    homescreen: {homescreen: {recents, settings: {recentOptOut: false, recentClearedAt: null}}},
    myDashboards: {
      myDashboards: [{id: 5, instanceName: 'bd01', dashboardTitle: 'Sales', contextKey: 'dd01'}],
      availableDataDomains: [{id: '', name: 'all', key: ''}, domainOne, domainTwo],
      selectedDataDomain
    },
    myLineageDocs: {myLineageDocs: [{contextKey: 'dd01', contextName: 'Domain One', name: 'project-a', path: '/a/index.html'}]}
  };
}

describe('RecentWidgetComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        RecentWidgetComponent,
        TranslocoTestingModule.forRoot({langs: {en: {}}, translocoConfig: {availableLangs: ['en'], defaultLang: 'en'}, preloadLangs: true})
      ],
      providers: [
        provideMockStore({initialState: storeState(null, [dashboard, lineage, dataMart])}),
        {provide: MenuService, useValue: {createDashboardLink: () => '/my-dashboards/detail/bd01/5'}}
      ]
    });
  });

  it('shows dashboards, lineage projects and data marts with an icon and a link each', () => {
    const component = TestBed.createComponent(RecentWidgetComponent).componentInstance;

    const items = component.items();

    expect(items.map(item => [item.title, item.icon, item.url])).toEqual([
      ['Sales', expect.any(String), '/my-dashboards/detail/bd01/5'],
      ['project-a', 'fa-solid fa-diagram-project', '/lineage-docs/detail/dd01/project-a/%2Fa%2Findex.html'],
      ['Domain Two', 'fa-solid fa-database', '/embedded-dm-viewer']
    ]);
    expect(new Set(items.map(item => item.key)).size).toBe(3);
  });

  it('only shows the items of the picked data domain', () => {
    TestBed.inject(MockStore).setState(storeState(domainOne, [dashboard, lineage, dataMart]));
    const component = TestBed.createComponent(RecentWidgetComponent).componentInstance;

    expect(component.items().map(item => item.recent.type)).toEqual(['DASHBOARD', 'LINEAGE']);
  });

  it('opens a data mart with its data domain, so the viewer records the right one', () => {
    const store = TestBed.inject(MockStore);
    const dispatch = jest.spyOn(store, 'dispatch');
    const component = TestBed.createComponent(RecentWidgetComponent).componentInstance;

    component.open(component.items()[2]);

    expect(dispatch).toHaveBeenCalledWith(navigate({url: '/embedded-dm-viewer', extras: {state: {[DATA_MART_STATE_KEY]: 'dd02'}}}));
    // only the kind of item goes to Matomo, never its name
    expect(dispatch).toHaveBeenCalledWith(trackEvent({eventCategory: 'Homescreen', eventAction: '[Open recently used] - DATA_MART'}));
  });

  it('lists a lineage project that is no longer loaded without a link', () => {
    TestBed.inject(MockStore).setState(storeState(null, [{...lineage, refId: 'gone', title: 'gone'}]));
    const component = TestBed.createComponent(RecentWidgetComponent).componentInstance;

    expect(component.items().map(item => [item.title, item.url])).toEqual([['gone', null]]);
  });
});
