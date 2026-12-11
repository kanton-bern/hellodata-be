import {Browser} from '@playwright/test';
import {
  ADMIN,
  DATA_DOMAIN_ADMIN,
  DATA_DOMAIN_BUSINESS_SPECIALIST,
  DATA_DOMAIN_EDITOR,
  DATA_DOMAIN_VIEWER,
  expect,
  EXTRA_DATA_DOMAIN_ADMIN,
  openPortalAs,
  selectOption,
  test,
  User,
} from '../fixtures';
import {
  CONTEXT_KEY,
  createFolder,
  DATA_DOMAIN_FOLDER,
  deleteFolder,
  downloadFile,
  expectDataDomainFolderListed,
  expectNoDataEngEntry,
  expectRowAction,
  fileRow,
  FILEBROWSER_SYNC_TIMEOUT,
  openFilebrowser,
  openFolder,
  renameFolder,
  storedObjects,
  uploadFile,
} from '../data-eng';
import {openUserEdit, saveUserEdit, withUser} from '../superset';

/** Logs the admin in in a separate browser context and sets the role of a user in the default data domain. */
async function setDefaultDataDomainRoleAsAdmin(browser: Browser, user: User, role: 'DATA DOMAIN EDITOR' | 'NONE') {
  await withUser(browser, ADMIN, async page => {
    await openUserEdit(page, user);
    await selectOption(page.locator(`p-select#dataDomain-${CONTEXT_KEY}`), role);
    await saveUserEdit(page);
  });
}

// HELLODATA-2004: the Filebrowser is SFTPGo, which shows each data domain the user has a role in as a folder.
// Data domain admins may do everything there, editors may create and rename but not delete, viewers may only read.
test.describe('Filebrowser', () => {
  const RUN_ID = Date.now().toString(36);

  for (const user of [ADMIN, DATA_DOMAIN_ADMIN]) {
    // the user opens the Filebrowser, creates a folder in the data domain folder, renames it, sees it after reopening
    // the folder and deletes it
    test(`${user.username} creates, renames and deletes a folder`, async ({page}) => {
      test.setTimeout(2 * FILEBROWSER_SYNC_TIMEOUT);
      const folder = `e2e-folder-${RUN_ID}-${user === ADMIN ? 'admin' : 'dd-admin'}`;
      await openPortalAs(page, user.username, user.password);
      const filebrowser = await openFilebrowser(page, user);
      await openFolder(filebrowser, DATA_DOMAIN_FOLDER);

      await createFolder(filebrowser, folder);
      await renameFolder(filebrowser, folder, `${folder}-renamed`);
      // the folder is stored in the data domain's bucket, so it is still there after opening the folder again
      await openFolder(filebrowser, DATA_DOMAIN_FOLDER);
      await expect(fileRow(filebrowser, `${folder}-renamed`)).toBeVisible();
      await deleteFolder(filebrowser, `${folder}-renamed`);
    });
  }

  // the data domain editor creates and renames a folder in the Filebrowser but has no delete action; the data domain
  // admin removes the left over folders afterwards
  test(`${DATA_DOMAIN_EDITOR.username} creates and renames a folder, but cannot delete it`, async ({page, browser}) => {
    test.setTimeout(3 * FILEBROWSER_SYNC_TIMEOUT);
    const folder = `e2e-folder-${RUN_ID}-editor`;
    await openPortalAs(page, DATA_DOMAIN_EDITOR.username, DATA_DOMAIN_EDITOR.password);
    const filebrowser = await openFilebrowser(page, DATA_DOMAIN_EDITOR);
    await openFolder(filebrowser, DATA_DOMAIN_FOLDER);
    try {
      await createFolder(filebrowser, folder);
      await renameFolder(filebrowser, folder, `${folder}-renamed`);
      await expectRowAction(filebrowser, `${folder}-renamed`, 'delete', false);
    } finally {
      // the editor cannot clean up, so the data domain admin deletes what is left
      await withUser(browser, DATA_DOMAIN_ADMIN, async adminPage => {
        const adminFilebrowser = await openFilebrowser(adminPage, DATA_DOMAIN_ADMIN);
        await openFolder(adminFilebrowser, DATA_DOMAIN_FOLDER);
        for (const name of [folder, `${folder}-renamed`]) {
          if (await fileRow(adminFilebrowser, name).count() > 0) {
            await deleteFolder(adminFilebrowser, name);
          }
        }
      });
    }
  });

  // the data domain admin uploads a csv file into a new folder of the data domain and downloads it again with the same
  // content; the file is stored in the bucket of the default data domain, not in the one of another data domain
  test(`${DATA_DOMAIN_ADMIN.username} uploads and downloads a file`, async ({page}) => {
    test.setTimeout(2 * FILEBROWSER_SYNC_TIMEOUT);
    const folder = `e2e-upload-${RUN_ID}`;
    const file = `e2e-file-${RUN_ID}.csv`;
    const content = `id;name\n1;${RUN_ID}\n`;
    await openPortalAs(page, DATA_DOMAIN_ADMIN.username, DATA_DOMAIN_ADMIN.password);
    const filebrowser = await openFilebrowser(page, DATA_DOMAIN_ADMIN);
    await openFolder(filebrowser, DATA_DOMAIN_FOLDER);
    await createFolder(filebrowser, folder);
    try {
      // the new folder is empty, so SFTPGo shows its upload drop zone
      await openFolder(filebrowser, `${DATA_DOMAIN_FOLDER}/${folder}`);
      await uploadFile(filebrowser, file, content);
      await openFolder(filebrowser, `${DATA_DOMAIN_FOLDER}/${folder}`);
      await expect(fileRow(filebrowser, file)).toBeVisible();

      expect(await downloadFile(filebrowser, file)).toBe(content);

      // the data domain folder is the bucket of the data domain (HELLADATA_S3_CONNECTIONS_0_BUCKET of the sftpgo sidecar)
      const stored = storedObjects(file);
      if (stored !== undefined) {
        expect(stored, 'the file is stored once, in the bucket of the default data domain')
          .toEqual([`/data/default-data-domain/${folder}/${file}`]);
      }

      await deleteFolder(filebrowser, file);
    } finally {
      await openFolder(filebrowser, DATA_DOMAIN_FOLDER);
      if (await fileRow(filebrowser, folder).count() > 0) {
        await deleteFolder(filebrowser, folder);
      }
    }
  });

  // the admin gives the admin of the extra data domain the editor role in the default data domain: the sidecar adds the
  // user to the SFTPGo group of the data domain and the Filebrowser lists its folder; taking the role away again
  // (NONE, as before the test) removes the user from the group and the folder from the Filebrowser
  test(`${EXTRA_DATA_DOMAIN_ADMIN.username} sees the default data domain folder only while having a role there`, async ({page, browser}) => {
    test.setTimeout(6 * FILEBROWSER_SYNC_TIMEOUT);
    const user = EXTRA_DATA_DOMAIN_ADMIN;
    try {
      await setDefaultDataDomainRoleAsAdmin(browser, user, 'DATA DOMAIN EDITOR');
      await openPortalAs(page, user.username, user.password);
      await expectDataDomainFolderListed(page, user, DATA_DOMAIN_FOLDER, true);

      await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
      await expectDataDomainFolderListed(page, user, DATA_DOMAIN_FOLDER, false);
    } finally {
      // leave the user as the other tests expect it, even when a check above failed
      await setDefaultDataDomainRoleAsAdmin(browser, user, 'NONE');
    }
  });

  // the Filebrowser needs the DATA_FILEBROWSER permission, which viewers and business specialists do not have
  for (const user of [DATA_DOMAIN_BUSINESS_SPECIALIST, DATA_DOMAIN_VIEWER]) {
    // the user has no Filebrowser entry in the menu
    test(`${user.username} has no Filebrowser`, async ({page}) => {
      await openPortalAs(page, user.username, user.password);
      await expectNoDataEngEntry(page, 'Filebrowser');
    });
  }
});
