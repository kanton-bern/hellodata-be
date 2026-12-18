import {DATA_DOMAIN_ADMIN, expect, EXTRA_DATA_DOMAIN_ADMIN, openPortalAs, test} from '../fixtures';
import {DATA_DOMAIN, setDefaultDataDomainRoleAsAdmin, SHOWCASE_DASHBOARD} from '../superset';
import {CONTEXT_KEY, EXTRA_CONTEXT_KEY} from '../instance';
import {portalApiOf} from '../user-audit';
import {
  addFavourite,
  addWidget,
  chartInfo,
  dashboardCharts,
  homescreenWidget,
  myDashboards,
  pickOption,
  pinChart,
  pinChartFromDialog,
  resetHomescreen,
  saveHomescreen,
  shownWidgetTypes,
  startCustomising,
  waitForHomescreen
} from '../homescreen';

// The personal homescreen: the default layout is today's home, the user customises it in an edit mode, the server keeps it
// per user, and two windows cannot silently overwrite each other's changes.
test.describe('Homescreen', () => {
  const USER = DATA_DOMAIN_ADMIN;

  test.beforeEach(() => {
    resetHomescreen(USER.username);
  });

  test('shows the tiles of the former home page in the same order by default', async ({page}) => {
    await openPortalAs(page, USER.username, USER.password);
    await waitForHomescreen(page);

    expect(await shownWidgetTypes(page)).toEqual(['DASHBOARDS', 'EXTERNAL_DASHBOARDS', 'DATA_MARTS', 'LINEAGE', 'FAQ', 'DOCUMENTATION']);
    await startCustomising(page);
    await expect(page.getByTestId('homescreen-undo')).toHaveCount(0);
  });

  test('keeps a saved layout after a reload, and undo brings back the previous one', async ({page}) => {
    await openPortalAs(page, USER.username, USER.password);
    await waitForHomescreen(page);
    await startCustomising(page);
    await addWidget(page, 'Favourites');
    await page.getByTestId('widget-remove-FAQ').click();
    expect((await saveHomescreen(page)).status()).toBe(200);

    await page.reload();
    await waitForHomescreen(page);
    await expect(homescreenWidget(page, 'FAVOURITES')).toBeVisible();
    await expect(homescreenWidget(page, 'FAQ')).toHaveCount(0);

    // undo lives in the edit mode, and the edit mode stays open with the restored layout
    await startCustomising(page);
    await page.getByTestId('homescreen-undo').click();
    await expect(homescreenWidget(page, 'FAQ')).toBeVisible();
    await expect(homescreenWidget(page, 'FAVOURITES')).toHaveCount(0);
  });

  test('cancel discards the changes, and the dashboards widget cannot be removed', async ({page}) => {
    await openPortalAs(page, USER.username, USER.password);
    await waitForHomescreen(page);
    await startCustomising(page);
    await expect(page.getByTestId('widget-remove-DASHBOARDS')).toHaveCount(0);
    await page.getByTestId('widget-remove-LINEAGE').click();
    await expect(homescreenWidget(page, 'LINEAGE')).toHaveCount(0);

    await page.getByTestId('homescreen-cancel').click();
    await expect(homescreenWidget(page, 'LINEAGE')).toBeVisible();
    await expect(page.getByTestId('homescreen-customise')).toBeVisible();
  });

  // a pinned chart is shown live from Superset in a frame, as the user
  test('a chart pinned from the dialog shows the live chart on the homescreen with its dashboard, and can be removed while customising',
    async ({page, request}) => {
      test.setTimeout(180_000);
      await openPortalAs(page, USER.username, USER.password);
      await waitForHomescreen(page);
      const api = await portalApiOf(page);
      const showcase = (await myDashboards(request, api)).find(dashboard => dashboard.dashboardTitle === SHOWCASE_DASHBOARD);
      expect(showcase, SHOWCASE_DASHBOARD).toBeDefined();
      const [chart] = await dashboardCharts(request, api, showcase!);
      expect(chart, 'a chart on the showcase dashboard').toBeDefined();

      expect((await pinChartFromDialog(page, SHOWCASE_DASHBOARD, chart.name)).status()).toBe(200);

      const tile = homescreenWidget(page, 'CHART');
      await expect(tile).toBeVisible();
      // a new chart lands at the first free spot, often below the fold, and its tile only loads once in view
      await tile.scrollIntoViewIfNeeded();
      await expect(tile.getByTestId('pinned-chart-dashboard')).toHaveText(SHOWCASE_DASHBOARD);
      // only the chart of Superset's Explore page, after the shared Superset login of the instance
      const frame = tile.getByTestId('pinned-chart-frame');
      await expect(frame).toHaveAttribute('src', new RegExp(`/explore/\\?slice_id=${chart.id}&standalone=1&_l_=`));
      await expect(tile.getByTestId('pinned-chart-loading')).toBeHidden({timeout: 60_000});
      await expect(frame).toBeVisible();
      // the chart itself, not Superset's login page
      await expect(tile.frameLocator('[data-testid="pinned-chart-frame"]').locator('[data-test="slice-container"]').first())
        .toBeVisible({timeout: 60_000});
      // the reload button gets fresh data: Superset runs the query again instead of using its cache
      await tile.getByTestId('pinned-chart-reload').click();
      await expect(frame).toHaveAttribute('src', /&force=1&_r_=1$/);
      await expect(tile.getByTestId('pinned-chart-loading')).toBeHidden({timeout: 60_000});
      await expect(tile.frameLocator('[data-testid="pinned-chart-frame"]').locator('[data-test="slice-container"]').first())
        .toBeVisible({timeout: 60_000});

      await page.reload();
      await waitForHomescreen(page);
      await expect(homescreenWidget(page, 'CHART')).toBeVisible();
      // the same chart cannot be pinned twice
      await startCustomising(page);
      await page.getByTestId('homescreen-pin-chart').click();
      const dialog = page.getByTestId('pin-chart-dialog');
      await pickOption(dialog.getByTestId('pin-chart-dashboard'), SHOWCASE_DASHBOARD);
      await pickOption(dialog.getByTestId('pin-chart-chart'), chart.name);
      await expect(dialog.getByTestId('pin-chart-already')).toBeVisible();
      await expect(dialog.getByTestId('pin-chart-confirm').getByRole('button')).toBeDisabled();
      // Escape is taken by the focused select, and the test id sits on the dialog host, which never has a box
      await dialog.getByTestId('pin-chart-cancel').click();
      await expect(page.getByRole('dialog', {name: 'Pin a chart'})).toBeHidden();

      // still in the edit mode the pin dialog was opened from
      await page.getByTestId('widget-remove-CHART').click();
      expect((await saveHomescreen(page)).status()).toBe(200);
      await expect(homescreenWidget(page, 'CHART')).toHaveCount(0);
    });

  // each shown chart loads Superset on every home visit, so the server keeps it to 4 shown charts
  test('at most 4 charts can be shown, and each one tells the tile where to load the live chart from', async ({page, request}) => {
    await openPortalAs(page, USER.username, USER.password);
    await waitForHomescreen(page);
    const api = await portalApiOf(page);
    const showcase = (await myDashboards(request, api)).find(dashboard => dashboard.dashboardTitle === SHOWCASE_DASHBOARD);
    expect(showcase, SHOWCASE_DASHBOARD).toBeDefined();
    const charts = await dashboardCharts(request, api, showcase!);
    test.skip(charts.length < 5, `${SHOWCASE_DASHBOARD} has fewer than 5 charts`);
    const pin = (chartId: number) => pinChart(request, api, {instanceName: showcase!.instanceName, dashboardId: showcase!.id, chartId});

    for (const chart of charts.slice(0, 4)) {
      expect((await pin(chart.id)).status()).toBe(200);
    }
    const full = await pin(charts[4].id);
    expect(full.status()).toBe(400);

    const homescreen = await (await request.get(`${api.url}/homescreen`, {headers: {Authorization: api.authorization}})).json();
    expect(homescreen.maxVisibleCharts).toBe(4);
    const [first] = homescreen.layout.widgets.filter((widget: {type: string}) => widget.type === 'CHART');
    const info = await chartInfo(request, api, first.id);
    expect(info.status()).toBe(200);
    expect(info.headers()['cache-control']).toContain('no-store');
    const body = await info.json();
    expect(body.chartId).toBe(first.chart.chartId);
    expect(body.instanceUrl).toMatch(/^https?:\/\/.+\/$/);

    await page.reload();
    await waitForHomescreen(page);
    await expect(homescreenWidget(page, 'CHART')).toHaveCount(4);
  });

  test('a starred dashboard shows up in the favourites widget and opens from there', async ({page}) => {
    await openPortalAs(page, USER.username, USER.password);
    await waitForHomescreen(page);
    await startCustomising(page);
    await addWidget(page, 'Favourites');
    await saveHomescreen(page);
    const favourites = homescreenWidget(page, 'FAVOURITES');
    await expect(favourites.getByTestId('favourites-empty')).toBeVisible();

    const showcaseRow = homescreenWidget(page, 'DASHBOARDS').getByRole('row')
      .filter({has: page.getByRole('cell', {name: SHOWCASE_DASHBOARD, exact: true})});
    await showcaseRow.getByTestId('favourite-star').click();
    await expect(favourites.getByRole('link', {name: SHOWCASE_DASHBOARD})).toBeVisible();

    await page.reload();
    await waitForHomescreen(page);
    await favourites.getByRole('link', {name: SHOWCASE_DASHBOARD}).click();
    await expect(page).toHaveURL(/\/my-dashboards\/detail\//);
  });

  // two windows of the same user, each signed in on its own: a second tab of one browser context loses the portal session
  // to the sign-in page, which has nothing to do with the homescreen
  test('a save from a second window that loaded the old layout is refused instead of overwriting', async ({browser}) => {
    const contexts = [await browser.newContext(), await browser.newContext()];
    try {
      const [first, second] = await Promise.all(contexts.map(context => context.newPage()));
      for (const page of [first, second]) {
        await openPortalAs(page, USER.username, USER.password);
        await waitForHomescreen(page);
        await startCustomising(page);
      }

      await addWidget(first, 'Recently used');
      expect((await saveHomescreen(first)).status()).toBe(200);
      await addWidget(second, 'Favourites');
      expect((await saveHomescreen(second)).status()).toBe(409);

      const conflict = second.getByRole('dialog', {name: 'Homescreen changed elsewhere'});
      await expect(conflict).toBeVisible();
      await conflict.getByRole('button', {name: 'Reload'}).click();
      await expect(conflict).toBeHidden();
      await expect(homescreenWidget(second, 'RECENT')).toBeVisible();
      await expect(homescreenWidget(second, 'FAVOURITES')).toHaveCount(0);
    } finally {
      await Promise.all(contexts.map(context => context.close()));
    }
  });
});

// The data marts of a data domain are opened in CloudBeaver, which gives them only to its admins, editors and business
// specialists: a viewer of the data domain is not offered them on the homescreen, neither in the Data Marts widget nor
// as a favourite.
test.describe('Homescreen data marts', () => {
  const USER = EXTRA_DATA_DOMAIN_ADMIN;
  const EXTRA_DATA_DOMAIN = 'Extra Data Domain';

  test.beforeEach(() => {
    resetHomescreen(USER.username);
  });

  test(`${USER.username} as a viewer of the ${DATA_DOMAIN} sees only the data marts of its own data domain`, async ({browser, page, request}) => {
    test.setTimeout(240_000);
    try {
      await setDefaultDataDomainRoleAsAdmin(browser, USER, 'DATA DOMAIN VIEWER');

      await openPortalAs(page, USER.username, USER.password);
      await waitForHomescreen(page);
      const dataMarts = homescreenWidget(page, 'DATA_MARTS');
      await expect(dataMarts).toContainText(EXTRA_DATA_DOMAIN);
      await expect(dataMarts).not.toContainText(DATA_DOMAIN);

      const api = await portalApiOf(page);
      const foreign = await addFavourite(request, api, {type: 'DATA_MART', contextKey: CONTEXT_KEY, refId: CONTEXT_KEY});
      expect(foreign.status()).toBe(403);
      const own = await addFavourite(request, api, {type: 'DATA_MART', contextKey: EXTRA_CONTEXT_KEY, refId: EXTRA_CONTEXT_KEY});
      expect(own.ok()).toBe(true);
    } finally {
      await setDefaultDataDomainRoleAsAdmin(browser, USER, 'NONE');
      resetHomescreen(USER.username);
    }
  });
});
