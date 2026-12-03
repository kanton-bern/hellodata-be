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

import {inject, Injectable} from "@angular/core";
import {HttpErrorResponse} from "@angular/common/http";
import {Actions, createEffect, ofType} from "@ngrx/effects";
import {Store} from "@ngrx/store";
import {asyncScheduler, catchError, concatMap, EMPTY, exhaustMap, map, Observable, scheduled, switchMap, withLatestFrom} from "rxjs";
import {AppState} from "../app/app.state";
import {showError} from "../app/app.action";
import {HomescreenService} from "./homescreen.service";
import {
  addFavourite,
  addFavouriteSuccess,
  clearRecents,
  homescreenLayoutChanged,
  homescreenLayoutConflict,
  homescreenRequestFailed,
  homescreenSettingsChanged,
  loadHomescreen,
  pinChart,
  loadHomescreenSuccess,
  removeFavourite,
  removeFavouriteSuccess,
  reorderFavourites,
  resetHomescreenLayout,
  saveHomescreenLayout,
  setRecentOptOut,
  undoHomescreenLayout
} from "./homescreen.action";
import {selectHomescreen} from "./homescreen.selector";
import {Homescreen} from "./homescreen.model";

@Injectable()
export class HomescreenEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject<Store<AppState>>(Store);
  private readonly homescreenService = inject(HomescreenService);

  loadHomescreen$ = createEffect(() => this.actions$.pipe(
    ofType(loadHomescreen),
    switchMap(() => this.homescreenService.getHomescreen().pipe(
      map(homescreen => loadHomescreenSuccess({homescreen})),
      catchError(error => failed(error))
    ))
  ));

  saveLayout$ = createEffect(() => this.actions$.pipe(
    ofType(saveHomescreenLayout),
    withLatestFrom(this.store.select(selectHomescreen)),
    exhaustMap(([{layout}, homescreen]) => this.layoutChange(this.homescreenService.saveLayout(homescreen?.version ?? null, layout)))
  ));

  resetLayout$ = createEffect(() => this.actions$.pipe(
    ofType(resetHomescreenLayout),
    exhaustMap(() => this.layoutChange(this.homescreenService.resetLayout()))
  ));

  undoLayout$ = createEffect(() => this.actions$.pipe(
    ofType(undoHomescreenLayout),
    exhaustMap(() => this.layoutChange(this.homescreenService.undoLastSave()))
  ));

  pinChart$ = createEffect(() => this.actions$.pipe(
    ofType(pinChart),
    exhaustMap(({chart}) => this.layoutChange(this.homescreenService.pinChart(chart)))
  ));

  addFavourite$ = createEffect(() => this.actions$.pipe(
    ofType(addFavourite),
    concatMap(({request}) => this.homescreenService.addFavourite(request).pipe(
      map(favourite => addFavouriteSuccess({favourite})),
      catchError(error => failed(error))
    ))
  ));

  removeFavourite$ = createEffect(() => this.actions$.pipe(
    ofType(removeFavourite),
    concatMap(({id}) => this.homescreenService.removeFavourite(id).pipe(
      map(() => removeFavouriteSuccess({id})),
      catchError(error => failed(error))
    ))
  ));

  reorderFavourites$ = createEffect(() => this.actions$.pipe(
    ofType(reorderFavourites),
    switchMap(({ids}) => this.homescreenService.reorderFavourites(ids).pipe(
      switchMap(() => EMPTY),
      // the optimistic order is wrong now: reload the server's
      catchError(error => scheduled([showError({error}), loadHomescreen()], asyncScheduler))
    ))
  ));

  clearRecents$ = createEffect(() => this.actions$.pipe(
    ofType(clearRecents),
    exhaustMap(() => this.homescreenService.clearRecents().pipe(
      map(settings => homescreenSettingsChanged({settings})),
      catchError(error => failed(error))
    ))
  ));

  setRecentOptOut$ = createEffect(() => this.actions$.pipe(
    ofType(setRecentOptOut),
    switchMap(({recentOptOut}) => this.homescreenService.updateSettings(recentOptOut).pipe(
      // opting back in needs the recents from the server
      map(settings => recentOptOut ? homescreenSettingsChanged({settings}) : loadHomescreen()),
      catchError(error => failed(error))
    ))
  ));

  private layoutChange(request: Observable<Homescreen>) {
    return request.pipe(
      map(homescreen => homescreenLayoutChanged({homescreen})),
      catchError(error => error instanceof HttpErrorResponse && error.status === 409
        ? scheduled([homescreenLayoutConflict()], asyncScheduler)
        : failed(error))
    );
  }
}

function failed(error: unknown) {
  return scheduled([showError({error}), homescreenRequestFailed()], asyncScheduler);
}
