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

import {beforeEach, describe, expect, it, jest} from '@jest/globals';
import {TestBed} from '@angular/core/testing';
import {HttpErrorResponse} from '@angular/common/http';
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {TranslocoTestingModule} from '@jsverse/transloco';
import {Observable, of, Subject, throwError} from 'rxjs';
import {chartFrameUrl, PinnedChartWidgetComponent, problemOf} from './pinned-chart-widget.component';
import {HomescreenService} from '../../../../store/homescreen/homescreen.service';
import {ChartInfo, HomescreenWidget} from '../../../../store/homescreen/homescreen.model';
import {MenuService} from '../../../../store/menu/menu.service';
import {SupersetSessionService} from '../../../../shared/services/superset-session.service';
import {navigate, trackEvent} from '../../../../store/app/app.action';

const widget: HomescreenWidget = {id: 'chart-1', type: 'CHART', x: 0, y: 0, w: 6, h: 4, hidden: false, chart: {instanceName: 'BD01', dashboardId: 5, chartId: 10}};
const info: ChartInfo = {chartName: 'Revenue', instanceUrl: 'https://superset-bd01.example.ch/', dashboardId: 5, chartId: 10};

describe('problemOf', () => {
  it('tells a chart the user lost from one that failed to load', () => {
    const status = (code: number) => new HttpErrorResponse({status: code});

    expect(problemOf(status(403))).toBe('forbidden');
    expect(problemOf(status(404))).toBe('forbidden');
    expect(problemOf(status(502))).toBe('failed');
    expect(problemOf(new Error('boom'))).toBe('failed');
  });
});

describe('chartFrameUrl', () => {
  it('opens only the chart, in the portal language', () => {
    expect(chartFrameUrl(info, 'de-CH')).toBe('https://superset-bd01.example.ch/explore/?slice_id=10&standalone=1&_l_=de');
    expect(chartFrameUrl({...info, instanceUrl: 'https://superset-bd01.example.ch'}, 'fr')).toBe('https://superset-bd01.example.ch/explore/?slice_id=10&standalone=1&_l_=fr');
  });

  it('asks Superset to run the query again on a reload, with a new URL each time', () => {
    expect(chartFrameUrl(info, 'en', 2)).toBe('https://superset-bd01.example.ch/explore/?slice_id=10&standalone=1&_l_=en&force=1&_r_=2');
  });

  it('never puts anything but an http(s) page into the frame', () => {
    expect(chartFrameUrl({...info, instanceUrl: 'javascript:alert(1)//'}, 'en')).toBeNull();
    expect(chartFrameUrl({...info, instanceUrl: '//evil.example/'}, 'en')).toBeNull();
  });
});

const domainOne = {id: '1', name: 'Domain One', key: 'dd01'};
const domainTwo = {id: '2', name: 'Domain Two', key: 'dd02'};

function storeState(selectedDataDomain: typeof domainOne | null) {
  return {
    myDashboards: {
      myDashboards: [{id: 5, instanceName: 'bd01', dashboardTitle: 'Sales', contextKey: 'dd01'}],
      availableDataDomains: [{id: '', name: 'all', key: ''}, domainOne, domainTwo],
      selectedDataDomain
    }
  };
}

describe('PinnedChartWidgetComponent', () => {
  let chartInfo: jest.Mock<(widgetId: string) => Observable<ChartInfo>>;
  let ready: jest.Mock<(instanceUrl: string) => Observable<void>>;
  let renew: jest.Mock<(instanceUrl: string) => Observable<void>>;

  beforeEach(() => {
    chartInfo = jest.fn();
    ready = jest.fn<(instanceUrl: string) => Observable<void>>().mockReturnValue(of(undefined));
    renew = jest.fn<(instanceUrl: string) => Observable<void>>().mockReturnValue(of(undefined));
    TestBed.configureTestingModule({
      imports: [
        PinnedChartWidgetComponent,
        TranslocoTestingModule.forRoot({langs: {en: {}}, translocoConfig: {availableLangs: ['en'], defaultLang: 'en'}, preloadLangs: true})
      ],
      providers: [
        provideMockStore({initialState: storeState(null)}),
        {provide: HomescreenService, useValue: {chartInfo}},
        {provide: SupersetSessionService, useValue: {ready, renew}},
        {provide: MenuService, useValue: {createDashboardLink: () => '/my-dashboards/detail/bd01/5'}}
      ]
    });
  });

  function create(shown = widget) {
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', shown);
    fixture.detectChanges();
    return {fixture, element: fixture.nativeElement as HTMLElement};
  }

  const frame = (element: HTMLElement) => element.querySelector('[data-testid="pinned-chart-frame"]') as HTMLIFrameElement | null;

  /** A Superset page loads in the frame: it is on another domain, so its address cannot be read. */
  function supersetLoad(shown: HTMLIFrameElement) {
    Object.defineProperty(shown, 'contentWindow', {
      configurable: true,
      get: () => ({
        get location(): Location {
          throw new DOMException('Blocked a frame with another origin', 'SecurityError');
        }
      })
    });
    shown.dispatchEvent(new Event('load'));
  }

  it('loads the chart live from Superset after the session of its instance is there, with the chart name and dashboard', () => {
    chartInfo.mockReturnValue(of(info));

    const {element} = create();

    expect(chartInfo).toHaveBeenCalledWith('chart-1');
    expect(ready).toHaveBeenCalledWith('https://superset-bd01.example.ch/');
    expect(frame(element)?.getAttribute('src')).toBe('https://superset-bd01.example.ch/explore/?slice_id=10&standalone=1&_l_=en');
    expect(element.querySelector('[data-testid="pinned-chart-title"]')?.textContent).toContain('Revenue');
    expect(element.querySelector('[data-testid="pinned-chart-dashboard"]')?.textContent).toContain('Sales');
    expect(element.querySelector('[data-testid="pinned-chart-domain"]')?.textContent).toContain('Domain One');
  });

  it('waits for the Superset session before it loads the frame', () => {
    chartInfo.mockReturnValue(of(info));
    const session = new Subject<void>();
    ready.mockReturnValue(session);

    const {fixture, element} = create();

    expect(frame(element)).toBeNull();
    expect(element.querySelector('[data-testid="pinned-chart-loading"]')).not.toBeNull();

    session.next();
    session.complete();
    fixture.detectChanges();

    expect(frame(element)).not.toBeNull();
  });

  it('shows the loading hint until Superset has loaded the chart', () => {
    chartInfo.mockReturnValue(of(info));
    const {fixture, element} = create();

    expect(element.querySelector('[data-testid="pinned-chart-loading"]')).not.toBeNull();
    supersetLoad(frame(element)!);
    fixture.detectChanges();

    expect(element.querySelector('[data-testid="pinned-chart-loading"]')).toBeNull();
    expect(frame(element)?.classList).toContain('loaded');
  });

  it('is not loaded while another data domain is picked, and is loaded once its domain is picked', () => {
    chartInfo.mockReturnValue(of(info));
    const store = TestBed.inject(MockStore);
    store.setState(storeState(domainTwo));
    const {fixture, element} = create();

    expect(chartInfo).not.toHaveBeenCalled();
    expect(element.querySelector('[data-testid="pinned-chart-other-domain"]')).not.toBeNull();

    store.setState(storeState(domainOne));
    fixture.detectChanges();

    expect(chartInfo).toHaveBeenCalledTimes(1);
    expect(frame(element)).not.toBeNull();
  });

  it('says a chart the user may no longer open is gone, without a retry and without asking Superset', () => {
    chartInfo.mockReturnValue(throwError(() => new HttpErrorResponse({status: 403})));

    const {element} = create();

    expect(element.querySelector('[data-testid="pinned-chart-problem-forbidden"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="pinned-chart-retry"]')).toBeNull();
    expect(ready).not.toHaveBeenCalled();
    expect(frame(element)).toBeNull();
  });

  it('offers a retry when the chart could not be loaded, and shows it once that works', () => {
    chartInfo.mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 502}))).mockReturnValueOnce(of(info));
    const {fixture, element} = create();

    (element.querySelector('[data-testid="pinned-chart-retry"] button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(chartInfo).toHaveBeenCalledTimes(2);
    expect(frame(element)).not.toBeNull();
  });

  it('refuses an instance URL that is not http(s)', () => {
    chartInfo.mockReturnValue(of({...info, instanceUrl: 'javascript:alert(1)//'}));

    const {element} = create();

    expect(element.querySelector('[data-testid="pinned-chart-problem-failed"]')).not.toBeNull();
    expect(ready).not.toHaveBeenCalled();
    expect(frame(element)).toBeNull();
  });

  it('reloads the chart with fresh data once it has loaded, logging in to Superset again first but not asking the portal', () => {
    chartInfo.mockReturnValue(of(info));
    const {fixture, element} = create();
    const reloadButton = () => element.querySelector('[data-testid="pinned-chart-reload"] button') as HTMLButtonElement;

    expect(reloadButton().disabled).toBe(true);
    supersetLoad(frame(element)!);
    fixture.detectChanges();
    reloadButton().click();
    fixture.detectChanges();

    expect(frame(element)?.getAttribute('src')).toMatch(/&_l_=en&force=1&_r_=1$/);
    // loading again: the button waits, so clicks cannot pile up queries
    expect(element.querySelector('[data-testid="pinned-chart-loading"]')).not.toBeNull();
    expect(reloadButton().disabled).toBe(true);
    expect(chartInfo).toHaveBeenCalledTimes(1);
    expect(ready).toHaveBeenCalledTimes(1);
    expect(renew).toHaveBeenCalledWith('https://superset-bd01.example.ch/');

    supersetLoad(frame(element)!);
    fixture.detectChanges();
    reloadButton().click();
    fixture.detectChanges();

    expect(frame(element)?.getAttribute('src')).toMatch(/&_l_=en&force=1&_r_=2$/);
  });

  it('does not count the empty page a new frame starts with as a load of the chart', () => {
    chartInfo.mockReturnValue(of(info));
    const {fixture, element} = create();

    const blank = frame(element)!;
    Object.defineProperty(blank, 'contentWindow', {configurable: true, get: () => ({location: {href: 'about:blank'}})});
    blank.dispatchEvent(new Event('load'));
    fixture.detectChanges();
    expect(frame(element)?.classList.contains('loaded')).toBe(false);

    supersetLoad(frame(element)!);
    fixture.detectChanges();

    expect(frame(element)?.classList.contains('loaded')).toBe(true);
    expect(renew).not.toHaveBeenCalled();
  });

  it('logs in again and shows the chart again when Superset sends the frame to its login page', () => {
    chartInfo.mockReturnValue(of(info));
    const session = new Subject<void>();
    renew.mockReturnValue(session);
    const {fixture, element} = create();
    supersetLoad(frame(element)!);
    fixture.detectChanges();

    // the chart page is a single page app: a second load is Superset's login page
    supersetLoad(frame(element)!);
    fixture.detectChanges();

    expect(renew).toHaveBeenCalledWith('https://superset-bd01.example.ch/');
    expect(frame(element)).toBeNull();
    expect(element.querySelector('[data-testid="pinned-chart-loading"]')).not.toBeNull();

    session.next();
    session.complete();
    fixture.detectChanges();

    expect(frame(element)?.getAttribute('src')).toBe('https://superset-bd01.example.ch/explore/?slice_id=10&standalone=1&_l_=en');
    expect(frame(element)?.classList.contains('loaded')).toBe(false);
    expect(element.querySelector('[data-testid="pinned-chart-problem-failed"]')).toBeNull();
  });

  it('shows a problem to retry instead of the login page when logging in again does not help', () => {
    chartInfo.mockReturnValue(of(info));
    const {fixture, element} = create();
    const loadFrame = () => {
      supersetLoad(frame(element)!);
      fixture.detectChanges();
    };
    loadFrame();
    loadFrame();
    loadFrame();

    expect(renew).toHaveBeenCalledTimes(1);
    loadFrame();

    expect(element.querySelector('[data-testid="pinned-chart-problem-failed"]')).not.toBeNull();
    expect(frame(element)).toBeNull();

    (element.querySelector('[data-testid="pinned-chart-retry"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    // Retry logs in again, and the chart can log in again by itself after that
    expect(renew).toHaveBeenCalledTimes(2);
    loadFrame();
    loadFrame();

    expect(renew).toHaveBeenCalledTimes(3);
  });

  it('logs in again by itself when the session ends again later', () => {
    chartInfo.mockReturnValue(of(info));
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const {fixture, element} = create();
    const loadFrame = () => {
      supersetLoad(frame(element)!);
      fixture.detectChanges();
    };
    loadFrame();
    loadFrame();
    loadFrame();

    now.mockReturnValue(1_000_000 + 2 * 60_000);
    loadFrame();

    expect(renew).toHaveBeenCalledTimes(2);
    expect(element.querySelector('[data-testid="pinned-chart-problem-failed"]')).toBeNull();
    now.mockRestore();
  });

  it('tells Matomo about a reload and about opening the dashboard, without the chart or dashboard name', () => {
    chartInfo.mockReturnValue(of(info));
    const dispatch = jest.spyOn(TestBed.inject(MockStore), 'dispatch');
    const {fixture, element} = create();
    supersetLoad(frame(element)!);
    fixture.detectChanges();

    (element.querySelector('[data-testid="pinned-chart-reload"] button') as HTMLButtonElement).click();
    (element.querySelector('[data-testid="pinned-chart-dashboard"]') as HTMLAnchorElement).click();

    expect(dispatch).toHaveBeenCalledWith(trackEvent({eventCategory: 'Homescreen', eventAction: '[Reload chart]'}));
    expect(dispatch).toHaveBeenCalledWith(trackEvent({eventCategory: 'Homescreen', eventAction: '[Open dashboard from chart]'}));
    expect(dispatch).toHaveBeenCalledWith(navigate({url: '/my-dashboards/detail/bd01/5'}));
  });

  it('has no reload button for a chart that cannot be shown', () => {
    chartInfo.mockReturnValue(throwError(() => new HttpErrorResponse({status: 403})));

    const {element} = create();

    expect(element.querySelector('[data-testid="pinned-chart-reload"]')).toBeNull();
  });

  it('does not load the chart again when the tile is moved or resized', () => {
    chartInfo.mockReturnValue(of(info));
    const {fixture, element} = create();
    const first = frame(element);

    fixture.componentRef.setInput('widget', {...widget, x: 6, y: 4, w: 12});
    fixture.detectChanges();

    expect(chartInfo).toHaveBeenCalledTimes(1);
    expect(frame(element)).toBe(first);
  });
});
