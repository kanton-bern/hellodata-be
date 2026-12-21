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

import {beforeEach, describe, expect, it} from '@jest/globals';

import {TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {ActivatedRoute} from '@angular/router';
import {firstValueFrom} from 'rxjs';
import {dataMartContextKeys, DmComponent} from './dm.component';
import {selectAvailableDataDomainItems} from '../../../store/my-dashboards/my-dashboards.selector';
import {selectCurrentContextRoles} from '../../../store/auth/auth.selector';

const contextRole = (contextKey: string, role: string, type = 'DATA_DOMAIN') => ({context: {type, contextKey}, role: {name: role}});
const domain = (key: string, name: string) => ({label: name, data: {id: key, key, name}});

describe('DmComponent', () => {
  let store: MockStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideMockStore(), {provide: ActivatedRoute, useValue: {}}]
    });
    store = TestBed.inject(MockStore);
  });

  it('lists only the data domains whose data marts the user may open', async () => {
    store.overrideSelector(selectAvailableDataDomainItems, [domain('showcase', 'Showcase'), domain('demo', 'Demo'), domain('extra', 'Extra')]);
    store.overrideSelector(selectCurrentContextRoles, [
      contextRole('demo', 'DATA_DOMAIN_EDITOR'),
      contextRole('showcase', 'DATA_DOMAIN_VIEWER'),
      contextRole('extra', 'NONE'),
    ]);

    const component = TestBed.runInInjectionContext(() => new DmComponent());
    const entries = await firstValueFrom(component.dataMarts$);

    expect(entries.map((entry: any) => entry.key)).toEqual(['demo']);
  });

  it('takes the admin, editor and business specialist roles of data domains only', () => {
    const keys = dataMartContextKeys([
      contextRole('a', 'DATA_DOMAIN_ADMIN'),
      contextRole('b', 'DATA_DOMAIN_EDITOR'),
      contextRole('c', 'DATA_DOMAIN_BUSINESS_SPECIALIST'),
      contextRole('d', 'DATA_DOMAIN_VIEWER'),
      contextRole('e', 'NONE'),
      contextRole('bd', 'BUSINESS_DOMAIN_ADMIN', 'BUSINESS_DOMAIN'),
    ]);

    expect([...keys].sort()).toEqual(['a', 'b', 'c']);
    expect(dataMartContextKeys(undefined as any).size).toBe(0);
  });
});
