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

import {Component, inject, input, OnInit} from '@angular/core';
import {Store} from "@ngrx/store";
import {AppState} from "../../../store/app/app.state";
import {FormBuilder, FormControl, FormGroup} from "@angular/forms";
import {naviElements} from "../../../app-navi-elements";
import {LineageDoc} from "../../../store/lineage-docs/lineage-docs.model";
import {Observable} from "rxjs";
import {selectMyLineageDocs} from "../../../store/lineage-docs/lineage-docs.selector";
import {FavouriteStarComponent} from "../../../shared/components/favourite-star/favourite-star.component";
import {AsyncPipe, NgClass} from '@angular/common';
import {TableModule} from 'primeng/table';
import {PrimeTemplate} from 'primeng/api';
import {TranslocoPipe} from '@jsverse/transloco';
import {Tooltip} from 'primeng/tooltip';
import {navigate} from "../../../store/app/app.action";
import {ICON_REGISTRY} from '../../../shared/icons';

@Component({
  selector: 'app-lineage',
  templateUrl: './lineage.component.html',
  styleUrls: ['./lineage.component.scss'],
  imports: [TableModule, PrimeTemplate, AsyncPipe, TranslocoPipe, Tooltip, NgClass, FavouriteStarComponent]
})
export class LineageComponent implements OnInit {
  protected readonly icons = ICON_REGISTRY;
  private readonly store = inject<Store<AppState>>(Store);
  private readonly fb = inject(FormBuilder);

  title = input<string>('');
  projectDocsForm!: FormGroup;
  docs$: Observable<any>;

  constructor() {
    this.docs$ = this.store.select(selectMyLineageDocs);
  }

  ngOnInit(): void {
    this.projectDocsForm = this.fb.group({
      pd: new FormControl()
    });
  }

  openLineage(projectDoc: LineageDoc) {
    const id = projectDoc.name;
    const contextKey = projectDoc.contextKey;
    const urlEncodedProjectPath = encodeURIComponent(projectDoc.path);
    return `/${naviElements.lineageDocs.path}/detail/${contextKey}/${id}/${urlEncodedProjectPath}`;
  }

  onRowNavigate(projectDoc: any) {
    const url = this.openLineage(projectDoc);
    this.store.dispatch(navigate({url}));
  }

}
