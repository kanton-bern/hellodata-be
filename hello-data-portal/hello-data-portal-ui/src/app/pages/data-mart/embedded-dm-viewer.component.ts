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

import {Component, HostListener, inject} from '@angular/core';
import {Router} from "@angular/router";
import {Store} from "@ngrx/store";
import {AppState} from "../../store/app/app.state";
import {naviElements} from "../../app-navi-elements";
import {createBreadcrumbs} from "../../store/breadcrumb/breadcrumb.action";
import {combineLatest, filter, Observable, take, tap} from "rxjs";
import {selectSelectedLanguage} from "../../store/auth/auth.selector";
import {CloudbeaverSessionService} from "../../shared/services/cloudbeaver-session.service";
import {AsyncPipe} from '@angular/common';
import {SubsystemIframeComponent} from '../../shared/components/subsystem-iframe/subsystem-iframe.component';
import {selectAllDataDomainNames, selectSelectedDomainKey} from "../../store/homescreen/homescreen.selector";
import {HomescreenService} from "../../store/homescreen/homescreen.service";
import {DATA_MART_STATE_KEY} from "../home/homescreen/widgets/homescreen-links";

@Component({
  templateUrl: 'embedded-dm-viewer.component.html',
  styleUrls: ['./embedded-dm-viewer.component.scss'],
  imports: [SubsystemIframeComponent, AsyncPipe]
})
export class EmbeddedDmViewerComponent {
  private readonly store = inject<Store<AppState>>(Store);
  private readonly cloudbeaverSessionService = inject(CloudbeaverSessionService);
  private readonly homescreenService = inject(HomescreenService);
  /** The data domain of the data mart row the user clicked, passed as navigation state (see {@link DATA_MART_STATE_KEY}). */
  private readonly clickedDomainKey: string | null = inject(Router).currentNavigation()?.extras.state?.[DATA_MART_STATE_KEY] ?? null;

  baseUrl = window.location.origin + '/cloudbeaver/';
  iframeUrl = this.baseUrl;
  selectedLanguage$: Observable<any>;
  /** CloudBeaver shows the connections of the new roles only after a reload. */
  readonly rolesChanged$ = this.cloudbeaverSessionService.rolesChanged$();

  constructor() {
    this.selectedLanguage$ = this.store.select(selectSelectedLanguage).pipe(tap(selectedLang => {
      if (selectedLang) {
        this.iframeUrl = `${this.baseUrl}?lang=${selectedLang.code}`;
      } else {
        this.iframeUrl = this.baseUrl;
      }
    }));
    this.store.dispatch(createBreadcrumbs({
      breadcrumbs: [
        {
          label: naviElements.embeddedDmViewer.label,
        }
      ]
    }));
    this.cloudbeaverSessionService.createInterval();
    this.recordRecent();
  }

  /**
   * The viewer shows the data marts of all the user's data domains; it counts as "recently used" for the data
   * domain of the clicked data mart row, else for the one picked at the top of the page. Nothing is recorded when
   * the menu link was used while all data domains are shown.
   */
  private recordRecent() {
    combineLatest([this.store.select(selectSelectedDomainKey), this.store.select(selectAllDataDomainNames)]).pipe(
      take(1),
      filter(([selectedKey]) => !!(this.clickedDomainKey ?? selectedKey))
    ).subscribe(([selectedKey, domainNames]) => {
      const contextKey = (this.clickedDomainKey ?? selectedKey) as string;
      this.homescreenService.recordRecent({type: 'DATA_MART', contextKey, refId: contextKey, title: domainNames.get(contextKey) ?? contextKey});
    });
  }

  @HostListener("window:scroll")
  onWindowScroll() {
    setTimeout(function () {
      window.scrollBy(0, -60);
    }, 10);
    setTimeout(function () {
      document.querySelectorAll<HTMLElement>('.p-scrolltop-icon').forEach(element => {
        element.click();
      });
    }, 200);
  }

}
