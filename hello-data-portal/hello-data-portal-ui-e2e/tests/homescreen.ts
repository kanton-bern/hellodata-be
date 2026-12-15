import {APIRequestContext, Locator, Page} from '@playwright/test';
import {expect, selectOption} from './fixtures';
import {sql} from './docker';
import {PORTAL_DB} from './instance';
import {PortalApi, portalUserId} from './user-audit';

// The personal homescreen (HELLODATA homescreen epic): one layout row and the favourites per user in the portal db,
// edited on the home page in an edit mode with Save/Cancel, served by <portal api>/homescreen for the caller only.

/** Removes the user's stored homescreen, so the next load shows the default layout. */
export function resetHomescreen(email: string) {
  const userId = portalUserId(email);
  if (userId) {
    sql(PORTAL_DB, `delete from homescreen_favourite where user_id = '${userId}'::uuid`);
    sql(PORTAL_DB, `delete from homescreen_layout where user_id = '${userId}'::uuid`);
  }
}

export function homescreenWidget(page: Page, type: string): Locator {
  return page.getByTestId(`homescreen-widget-${type}`);
}

/** The widget types shown, top to bottom and left to right. */
export async function shownWidgetTypes(page: Page): Promise<string[]> {
  const widgets = page.locator('[data-testid^="homescreen-widget-"]');
  const boxes = await widgets.evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect();
    return {type: element.getAttribute('data-testid')!.replace('homescreen-widget-', ''), top: Math.round(rect.top), left: Math.round(rect.left)};
  }));
  return boxes.sort((a, b) => a.top - b.top || a.left - b.left).map(box => box.type);
}

export async function waitForHomescreen(page: Page) {
  await expect(page.getByTestId('homescreen-grid')).toBeVisible();
  await expect(homescreenWidget(page, 'DASHBOARDS')).toBeVisible();
}

export async function startCustomising(page: Page) {
  await page.getByTestId('homescreen-customise').click();
  await expect(page.getByTestId('homescreen-save')).toBeVisible();
}

export async function addWidget(page: Page, label: string) {
  await selectOption(page.getByTestId('homescreen-add-widget-select'), label);
  await page.getByTestId('homescreen-add-widget').click();
}

/** Saves the edit mode and waits until the portal stored the layout. */
export async function saveHomescreen(page: Page) {
  const saved = page.waitForResponse(r => r.url().endsWith('/homescreen/layout') && r.request().method() === 'PUT');
  await page.getByTestId('homescreen-save').click();
  return saved;
}

export function addFavourite(request: APIRequestContext, api: PortalApi, favourite: {type: string, contextKey: string, instanceName?: string, refId: string}) {
  return request.post(`${api.url}/homescreen/favourites`, {
    data: favourite,
    headers: {Authorization: api.authorization},
    maxRedirects: 0,
  });
}

export type ListedDashboard = {id: number, instanceName: string, contextKey: string, dashboardTitle: string};

export async function myDashboards(request: APIRequestContext, api: PortalApi): Promise<ListedDashboard[]> {
  const response = await request.get(`${api.url}/superset/my-dashboards`, {headers: {Authorization: api.authorization}});
  expect(response.status()).toBe(200);
  return response.json();
}

export type DashboardChart = {id: number, name: string};

/** The charts placed on a dashboard, as the portal lists them for the pin dialog and the PDF builder. */
export async function dashboardCharts(request: APIRequestContext, api: PortalApi, dashboard: ListedDashboard): Promise<DashboardChart[]> {
  const response = await request.get(`${api.url}/superset/dashboards/${encodeURIComponent(dashboard.instanceName)}/${dashboard.id}/charts`,
    {headers: {Authorization: api.authorization}});
  expect(response.status()).toBe(200);
  return response.json();
}

export function pinChart(request: APIRequestContext, api: PortalApi, chart: {instanceName: string, dashboardId: number, chartId: number}) {
  return request.post(`${api.url}/homescreen/charts`, {
    data: chart,
    headers: {Authorization: api.authorization},
    maxRedirects: 0,
  });
}

/** What a pinned chart tile loads the live chart with; the server checks access again for it. */
export function chartInfo(request: APIRequestContext, api: PortalApi, widgetId: string) {
  return request.get(`${api.url}/homescreen/charts/${encodeURIComponent(widgetId)}`, {headers: {Authorization: api.authorization}});
}

/** Picks the first option that contains the text; the dashboard options also show their data domain. */
export async function pickOption(select: Locator, text: string) {
  const option = select.page().getByRole('option').filter({hasText: text}).first();
  await expect(async () => {
    if (!await option.isVisible()) {
      await select.click();
    }
    await option.click({timeout: 2_000});
  }).toPass({timeout: 20_000});
  await expect(select).toContainText(text);
}

/**
 * Pins a chart through the pin dialog of the edit mode, which adds it to the draft, and saves; returns the save,
 * which stores the chart.
 */
export async function pinChartFromDialog(page: Page, dashboardTitle: string, chartName: string) {
  await startCustomising(page);
  await page.getByTestId('homescreen-pin-chart').click();
  const dialog = page.getByTestId('pin-chart-dialog');
  await expect(dialog.getByTestId('pin-chart-dashboard')).toBeVisible();
  await pickOption(dialog.getByTestId('pin-chart-dashboard'), dashboardTitle);
  await pickOption(dialog.getByTestId('pin-chart-chart'), chartName);
  await dialog.getByTestId('pin-chart-confirm').click();
  // not stored yet: the draft shows a placeholder until the save
  await expect(page.getByTestId('pinned-chart-unsaved')).toBeVisible();
  return saveHomescreen(page);
}
