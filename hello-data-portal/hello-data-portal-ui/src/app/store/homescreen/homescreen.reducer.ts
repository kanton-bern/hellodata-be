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

import {createReducer, on} from "@ngrx/store";
import {HomescreenState, initialHomescreenState} from "./homescreen.state";
import {
  addFavouriteSuccess,
  homescreenLayoutChanged,
  homescreenLayoutConflict,
  homescreenRequestFailed,
  homescreenSettingsChanged,
  loadHomescreen,
  loadHomescreenSuccess,
  pinChart,
  removeFavouriteSuccess,
  reorderFavourites,
  resetHomescreenLayout,
  saveHomescreenLayout,
  undoHomescreenLayout
} from "./homescreen.action";
import {Favourite} from "./homescreen.model";

export const homescreenReducer = createReducer(
  initialHomescreenState,
  on(loadHomescreen, (state): HomescreenState => ({...state, loading: true, conflict: false})),
  on(loadHomescreenSuccess, (state, {homescreen}): HomescreenState => ({...state, homescreen, loading: false, saving: false})),
  on(saveHomescreenLayout, resetHomescreenLayout, undoHomescreenLayout, pinChart, (state): HomescreenState => ({...state, saving: true})),
  on(homescreenLayoutChanged, (state, {homescreen}): HomescreenState => ({...state, homescreen, saving: false, conflict: false})),
  on(homescreenLayoutConflict, (state): HomescreenState => ({...state, saving: false, conflict: true})),
  on(homescreenRequestFailed, (state): HomescreenState => ({...state, loading: false, saving: false})),
  on(addFavouriteSuccess, (state, {favourite}): HomescreenState => withHomescreen(state, h => ({
    ...h,
    favourites: h.favourites.some(f => f.id === favourite.id) ? h.favourites : [...h.favourites, favourite]
  }))),
  on(removeFavouriteSuccess, (state, {id}): HomescreenState => withHomescreen(state, h => ({
    ...h,
    favourites: h.favourites.filter(f => f.id !== id)
  }))),
  // optimistic, like the server: listed ids first in the given order, the rest keep their relative order
  on(reorderFavourites, (state, {ids}): HomescreenState => withHomescreen(state, h => ({
    ...h,
    favourites: reorder(h.favourites, ids)
  }))),
  on(homescreenSettingsChanged, (state, {settings}): HomescreenState => withHomescreen(state, h => ({
    ...h,
    settings,
    recents: settings.recentOptOut ? [] : h.recents.filter(recent => isAfter(recent.lastAccessed, settings.recentClearedAt))
  }))),
);

function withHomescreen(state: HomescreenState, change: (h: NonNullable<HomescreenState['homescreen']>) => NonNullable<HomescreenState['homescreen']>): HomescreenState {
  return state.homescreen ? {...state, homescreen: change(state.homescreen)} : state;
}

export function reorder(favourites: Favourite[], ids: string[]): Favourite[] {
  const byId = new Map(favourites.map(f => [f.id, f]));
  const listed = ids.map(id => byId.get(id)).filter((f): f is Favourite => !!f);
  const rest = favourites.filter(f => !ids.includes(f.id));
  return [...listed, ...rest].map((f, position) => ({...f, position}));
}

function isAfter(timestamp: string, cutoff: string | null): boolean {
  return !cutoff || new Date(timestamp).getTime() > new Date(cutoff).getTime();
}
