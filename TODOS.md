# TODOS

## Homescreen (epic: personalised HelloDATA homescreen, phase 2)

### US-15 Shared homescreen templates
- **What:** Save and share homescreen layouts as templates with users or groups, with ownership, versioning, withdrawal and admin approval for platform-wide templates.
- **Why:** Deferred from phase 1 (eng review D5) to keep the first release focused on the personal homescreen.
- **Pros:** Teams can start from a curated layout. The phase 1 layout JSON stores only ids (no titles, no data), so it can be reused as the template format.
- **Cons:** New template, share and version tables, an approval flow, and a larger security test matrix.
- **Context:** Every viewer must re-resolve a shared template through their own access index. A widget the viewer cannot access is dropped, never shown.
- **Depends on / blocked by:** homescreen core PR (PR2).

### US-13 Per-chart data freshness
- **What:** Freshness, last successful update and processing status badge per chart and KPI widget.
- **Why:** Phase 1 shipped only a domain pipeline status widget (D6). Nothing currently links a Superset chart to its dataset and the DAG that feeds it.
- **Pros:** Users see exactly how fresh each number is.
- **Cons:** Needs new metadata published by a sidecar (chart -> dataset -> dbt model/DAG). A wrong "fresh" badge is worse than none.
- **Context:** Start with the dbt lineage docs and Superset dataset metadata. Build the mapping first, then the badges.
- **Depends on / blocked by:** a chart-to-pipeline mapping.

### US-09 Recently used: all content types and lower lag
- **What:** Replace the `dashboard_access` based recents with portal-side tracking.
- **Why:** Shortcut accepted in D13/D17 (decision ffad7e86). Recents cover Superset dashboards only and lag up to 60 min (`hello-data.synchronize-dashboard-access-in-minutes`).
- **Pros:** Instant. Covers external dashboards, data marts, lineage and docs.
- **Cons:** New table and one write per viewer page open.
- **Context:** Upgrade when users ask for non-dashboard recents or report the lag.
- **Depends on / blocked by:** none.

### US-10 Domain-filtered search
- **What:** Search results follow the selected data domain.
- **Why:** Deferred in D22 because the epic does not say which search is meant.
- **Pros:** Closes US-10 in full.
- **Cons:** Scope unknown until the PO clarifies it.
- **Context:** Ask the PO whether this means the portal global search, and which result types it covers.
- **Depends on / blocked by:** PO answer.
