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

import {Component, computed, inject, OnInit} from '@angular/core';
import {toSignal} from "@angular/core/rxjs-interop";
import {DatePipe} from "@angular/common";
import {Store} from "@ngrx/store";
import {Button} from "primeng/button";
import {Tooltip} from "primeng/tooltip";
import {TranslocoPipe} from "@jsverse/transloco";
import {AppState} from "../../../../store/app/app.state";
import {navigate} from "../../../../store/app/app.action";
import {naviElements} from "../../../../app-navi-elements";
import {loadPipelines} from "../../../../store/summary/summary.actions";
import {selectPipelines} from "../../../../store/summary/summary.selector";
import {Pipeline} from "../../../../store/summary/summary.model";
import {ICON_REGISTRY} from "../../../../shared/icons";
import {selectCurrentUserPermissions} from "../../../../store/auth/auth.selector";
import {homescreenEvent} from "../homescreen-tracking";

/** The last run of each pipeline of the picked data domain, as on the summary page, with a link to the orchestration for data engineers. */
@Component({
  selector: 'app-pipeline-status-widget',
  templateUrl: './pipeline-status-widget.component.html',
  styleUrls: ['./homescreen-widget.scss'],
  imports: [Button, Tooltip, DatePipe, TranslocoPipe]
})
export class PipelineStatusWidgetComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);

  readonly pipelines = toSignal(this.store.select(selectPipelines), {initialValue: [] as Pipeline[]});
  private readonly permissions = toSignal(this.store.select(selectCurrentUserPermissions), {initialValue: [] as string[]});
  /** Everyone with a data domain role sees the status, but only data engineers (the admin roles) may open the orchestration, as on its pages. */
  readonly canOpenPipelines = computed(() => this.permissions().includes('DATA_ENG'));

  ngOnInit(): void {
    // the summary loads them at login; fetch again so the home shows the current runs
    this.store.dispatch(loadPipelines());
  }

  orchestrator(pipeline: Pipeline): string {
    return pipeline.moduleType === 'AIRFLOW3' ? 'AF3' : 'AF2';
  }

  /** Opens the orchestration of Airflow 2 (AIRFLOW) or Airflow 3 (AIRFLOW3), like the Data Eng. menu. */
  openPipelines(moduleType: 'AIRFLOW' | 'AIRFLOW3'): void {
    const target = moduleType === 'AIRFLOW3' ? naviElements.embeddedOrchestrationAirflow3 : naviElements.embeddedOrchestration;
    this.store.dispatch(homescreenEvent('[Open pipelines] - ' + (moduleType === 'AIRFLOW3' ? 'Airflow 3' : 'Airflow 2')));
    this.store.dispatch(navigate({url: '/' + target.path}));
  }
}
