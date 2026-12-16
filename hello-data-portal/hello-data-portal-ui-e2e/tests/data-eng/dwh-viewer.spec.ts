import {
  ADMIN,
  BUSINESS_DOMAIN_ADMIN,
  DATA_DOMAIN_ADMIN,
  DATA_DOMAIN_BUSINESS_SPECIALIST,
  DATA_DOMAIN_EDITOR,
  DATA_DOMAIN_VIEWER,
  expect,
  EXTRA_DATA_DOMAIN_ADMIN,
  openPortalAs,
  test,
  User,
} from '../fixtures';
import {Page} from '@playwright/test';
import {
  CLOUDBEAVER_FOLDER,
  cloudbeaverConnection,
  DM_CONNECTION,
  DWH_CONNECTION,
  expandConnectionsFolder,
  expectNoDataEngEntry,
  EXTRA_DM_CONNECTION,
  openDataMartsViewer,
  openDwhViewer,
  routeCloudbeaver,
  subsystemFrame,
} from '../data-eng';
import {setDefaultDataDomainRoleAsAdmin} from '../superset';

// What each role gets in CloudBeaver: the DWH Viewer needs the portal permission DATA_DWH, the DataMarts Viewer
// DATA_MARTS (both embed the same CloudBeaver). Inside CloudBeaver the sidecar gives HELLODATA_ADMIN the admin team,
// DATA_DOMAIN_ADMIN the DWH and DataMarts teams of the data domain, and editors and business specialists only the
// DataMarts team. Business domain admins are data domain admins of every data domain.
const ROLES: {role: string, user: User, dwhViewer: boolean, connections: string[], cloudbeaverAdmin: boolean}[] = [
  {role: 'HELLODATA_ADMIN', user: ADMIN, dwhViewer: true, connections: [DM_CONNECTION, DWH_CONNECTION], cloudbeaverAdmin: true},
  {role: 'BUSINESS_DOMAIN_ADMIN', user: BUSINESS_DOMAIN_ADMIN, dwhViewer: true, connections: [DM_CONNECTION, DWH_CONNECTION], cloudbeaverAdmin: false},
  {role: 'DATA_DOMAIN_ADMIN', user: DATA_DOMAIN_ADMIN, dwhViewer: true, connections: [DM_CONNECTION, DWH_CONNECTION], cloudbeaverAdmin: false},
  {role: 'DATA_DOMAIN_EDITOR', user: DATA_DOMAIN_EDITOR, dwhViewer: false, connections: [DM_CONNECTION], cloudbeaverAdmin: false},
  {role: 'DATA_DOMAIN_BUSINESS_SPECIALIST', user: DATA_DOMAIN_BUSINESS_SPECIALIST, dwhViewer: false, connections: [DM_CONNECTION], cloudbeaverAdmin: false},
];

const ALL_CONNECTIONS = [DM_CONNECTION, DWH_CONNECTION];

// the role reaches the CloudBeaver sidecar through NATS, so the new connections show up after a few reloads
const ROLE_SYNC_TIMEOUT = 3 * 60_000;

/**
 * Waits until CloudBeaver in the DataMarts Viewer lists the connection of the default data domain, or no longer lists
 * it. With reload, the page is reloaded before each check (the same browser, so with the CloudBeaver session cookie of
 * before); without, the open page has to reload CloudBeaver by itself. The DataMarts connection of the extra data
 * domain stays listed all the time; it is checked first, so the missing connection is not checked on a navigator that
 * has not loaded its connections yet.
 */
async function expectDataMartsConnection(page: Page, listed: boolean, {reload}: {reload: boolean}) {
  await expect(async () => {
    if (reload) {
      await page.reload();
    }
    const cloudbeaver = subsystemFrame(page);
    const extraConnection = cloudbeaverConnection(cloudbeaver, EXTRA_DM_CONNECTION);
    // CloudBeaver may open the folder again by itself, as it was before the reload
    await expect(extraConnection.or(cloudbeaver.locator(`[title="${CLOUDBEAVER_FOLDER}"]`)).first()).toBeVisible({timeout: 60_000});
    if (!await extraConnection.isVisible()) {
      await expandConnectionsFolder(cloudbeaver);
    }
    await expect(extraConnection).toHaveCount(1, {timeout: 10_000});
    await expect(cloudbeaverConnection(cloudbeaver, DM_CONNECTION)).toHaveCount(listed ? 1 : 0, {timeout: 10_000});
  }).toPass({timeout: ROLE_SYNC_TIMEOUT, intervals: [5_000, 10_000]});
}

// the DWH Viewer and the DataMarts Viewer (CloudBeaver) of each role: who gets them, which connections are visible
test.describe('DWH Viewer', () => {
  for (const {role, user, dwhViewer, connections, cloudbeaverAdmin} of ROLES) {
    // the CloudBeaver access of this role
    test.describe(role, () => {
      test.beforeEach(async ({page}) => {
        await openPortalAs(page, user.username, user.password);
        await routeCloudbeaver(page.context(), new URL(page.url()).origin);
      });

      if (dwhViewer) {
        // the user opens the DWH Viewer; CloudBeaver is shown in its iframe and the user is already logged in,
        // without a login prompt of CloudBeaver
        // HELLODATA-855
        test('opens CloudBeaver logged in from the DWH Viewer', async ({page}) => {
          const viewer = await openDwhViewer(page, user);
          const iframe = viewer.locator('#data-warehouse-component iframe');
          await expect(iframe).toHaveAttribute('src', /\/cloudbeaver\/$/);
          // the gateway logs the portal user in (reverse proxy authentication); CloudBeaver has no anonymous access, so
          // it shows its navigator only to a logged-in user, and without the portal user it would ask for its own login
          const cloudbeaver = viewer.frameLocator('#data-warehouse-component iframe');
          await expandConnectionsFolder(cloudbeaver);
          await expect(cloudbeaver.getByText('User password', {exact: true})).toHaveCount(0);
        });

        // the user opens the DWH Viewer and sees exactly the CloudBeaver connections of its role. CloudBeaver grants a
        // connection only to a team whose id matches the one in data-sources-permissions.json exactly (case-sensitive),
        // otherwise it shows "No Connections" to everybody but the admin (regression of the 1.7.2 cloudbeaver chart,
        // which granted the connections to <data domain key>_read_dm instead of the team <DATA DOMAIN KEY>_READ_DM)
        test('sees the connections of its role in the DWH Viewer', async ({page}) => {
          const viewer = await openDwhViewer(page, user);
          const cloudbeaver = viewer.frameLocator('#data-warehouse-component iframe');
          await expandConnectionsFolder(cloudbeaver);
          await expect(cloudbeaver.getByText(/^No Connections/)).toHaveCount(0);
          for (const connection of ALL_CONNECTIONS) {
            await expect(cloudbeaverConnection(cloudbeaver, connection), connection)
              .toHaveCount(connections.includes(connection) ? 1 : 0);
          }
        });
      } else {
        // the user has no DWH Viewer entry in the menu and the page of the DWH Viewer redirects to the forbidden page
        test('has no DWH Viewer', async ({page}) => {
          await expectNoDataEngEntry(page, 'DWH Viewer');
          await page.goto('data-warehouse-viewer');
          await expect(page).toHaveURL(/\/forbidden$/);
        });
      }

      // the user opens the DataMarts Viewer and sees exactly the CloudBeaver connections of its role, no other ones
      test('sees only the connections of its role in the DataMarts Viewer', async ({page}) => {
        const cloudbeaver = await openDataMartsViewer(page);
        await expandConnectionsFolder(cloudbeaver);
        for (const connection of ALL_CONNECTIONS) {
          await expect(cloudbeaverConnection(cloudbeaver, connection), connection)
            .toHaveCount(connections.includes(connection) ? 1 : 0);
        }
      });

      // the connections come from the deployment, CloudBeaver must not be used to create further ones; only the admin
      // team has the admin permission, which adds the connection management to the navigator
      if (!cloudbeaverAdmin) {
        // the user opens the DataMarts Viewer and cannot create a connection, the New Connection button is not there
        test('cannot create connections in CloudBeaver', async ({page}) => {
          const cloudbeaver = await openDataMartsViewer(page);
          await expandConnectionsFolder(cloudbeaver);
          await expect(cloudbeaver.locator('[title="New Connection"]')).toHaveCount(0);
        });
      }
    });
  }

  // the viewer has neither DATA_DWH nor DATA_MARTS (page-access.spec.ts checks the urls of both)
  test.describe('DATA_DOMAIN_VIEWER', () => {
    // the data domain viewer has no DWH Viewer entry in the menu and its page redirects to the forbidden page
    test('has no DWH Viewer', async ({page}) => {
      await openPortalAs(page, DATA_DOMAIN_VIEWER.username, DATA_DOMAIN_VIEWER.password);
      await expectNoDataEngEntry(page, 'DWH Viewer');
      await page.goto('data-warehouse-viewer');
      await expect(page).toHaveURL(/\/forbidden$/);
    });
  });

  // HELLODATA-4254: CloudBeaver takes the teams of a user only when its session logs in, and the session lasts 12 hours
  // (the DataMarts Viewer renews it while it is open). So a user whose role had changed kept the connections of the old
  // role in CloudBeaver, even after reloading the page. The gateway now starts a new CloudBeaver session when the page
  // is loaded with other teams than before, so a reload shows the connections of the new role, and the open viewer
  // reloads CloudBeaver by itself when the profile check of the portal sees new roles.
  test.describe('role change', () => {
    // the admin of the extra data domain has the DataMarts Viewer open, the admin gives it the editor role in the
    // default data domain and it sees the DataMarts connection of the default data domain after reloading the page;
    // after the role is taken away again (NONE, as before the test) the connection is gone after the next reload
    test(`${EXTRA_DATA_DOMAIN_ADMIN.username} sees the DataMarts connections of a changed role after a reload`, async ({page, browser}) => {
      test.setTimeout(3 * ROLE_SYNC_TIMEOUT);
      const user = EXTRA_DATA_DOMAIN_ADMIN;
      try {
        await openPortalAs(page, user.username, user.password);
        await routeCloudbeaver(page.context(), new URL(page.url()).origin);
        const cloudbeaver = await openDataMartsViewer(page);
        await expandConnectionsFolder(cloudbeaver);
        await expect(cloudbeaverConnection(cloudbeaver, EXTRA_DM_CONNECTION)).toHaveCount(1);
        await expect(cloudbeaverConnection(cloudbeaver, DM_CONNECTION)).toHaveCount(0);

        await setDefaultDataDomainRoleAsAdmin(browser, user, 'DATA DOMAIN EDITOR');
        await expectDataMartsConnection(page, true, {reload: true});

        await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
        await expectDataMartsConnection(page, false, {reload: true});
      } finally {
        // leave the user as the other tests expect it, even when a check above failed
        await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
      }
    });

    // the same, but the user leaves the DataMarts Viewer open: the profile check of the portal (every 30 seconds) sees
    // the new roles and the viewer reloads CloudBeaver, which shows the connections of the new role
    test(`${EXTRA_DATA_DOMAIN_ADMIN.username} sees the DataMarts connections of a changed role in the open DataMarts Viewer`, async ({page, browser}) => {
      test.setTimeout(3 * ROLE_SYNC_TIMEOUT);
      const user = EXTRA_DATA_DOMAIN_ADMIN;
      try {
        await openPortalAs(page, user.username, user.password);
        await routeCloudbeaver(page.context(), new URL(page.url()).origin);
        const cloudbeaver = await openDataMartsViewer(page);
        await expandConnectionsFolder(cloudbeaver);
        await expect(cloudbeaverConnection(cloudbeaver, DM_CONNECTION)).toHaveCount(0);

        await setDefaultDataDomainRoleAsAdmin(browser, user, 'DATA DOMAIN EDITOR');
        await expectDataMartsConnection(page, true, {reload: false});

        await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
        await expectDataMartsConnection(page, false, {reload: false});
      } finally {
        // leave the user as the other tests expect it, even when a check above failed
        await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
      }
    });
  });
});
