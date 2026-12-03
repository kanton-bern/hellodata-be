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

import {describe, expect, it} from '@jest/globals';
import {addableEntries, findFreeSpot, newWidget, overlaps, resizeWidget, sizeOf} from './homescreen-grid';
import {HomescreenWidget, WidgetCatalogueEntry} from '../../../store/homescreen/homescreen.model';

const widget = (type: HomescreenWidget['type'], x: number, y: number, w = 6, h = 4, hidden = false): HomescreenWidget =>
  ({id: type.toLowerCase(), type, x, y, w, h, hidden});
const entry = (type: WidgetCatalogueEntry['type'], mandatory = false): WidgetCatalogueEntry =>
  ({type, category: 'CONTENT', mandatory, defaultSize: 'MEDIUM', sizes: ['SMALL', 'MEDIUM', 'TALL', 'WIDE']});

describe('homescreen grid rules', () => {
  it('detects overlaps but not widgets that only touch', () => {
    expect(overlaps({x: 0, y: 0, w: 6, h: 4}, {x: 4, y: 2, w: 4, h: 3})).toBe(true);
    expect(overlaps({x: 0, y: 0, w: 6, h: 4}, {x: 6, y: 0, w: 6, h: 4})).toBe(false);
    expect(overlaps({x: 0, y: 0, w: 6, h: 4}, {x: 0, y: 4, w: 6, h: 4})).toBe(false);
  });

  it('maps a widget box to its preset size, and free sizes to none', () => {
    expect(sizeOf({x: 0, y: 0, w: 12, h: 4})).toBe('WIDE');
    expect(sizeOf({x: 0, y: 0, w: 5, h: 4})).toBeUndefined();
  });

  it('fills the first gap before going below everything', () => {
    const widgets = [widget('DASHBOARDS', 0, 0), widget('FAQ', 0, 4), widget('LINEAGE', 6, 4)];

    expect(findFreeSpot(widgets, 6, 4)).toEqual({x: 6, y: 0});
    expect(findFreeSpot(widgets, 12, 4)).toEqual({x: 0, y: 8});
  });

  it('adds a widget with its default size and its type as id', () => {
    expect(newWidget(entry('RECENT'), [widget('DASHBOARDS', 0, 0)])).toEqual(
      {id: 'recent', type: 'RECENT', x: 6, y: 0, w: 6, h: 4, hidden: false});
  });

  it('ignores hidden widgets when looking for space', () => {
    expect(newWidget(entry('RECENT'), [widget('FAQ', 0, 0, 12, 4, true)]).y).toBe(0);
  });

  it('resizes in place when there is room, keeping the widget inside the grid', () => {
    const resized = resizeWidget(widget('DASHBOARDS', 6, 0), 'WIDE', [widget('DASHBOARDS', 6, 0)]);

    expect(resized).toMatchObject({x: 0, y: 0, w: 12, h: 4});
  });

  it('moves a resized widget to free space instead of overlapping a neighbour', () => {
    const widgets = [widget('DASHBOARDS', 0, 0), widget('FAQ', 6, 0)];

    expect(resizeWidget(widgets[0], 'WIDE', widgets)).toMatchObject({x: 0, y: 4, w: 12, h: 4});
  });

  it('offers only the catalogue entries that are not on the homescreen yet', () => {
    const catalogue = [entry('DASHBOARDS', true), entry('FAQ'), entry('RECENT')];

    expect(addableEntries(catalogue, [widget('DASHBOARDS', 0, 0), widget('FAQ', 6, 0)]).map(e => e.type)).toEqual(['RECENT']);
  });

  it('never offers charts in the add list, they are pinned from the pin dialog', () => {
    expect(addableEntries([entry('CHART'), entry('FAQ')], []).map(e => e.type)).toEqual(['FAQ']);
  });
});
