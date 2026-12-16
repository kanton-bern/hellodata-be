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
import {NEVER, of} from 'rxjs';
import {SupersetSessionService} from './superset-session.service';
import {AuthService} from './auth.service';
import {OpenedSubsystemsService} from './opened-subsystems.service';

describe('SupersetSessionService', () => {
  let service: SupersetSessionService;
  let rememberOpenedSubsystem: jest.Mock<(url: string) => void>;

  const loginFrames = () => Array.from(document.querySelectorAll('iframe[title="Superset login"]')) as HTMLIFrameElement[];

  beforeEach(() => {
    jest.useFakeTimers();
    rememberOpenedSubsystem = jest.fn();
    TestBed.configureTestingModule({
      providers: [
        {provide: AuthService, useValue: {accessToken: of('token-1')}},
        {provide: OpenedSubsystemsService, useValue: {rememberOpenedSubsystem}}
      ]
    });
    service = TestBed.inject(SupersetSessionService);
  });

  afterEach(() => {
    loginFrames().forEach(frame => frame.remove());
    jest.useRealTimers();
  });

  it('logs in once per instance, hidden, and every chart of it waits for that login', () => {
    const done: string[] = [];

    service.ready('https://superset-bd01.example.ch/').subscribe(() => done.push('first'));
    service.ready('https://superset-bd01.example.ch').subscribe(() => done.push('second'));

    expect(loginFrames()).toHaveLength(1);
    expect(loginFrames()[0].src).toBe('https://superset-bd01.example.ch/login/keycloak');
    expect(done).toEqual([]);

    loginFrames()[0].dispatchEvent(new Event('load'));
    jest.advanceTimersByTime(300);

    expect(done).toEqual(['first', 'second']);
    expect(loginFrames()).toHaveLength(0);
    expect(rememberOpenedSubsystem).toHaveBeenCalledWith('https://superset-bd01.example.ch/logout');
  });

  it('logs in to each instance separately', () => {
    service.ready('https://superset-bd01.example.ch/').subscribe();
    service.ready('https://superset-bd02.example.ch/').subscribe();

    expect(loginFrames().map(frame => frame.src)).toEqual([
      'https://superset-bd01.example.ch/login/keycloak',
      'https://superset-bd02.example.ch/login/keycloak'
    ]);
  });

  it('lets the charts try anyway when the login does not finish', () => {
    let done = false;
    service.ready('https://superset-bd01.example.ch/').subscribe(() => done = true);

    jest.advanceTimersByTime(10_000);

    expect(done).toBe(true);
    expect(loginFrames()).toHaveLength(0);
  });

  it('reuses a finished login, and logs in again after half an hour', () => {
    service.ready('https://superset-bd01.example.ch/').subscribe();
    loginFrames()[0].dispatchEvent(new Event('load'));
    jest.advanceTimersByTime(300);

    let again = false;
    service.ready('https://superset-bd01.example.ch/').subscribe(() => again = true);
    expect(again).toBe(true);
    expect(loginFrames()).toHaveLength(0);

    jest.advanceTimersByTime(30 * 60_000);
    service.ready('https://superset-bd01.example.ch/').subscribe();
    expect(loginFrames()).toHaveLength(1);
  });

  it('keeps logging in when the chart that asked first is gone', () => {
    const first = service.ready('https://superset-bd01.example.ch/').subscribe();
    first.unsubscribe();

    expect(loginFrames()).toHaveLength(1);
  });

  it('logs in again when a chart lost its session, once for all charts of the instance that lost it together', () => {
    service.ready('https://superset-bd01.example.ch/').subscribe();
    loginFrames()[0].dispatchEvent(new Event('load'));
    jest.advanceTimersByTime(20_000);

    service.renew('https://superset-bd01.example.ch/').subscribe();
    service.renew('https://superset-bd01.example.ch').subscribe();

    expect(loginFrames()).toHaveLength(1);
  });

  it('logs in again after the portal logged out of Superset', () => {
    service.ready('https://superset-bd01.example.ch/').subscribe();
    loginFrames()[0].dispatchEvent(new Event('load'));
    jest.advanceTimersByTime(300);

    service.forget();
    service.ready('https://superset-bd01.example.ch/').subscribe();

    expect(loginFrames()).toHaveLength(1);
  });

  it('still logs in when the portal token does not come, so Keycloak can log the user in', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        {provide: AuthService, useValue: {accessToken: NEVER}},
        {provide: OpenedSubsystemsService, useValue: {rememberOpenedSubsystem}}
      ]
    });
    const withoutToken = TestBed.inject(SupersetSessionService);

    withoutToken.ready('https://superset-bd01.example.ch/').subscribe();
    expect(loginFrames()).toHaveLength(0);

    jest.advanceTimersByTime(3_000);
    expect(loginFrames()).toHaveLength(1);
  });
});
