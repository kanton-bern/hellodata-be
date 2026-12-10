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
import {Observable, of, throwError} from 'rxjs';
import {PinnedChartWidgetComponent, problemOf} from './pinned-chart-widget.component';
import {HomescreenService} from '../../../../store/homescreen/homescreen.service';
import {ChartPreview, HomescreenWidget} from '../../../../store/homescreen/homescreen.model';
import {MenuService} from '../../../../store/menu/menu.service';

const widget: HomescreenWidget = {id: 'chart-1', type: 'CHART', x: 0, y: 0, w: 6, h: 4, hidden: false, chart: {instanceName: 'BD01', dashboardId: 5, chartId: 10}};
const preview: ChartPreview = {chartName: 'Revenue', image: 'AQID', renderedAt: '2026-12-03T10:00:00Z'};

describe('problemOf', () => {
  it('tells retryable problems from final ones', () => {
    const status = (code: number, detail?: string) => new HttpErrorResponse({status: code, error: detail ? {detail} : null});

    expect(problemOf(status(503, 'Chart previews are not available on this Superset instance.'))).toBe('unavailable');
    expect(problemOf(status(503, 'Too many charts are being rendered.'))).toBe('busy');
    expect(problemOf(status(504))).toBe('busy');
    expect(problemOf(status(403))).toBe('forbidden');
    expect(problemOf(status(404))).toBe('forbidden');
    expect(problemOf(status(502))).toBe('failed');
    expect(problemOf(new Error('boom'))).toBe('failed');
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
  let chartPreview: jest.Mock<(widgetId: string, refresh?: boolean, size?: string) => Observable<ChartPreview>>;

  beforeEach(() => {
    chartPreview = jest.fn();
    TestBed.configureTestingModule({
      imports: [
        PinnedChartWidgetComponent,
        TranslocoTestingModule.forRoot({langs: {en: {}}, translocoConfig: {availableLangs: ['en'], defaultLang: 'en'}, preloadLangs: true})
      ],
      providers: [
        provideMockStore({initialState: storeState(null)}),
        {provide: HomescreenService, useValue: {chartPreview}},
        {provide: MenuService, useValue: {createDashboardLink: () => '/my-dashboards/detail/bd01/5'}}
      ]
    });
  });

  function render(shown = widget) {
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', shown);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the image with the chart name and the source dashboard', () => {
    chartPreview.mockReturnValue(of(preview));

    const element = render();

    expect(chartPreview).toHaveBeenCalledWith('chart-1', false, 'MEDIUM');
    expect(element.querySelector('[data-testid="pinned-chart-title"]')?.textContent).toContain('Revenue');
    expect(element.querySelector('[data-testid="pinned-chart-image"]')?.getAttribute('src')).toBe('data:image/png;base64,AQID');
    expect(element.querySelector('[data-testid="pinned-chart-dashboard"]')?.textContent).toContain('Sales');
    expect(element.querySelector('[data-testid="pinned-chart-domain"]')?.textContent).toContain('Domain One');
  });

  it('is not rendered while another data domain is picked, and is rendered once its domain is picked', () => {
    chartPreview.mockReturnValue(of(preview));
    const store = TestBed.inject(MockStore);
    store.setState(storeState(domainTwo));
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(chartPreview).not.toHaveBeenCalled();
    expect(element.querySelector('[data-testid="pinned-chart-other-domain"]')).not.toBeNull();

    store.setState(storeState(domainOne));
    fixture.detectChanges();

    expect(chartPreview).toHaveBeenCalledTimes(1);
    expect(element.querySelector('[data-testid="pinned-chart-image"]')).not.toBeNull();
  });

  it('offers a retry while Superset is slow, and shows the chart once it is ready', () => {
    chartPreview.mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 504}))).mockReturnValueOnce(of(preview));
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-testid="pinned-chart-problem-busy"]')).not.toBeNull();
    (element.querySelector('[data-testid="pinned-chart-retry"] button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(chartPreview).toHaveBeenCalledTimes(2);
    expect(element.querySelector('[data-testid="pinned-chart-image"]')).not.toBeNull();
  });

  it('does not offer a retry when the instance cannot render images at all', () => {
    chartPreview.mockReturnValue(throwError(() => new HttpErrorResponse({status: 503, error: {detail: 'Chart previews are not available on this Superset instance.'}})));

    const element = render();

    expect(element.querySelector('[data-testid="pinned-chart-problem-unavailable"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="pinned-chart-retry"]')).toBeNull();
  });

  it('renders a chart with an interval again, with fresh data, each time the interval is over', () => {
    jest.useFakeTimers();
    try {
      chartPreview.mockReturnValue(of(preview));
      const element = render({...widget, chart: {...widget.chart!, refreshMinutes: 15}});

      jest.advanceTimersByTime(15 * 60_000);

      expect(chartPreview).toHaveBeenNthCalledWith(1, 'chart-1', false, 'MEDIUM');
      expect(chartPreview).toHaveBeenNthCalledWith(2, 'chart-1', true, 'MEDIUM');
      expect(element.querySelector('[data-testid="pinned-chart-refresh"]')).not.toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('renders a chart without an interval only once', () => {
    jest.useFakeTimers();
    try {
      chartPreview.mockReturnValue(of(preview));
      render();

      jest.advanceTimersByTime(24 * 60 * 60_000);

      expect(chartPreview).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('renders the chart again right away for a new size, also a draft one, at that size', () => {
    chartPreview.mockReturnValue(of(preview));
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();

    fixture.componentRef.setInput('widget', {...widget, w: 12});
    fixture.detectChanges();

    expect(chartPreview).toHaveBeenCalledTimes(2);
    expect(chartPreview).toHaveBeenLastCalledWith('chart-1', false, 'WIDE');
  });

  it('does not render again when only the position or the interval changes', () => {
    chartPreview.mockReturnValue(of(preview));
    const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
    fixture.componentRef.setInput('widget', widget);
    fixture.detectChanges();

    fixture.componentRef.setInput('widget', {...widget, x: 6, y: 4, chart: {...widget.chart!, refreshMinutes: 60}});
    fixture.detectChanges();

    expect(chartPreview).toHaveBeenCalledTimes(1);
  });

  it('follows a new interval', () => {
    jest.useFakeTimers();
    try {
      chartPreview.mockReturnValue(of(preview));
      const fixture = TestBed.createComponent(PinnedChartWidgetComponent);
      fixture.componentRef.setInput('widget', {...widget, chart: {...widget.chart!, refreshMinutes: 1440}});
      fixture.detectChanges();

      fixture.componentRef.setInput('widget', {...widget, chart: {...widget.chart!, refreshMinutes: 15}});
      fixture.detectChanges();
      jest.advanceTimersByTime(15 * 60_000);

      expect(chartPreview).toHaveBeenCalledTimes(2);
      expect(chartPreview).toHaveBeenLastCalledWith('chart-1', true, 'MEDIUM');
    } finally {
      jest.useRealTimers();
    }
  });
});
