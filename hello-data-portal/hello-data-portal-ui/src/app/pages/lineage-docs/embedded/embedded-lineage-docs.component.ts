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

import {Component, ElementRef, HostListener, inject, viewChild} from '@angular/core';
import {Observable, tap} from "rxjs";
import {Store} from "@ngrx/store";
import {AppState} from "../../../store/app/app.state";
import {LineageDocsService} from "../../../store/lineage-docs/lineage-docs.service";
import {naviElements} from "../../../app-navi-elements";
import {loadAvailableContexts} from "../../../store/users-management/users-management.action";
import {Context} from "../../../store/users-management/context-role.model";
import {selectLineageInfo} from "../../../store/lineage-docs/lineage-docs.selector";
import {navigate} from "../../../store/app/app.action";
import {createBreadcrumbs} from "../../../store/breadcrumb/breadcrumb.action";
import {TranslateService} from "../../../shared/services/translate.service";
import {AsyncPipe} from '@angular/common';
import {SubsystemIframeComponent} from '../../../shared/components/subsystem-iframe/subsystem-iframe.component';
import {HomescreenService} from "../../../store/homescreen/homescreen.service";

@Component({
  templateUrl: 'embedded-lineage-docs.component.html',
  styleUrls: ['./embedded-lineage-docs.component.scss'],
  imports: [SubsystemIframeComponent, AsyncPipe]
})
export class EmbeddedLineageDocsComponent {
  private readonly store = inject<Store<AppState>>(Store);
  private readonly docsService = inject(LineageDocsService);
  private readonly translateService = inject(TranslateService);
  private readonly homescreenService = inject(HomescreenService);
  /** The project last recorded as recently used, so a re-emitted selector does not record it again. */
  private recordedProject: string | null = null;

  url!: string;
  projectId!: string;

  lineageInfo$: Observable<any>;

  readonly container = viewChild.required<ElementRef>('container');
  readonly docIframe = viewChild.required<ElementRef>('doc');

  constructor() {
    this.store.dispatch(loadAvailableContexts());
    this.lineageInfo$ = this.store.select(selectLineageInfo).pipe(tap((lineageInfo) => {
      if (lineageInfo) {
        this.docsService.getProjectPathUrl(lineageInfo.path as string).subscribe(url => {
          this.url = url;
          console.debug("Embed ProjectDocs. Open url", this.url);
        });
        this.projectId = lineageInfo.projectId as string;
        this.createBreadCrumbs(lineageInfo.dataDomain);
        this.recordRecent(lineageInfo.contextKey as string, this.projectId);
      }
    }))
  }

  cancel() {
    this.store.dispatch(navigate({url: '/lineage-docs/list'}));
  }

  @HostListener("window:scroll")
  onWindowScroll() {
    setTimeout(function () {
      window.scrollBy(0, -60);
    }, 10);
    setTimeout(function () {
      document.querySelectorAll<HTMLElement>('.layout-topbar-button').forEach(element => {
        element.style.visibility = "visible";
      });
    }, 1000);

  }

  private recordRecent(contextKey: string, projectName: string) {
    const key = `${contextKey}/${projectName}`;
    if (contextKey && projectName && this.recordedProject !== key) {
      this.recordedProject = key;
      this.homescreenService.recordRecent({type: 'LINEAGE', contextKey, refId: projectName, title: projectName});
    }
  }

  private createBreadCrumbs(dataDomain: Context | undefined) {
    this.store.dispatch(createBreadcrumbs({
      breadcrumbs: [
        {
          label: naviElements.lineageDocsList.label,
          routerLink: naviElements.lineageDocs.path + '/' + naviElements.lineageDocsList.path
        },
        {
          label: dataDomain?.name,
          routerLink: naviElements.lineageDocs.path + '/' + naviElements.lineageDocsList.path,
          queryParams: {
            filteredBy: dataDomain?.contextKey
          }
        },
        {
          label: `${this.translateService.translate('@Doc')}`,
        }
      ]
    }));
  }
}
