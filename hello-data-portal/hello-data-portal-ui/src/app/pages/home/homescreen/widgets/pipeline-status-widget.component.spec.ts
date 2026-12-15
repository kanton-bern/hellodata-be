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
import {MockStore, provideMockStore} from '@ngrx/store/testing';
import {TranslocoTestingModule} from '@jsverse/transloco';
import {PipelineStatusWidgetComponent} from './pipeline-status-widget.component';
import {loadPipelines} from '../../../../store/summary/summary.actions';
import {navigate, trackEvent} from '../../../../store/app/app.action';

const domainOne = {id: '1', name: 'Domain One', key: 'dd01'};

function storeState(selectedDataDomain: typeof domainOne | null, permissions: string[] = ['DASHBOARDS', 'DATA_ENG']) {
  return {
    auth: {permissions},
    myDashboards: {selectedDataDomain},
    summary: {
      pipelines: [
        {id: 'dev_demo_elt_dag', description: '', contextKey: 'dd01', moduleType: 'AIRFLOW', lastInstance: {state: 'failed', startDate: 1765353600, endDate: 0}},
        {id: 'dev_demo_elt_dag', description: '', contextKey: 'dd01', moduleType: 'AIRFLOW3', lastInstance: null},
        {id: 'other_dag', description: '', contextKey: 'dd02', moduleType: 'AIRFLOW', lastInstance: {state: 'success', startDate: 1765353600, endDate: 0}}
      ]
    }
  };
}

describe('PipelineStatusWidgetComponent', () => {
  let store: MockStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        PipelineStatusWidgetComponent,
        TranslocoTestingModule.forRoot({langs: {en: {}}, translocoConfig: {availableLangs: ['en'], defaultLang: 'en'}, preloadLangs: true})
      ],
      providers: [provideMockStore({initialState: storeState(null)})]
    });
    store = TestBed.inject(MockStore);
  });

  function render(): HTMLElement {
    const fixture = TestBed.createComponent(PipelineStatusWidgetComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('loads the pipelines and shows the last run of each, with its orchestrator, like the summary page', () => {
    const dispatch = jest.spyOn(store, 'dispatch');

    const element = render();

    expect(dispatch).toHaveBeenCalledWith(loadPipelines());
    const rows = Array.from(element.querySelectorAll('[data-testid="pipeline-status-row"]')).map(row => row.textContent?.replace(/\s+/g, ' ').trim());
    expect(rows).toHaveLength(3);
    expect(rows[0]).toContain('dev_demo_elt_dagAF2');
    expect(rows[1]).toContain('dev_demo_elt_dagAF3');
    expect(element.querySelector('[data-testid="pipeline-state-failed"]')).not.toBeNull();
    expect(element.querySelector('[data-testid="pipeline-state-unknown"]')).not.toBeNull();
  });

  it('only shows the pipelines of the picked data domain', () => {
    store.setState(storeState(domainOne));

    const element = render();

    expect(element.querySelectorAll('[data-testid="pipeline-status-row"]')).toHaveLength(2);
    expect(element.querySelector('[data-testid="pipeline-state-success"]')).toBeNull();
  });

  it('opens the orchestration of Airflow 2 and of Airflow 3', () => {
    const dispatch = jest.spyOn(store, 'dispatch');
    const element = render();

    (element.querySelector('[data-testid="pipeline-status-open-airflow2"] button') as HTMLButtonElement).click();
    expect(dispatch).toHaveBeenCalledWith(navigate({url: '/embedded-orchestration'}));

    (element.querySelector('[data-testid="pipeline-status-open-airflow3"] button') as HTMLButtonElement).click();
    expect(dispatch).toHaveBeenCalledWith(navigate({url: '/embedded-orchestration-airflow3'}));
    expect(dispatch).toHaveBeenCalledWith(trackEvent({eventCategory: 'Homescreen', eventAction: '[Open pipelines] - Airflow 2'}));
    expect(dispatch).toHaveBeenCalledWith(trackEvent({eventCategory: 'Homescreen', eventAction: '[Open pipelines] - Airflow 3'}));
  });

  it('shows the status but no buttons to the orchestration without DATA_ENG', () => {
    store.setState(storeState(null, ['DASHBOARDS']));

    const element = render();

    expect(element.querySelectorAll('[data-testid="pipeline-status-row"]')).toHaveLength(3);
    expect(element.querySelector('[data-testid^="pipeline-status-open"]')).toBeNull();
  });
});
