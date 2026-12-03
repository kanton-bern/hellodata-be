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

import {describe, expect, it} from '@jest/globals';
import {homescreenReducer} from './homescreen.reducer';
import {HomescreenState, initialHomescreenState} from './homescreen.state';
import {
  addFavouriteSuccess,
  homescreenLayoutChanged,
  homescreenLayoutConflict,
  homescreenSettingsChanged,
  loadHomescreen,
  removeFavouriteSuccess,
  pinChart,
  reorderFavourites,
  saveHomescreenLayout
} from './homescreen.action';
import {Favourite, Homescreen, isSameChart, isSameFavourite, pinnedCharts} from './homescreen.model';

const favourite = (id: string, refId: string, position: number): Favourite =>
  ({id, type: 'DASHBOARD', contextKey: 'dd01', instanceName: 'bd01', refId, position});

const homescreen: Homescreen = {
  layout: {schemaVersion: 1, widgets: []},
  version: 3,
  customised: true,
  undoAvailable: false,
  catalogue: [],
  favourites: [favourite('a', '1', 0), favourite('b', '2', 1), favourite('c', '3', 2)],
  recents: [
    {contextKey: 'dd01', dashboardId: 1, dashboardTitle: 'New', dashboardSlug: null, lastAccessed: '2026-12-02T10:00:00Z'},
    {contextKey: 'dd01', dashboardId: 2, dashboardTitle: 'Old', dashboardSlug: null, lastAccessed: '2026-12-01T10:00:00Z'}
  ],
  settings: {recentOptOut: false, recentClearedAt: null}
};
const loaded: HomescreenState = {...initialHomescreenState, homescreen};

describe('homescreenReducer', () => {
  it('flags a conflict and stops saving, and a reload clears the flag', () => {
    const conflicted = homescreenReducer(homescreenReducer(loaded, saveHomescreenLayout({layout: homescreen.layout})), homescreenLayoutConflict());

    expect(conflicted.saving).toBe(false);
    expect(conflicted.conflict).toBe(true);
    expect(homescreenReducer(conflicted, loadHomescreen()).conflict).toBe(false);
  });

  it('replaces the homescreen with the server answer after a save', () => {
    const state = homescreenReducer(loaded, homescreenLayoutChanged({homescreen: {...homescreen, version: 4, undoAvailable: true}}));

    expect(state.homescreen?.version).toBe(4);
    expect(state.homescreen?.undoAvailable).toBe(true);
  });

  it('adds a favourite once, even when the server returns an existing one', () => {
    const state = homescreenReducer(loaded, addFavouriteSuccess({favourite: favourite('a', '1', 0)}));
    const added = homescreenReducer(state, addFavouriteSuccess({favourite: favourite('d', '4', 3)}));

    expect(state.homescreen?.favourites).toHaveLength(3);
    expect(added.homescreen?.favourites.map(f => f.id)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('removes a favourite', () => {
    expect(homescreenReducer(loaded, removeFavouriteSuccess({id: 'b'})).homescreen?.favourites.map(f => f.id)).toEqual(['a', 'c']);
  });

  it('reorders optimistically like the server: listed first, unknown ids ignored, the rest after', () => {
    const state = homescreenReducer(loaded, reorderFavourites({ids: ['c', 'zzz', 'a']}));

    expect(state.homescreen?.favourites.map(f => [f.id, f.position])).toEqual([['c', 0], ['a', 1], ['b', 2]]);
  });

  it('drops recents older than the clear cutoff, and all of them on opt-out', () => {
    const cleared = homescreenReducer(loaded, homescreenSettingsChanged({settings: {recentOptOut: false, recentClearedAt: '2026-12-02T00:00:00Z'}}));
    const optedOut = homescreenReducer(loaded, homescreenSettingsChanged({settings: {recentOptOut: true, recentClearedAt: null}}));

    expect(cleared.homescreen?.recents.map(r => r.dashboardTitle)).toEqual(['New']);
    expect(optedOut.homescreen?.recents).toEqual([]);
  });

  it('ignores changes while nothing is loaded', () => {
    expect(homescreenReducer(initialHomescreenState, removeFavouriteSuccess({id: 'a'}))).toEqual(initialHomescreenState);
  });
});

describe('isSameFavourite', () => {
  it('compares dashboards with their instance, ignoring its case', () => {
    expect(isSameFavourite(favourite('a', '1', 0), {type: 'DASHBOARD', contextKey: 'dd01', instanceName: 'BD01', refId: '1'})).toBe(true);
    expect(isSameFavourite(favourite('a', '1', 0), {type: 'DASHBOARD', contextKey: 'dd01', instanceName: 'bd02', refId: '1'})).toBe(false);
  });

  it('ignores the instance for other item types', () => {
    expect(isSameFavourite({type: 'DATA_MART', contextKey: 'dd01', instanceName: 'x', refId: 'dd01'},
      {type: 'DATA_MART', contextKey: 'dd01', refId: 'dd01'})).toBe(true);
  });
});

describe('pinned charts', () => {
  const chart = {instanceName: 'bd01', dashboardId: 5, chartId: 10};

  it('marks the homescreen as saving while a chart is pinned', () => {
    expect(homescreenReducer(loaded, pinChart({chart})).saving).toBe(true);
  });

  it('lists the charts of chart widgets only', () => {
    const withCharts: Homescreen = {
      ...homescreen,
      layout: {
        schemaVersion: 1, widgets: [
          {id: 'dashboards', type: 'DASHBOARDS', x: 0, y: 0, w: 6, h: 4, hidden: false},
          {id: 'chart-1', type: 'CHART', x: 6, y: 0, w: 6, h: 4, hidden: false, chart}
        ]
      }
    };

    expect(pinnedCharts(withCharts)).toEqual([chart]);
    expect(pinnedCharts(null)).toEqual([]);
  });

  it('compares charts ignoring the case of the instance', () => {
    expect(isSameChart(chart, {...chart, instanceName: 'BD01'})).toBe(true);
    expect(isSameChart(chart, {...chart, chartId: 11})).toBe(false);
    expect(isSameChart(chart, {...chart, dashboardId: 6})).toBe(false);
  });
});
