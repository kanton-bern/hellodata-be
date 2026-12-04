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

import {GRID_COLUMNS, HomescreenWidget, WIDGET_SIZES, WidgetCatalogueEntry, WidgetSize} from "../../../store/homescreen/homescreen.model";

/** Pure layout rules of the edit mode; the server validates the same rules again on save. */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

export function sizeOf(widget: Box): WidgetSize | undefined {
  return (Object.keys(WIDGET_SIZES) as WidgetSize[]).find(size => WIDGET_SIZES[size].cols === widget.w && WIDGET_SIZES[size].rows === widget.h);
}

/** The top-most, then left-most free spot of the given size, scanning below every widget if needed. */
export function findFreeSpot(widgets: Box[], w: number, h: number): { x: number, y: number } {
  const bottom = widgets.reduce((max, widget) => Math.max(max, widget.y + widget.h), 0);
  for (let y = 0; y <= bottom; y++) {
    for (let x = 0; x + w <= GRID_COLUMNS; x++) {
      const candidate = {x, y, w, h};
      if (!widgets.some(widget => overlaps(widget, candidate))) {
        return {x, y};
      }
    }
  }
  return {x: 0, y: bottom};
}

/** A new widget of the catalogue entry, placed in the first free spot. Its id is the type, which is unique per layout. */
export function newWidget(entry: WidgetCatalogueEntry, widgets: HomescreenWidget[]): HomescreenWidget {
  const {cols, rows} = WIDGET_SIZES[entry.defaultSize];
  const spot = findFreeSpot(widgets.filter(widget => !widget.hidden), cols, rows);
  return {id: entry.type.toLowerCase(), type: entry.type, x: spot.x, y: spot.y, w: cols, h: rows, hidden: false};
}

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

/** The visible widgets in reading order: row by row, left to right. */
function readingOrder(widgets: HomescreenWidget[]): HomescreenWidget[] {
  return widgets.filter(widget => !widget.hidden).sort((a, b) => a.y - b.y || a.x - b.x);
}

/**
 * The layout with the given widgets put where they are given (a new place or size); the widgets in their way move out:
 * first to the spot the moved widget left (`vacated`), if they fit there, otherwise to the first free spot, in reading
 * order. Hidden widgets stay as they are.
 */
export function placeWidgets(fixed: HomescreenWidget[], widgets: HomescreenWidget[], vacated?: Box): HomescreenWidget[] {
  const others = readingOrder(widgets).filter(other => !fixed.some(box => box.id === other.id));
  const inTheWay = (other: Box) => fixed.some(box => overlaps(box, other));
  const placed = [...fixed, ...others.filter(other => !inTheWay(other))];
  others.filter(inTheWay).forEach(blocking => {
    const back = vacated && {x: Math.min(vacated.x, GRID_COLUMNS - blocking.w), y: vacated.y};
    const fitsBack = back && !placed.some(box => overlaps(box, {...back, w: blocking.w, h: blocking.h}));
    placed.push({...blocking, ...(fitsBack ? back : findFreeSpot(placed, blocking.w, blocking.h))});
  });
  return widgets.map(original => placed.find(box => box.id === original.id) ?? original);
}

/** The layout with the widget at a new size, in place (pulled left if it would stick out of the grid). */
export function resizeWidget(widget: HomescreenWidget, size: WidgetSize, widgets: HomescreenWidget[]): HomescreenWidget[] {
  const {cols, rows} = WIDGET_SIZES[size];
  return placeWidgets([{...widget, x: Math.min(widget.x, GRID_COLUMNS - cols), w: cols, h: rows}], widgets);
}

/** Where the widget goes one step in the direction: by its own width or height, within the grid. Undefined at an edge. */
export function stepTowards(widget: Box, direction: Direction): { x: number, y: number } | undefined {
  const spot = {
    UP: {x: widget.x, y: Math.max(0, widget.y - widget.h)},
    DOWN: {x: widget.x, y: widget.y + widget.h},
    LEFT: {x: Math.max(0, widget.x - widget.w), y: widget.y},
    RIGHT: {x: Math.min(GRID_COLUMNS - widget.w, widget.x + widget.w), y: widget.y},
  }[direction];
  return spot.x === widget.x && spot.y === widget.y ? undefined : spot;
}

/** The closest widget next to this one in the direction (sharing rows for left/right, columns for up/down). */
function neighbourTowards(widget: Box, direction: Direction, others: HomescreenWidget[]): HomescreenWidget | undefined {
  const sharesRows = (other: Box) => other.y < widget.y + widget.h && widget.y < other.y + other.h;
  const sharesCols = (other: Box) => other.x < widget.x + widget.w && widget.x < other.x + other.w;
  const candidates = {
    RIGHT: others.filter(o => sharesRows(o) && o.x >= widget.x + widget.w).sort((a, b) => a.x - b.x || a.y - b.y),
    LEFT: others.filter(o => sharesRows(o) && o.x + o.w <= widget.x).sort((a, b) => b.x + b.w - (a.x + a.w) || a.y - b.y),
    DOWN: others.filter(o => sharesCols(o) && o.y >= widget.y + widget.h).sort((a, b) => a.y - b.y || a.x - b.x),
    UP: others.filter(o => sharesCols(o) && o.y + o.h <= widget.y).sort((a, b) => b.y + b.h - (a.y + a.h) || a.x - b.x),
  }[direction];
  return candidates[0];
}

/** The widget and its neighbour after swapping places along the direction. */
function swapped(widget: HomescreenWidget, neighbour: HomescreenWidget, direction: Direction): [HomescreenWidget, HomescreenWidget] {
  switch (direction) {
    case 'RIGHT':
      return [{...widget, x: Math.min(GRID_COLUMNS - widget.w, widget.x + neighbour.w)}, {...neighbour, x: widget.x}];
    case 'LEFT':
      return [{...widget, x: neighbour.x}, {...neighbour, x: Math.min(GRID_COLUMNS - neighbour.w, neighbour.x + widget.w)}];
    case 'DOWN':
      return [{...widget, y: widget.y + neighbour.h}, {...neighbour, y: widget.y}];
    case 'UP':
      return [{...widget, y: neighbour.y}, {...neighbour, y: neighbour.y + widget.h}];
  }
}

/**
 * The layout with the widget moved one step in the direction. Into free space if there is room; otherwise it swaps
 * places with the widget next to it. Widgets still in the way go to the spot it left, or else to free space.
 */
export function moveWidget(widget: HomescreenWidget, direction: Direction, widgets: HomescreenWidget[]): HomescreenWidget[] {
  const spot = stepTowards(widget, direction);
  if (!spot) {
    return widgets;
  }
  const others = readingOrder(widgets).filter(other => other.id !== widget.id);
  const stepped = {...widget, ...spot};
  const neighbour = others.some(other => overlaps(other, stepped)) ? neighbourTowards(widget, direction, others) : undefined;
  if (neighbour) {
    const [moved, displaced] = swapped(widget, neighbour, direction);
    if (!overlaps(moved, displaced)) {
      return placeWidgets([moved, displaced], widgets, widget);
    }
  }
  return placeWidgets([stepped], widgets, widget);
}

/** Catalogue entries the user may still add: not yet on the homescreen. */
export function addableEntries(catalogue: WidgetCatalogueEntry[], widgets: HomescreenWidget[]): WidgetCatalogueEntry[] {
  // charts are pinned from the pin dialog, not added from the catalogue
  return catalogue.filter(entry => entry.type !== 'CHART' && !widgets.some(widget => widget.type === entry.type));
}
