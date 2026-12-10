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
import {HttpClient} from "@angular/common/http";
import {Observable} from "rxjs";
import {environment} from "../../../environments/environment";
import {
  ChartPreview,
  Favourite,
  FavouriteRequest,
  Homescreen,
  HomescreenLayout,
  HomescreenSettings,
  RecentVisitRequest,
  WidgetSize
} from "./homescreen.model";

/** The current user's own homescreen; the API never takes a user id. */
@Injectable({
  providedIn: 'root'
})
export class HomescreenService {
  private readonly httpClient = inject(HttpClient);

  private readonly baseUrl = `${environment.portalApi}/homescreen`;

  getHomescreen(): Observable<Homescreen> {
    return this.httpClient.get<Homescreen>(this.baseUrl);
  }

  saveLayout(version: number | null, layout: HomescreenLayout): Observable<Homescreen> {
    return this.httpClient.put<Homescreen>(`${this.baseUrl}/layout`, {version, layout});
  }

  resetLayout(): Observable<Homescreen> {
    return this.httpClient.post<Homescreen>(`${this.baseUrl}/layout/reset`, {});
  }

  undoLastSave(): Observable<Homescreen> {
    return this.httpClient.post<Homescreen>(`${this.baseUrl}/layout/undo`, {});
  }

  /** The chart image; with refresh, Superset renders it again instead of returning its cached one (charts with an interval only). */
  /** @param size render for this size instead of the stored one, for a widget resized in the edit mode */
  chartPreview(widgetId: string, refresh = false, size?: WidgetSize): Observable<ChartPreview> {
    const params: Record<string, string | boolean> = {};
    if (refresh) {
      params['refresh'] = true;
    }
    if (size) {
      params['size'] = size;
    }
    return this.httpClient.get<ChartPreview>(`${this.baseUrl}/charts/${encodeURIComponent(widgetId)}/preview`, {params});
  }

  addFavourite(request: FavouriteRequest): Observable<Favourite> {
    return this.httpClient.post<Favourite>(`${this.baseUrl}/favourites`, request);
  }

  removeFavourite(id: string): Observable<void> {
    return this.httpClient.delete<void>(`${this.baseUrl}/favourites/${encodeURIComponent(id)}`);
  }

  reorderFavourites(ids: string[]): Observable<void> {
    return this.httpClient.put<void>(`${this.baseUrl}/favourites/order`, ids);
  }

  /**
   * Records that the user opened a data mart, lineage project or documentation, for "recently used". Fire and forget:
   * a failure must never disturb the page, and nothing is sent when the homescreen is turned off.
   */
  recordRecent(request: RecentVisitRequest): void {
    if (environment.homescreenEnabled === false) {
      return;
    }
    this.httpClient.post<void>(`${this.baseUrl}/recent`, request).subscribe({
      error: () => {
        // ignored: recently used is a convenience only
      }
    });
  }

  clearRecents(): Observable<HomescreenSettings> {
    return this.httpClient.delete<HomescreenSettings>(`${this.baseUrl}/recent`);
  }

  updateSettings(recentOptOut: boolean): Observable<HomescreenSettings> {
    return this.httpClient.patch<HomescreenSettings>(`${this.baseUrl}/settings`, {recentOptOut});
  }
}
