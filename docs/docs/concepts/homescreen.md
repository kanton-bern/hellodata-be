# Homescreen

## Overview

The homescreen is the start page of the HelloDATA Portal. Each user can arrange it: move the widgets, pick their size,
add or remove widgets and pin charts from Superset dashboards. The portal stores the layout for each user. A user who
never changed it sees the default layout, which shows the same tiles as the former home page.

## Widgets

| Widget                | Content                                                                                     |
|-----------------------|---------------------------------------------------------------------------------------------|
| Dashboards            | The Superset dashboards of the user. It is always shown and cannot be removed.              |
| External dashboards   | The external dashboards of the user.                                                        |
| Data Marts            | The data marts of the user.                                                                 |
| Lineage               | The dbt documentation and lineage projects.                                                 |
| FAQ, Documentation    | The FAQ and the documentation written in the portal administration.                         |
| Favourites            | Dashboards, data marts and lineage projects the user starred.                               |
| Recently used         | What the user opened lately. The user can clear it or turn it off.                          |
| Pipeline status       | The latest runs of the pipelines of the data domain. The links to Airflow are shown only to users with the `DATA_ENG` role. |
| Pinned chart          | One chart of a Superset dashboard, shown live. See [Pinned charts](#pinned-charts).         |

Each widget has one of four sizes: small, medium, tall or wide.

## Editing

**Customise** opens the edit mode. Nothing is stored until the user clicks **Save**, and **Cancel** discards the
changes. In the edit mode the user can also:

- **Undo last change**: restores the layout as it was before the last save (once).
- **Reset to default**: goes back to the default layout. Favourites are kept.

If the same user changes the homescreen in two browser tabs, the second save is refused and the portal asks the user to
reload. One tab never overwrites the other one's changes without the user knowing.

## Pinned charts

**Pin a chart** in the edit mode picks a dashboard and one of its charts. The chart appears on the homescreen after
the save.

### Live from Superset

A pinned chart is not a picture. The tile opens the chart itself from Superset, in a small frame that shows only the
chart (the Superset Explore page in standalone mode), in the portal language. This means:

- The user sees the chart with their own permissions in Superset, including row level security.
- The portal checks each time the homescreen loads that the user may still open the dashboard. A chart the user lost
  access to shows "no longer available" instead.
- Charts of another data domain than the one selected at the top of the page are not loaded.
- The first chart of a Superset instance logs the user in to that instance in the background (single sign-on with
  Keycloak). All other charts of the same instance use this one session. Logging out of the portal also logs out of it.

### How fresh is the data?

A pinned chart shows the data the way Superset has it when the homescreen loads. Superset keeps the results of chart
queries in its cache, so the data is as fresh as the cache timeout of the chart:

- Superset uses the cache timeout of the chart. If it has none, the one of the dataset, then the one of the database,
  then the default of the instance.
- To show fresher data on the homescreen, the dashboard creator sets a shorter **cache timeout** on the chart or on its
  dataset in Superset. The same chart in its dashboard then shows the same fresh data.
- Reloading the browser page loads the charts again, but Superset answers from its cache until the cache timeout is
  over.
- The **reload** button at the top right of a tile gets the latest data right away, without reloading the page.
  Superset runs the query of that chart again instead of using its cache and stores the new result in the cache, the
  same as **Force refresh** on a chart in a Superset dashboard. Every user who can see the chart can use it. The button
  waits until the chart has loaded, so clicks cannot pile up queries.

The homescreen has no refresh interval of its own. Each reload is a real query on the database, so for heavy charts a
suitable cache timeout is still the better way to keep the data fresh for everybody.

### At most 4 charts

Every chart shown loads Superset when the homescreen opens. To keep the homescreen fast for everybody, at most **4 pinned
charts** can be shown at once. When 4 charts are shown, the pin dialog says so, and the user removes one first.

If an older layout has more than 4 charts, the portal shows the first 4 (from the top left) and hides the others. The
edit mode says how many are hidden, and saving removes them.

The limit can be changed for an installation with the portal API setting:

```yaml
hello-data:
  homescreen:
    max-visible-charts: 4
```

A higher value makes the homescreen slower for users with many charts and puts more load on Superset.

### Memory in the browser

Each pinned chart is a small Superset page of its own, so each one needs its own memory in the browser: about
**40-50 MB per chart**, measured for one chart loaded without anything cached. Four charts need about 150-200 MB, about
as much as four Superset dashboards open at the same time.

Charts from the same data domain come from the same Superset instance. They share the download of Superset's code
(about 3.4 MB, loaded once), one browser process and one login, so they load faster. The memory per chart stays about
the same, because the browser cannot share a running page between frames. Charts from different data domains each load
their own Superset, which costs one download, one process and one login more for each data domain.

To see the real numbers, open the browser's task manager (Shift+Esc in Chrome and Edge) on the home page and look at
the rows of the Superset subframes.

### Tips for dashboard creators

- Tables and pivot tables need space: a medium, tall or wide tile works better than a small one.
- Give charts a clear name. The tile shows the chart name, and below it the dashboard it comes from, which opens the
  whole dashboard.

## Web analytics (Matomo)

When Matomo is enabled for the portal (`matomoConfig` in the portal UI environment), the homescreen sends these events.
They all use the category **Homescreen**. The action names only what was done and the kind of item, such as a widget
type or a favourite type. Chart, dashboard and user names are never sent.

| Where           | Action                                                                  | When                                           |
|-----------------|-------------------------------------------------------------------------|------------------------------------------------|
| Edit mode       | `[Click] - Customise`                                                   | The edit mode is opened.                       |
| Edit mode       | `[Click] - Save` / `[Click] - Cancel`                                   | The changes are saved or discarded.            |
| Edit mode       | `[Click] - Undo last change`                                            | The last save is undone.                       |
| Edit mode       | `[Click] - Reset to default`                                            | The reset is confirmed.                        |
| Edit mode       | `[Add widget] - <TYPE>` / `[Remove widget] - <TYPE>`                    | A widget is added or removed, e.g. `FAVOURITES`. |
| Edit mode       | `[Resize widget] - <TYPE> <SIZE>`                                       | A widget gets another size, e.g. `CHART WIDE`. |
| Edit mode       | `[Pin chart]`                                                           | A chart is pinned from the pin dialog.         |
| Pinned chart    | `[Reload chart]`                                                        | The reload button of a chart is clicked.       |
| Pinned chart    | `[Open dashboard from chart]`                                           | The dashboard below a chart is opened.         |
| Favourites      | `[Open favourite] - <TYPE>` / `[Remove favourite] - <TYPE>`             | A favourite is opened or removed, e.g. `DASHBOARD`. |
| Recently used   | `[Open recently used] - <TYPE>`                                         | An item is opened, e.g. `DATA_MART`.           |
| Recently used   | `[Click] - Clear recently used`                                         | The list is cleared.                           |
| Recently used   | `[Click] - Turn off recently used` / `[Click] - Turn on recently used`  | The user turns the list off or on.             |
| Pipeline status | `[Open pipelines] - Airflow 2` / `[Open pipelines] - Airflow 3`         | The pipelines of an Airflow are opened.        |

Edit mode events are sent when the user does something in the draft, also when the draft is cancelled later. Count
`[Click] - Save` to see how many layouts are really stored.

Some widgets send the events they sent on the former home page, under their own categories:

- **Dashboards**: `Dashboard` (a dashboard is opened, with its title and data domain) and `Dashboard (Home Page)`
  (paging and search, with the search text).
- **External dashboards**: `External Dashboard (Home Page)` (opening, paging and search, with the title or search text).
- **FAQ**: `FAQ` (a question is opened).

Every visit of the home page is also counted as a page view, like every other page of the portal.
