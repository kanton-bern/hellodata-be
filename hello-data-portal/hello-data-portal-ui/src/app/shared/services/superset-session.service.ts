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

import {DOCUMENT, inject, Injectable} from "@angular/core";
import {catchError, defaultIfEmpty, defer, Observable, of, shareReplay, switchMap, take, timeout} from "rxjs";
import {AuthService} from "./auth.service";
import {OpenedSubsystemsService} from "./opened-subsystems.service";
import {environment} from "../../../environments/environment";

/** After the last load of the hidden login frame: Superset's login is a chain of redirects, so one load ends it. */
const SETTLE_MS = 300;
/** Give up waiting and let the charts try anyway (they show Superset's login page if there is no session). */
const MAX_WAIT_MS = 10_000;
/** Log in again after this, in case the Superset session ended in the meantime. */
const SESSION_REUSE_MS = 30 * 60_000;
/** A login this new is already the renewed one: the other charts of the instance lost the session at the same time. */
const RENEW_GRACE_MS = 15_000;
/** Log in without the portal token when it does not come (the portal session just ended): Keycloak may still know the user. */
const TOKEN_WAIT_MS = 3_000;

/**
 * One Superset session per instance for the live charts on the homescreen. The first chart of an instance starts a
 * hidden Keycloak login (single sign-on, no logout first) and every other chart of that instance waits for the same
 * login, so parallel charts never replace each other's session (that breaks Superset's CSRF token).
 */
@Injectable({
  providedIn: 'root'
})
export class SupersetSessionService {
  private readonly authService = inject(AuthService);
  private readonly openedSubsystems = inject(OpenedSubsystemsService);
  private readonly document = inject(DOCUMENT);
  private readonly sessions = new Map<string, { since: number, ready$: Observable<void> }>();

  /** Emits once and completes when the instance has a session, or after a timeout. */
  ready(instanceUrl: string): Observable<void> {
    const base = this.baseOf(instanceUrl);
    const known = this.sessions.get(base);
    if (known && Date.now() - known.since < SESSION_REUSE_MS) {
      return known.ready$;
    }
    return this.start(base);
  }

  /**
   * Logs in again because a chart lost its session (it was sent to Superset's login page). Charts of the same instance
   * that lose it at the same time share one new login.
   */
  renew(instanceUrl: string): Observable<void> {
    const base = this.baseOf(instanceUrl);
    const known = this.sessions.get(base);
    if (known && Date.now() - known.since < RENEW_GRACE_MS) {
      return known.ready$;
    }
    return this.start(base);
  }

  /** The portal logged out of Superset (its own session ended): the next chart has to log in again. */
  forget(): void {
    this.sessions.clear();
  }

  private baseOf(instanceUrl: string): string {
    return instanceUrl.endsWith('/') ? instanceUrl : instanceUrl + '/';
  }

  private start(base: string): Observable<void> {
    // shared and kept running when the chart that asked first is destroyed, so the next one does not log in again
    const ready$ = defer(() => this.login(base)).pipe(shareReplay({bufferSize: 1, refCount: false}));
    this.sessions.set(base, {since: Date.now(), ready$});
    return ready$;
  }

  private login(base: string): Observable<void> {
    return this.authService.accessToken.pipe(
      take(1),
      timeout(TOKEN_WAIT_MS),
      defaultIfEmpty(''),
      catchError(() => of('')),
      switchMap(token => {
        // the same cookie the other Superset embeds set before they load; without a token Superset falls back to the
        // Keycloak login, which still works while the Keycloak session is there
        if (token) {
          this.document.cookie = 'auth.access_token=' + token + '; path=/; domain=.' + environment.baseDomain + '; secure;';
        }
        // a logout of the portal also logs out of every Superset that was opened
        this.openedSubsystems.rememberOpenedSubsystem(base + 'logout');
        return this.hiddenLogin(base + 'login/keycloak');
      })
    );
  }

  private hiddenLogin(url: string): Observable<void> {
    return new Observable<void>(subscriber => {
      const frame = this.document.createElement('iframe');
      frame.title = 'Superset login';
      frame.setAttribute('aria-hidden', 'true');
      frame.tabIndex = -1;
      frame.style.cssText = 'position:absolute;width:0;height:0;border:0;visibility:hidden';
      let settle: ReturnType<typeof setTimeout> | undefined;
      const finish = () => {
        clearTimeout(settle);
        clearTimeout(giveUp);
        frame.remove();
        subscriber.next();
        subscriber.complete();
      };
      const giveUp = setTimeout(finish, MAX_WAIT_MS);
      frame.addEventListener('load', () => {
        clearTimeout(settle);
        settle = setTimeout(finish, SETTLE_MS);
      });
      frame.src = url;
      this.document.body.appendChild(frame);
      return () => {
        clearTimeout(settle);
        clearTimeout(giveUp);
        frame.remove();
      };
    });
  }
}
