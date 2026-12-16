import {Store} from "@ngrx/store";
import {AppState} from "../../store/app/app.state";
import {debounceTime, distinctUntilChanged, filter, interval, map, Observable, skip} from "rxjs";
import { Injectable, inject } from "@angular/core";
import {prolongCBSession} from "../../store/auth/auth.action";
import {selectCurrentContextRoles} from "../../store/auth/auth.selector";

/**
 * How long CloudBeaver is reloaded after the portal saw new roles of the user, so that the CloudBeaver sidecar has
 * saved them too (it gets them at the same time, through NATS).
 */
export const ROLE_CHANGE_RELOAD_DELAY_MS = 5000;

/** The context roles of the user as one string, the same for the same roles in any order. */
export function contextRolesFingerprint(contextRoles: any[]): string {
  return contextRoles
    .map(contextRole => `${contextRole?.context?.type}:${contextRole?.context?.contextKey}:${contextRole?.role?.name}`)
    .sort()
    .join('|');
}

@Injectable({
  providedIn: 'root'
})
export class CloudbeaverSessionService {
  private store = inject<Store<AppState>>(Store);


  renewSessionInterval$ = interval(60000 * 5);
  private readonly CLOUD_BEAVER_SESSION_COOKIE_NAME = 'cloudbeaver-session-renewal-timer';

  // call to maintain the session
  public createInterval(): void {
    this.createTimerCookie();
    this.renewSessionInterval$
      .subscribe(() => {
        // Skip while the tab is hidden: the token may be stale (silent-renew throttled
        // in the background) so the call would 401; it resumes once the tab is visible.
        if (typeof document !== 'undefined' && document.hidden) {
          return;
        }
        if (this.cookieExists()) {
          this.store.dispatch(prolongCBSession());
        } else {
          console.debug('No cookie found: ' + this.CLOUD_BEAVER_SESSION_COOKIE_NAME);
        }
      });
  }

  /**
   * Emits when the context roles of the user change while CloudBeaver is open. CloudBeaver takes the teams (the
   * connections) of a user only when its session logs in, and the gateway starts a new session when CloudBeaver is
   * loaded with other teams than before (HELLODATA-4254), so reloading the iframe shows the connections of the new
   * roles. The profile check reloads the roles every 30 seconds; the first roles and empty ones (logout, disabled
   * user) do not count as a change.
   */
  public rolesChanged$(): Observable<string> {
    return this.store.select(selectCurrentContextRoles).pipe(
      filter(contextRoles => contextRoles?.length > 0),
      map(contextRoles => contextRolesFingerprint(contextRoles)),
      distinctUntilChanged(),
      skip(1),
      debounceTime(ROLE_CHANGE_RELOAD_DELAY_MS)
    );
  }

  public destroyTimerCookie(): void {
    document.cookie = `${this.CLOUD_BEAVER_SESSION_COOKIE_NAME}=;expires=Thu, 01 Jan 1970 00:00:00 UTC;path=/`;
  }

  private createTimerCookie(): void {
    if (!this.cookieExists()) {
      document.cookie = `${this.CLOUD_BEAVER_SESSION_COOKIE_NAME}=active;path=/`;
    }
  }

  private cookieExists(): boolean {
    const cookies = document.cookie.split(';');
    for (const cookie of cookies) {
      if (cookie.trim().startsWith(`${this.CLOUD_BEAVER_SESSION_COOKIE_NAME}=`)) {
        return true;
      }
    }
    return false;
  }
}
