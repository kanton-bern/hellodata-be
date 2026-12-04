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

import {Component, computed, inject, input} from '@angular/core';
import {toSignal} from "@angular/core/rxjs-interop";
import {take} from "rxjs";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Tooltip} from "primeng/tooltip";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../store/app/app.state";
import {selectHomescreen, selectHomescreenLoadState} from "../../../store/homescreen/homescreen.selector";
import {addFavourite, loadHomescreen, removeFavourite} from "../../../store/homescreen/homescreen.action";
import {environment} from "../../../../environments/environment";
import {FavouriteRequest, isSameFavourite} from "../../../store/homescreen/homescreen.model";

/**
 * Star toggle that adds an item to, or removes it from, the user's homescreen favourites.
 * Shown only once the homescreen is loaded (not on the legacy home); on a list page opened directly, the first star
 * loads it.
 */
@Component({
  selector: 'app-favourite-star',
  template: `
    @if (homescreen()) {
      <p-button [icon]="favourite() ? 'fa-solid fa-star' : 'fa-regular fa-star'" [text]="true" [rounded]="true" size="small"
                [severity]="favourite() ? 'warn' : 'secondary'" (onClick)="toggle($event)"
                [ariaLabel]="(favourite() ? '@Remove from favourites' : '@Add to favourites') | transloco"
                [pTooltip]="(favourite() ? '@Remove from favourites' : '@Add to favourites') | transloco" tooltipPosition="top"
                [attr.aria-pressed]="!!favourite()" data-testid="favourite-star"/>
    }
  `,
  imports: [Button, Tooltip, TranslocoPipe]
})
export class FavouriteStarComponent {
  private readonly store = inject<Store<AppState>>(Store);

  readonly item = input.required<FavouriteRequest>();
  readonly homescreen = toSignal(this.store.select(selectHomescreen), {initialValue: null});
  readonly favourite = computed(() => this.homescreen()?.favourites.find(favourite => isSameFavourite(favourite, this.item())));

  constructor() {
    if (environment.homescreenEnabled !== false) {
      // the reducer marks the load at once, so the other stars of the same table do not load it again
      this.store.select(selectHomescreenLoadState).pipe(take(1)).subscribe(({loaded, loading}) => {
        if (!loaded && !loading) {
          this.store.dispatch(loadHomescreen());
        }
      });
    }
  }

  toggle(event: Event): void {
    // the star sits in clickable table rows
    event.stopPropagation();
    const favourite = this.favourite();
    this.store.dispatch(favourite ? removeFavourite({id: favourite.id}) : addFavourite({request: this.item()}));
  }
}
