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

import {Component, computed, input, output} from '@angular/core';
import {Card} from "primeng/card";
import {Button} from "primeng/button";
import {Select} from "primeng/select";
import {Tooltip} from "primeng/tooltip";
import {FormsModule} from "@angular/forms";
import {TranslocoPipe} from "@jsverse/transloco";
import {HomescreenWidget, WidgetCatalogueEntry, WidgetSize} from "../../../store/homescreen/homescreen.model";
import {sizeOf} from "./homescreen-grid";
import {DashboardsComponent} from "../dashboards/dashboards.component";
import {ExternalComponent} from "../external/external.component";
import {DmComponent} from "../datamarts/dm.component";
import {LineageComponent} from "../lineage/lineage.component";
import {FaqComponent} from "../faq/faq.component";
import {HomeDocumentationComponent} from "../documentation/home-documentation.component";
import {FavouritesWidgetComponent} from "./widgets/favourites-widget.component";
import {RecentWidgetComponent} from "./widgets/recent-widget.component";
import {PinnedChartWidgetComponent} from "./widgets/pinned-chart-widget.component";
import {PipelineStatusWidgetComponent} from "./widgets/pipeline-status-widget.component";
import {ICON_REGISTRY} from "../../../shared/icons";

/**
 * Frame of one homescreen widget: the existing home tile (or a new widget) inside a card, plus the
 * drag handle, size picker and remove button while editing. While editing, the content is inert so a
 * drag never clicks into a table row.
 */
@Component({
  selector: 'app-widget-host',
  templateUrl: './widget-host.component.html',
  styleUrls: ['./widget-host.component.scss'],
  imports: [Card, Button, Select, Tooltip, FormsModule, TranslocoPipe, DashboardsComponent, ExternalComponent, DmComponent, LineageComponent,
    FaqComponent, HomeDocumentationComponent, FavouritesWidgetComponent, RecentWidgetComponent, PipelineStatusWidgetComponent, PinnedChartWidgetComponent]
})
export class WidgetHostComponent {
  protected readonly icons = ICON_REGISTRY;

  readonly widget = input.required<HomescreenWidget>();
  readonly entry = input<WidgetCatalogueEntry | undefined>();
  readonly editing = input(false);
  readonly remove = output<void>();
  readonly sizeChange = output<WidgetSize>();

  readonly size = computed(() => sizeOf(this.widget()));
  readonly sizes = computed(() => this.entry()?.sizes ?? []);
  readonly removable = computed(() => !this.entry()?.mandatory);
}
