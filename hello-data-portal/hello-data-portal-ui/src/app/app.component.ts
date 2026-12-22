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

import {Component, HostBinding, inject, OnDestroy, OnInit} from '@angular/core';
import {AppInfoService, ScreenService, SessionRenewalService} from './shared/services';
import {Store} from "@ngrx/store";
import {AppState} from "./store/app/app.state";
import {selectCurrentBusinessDomain, selectFirstLogin, selectIsProvisioning, selectLoginUnavailable} from "./store/auth/auth.selector";
import {filter, Observable, Subject, take, takeUntil, tap, timer} from "rxjs";
import {Title} from "@angular/platform-browser";
import {checkAuth, checkProfile} from "./store/auth/auth.action";
import {selectQueryParam} from "./store/router/router.selectors";
import {navigate} from "./store/app/app.action";
import {AsyncPipe} from '@angular/common';
import {RouterOutlet} from '@angular/router';
import {MobileComponent, SideNavOuterToolbarComponent} from "./layouts";
import {TranslocoModule} from "@jsverse/transloco";
import {LoginUnavailableComponent} from "./shared/components/login-unavailable/login-unavailable.component";
import {LoginUnavailableInfo} from "./store/auth/auth.state";

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  imports: [RouterOutlet, AsyncPipe, SideNavOuterToolbarComponent, MobileComponent, TranslocoModule, LoginUnavailableComponent]
})
export class AppComponent implements OnInit, OnDestroy {
  private readonly store = inject<Store<AppState>>(Store);
  private readonly screen = inject(ScreenService);
  appInfo = inject(AppInfoService);
  private readonly title = inject(Title);
  private readonly sessionRenewal = inject(SessionRenewalService);
  private readonly destroy$ = new Subject<void>();

  private static readonly REDIRECT_TO_PARAM = 'redirectTo';
  private static readonly FIRST_LOGIN_DELAY_MS = 5000;
  private static readonly FADE_OUT_DURATION_MS = 600;
  // Safety cap so a genuinely permission-less account is never trapped under the
  // onboarding overlay forever; after this the app reveals whatever state it has.
  private static readonly PROVISIONING_OVERLAY_MAX_MS = 90000;

  businessDomain$: Observable<string>;
  redirectTo$: Observable<any>;
  isMobile$: Observable<boolean>;
  loginUnavailable$: Observable<LoginUnavailableInfo | null>;
  showFirstLoginOverlay = false;
  overlayFadingOut = false;
  showProvisioningOverlay = false;
  private provisioningCapped = false;
  private provisioningCapTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    const appInfo = this.appInfo;

    this.businessDomain$ = this.store.select(selectCurrentBusinessDomain).pipe(tap(businessDomainName => {
      this.title.setTitle(`${appInfo.title} -- ${businessDomainName}`);
    }));

    this.redirectTo$ = this.store.select(selectQueryParam(AppComponent.REDIRECT_TO_PARAM)).pipe(tap(param => {
      console.debug('enabled redirect param?', param);
      if (param) {
        sessionStorage.setItem(AppComponent.REDIRECT_TO_PARAM, param as string);
        console.debug('saved redirect param to the session storage', param);
      }
    }));
    this.isMobile$ = this.screen.isMobile.pipe(tap(v => console.log('is mobile', v)));
    this.loginUnavailable$ = this.store.select(selectLoginUnavailable);
  }

  @HostBinding('class') get getClass() {
    return Object.keys(this.screen.sizes).filter(cl => this.screen.sizes[cl]).join(' ');
  }

  ngOnInit(): void {
    // Restore auth session on page refresh. Skip on /callback to avoid race condition
    // with CallbackComponent which handles the OIDC code exchange itself.
    // Use window.location instead of router.url because Angular Router may not have
    // resolved the URL yet at bootstrap time.
    if (!window.location.pathname.includes('/callback')) {
      this.store.dispatch(checkAuth());
    }

    // Refresh the token when the tab regains focus, so a session that idled in the
    // background (silent-renew timer throttled while hidden) recovers silently
    // instead of 401-ing and bouncing the user out of a subsystem iframe.
    this.sessionRenewal.start();

    // Handle redirectTo param stored in sessionStorage (for opening new tab links)
    setTimeout(() => {
      const clearRedirectInterval = setInterval(() => {
        const redirectToParam = sessionStorage.getItem(AppComponent.REDIRECT_TO_PARAM);
        if (redirectToParam) {
          console.debug('found redirect param in the session storage, redirecting', redirectToParam);
          sessionStorage.removeItem(AppComponent.REDIRECT_TO_PARAM);
          this.store.dispatch(navigate({url: redirectToParam}));
        }
      }, 200);
      setTimeout(() => clearInterval(clearRedirectInterval), 5000);
    }, 500);
    this.checkProfile();
    this.watchFirstLogin();
    this.watchProvisioning();
  }

  ngOnDestroy(): void {
    if (this.provisioningCapTimer) {
      clearTimeout(this.provisioningCapTimer);
    }
    this.destroy$.next();
    this.destroy$.complete();
  }

  // Keep an onboarding overlay up while a new user's account is still being provisioned
  // (authenticated but no permissions yet) so they see "preparing your workspace" instead
  // of a blank shell. It clears the moment permissions arrive (the profile poller keeps
  // re-checking), or after a safety cap if they never do.
  private watchProvisioning(): void {
    this.store.select(selectIsProvisioning).pipe(
      takeUntil(this.destroy$)
    ).subscribe(isProvisioning => {
      if (isProvisioning && !this.provisioningCapped) {
        if (!this.showProvisioningOverlay) {
          this.showProvisioningOverlay = true;
          this.provisioningCapTimer = setTimeout(() => {
            console.warn('[App] Provisioning still incomplete after cap, revealing app');
            this.provisioningCapped = true;
            this.showProvisioningOverlay = false;
          }, AppComponent.PROVISIONING_OVERLAY_MAX_MS);
        }
      } else {
        this.showProvisioningOverlay = false;
        if (this.provisioningCapTimer) {
          clearTimeout(this.provisioningCapTimer);
          this.provisioningCapTimer = undefined;
        }
      }
    });
  }

  private watchFirstLogin(): void {
    this.store.select(selectFirstLogin).pipe(
      filter(firstLogin => firstLogin),
      take(1),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      console.debug('[App] First login detected, showing overlay for', AppComponent.FIRST_LOGIN_DELAY_MS, 'ms');
      this.showFirstLoginOverlay = true;
      this.overlayFadingOut = false;
      // After display duration, trigger fade-out animation
      timer(AppComponent.FIRST_LOGIN_DELAY_MS).pipe(
        takeUntil(this.destroy$)
      ).subscribe(() => {
        this.overlayFadingOut = true;
        // Remove from DOM after fade-out animation completes
        timer(AppComponent.FADE_OUT_DURATION_MS).pipe(
          takeUntil(this.destroy$)
        ).subscribe(() => {
          this.showFirstLoginOverlay = false;
          this.overlayFadingOut = false;
        });
      });
    });
  }

  private checkProfile() {
    const NORMAL_INTERVAL_MS = 30000;
    const FAST_INTERVAL_MS = 5000;
    const FAST_PHASE_MS = 120000;

    // Skip polling while the tab is hidden: the token may be stale (silent-renew is
    // throttled in the background), so a poll would 401 and trigger a redirect. On
    // return, SessionRenewalService refreshes first and then checks the profile once
    // (below), so a role change made while the tab was hidden shows right away.
    const dispatchCheckProfile = () => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }
      console.debug("Check profile");
      this.store.dispatch(checkProfile());
    };

    // Start the normal 30s polling immediately
    let profileTimer = setInterval(dispatchCheckProfile, NORMAL_INTERVAL_MS);

    this.sessionRenewal.ready$.pipe(takeUntil(this.destroy$)).subscribe(dispatchCheckProfile);

    // If first login, temporarily switch to fast 5s polling, then revert to 30s
    this.store.select(selectFirstLogin).pipe(
      filter(firstLogin => firstLogin),
      take(1),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      console.debug('[App] First login detected, switching to fast profile polling');
      clearInterval(profileTimer);

      const fastTimer = setInterval(dispatchCheckProfile, FAST_INTERVAL_MS);

      setTimeout(() => {
        clearInterval(fastTimer);
        profileTimer = setInterval(dispatchCheckProfile, NORMAL_INTERVAL_MS);
      }, FAST_PHASE_MS);
    });
  }
}
