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
import {FavouriteStarComponent} from './favourite-star.component';
import {addFavourite, loadHomescreen, removeFavourite} from '../../../store/homescreen/homescreen.action';
import {FavouriteRequest} from '../../../store/homescreen/homescreen.model';

const item: FavouriteRequest = {type: 'LINEAGE', contextKey: 'dd01', refId: 'project_a'};

describe('FavouriteStarComponent', () => {
  function setUp(homescreen: unknown, loading = false) {
    TestBed.configureTestingModule({
      imports: [
        FavouriteStarComponent,
        TranslocoTestingModule.forRoot({langs: {en: {}}, translocoConfig: {availableLangs: ['en'], defaultLang: 'en'}, preloadLangs: true})
      ],
      providers: [provideMockStore({initialState: {homescreen: {homescreen, loading, saving: false, conflict: false}}})]
    });
    const store = TestBed.inject(MockStore);
    const dispatch = jest.spyOn(store, 'dispatch');
    const fixture = TestBed.createComponent(FavouriteStarComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
    return {element: fixture.nativeElement as HTMLElement, dispatch};
  }

  it('loads the favourites on a page opened directly, where the homescreen is not loaded yet', () => {
    const {element, dispatch} = setUp(null);

    expect(dispatch).toHaveBeenCalledWith(loadHomescreen());
    expect(element.querySelector('[data-testid="favourite-star"]')).toBeNull();
  });

  it('does not load them again while they are loading', () => {
    const {dispatch} = setUp(null, true);

    expect(dispatch).not.toHaveBeenCalled();
  });

  it('adds an item that is not a favourite yet', () => {
    const {element, dispatch} = setUp({favourites: []});
    (element.querySelector('[data-testid="favourite-star"] button') as HTMLButtonElement).click();

    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch).toHaveBeenCalledWith(addFavourite({request: item}));
  });

  it('removes an item that is a favourite', () => {
    const {element, dispatch} = setUp({favourites: [{...item, id: 'f1', instanceName: null}]});
    (element.querySelector('[data-testid="favourite-star"] button') as HTMLButtonElement).click();

    expect(dispatch).toHaveBeenCalledWith(removeFavourite({id: 'f1'}));
  });
});
