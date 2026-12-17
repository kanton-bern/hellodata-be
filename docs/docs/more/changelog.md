# Changelog: HD-BE Documentation

The latest HelloDATA BE releases with changelog can be found on
the [releases page](https://github.com/kanton-bern/hellodata-be/releases).

## Documentation changes:

## 2026-12-15 Homescreen

- Added the [Homescreen](../concepts/homescreen.md) concept: widgets, editing, and live pinned charts with their cache,
  the reload button and the limit of 4 charts.
- Listed the Matomo events of the [homescreen](../concepts/homescreen.md#web-analytics-matomo).
- Updated the [user manual](../manuals/user-manual.md#homescreen).

## 2026-12-08 Features up to 1.7.3

- Added [PDF export and PDF layouts](../manuals/user-manual.md#pdf-export) of dashboards.
- Added [Airflow 3](../manuals/user-manual.md#airflow-3) and the
  [data pipelines tag filter](../manuals/user-manual.md#data-pipelines-in-the-sidebar) to the user manual.
- Added the import options to [Dashboard Import / Export](../manuals/user-manual.md#dashboard-import-export).
- Added [Login and logout](../manuals/user-manual.md#login-and-logout): the login not possible page, the support
  contacts for users without a data domain and the logout of the opened tools.
- Updated the [data domain selection](../manuals/user-manual.md#business-data-domain) and the
  [automatic user synchronization](../manuals/user-manual.md#synchronizing-users).
- Updated the [data stack](../architecture/data-stack.md): Airflow 2 and 3, the DAG and dbt docs storage paths and
  Superset 6.1.

## 2026-03-31 Updated documentation

- Updated [user manual](../manuals/user-manual.md).
- Updated [Roadmap](../vision/roadmap.md).

## 2024-08-28 Added new features

- Added [Jupyter Notebooks / Jupyter Hub](../architecture/data-stack.md) on the data stack page.
- Added [Data Publisher](../concepts/data-publisher.md) to the concept page.
- Updated [User Manual](../manuals/user-manual.md) related to the new features.
- Updated [Roadmap](../vision/roadmap.md).

## 2023-11-22 Concepts

- Added [workspaces](../concepts/workspaces.md) on the concepts page.
- Added [showcase](../concepts/showcase.md) main category to explain the demo that comes with HD-BE

## 2023-11-20 Changed corporate design

- Changed primary color to KAIO style guide: color red (#EE0F0F), and font: Roboto (was already default font)

## 2023-11-06 Switched architecture over

- Switched [the architecture](../architecture/data-stack.md) over to mkdocs
- Updated [vision](../vision/vision-and-goal.md)
- Updated [user manual](../manuals/user-manual.md)

## 2023-09-29 Initial version

- Created the template for documentation with [mkdocs](https://github.com/mkdocs/mkdocs) and the popular
  theme [mkdocs-material](https://github.com/squidfunk/mkdocs-material).
