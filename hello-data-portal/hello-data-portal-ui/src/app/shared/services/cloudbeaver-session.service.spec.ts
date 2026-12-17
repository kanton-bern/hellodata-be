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

import {afterEach, beforeEach, describe, expect, it, jest} from '@jest/globals';
import {TestBed} from '@angular/core/testing';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {
  CloudbeaverSessionService,
  contextRolesFingerprint,
  ROLE_CHANGE_RELOAD_DELAY_MS
} from './cloudbeaver-session.service';
import {selectCurrentContextRoles} from '../../store/auth/auth.selector';

const role = (contextKey: string, name: string, type = 'DATA_DOMAIN') => ({context: {type, contextKey}, role: {name}});

describe('CloudbeaverSessionService', () => {
  let service: CloudbeaverSessionService;
  let store: MockStore;
  let changes: string[];

  const setRoles = (contextRoles: any[]) => {
    store.overrideSelector(selectCurrentContextRoles, contextRoles);
    store.refreshState();
  };

  beforeEach(() => {
    jest.useFakeTimers();
    TestBed.configureTestingModule({providers: [provideMockStore()]});
    store = TestBed.inject(MockStore);
    store.overrideSelector(selectCurrentContextRoles, []);
    service = TestBed.inject(CloudbeaverSessionService);
    changes = [];
  });

  afterEach(() => {
    store.resetSelectors();
    jest.useRealTimers();
  });

  const subscribe = () => service.rolesChanged$().subscribe(change => changes.push(change));

  it('emits a while after the roles of the user changed', () => {
    setRoles([role('demo', 'DATA_DOMAIN_VIEWER'), role('showcase', 'DATA_DOMAIN_VIEWER')]);
    const subscription = subscribe();

    setRoles([role('demo', 'DATA_DOMAIN_EDITOR'), role('showcase', 'DATA_DOMAIN_VIEWER')]);
    jest.advanceTimersByTime(ROLE_CHANGE_RELOAD_DELAY_MS - 1);
    expect(changes).toHaveLength(0);
    jest.advanceTimersByTime(1);
    expect(changes).toHaveLength(1);
    subscription.unsubscribe();
  });

  it('does not emit for the first roles, the same roles again or in another order', () => {
    const subscription = subscribe();

    // the roles are loaded after the page was opened
    setRoles([role('demo', 'DATA_DOMAIN_EDITOR'), role('showcase', 'DATA_DOMAIN_VIEWER')]);
    // the profile check loads the same roles again, in another order
    setRoles([role('showcase', 'DATA_DOMAIN_VIEWER'), role('demo', 'DATA_DOMAIN_EDITOR')]);
    jest.advanceTimersByTime(ROLE_CHANGE_RELOAD_DELAY_MS * 2);

    expect(changes).toHaveLength(0);
    subscription.unsubscribe();
  });

  it('ignores the empty roles of a logout', () => {
    setRoles([role('demo', 'DATA_DOMAIN_EDITOR')]);
    const subscription = subscribe();

    setRoles([]);
    setRoles([role('demo', 'DATA_DOMAIN_EDITOR')]);
    jest.advanceTimersByTime(ROLE_CHANGE_RELOAD_DELAY_MS * 2);

    expect(changes).toHaveLength(0);
    subscription.unsubscribe();
  });

  it('emits once for several changes in a row', () => {
    setRoles([role('demo', 'DATA_DOMAIN_VIEWER')]);
    const subscription = subscribe();

    setRoles([role('demo', 'DATA_DOMAIN_EDITOR')]);
    jest.advanceTimersByTime(1000);
    setRoles([role('demo', 'DATA_DOMAIN_ADMIN')]);
    jest.advanceTimersByTime(ROLE_CHANGE_RELOAD_DELAY_MS);

    expect(changes).toHaveLength(1);
    subscription.unsubscribe();
  });

  it('builds the same fingerprint for the same roles in any order', () => {
    const roles = [role('demo', 'DATA_DOMAIN_EDITOR'), role('dev', 'NONE', 'BUSINESS_DOMAIN')];
    expect(contextRolesFingerprint(roles)).toBe(contextRolesFingerprint([...roles].reverse()));
    expect(contextRolesFingerprint(roles)).not.toBe(contextRolesFingerprint([role('demo', 'DATA_DOMAIN_VIEWER'), roles[1]]));
  });
});
