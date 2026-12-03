import {
  ADMIN,
  DATA_DOMAIN_ADMIN,
  DATA_DOMAIN_VIEWER,
  expect,
  EXTRA_DATA_DOMAIN_ADMIN,
  EXTRA_DATA_DOMAIN_VIEWER,
  expectOnlyDataDomain,
  openMenu,
  openPortalAs,
  test,
  User,
} from '../fixtures';
import {
  addDag,
  cloudbeaverConnection,
  CONTEXT_KEY,
  DM_CONNECTION,
  DWH_CONNECTION,
  expandConnectionsFolder,
  expectPipelines,
  EXTRA_DM_CONNECTION,
  EXTRA_DWH_CONNECTION,
  openDataMartsViewer,
  PIPELINE_SYNC_TIMEOUT,
  removeDag,
  routeCloudbeaver,
} from '../data-eng';
import {DATA_DOMAIN, dashboardRow, expectDashboardListed, SHOWCASE_DASHBOARD, withUser} from '../superset';
import {addFavourite, dashboardCharts, myDashboards, pinChart} from '../homescreen';
import {portalApiOf} from '../user-audit';
import {EXTRA_CONTEXT_KEY} from '../instance';

const EXTRA_DATA_DOMAIN = 'Extra Data Domain';

// A user with a role in one data domain sees nothing of another one: neither in the data domain selector, nor its
// dashboards, its DAGs or its CloudBeaver connections. The e2e installation has the Default Data Domain with Superset and
// the Extra Data Domain without (compose-override.yaml), and both share Airflow and CloudBeaver.
test.describe('Data domain isolation', () => {
  const DOMAINS: {name: string, admin: User, ownConnections: string[], foreignConnections: string[],
    foreignDataDomain: string}[] = [
    {
      name: DATA_DOMAIN, admin: DATA_DOMAIN_ADMIN,
      ownConnections: [DM_CONNECTION, DWH_CONNECTION], foreignConnections: [EXTRA_DM_CONNECTION, EXTRA_DWH_CONNECTION],
      foreignDataDomain: EXTRA_DATA_DOMAIN,
    },
    {
      name: EXTRA_DATA_DOMAIN, admin: EXTRA_DATA_DOMAIN_ADMIN,
      ownConnections: [EXTRA_DM_CONNECTION, EXTRA_DWH_CONNECTION], foreignConnections: [DM_CONNECTION, DWH_CONNECTION],
      foreignDataDomain: DATA_DOMAIN,
    },
  ];

  for (const {name, admin, ownConnections, foreignConnections, foreignDataDomain} of DOMAINS) {
    // checks that the admin of this data domain sees only its own data and nothing of the other one
    test.describe(name, () => {
      // the data domain admin has a role in this data domain only: the selector shows it and offers nothing to choose,
      // so neither the other data domain
      // HELLODATA-662
      test(`${admin.username} cannot choose the ${foreignDataDomain}`, async ({page}) => {
        await openPortalAs(page, admin.username, admin.password);
        await expectOnlyDataDomain(page, name);
        await expect(page.getByRole('menuitem', {name: foreignDataDomain, exact: true})).toHaveCount(0);
      });

      // the data domain admin opens the Data Marts viewer (CloudBeaver); the connections of its data domain are listed,
      // the ones of the other data domain are not
      test(`${admin.username} sees only the CloudBeaver connections of its data domain`, async ({page}) => {
        await openPortalAs(page, admin.username, admin.password);
        await routeCloudbeaver(page.context(), new URL(page.url()).origin);
        const cloudbeaver = await openDataMartsViewer(page);
        await expandConnectionsFolder(cloudbeaver);
        for (const connection of ownConnections) {
          await expect(cloudbeaverConnection(cloudbeaver, connection), connection).toHaveCount(1);
        }
        for (const connection of foreignConnections) {
          await expect(cloudbeaverConnection(cloudbeaver, connection), connection).toHaveCount(0);
        }
      });
    });
  }

  // only the Default Data Domain has Superset, so its dashboards must not leak into the other one
  test(`${EXTRA_DATA_DOMAIN_ADMIN.username} sees no dashboards of the ${DATA_DOMAIN}`, async ({page}) => {
    await openPortalAs(page, EXTRA_DATA_DOMAIN_ADMIN.username, EXTRA_DATA_DOMAIN_ADMIN.password);
    await expectDashboardListed(page, false, 10_000);
    await expect(dashboardRow(page)).toHaveCount(0);
    const drawer = await openMenu(page, 'Dashboards');
    await expect(drawer.getByRole('button', {name: DATA_DOMAIN, exact: true})).toHaveCount(0);
    await expect(drawer.getByRole('button', {name: SHOWCASE_DASHBOARD, exact: true})).toHaveCount(0);
  });

  // a homescreen favourite is checked against what the user may see: the dashboard of another data domain is refused,
  // even with its exact ids
  test(`${EXTRA_DATA_DOMAIN_ADMIN.username} cannot add a dashboard of the ${DATA_DOMAIN} to its favourites`, async ({browser, page, request}) => {
    const showcase = await withUser(browser, DATA_DOMAIN_ADMIN, async ownerPage => {
      const dashboards = await myDashboards(request, await portalApiOf(ownerPage));
      return dashboards.find(dashboard => dashboard.dashboardTitle === SHOWCASE_DASHBOARD);
    });
    expect(showcase, SHOWCASE_DASHBOARD).toBeDefined();

    await openPortalAs(page, EXTRA_DATA_DOMAIN_ADMIN.username, EXTRA_DATA_DOMAIN_ADMIN.password);
    const response = await addFavourite(request, await portalApiOf(page), {
      type: 'DASHBOARD', contextKey: showcase!.contextKey, instanceName: showcase!.instanceName, refId: String(showcase!.id),
    });
    expect(response.status()).toBe(403);
  });

  // pinning a chart is checked the same way: the chart of a dashboard of another data domain is refused
  test(`${EXTRA_DATA_DOMAIN_ADMIN.username} cannot pin a chart of the ${DATA_DOMAIN} to its homescreen`, async ({browser, page, request}) => {
    const target = await withUser(browser, DATA_DOMAIN_ADMIN, async ownerPage => {
      const api = await portalApiOf(ownerPage);
      const showcase = (await myDashboards(request, api)).find(dashboard => dashboard.dashboardTitle === SHOWCASE_DASHBOARD);
      expect(showcase, SHOWCASE_DASHBOARD).toBeDefined();
      const [chart] = await dashboardCharts(request, api, showcase!);
      return {instanceName: showcase!.instanceName, dashboardId: showcase!.id, chartId: chart.id};
    });

    await openPortalAs(page, EXTRA_DATA_DOMAIN_ADMIN.username, EXTRA_DATA_DOMAIN_ADMIN.password);
    const response = await pinChart(request, await portalApiOf(page), target);
    expect(response.status()).toBe(403);
  });
});

// The DAGs of a data domain are listed only to its users, in the Airflow of the Playwright project (the @airflow tag
// runs it for each Airflow): each data domain gets a DAG of its own (tagged PROD, the only DAGs the portal lists).
test.describe('Data domain isolation of the DAGs', {tag: '@airflow'}, () => {
  // the status panel shows the first 20 characters of a DAG id, so keep them short
  const RUN_ID = Date.now().toString(36);
  const DEFAULT_DAG = `e2e_dd_${RUN_ID}`;
  const EXTRA_DAG = `e2e_xd_${RUN_ID}`;

  test.beforeAll(async ({browser, airflowVersion}) => {
    test.setTimeout(PIPELINE_SYNC_TIMEOUT + 60_000);
    addDag(airflowVersion, CONTEXT_KEY, DEFAULT_DAG);
    addDag(airflowVersion, EXTRA_CONTEXT_KEY, EXTRA_DAG);
    // the admin sees the DAGs of every data domain, so this waits until both are published
    const page = await browser.newPage();
    try {
      await openPortalAs(page, ADMIN.username, ADMIN.password);
      await expectPipelines(page, airflowVersion, {listed: [DEFAULT_DAG, EXTRA_DAG]});
    } finally {
      await page.close();
    }
  });

  test.afterAll(({airflowVersion}) => {
    removeDag(airflowVersion, CONTEXT_KEY, DEFAULT_DAG);
    removeDag(airflowVersion, EXTRA_CONTEXT_KEY, EXTRA_DAG);
  });

  const DOMAINS: {name: string, admin: User, viewer: User, ownDags: string[], foreignDags: string[]}[] = [
    {
      name: DATA_DOMAIN, admin: DATA_DOMAIN_ADMIN, viewer: DATA_DOMAIN_VIEWER,
      ownDags: [DEFAULT_DAG], foreignDags: [EXTRA_DAG],
    },
    {
      name: EXTRA_DATA_DOMAIN, admin: EXTRA_DATA_DOMAIN_ADMIN, viewer: EXTRA_DATA_DOMAIN_VIEWER,
      ownDags: [EXTRA_DAG], foreignDags: [DEFAULT_DAG],
    },
  ];

  for (const {name, admin, viewer, ownDags, foreignDags} of DOMAINS) {
    // checks that the admin and the viewer of this data domain see only its own DAGs and none of the other one
    test.describe(name, () => {
      // the data domain admin opens the pipelines status; the DAGs of its data domain are listed, not of the other
      // data domain
      test(`${admin.username} sees only the DAGs of its data domain`, async ({page, airflowVersion}) => {
        // the DAGs were published before (beforeAll), but the Airflow sidecar republishes them every minute
        test.setTimeout(PIPELINE_SYNC_TIMEOUT + 60_000);
        await openPortalAs(page, admin.username, admin.password);
        await expectPipelines(page, airflowVersion, {listed: ownDags, notListed: foreignDags});
      });

      // the data domain viewer opens the pipelines status; the DAGs of its data domain are listed, not of the other
      // data domain
      test(`${viewer.username} sees only the DAGs of its data domain`, async ({page, airflowVersion}) => {
        // the DAGs were published before (beforeAll), but the Airflow sidecar republishes them every minute
        test.setTimeout(PIPELINE_SYNC_TIMEOUT + 60_000);
        await openPortalAs(page, viewer.username, viewer.password);
        await expectPipelines(page, airflowVersion, {listed: ownDags, notListed: foreignDags});
      });
    });
  }
});
