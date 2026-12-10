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

import {createSelector} from "@ngrx/store";
import {AppState} from "../app/app.state";
import {HomescreenState} from "./homescreen.state";
import {FavouriteRequest, isSameFavourite} from "./homescreen.model";
import {selectSelectedDataDomain} from "../my-dashboards/my-dashboards.selector";

const homescreenState = (state: AppState) => state.homescreen;

export const selectHomescreen = createSelector(homescreenState, (state: HomescreenState) => state.homescreen);
export const selectHomescreenLoadState = createSelector(homescreenState, (state: HomescreenState) => ({loaded: !!state.homescreen, loading: state.loading}));
export const selectHomescreenSaving = createSelector(homescreenState, (state: HomescreenState) => state.saving);
export const selectHomescreenConflict = createSelector(homescreenState, (state: HomescreenState) => state.conflict);
export const selectHomescreenFavourites = createSelector(selectHomescreen, homescreen => homescreen?.favourites ?? []);
export const selectHomescreenRecents = createSelector(selectHomescreen, homescreen => homescreen?.recents ?? []);
export const selectHomescreenSettings = createSelector(selectHomescreen, homescreen => homescreen?.settings ?? null);

/** The stored favourite for an item, or undefined when the item is not a favourite. */
export const selectFavouriteFor = (item: FavouriteRequest) => createSelector(
  selectHomescreenFavourites,
  favourites => favourites.find(favourite => isSameFavourite(favourite, item))
);

/** All of the user's dashboards and domains, not narrowed to the selected data domain like the home tiles. */
export const selectAllMyDashboards = (state: AppState) => state.myDashboards.myDashboards;
export const selectAllExternalDashboards = (state: AppState) => state.externalDashboards.externalDashboards;
export const selectAllDataDomainNames = createSelector(
  (state: AppState) => state.myDashboards.availableDataDomains,
  domains => new Map(domains.filter(domain => !!domain.key).map(domain => [domain.key, domain.name]))
);

/** All of the user's lineage projects, not narrowed to the selected data domain. */
export const selectAllLineageDocs = (state: AppState) => state.myLineageDocs.myLineageDocs;
/** The key of the data domain picked at the top of the page, or null for all data domains. */
export const selectSelectedDomainKey = createSelector(
  selectSelectedDataDomain,
  domain => domain && domain.id !== '' && domain.key ? domain.key : null
);
