import {DATA_DOMAIN_ADMIN, expect, openPortalAs, test} from '../fixtures';
import {SHOWCASE_DASHBOARD} from '../superset';
import {
  addWidget,
  homescreenWidget,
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
