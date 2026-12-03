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
import {HttpErrorResponse} from '@angular/common/http';
import {provideMockActions} from '@ngrx/effects/testing';
import {provideMockStore} from '@ngrx/store/testing';
import {Action} from '@ngrx/store';
import {firstValueFrom, Observable, of, ReplaySubject, throwError, toArray} from 'rxjs';
import {HomescreenEffects} from './homescreen.effects';
import {HomescreenService} from './homescreen.service';
import {homescreenLayoutChanged, homescreenLayoutConflict, homescreenRequestFailed, pinChart, saveHomescreenLayout} from './homescreen.action';
import {Homescreen, HomescreenLayout, PinnedChart} from './homescreen.model';
import {initialHomescreenState} from './homescreen.state';
import {showError} from '../app/app.action';

const layout: HomescreenLayout = {schemaVersion: 1, widgets: []};
const homescreen = {layout, version: 7} as Homescreen;

describe('HomescreenEffects saveLayout$', () => {
  let actions$: ReplaySubject<Action>;
  let service: { saveLayout: jest.Mock<(version: number | null, layout: HomescreenLayout) => Observable<Homescreen>> };
  let effects: HomescreenEffects;

  beforeEach(() => {
    actions$ = new ReplaySubject<Action>();
    service = {saveLayout: jest.fn()};
    TestBed.configureTestingModule({
      providers: [
        HomescreenEffects,
        provideMockActions(() => actions$),
        provideMockStore({initialState: {homescreen: {...initialHomescreenState, homescreen}}}),
        {provide: HomescreenService, useValue: service}
      ]
    });
    effects = TestBed.inject(HomescreenEffects);
  });

  async function save(): Promise<Action[]> {
    actions$.next(saveHomescreenLayout({layout}));
    actions$.complete();
    return firstValueFrom(effects.saveLayout$.pipe(toArray()));
  }

  it('sends the version the layout was loaded with', async () => {
    service.saveLayout.mockReturnValue(of({...homescreen, version: 8}));

    await expect(save()).resolves.toEqual([homescreenLayoutChanged({homescreen: {...homescreen, version: 8}})]);
    expect(service.saveLayout).toHaveBeenCalledWith(7, layout);
  });

  it('turns a 409 into a conflict instead of an error toast', async () => {
    service.saveLayout.mockReturnValue(throwError(() => new HttpErrorResponse({status: 409})));

    await expect(save()).resolves.toEqual([homescreenLayoutConflict()]);
  });

  it('shows other errors and stops saving', async () => {
    const error = new HttpErrorResponse({status: 400});
    service.saveLayout.mockReturnValue(throwError(() => error));

    await expect(save()).resolves.toEqual([showError({error}), homescreenRequestFailed()]);
  });
});

describe('HomescreenEffects pinChart$', () => {
  const chart: PinnedChart = {instanceName: 'bd01', dashboardId: 5, chartId: 10};
  let actions$: ReplaySubject<Action>;
  let service: { pinChart: jest.Mock<(chart: PinnedChart) => Observable<Homescreen>> };
  let effects: HomescreenEffects;

  beforeEach(() => {
    actions$ = new ReplaySubject<Action>();
    service = {pinChart: jest.fn()};
    TestBed.configureTestingModule({
      providers: [
        HomescreenEffects,
        provideMockActions(() => actions$),
        provideMockStore({initialState: {homescreen: {...initialHomescreenState, homescreen}}}),
        {provide: HomescreenService, useValue: service}
      ]
    });
    effects = TestBed.inject(HomescreenEffects);
  });

  async function pin(): Promise<Action[]> {
    actions$.next(pinChart({chart}));
    actions$.complete();
    return firstValueFrom(effects.pinChart$.pipe(toArray()));
  }

  it('shows the layout the server returns with the chart in it', async () => {
    service.pinChart.mockReturnValue(of({...homescreen, version: 8}));

    await expect(pin()).resolves.toEqual([homescreenLayoutChanged({homescreen: {...homescreen, version: 8}})]);
    expect(service.pinChart).toHaveBeenCalledWith(chart);
  });

  it('shows a refused pin, like a full homescreen or a foreign chart, as an error', async () => {
    const error = new HttpErrorResponse({status: 400});
    service.pinChart.mockReturnValue(throwError(() => error));

    await expect(pin()).resolves.toEqual([showError({error}), homescreenRequestFailed()]);
  });
});
