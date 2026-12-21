import {ADMIN, errorToasts, expect, EXTRA_DATA_DOMAIN_ADMIN, navigate, openPortalAs, test} from '../fixtures';
import {DATA_DOMAIN, setDefaultDataDomainRoleAsAdmin} from '../superset';

// the admin opens the administration pages from the menu and the home page shows its panels without errors
// which menu entries each role sees is covered by administration/roles.spec.ts
test.describe('Navigation', () => {
  const adminPages = [
    {item: 'User management', url: /\/user-management$/, heading: 'Users management'},
    {item: 'Portal role management', url: /\/roles-management$/, heading: 'Portal roles management'},
    {item: 'Notifications', url: /\/announcements-management$/, heading: 'Notifications management'},
    {item: 'FAQ management', url: /\/faq-management$/, heading: 'FAQ management'},
    {item: 'Documentation management', url: /\/documentation-management$/, heading: 'Documentation management'},
  ];

  for (const {item, url, heading} of adminPages) {
    // the admin opens this entry of the Administration menu; the page url changes and its heading is shown
    test(`administration menu opens ${item}`, async ({adminPage: page}) => {
      await navigate(page, 'Administration', item);
      await expect(page).toHaveURL(url);
      await expect(page.getByRole('heading', {name: heading, exact: true})).toBeVisible();
    });
  }

  // the admin sees the overview panels on the home page: dashboards, external dashboards, data marts, lineage, FAQ and
  // documentation
  test('home page shows the overview panels', async ({adminPage: page}) => {
    const main = page.locator('#mainContentDiv');
    for (const panel of ['Dashboards', 'External dashboards', 'Data Marts', 'Lineage', 'FAQ', 'Documentation']) {
      await expect(main.getByText(panel, {exact: true}).first()).toBeVisible();
    }
  });

  // the admin opens the home page; the request for the lineage docs succeeds and no error message is shown
  test('home page loads the lineage docs without errors', async ({page}) => {
    // the docs url is published by the dbt-docs sidecar, so the request starts some time after the page loaded
    const docsRequest = page.waitForRequest(/\/api\/projects-docs$/, {timeout: 45_000});
    await openPortalAs(page, ADMIN.username, ADMIN.password);
    const response = await (await docsRequest).response();
    expect(response?.ok(), 'GET .../api/projects-docs failed').toBe(true);
    await expect(errorToasts(page)).toHaveCount(0);
  });
});

// The data marts of a data domain are opened in CloudBeaver, which gives them only to its admins, editors and business
// specialists: the Data Marts panel of the home page does not offer them to a viewer of the data domain.
test.describe('Home page data marts', () => {
  const USER = EXTRA_DATA_DOMAIN_ADMIN;

  test(`${USER.username} as a viewer of the ${DATA_DOMAIN} sees only the data marts of its own data domain`, async ({browser, page}) => {
    test.setTimeout(240_000);
    try {
      await setDefaultDataDomainRoleAsAdmin(browser, USER, 'DATA DOMAIN VIEWER');

      await openPortalAs(page, USER.username, USER.password);
      const dataMarts = page.locator('app-dm');
      await expect(dataMarts).toContainText('Extra Data Domain');
      await expect(dataMarts).not.toContainText(DATA_DOMAIN);
    } finally {
      await setDefaultDataDomainRoleAsAdmin(browser, USER, 'NONE');
    }
  });
});
