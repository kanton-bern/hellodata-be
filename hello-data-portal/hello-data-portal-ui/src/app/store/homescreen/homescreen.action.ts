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

import {createAction, props} from "@ngrx/store";
import {Favourite, FavouriteRequest, Homescreen, HomescreenLayout, HomescreenSettings, PinnedChart} from "./homescreen.model";

export const loadHomescreen = createAction('[HOMESCREEN] Load');
export const loadHomescreenSuccess = createAction('[HOMESCREEN] Load success', props<{ homescreen: Homescreen }>());
export const saveHomescreenLayout = createAction('[HOMESCREEN] Save layout', props<{ layout: HomescreenLayout }>());
export const resetHomescreenLayout = createAction('[HOMESCREEN] Reset layout');
export const undoHomescreenLayout = createAction('[HOMESCREEN] Undo last save');
export const pinChart = createAction('[HOMESCREEN] Pin chart', props<{ chart: PinnedChart }>());
/** A save, reset or undo went through; the server's answer replaces the whole homescreen. */
export const homescreenLayoutChanged = createAction('[HOMESCREEN] Layout changed', props<{ homescreen: Homescreen }>());
/** The layout was changed in another window or tab in the meantime (HTTP 409). */
export const homescreenLayoutConflict = createAction('[HOMESCREEN] Layout conflict');
export const homescreenRequestFailed = createAction('[HOMESCREEN] Request failed');

export const addFavourite = createAction('[HOMESCREEN] Add favourite', props<{ request: FavouriteRequest }>());
export const addFavouriteSuccess = createAction('[HOMESCREEN] Add favourite success', props<{ favourite: Favourite }>());
export const removeFavourite = createAction('[HOMESCREEN] Remove favourite', props<{ id: string }>());
export const removeFavouriteSuccess = createAction('[HOMESCREEN] Remove favourite success', props<{ id: string }>());
export const reorderFavourites = createAction('[HOMESCREEN] Reorder favourites', props<{ ids: string[] }>());

export const clearRecents = createAction('[HOMESCREEN] Clear recents');
export const setRecentOptOut = createAction('[HOMESCREEN] Set recent opt-out', props<{ recentOptOut: boolean }>());
export const homescreenSettingsChanged = createAction('[HOMESCREEN] Settings changed', props<{ settings: HomescreenSettings }>());
