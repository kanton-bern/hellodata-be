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

import {Component, inject, input} from '@angular/core';
import {ActivatedRoute} from "@angular/router";
import {Store} from "@ngrx/store";
import {AppState} from "../../../store/app/app.state";
import {selectAvailableDataDomainItems} from "../../../store/my-dashboards/my-dashboards.selector";
import {combineLatest, map, Observable} from "rxjs";
import {TableModule} from 'primeng/table';
import {PrimeTemplate} from 'primeng/api';
import {AsyncPipe, NgClass} from '@angular/common';
import {TranslocoPipe} from '@jsverse/transloco';
import {Tooltip} from 'primeng/tooltip';
import {navigate} from "../../../store/app/app.action";
import {ICON_REGISTRY} from '../../../shared/icons';
import {DATA_MART_STATE_KEY} from "../homescreen/widgets/homescreen-links";
import {selectCurrentContextRoles} from "../../../store/auth/auth.selector";
import {
  DATA_DOMAIN_ADMIN_ROLE,
  DATA_DOMAIN_BUSINESS_SPECIALIST_ROLE,
  DATA_DOMAIN_EDITOR_ROLE
} from "../../../store/users-management/users-management.model";
import {FavouriteStarComponent} from "../../../shared/components/favourite-star/favourite-star.component";

/** Data domain roles that may open the data marts of the data domain, as the CloudBeaver sidecar maps them. */
export const DATA_MART_ROLES = [DATA_DOMAIN_ADMIN_ROLE, DATA_DOMAIN_EDITOR_ROLE, DATA_DOMAIN_BUSINESS_SPECIALIST_ROLE];

/** Keys of the data domains whose data marts the user may open. */
export function dataMartContextKeys(contextRoles: any[]): Set<string> {
  return new Set((contextRoles ?? [])
    .filter(contextRole => contextRole?.context?.type === 'DATA_DOMAIN' && DATA_MART_ROLES.includes(contextRole?.role?.name))
    .map(contextRole => contextRole.context.contextKey));
}

@Component({
  selector: 'app-dm',
  templateUrl: './dm.component.html',
  styleUrls: ['./dm.component.scss'],
  imports: [TableModule, PrimeTemplate, AsyncPipe, TranslocoPipe, Tooltip, NgClass, FavouriteStarComponent]
})
export class DmComponent {
  protected readonly icons = ICON_REGISTRY;
  private readonly route = inject(ActivatedRoute);
  private readonly store = inject<Store<AppState>>(Store);

  title = input<string>('');
  dataMarts$: Observable<any>;

  constructor() {
    this.dataMarts$ =
      combineLatest([
        this.store.select(selectAvailableDataDomainItems),
        this.store.select(selectCurrentContextRoles),
      ]).pipe(
        map(([availableDataDomainItems, contextRoles]) => {
          const newDmEntries: any[] = [];
          const allowedContextKeys = dataMartContextKeys(contextRoles);
          const sortedAvailableDataDomains = availableDataDomainItems
            .filter(availableDataDomain => allowedContextKeys.has(availableDataDomain.data?.key))
            .sort((a, b) => {
            return a.label != null && b.label != null ? a.label.localeCompare(b.label) : 0;
          });
          for (const availableDataDomain of sortedAvailableDataDomains) {
            newDmEntries.push({
              key: availableDataDomain.data ? availableDataDomain.data.key : 'undefined',
              label: availableDataDomain.label,
              data: availableDataDomain.data
            })
          }
          return newDmEntries;
        }));
  }

  createLink() {
    return "/embedded-dm-viewer";
  }

  onRowNavigate(contextKey?: string) {
    const url = this.createLink();
    this.store.dispatch(navigate({url, extras: contextKey ? {state: {[DATA_MART_STATE_KEY]: contextKey}} : undefined}));
  }
}
