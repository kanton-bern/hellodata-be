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

import {afterEach, beforeEach, describe, expect, it} from '@jest/globals';
import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {HomescreenService} from './homescreen.service';
import {environment} from '../../../environments/environment';

describe('HomescreenService.recordRecent', () => {
  let service: HomescreenService;
  let http: HttpTestingController;
  const enabled = environment.homescreenEnabled;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(HomescreenService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    environment.homescreenEnabled = enabled;
    http.verify();
  });

  it('posts the visit and ignores a failure', () => {
    environment.homescreenEnabled = true;

    service.recordRecent({type: 'LINEAGE', contextKey: 'dd01', refId: 'project-a', title: 'project-a'});

    const request = http.expectOne(`${environment.portalApi}/homescreen/recent`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({type: 'LINEAGE', contextKey: 'dd01', refId: 'project-a', title: 'project-a'});
    expect(() => request.flush('boom', {status: 500, statusText: 'Server Error'})).not.toThrow();
  });

  it('sends nothing when the homescreen is turned off', () => {
    environment.homescreenEnabled = false;

    service.recordRecent({type: 'DATA_MART', contextKey: 'dd01', refId: 'dd01', title: 'Domain One'});

    http.expectNone(`${environment.portalApi}/homescreen/recent`);
  });
});
