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
import {myDashboardsReducer} from './my-dashboards.reducer';
import {loadAvailableDataDomainsSuccess, setSelectedDataDomain} from './my-dashboards.action';
import {initialMyDashboardsState} from './my-dashboards.state';
import {DataDomain} from './my-dashboards.model';
import {ALL_DATA_DOMAINS} from '../app/app.constants';
import {bindSelectedDataDomainToUser, clearSelectedDataDomain, readSelectedDataDomain} from './selected-data-domain.storage';

describe('myDashboardsReducer data domain selection', () => {
  const domainA: DataDomain = {id: 'a', name: 'Domain A', key: 'A'};
  const domainB: DataDomain = {id: 'b', name: 'Domain B', key: 'B'};
  const domainC: DataDomain = {id: 'c', name: 'Domain C', key: 'C'};

  beforeEach(() => localStorage.clear());

  it('selects the only data domain of a user with one data domain', () => {
    const state = myDashboardsReducer(initialMyDashboardsState, loadAvailableDataDomainsSuccess({payload: [domainA]}));

    expect(state.selectedDataDomain).toEqual(domainA);
  });

  it('selects all data domains for a user with several data domains', () => {
    const state = myDashboardsReducer(initialMyDashboardsState, loadAvailableDataDomainsSuccess({payload: [domainA, domainB]}));

    expect(state.selectedDataDomain?.name).toBe(ALL_DATA_DOMAINS);
  });

  it('restores the stored selection of the same user', () => {
    bindSelectedDataDomainToUser('user-1');
    myDashboardsReducer(initialMyDashboardsState, setSelectedDataDomain({dataDomain: domainB}));

    bindSelectedDataDomainToUser('user-1');
    const state = myDashboardsReducer(initialMyDashboardsState, loadAvailableDataDomainsSuccess({payload: [domainA, domainB]}));

    expect(state.selectedDataDomain).toEqual(domainB);
  });

  it('does not reuse the selection of a previous user', () => {
    bindSelectedDataDomainToUser('user-1');
    myDashboardsReducer(initialMyDashboardsState, setSelectedDataDomain({dataDomain: domainB}));

    bindSelectedDataDomainToUser('user-2');
    const state = myDashboardsReducer(initialMyDashboardsState, loadAvailableDataDomainsSuccess({payload: [domainA, domainB]}));

    expect(state.selectedDataDomain?.name).toBe(ALL_DATA_DOMAINS);
  });

  it('ignores a stored data domain the user has no access to', () => {
    myDashboardsReducer(initialMyDashboardsState, setSelectedDataDomain({dataDomain: domainC}));

    const state = myDashboardsReducer(initialMyDashboardsState, loadAvailableDataDomainsSuccess({payload: [domainA, domainB]}));

    expect(state.selectedDataDomain?.name).toBe(ALL_DATA_DOMAINS);
  });

  it('forgets the selection on logout', () => {
    myDashboardsReducer(initialMyDashboardsState, setSelectedDataDomain({dataDomain: domainB}));

    clearSelectedDataDomain();

    expect(readSelectedDataDomain()).toBeNull();
  });
});
