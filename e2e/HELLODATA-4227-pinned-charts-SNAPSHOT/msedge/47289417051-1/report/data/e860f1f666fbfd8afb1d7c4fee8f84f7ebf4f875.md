# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: portal/homescreen.spec.ts >> Homescreen >> a chart pinned from the dialog shows its image on the homescreen with its dashboard, and can be removed while customising
- Location: tests/portal/homescreen.spec.ts:67:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('homescreen-widget-CHART').getByTestId('pinned-chart-image')
Expected: visible
Timeout: 20000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('homescreen-widget-CHART').getByTestId('pinned-chart-image') with timeout 20000ms
  - waiting for getByTestId('homescreen-widget-CHART').getByTestId('pinned-chart-image')


Call Log:
- Timeout 90000ms exceeded while waiting on the predicate
```

# Page snapshot

```yaml
- generic [ref=f4e3]:
  - generic [ref=f4e4]:
    - generic [ref=f4e5]:
      - img "logo" [ref=f4e6] [cursor=pointer]
      - generic: HelloDATA BE
    - list "Main navigation" [ref=f4e7]:
      - listitem [ref=f4e8]:
        - button "Dashboards" [ref=f4e9] [cursor=pointer]
      - listitem [ref=f4e12]:
        - button "Lineage" [ref=f4e13] [cursor=pointer]
      - listitem [ref=f4e16]:
        - button "Data Marts" [ref=f4e17] [cursor=pointer]
      - listitem [ref=f4e20]:
        - button "Data Eng." [ref=f4e21] [cursor=pointer]
      - listitem [ref=f4e24]:
        - button "Administration" [ref=f4e25] [cursor=pointer]
    - button [ref=f4e28] [cursor=pointer]
  - navigation "Sub navigation"
  - generic [ref=f4e30]:
    - progressbar [ref=f4e31]
    - generic [ref=f4e32]:
      - generic [ref=f4e33]:
        - generic [ref=f4e34]:
          - generic [ref=f4e35]:
            - generic [ref=f4e36]:
              - text: HelloDATA BE Portal
              - subscript: PREVIEW
            - generic: HelloDATA Product Development
          - generic [ref=f4e37]: Default Data Domain
        - generic [ref=f4e41]:
          - generic [ref=f4e42]:
            - generic [ref=f4e43] [cursor=pointer]: DE
            - generic [ref=f4e44]: "|"
            - generic [ref=f4e45] [cursor=pointer]: EN
            - generic [ref=f4e46]: "|"
            - generic [ref=f4e47] [cursor=pointer]: FR
          - generic [ref=f4e48] [cursor=pointer]: default-data-domain-admin@hellodata.ch
      - navigation [ref=f4e54]:
        - list [ref=f4e55]:
          - listitem [ref=f4e56]:
            - link [ref=f4e57] [cursor=pointer]:
              - /url: /app/home
    - generic [ref=f4e62]:
      - generic [ref=f4e63]:
        - generic [ref=f4e64]:
          - button "Undo last change" [ref=f4e66] [cursor=pointer]
          - button "Pin a chart" [ref=f4e70] [cursor=pointer]
          - button "Customise" [ref=f4e74] [cursor=pointer]
        - generic [ref=f4e77]:
          - generic [ref=f4e85]:
            - generic [ref=f4e87]:
              - heading "Dashboards" [level=5] [ref=f4e88]
              - generic [ref=f4e89]:
                - button "Clear" [ref=f4e91] [cursor=pointer]
                - textbox "Search" [ref=f4e96]
            - table [ref=f4e98]:
              - rowgroup [ref=f4e99]:
                - row [ref=f4e100]:
                  - columnheader [ref=f4e101]
                  - columnheader [ref=f4e102] [cursor=pointer]
                  - columnheader [ref=f4e110] [cursor=pointer]
              - rowgroup [ref=f4e118]:
                - row [ref=f4e119] [cursor=pointer]:
                  - cell [ref=f4e120]:
                    - button "Add to favourites" [ref=f4e125]
                  - cell "Default Data Domain" [ref=f4e127]
                  - cell "HD-Showcase Tierstatistik" [ref=f4e128]
            - generic [ref=f4e129]:
              - generic [ref=f4e130]: 1 of 1
              - button "First Page"
              - button "Previous Page" [disabled]
              - button "1" [ref=f4e132] [cursor=pointer]
              - button "Next Page" [disabled]
              - button "Last Page" [disabled]
              - generic [ref=f4e133] [cursor=pointer]:
                - combobox "Rows per page" [ref=f4e134]: "5"
                - button "dropdown trigger" [ref=f4e135]
          - generic [ref=f4e146]:
            - generic [ref=f4e148]:
              - heading "External dashboards" [level=5] [ref=f4e149]
              - generic [ref=f4e150]:
                - button "Clear" [ref=f4e152] [cursor=pointer]
                - textbox "Search" [ref=f4e157]
            - table [ref=f4e159]:
              - rowgroup [ref=f4e160]:
                - row [ref=f4e161]:
                  - columnheader [ref=f4e162]
                  - columnheader [ref=f4e163] [cursor=pointer]
                  - columnheader [ref=f4e171] [cursor=pointer]
              - rowgroup
            - generic [ref=f4e179]:
              - generic [ref=f4e180]: 0 of 0
              - button "First Page"
              - button "Previous Page" [disabled]
              - button "Next Page" [disabled]
              - button "Last Page" [disabled]
              - generic:
                - combobox "Rows per page" [disabled]: "10"
                - button "dropdown trigger"
          - generic [ref=f4e187]:
            - heading "Data Marts" [level=5] [ref=f4e190]
            - table [ref=f4e192]:
              - rowgroup [ref=f4e193]:
                - row [ref=f4e194]:
                  - columnheader [ref=f4e195]
                  - columnheader [ref=f4e196] [cursor=pointer]
                  - columnheader [ref=f4e204] [cursor=pointer]
              - rowgroup [ref=f4e212]:
                - row [ref=f4e213] [cursor=pointer]:
                  - cell [ref=f4e214]
                  - cell "Default Data Domain" [ref=f4e216]
                  - cell "DataMarts Viewer" [ref=f4e217]
            - generic [ref=f4e218]:
              - generic [ref=f4e219]: 1 of 1
              - button "First Page"
              - button "Previous Page" [disabled]
              - button "1" [ref=f4e221] [cursor=pointer]
              - button "Next Page" [disabled]
              - button "Last Page" [disabled]
          - generic [ref=f4e229]:
            - heading "Lineage" [level=5] [ref=f4e232]
            - table [ref=f4e234]:
              - rowgroup [ref=f4e235]:
                - row [ref=f4e236]:
                  - columnheader [ref=f4e237]
                  - columnheader [ref=f4e238] [cursor=pointer]
                  - columnheader [ref=f4e246] [cursor=pointer]
              - rowgroup
            - generic [ref=f4e254]:
              - generic [ref=f4e255]: 0 of 0
              - button "First Page"
              - button "Previous Page" [disabled]
              - button "Next Page" [disabled]
              - button "Last Page" [disabled]
          - heading "FAQ" [level=5] [ref=f4e262]
          - heading "Documentation" [level=5] [ref=f4e270]
          - generic [ref=f4e277]:
            - heading "Chart" [level=5] [ref=f4e278]
            - generic [ref=f4e279]: Rendering the chart...
            - link "HD-Showcase Tierstatistik" [ref=f4e283] [cursor=pointer]:
              - /url: ""
      - generic:
        - alertdialog
  - generic:
    - generic:
      - alertdialog
```

# Test source

```ts
  1   | import {DATA_DOMAIN_ADMIN, expect, openPortalAs, test} from '../fixtures';
  2   | import {SHOWCASE_DASHBOARD} from '../superset';
  3   | import {portalApiOf} from '../user-audit';
  4   | import {
  5   |   addWidget,
  6   |   dashboardCharts,
  7   |   homescreenWidget,
  8   |   myDashboards,
  9   |   pickOption,
  10  |   pinChartFromDialog,
  11  |   resetHomescreen,
  12  |   saveHomescreen,
  13  |   shownWidgetTypes,
  14  |   startCustomising,
  15  |   waitForHomescreen
  16  | } from '../homescreen';
  17  | 
  18  | // The personal homescreen: the default layout is today's home, the user customises it in an edit mode, the server keeps it
  19  | // per user, and two windows cannot silently overwrite each other's changes.
  20  | test.describe('Homescreen', () => {
  21  |   const USER = DATA_DOMAIN_ADMIN;
  22  | 
  23  |   test.beforeEach(() => {
  24  |     resetHomescreen(USER.username);
  25  |   });
  26  | 
  27  |   test('shows the tiles of the former home page in the same order by default', async ({page}) => {
  28  |     await openPortalAs(page, USER.username, USER.password);
  29  |     await waitForHomescreen(page);
  30  | 
  31  |     expect(await shownWidgetTypes(page)).toEqual(['DASHBOARDS', 'EXTERNAL_DASHBOARDS', 'DATA_MARTS', 'LINEAGE', 'FAQ', 'DOCUMENTATION']);
  32  |     await expect(page.getByTestId('homescreen-undo')).toHaveCount(0);
  33  |   });
  34  | 
  35  |   test('keeps a saved layout after a reload, and undo brings back the previous one', async ({page}) => {
  36  |     await openPortalAs(page, USER.username, USER.password);
  37  |     await waitForHomescreen(page);
  38  |     await startCustomising(page);
  39  |     await addWidget(page, 'Favourites');
  40  |     await page.getByTestId('widget-remove-FAQ').click();
  41  |     expect((await saveHomescreen(page)).status()).toBe(200);
  42  | 
  43  |     await page.reload();
  44  |     await waitForHomescreen(page);
  45  |     await expect(homescreenWidget(page, 'FAVOURITES')).toBeVisible();
  46  |     await expect(homescreenWidget(page, 'FAQ')).toHaveCount(0);
  47  | 
  48  |     await page.getByTestId('homescreen-undo').click();
  49  |     await expect(homescreenWidget(page, 'FAQ')).toBeVisible();
  50  |     await expect(homescreenWidget(page, 'FAVOURITES')).toHaveCount(0);
  51  |   });
  52  | 
  53  |   test('cancel discards the changes, and the dashboards widget cannot be removed', async ({page}) => {
  54  |     await openPortalAs(page, USER.username, USER.password);
  55  |     await waitForHomescreen(page);
  56  |     await startCustomising(page);
  57  |     await expect(page.getByTestId('widget-remove-DASHBOARDS')).toHaveCount(0);
  58  |     await page.getByTestId('widget-remove-LINEAGE').click();
  59  |     await expect(homescreenWidget(page, 'LINEAGE')).toHaveCount(0);
  60  | 
  61  |     await page.getByTestId('homescreen-cancel').click();
  62  |     await expect(homescreenWidget(page, 'LINEAGE')).toBeVisible();
  63  |     await expect(page.getByTestId('homescreen-customise')).toBeVisible();
  64  |   });
  65  | 
  66  |   // a pinned chart is an image the Superset worker renders as the user
  67  |   test('a chart pinned from the dialog shows its image on the homescreen with its dashboard, and can be removed while customising',
  68  |     async ({page, request}) => {
  69  |       test.setTimeout(180_000);
  70  |       await openPortalAs(page, USER.username, USER.password);
  71  |       await waitForHomescreen(page);
  72  |       const api = await portalApiOf(page);
  73  |       const showcase = (await myDashboards(request, api)).find(dashboard => dashboard.dashboardTitle === SHOWCASE_DASHBOARD);
  74  |       expect(showcase, SHOWCASE_DASHBOARD).toBeDefined();
  75  |       const [chart] = await dashboardCharts(request, api, showcase!);
  76  |       expect(chart, 'a chart on the showcase dashboard').toBeDefined();
  77  | 
  78  |       expect((await pinChartFromDialog(page, SHOWCASE_DASHBOARD, chart.name)).status()).toBe(200);
  79  | 
  80  |       const tile = homescreenWidget(page, 'CHART');
  81  |       await expect(tile).toBeVisible();
  82  |       // a new chart lands at the first free spot, often below the fold, and its tile only loads once in view
  83  |       await tile.scrollIntoViewIfNeeded();
  84  |       await expect(tile.getByTestId('pinned-chart-dashboard')).toHaveText(SHOWCASE_DASHBOARD);
  85  |       // the Superset worker's first screenshot can take longer than the portal waits: the tile then offers a retry
  86  |       await expect(async () => {
  87  |         const retry = tile.getByTestId('pinned-chart-retry');
  88  |         if (await retry.isVisible()) {
  89  |           await retry.click();
  90  |         }
  91  |         await expect(tile.getByTestId('pinned-chart-image')).toBeVisible({timeout: 20_000});
> 92  |       }).toPass({timeout: 90_000});
      |          ^ Error: expect(locator).toBeVisible() failed
  93  | 
  94  |       await page.reload();
  95  |       await waitForHomescreen(page);
  96  |       await expect(homescreenWidget(page, 'CHART')).toBeVisible();
  97  |       // the same chart cannot be pinned twice
  98  |       await page.getByTestId('homescreen-pin-chart').click();
  99  |       const dialog = page.getByTestId('pin-chart-dialog');
  100 |       await pickOption(dialog.getByTestId('pin-chart-dashboard'), SHOWCASE_DASHBOARD);
  101 |       await pickOption(dialog.getByTestId('pin-chart-chart'), chart.name);
  102 |       await expect(dialog.getByTestId('pin-chart-already')).toBeVisible();
  103 |       await expect(dialog.getByTestId('pin-chart-confirm').getByRole('button')).toBeDisabled();
  104 |       // Escape is taken by the focused select, and the test id sits on the dialog host, which never has a box
  105 |       await dialog.getByTestId('pin-chart-cancel').click();
  106 |       await expect(page.getByRole('dialog', {name: 'Pin a chart'})).toBeHidden();
  107 | 
  108 |       await startCustomising(page);
  109 |       await page.getByTestId('widget-remove-CHART').click();
  110 |       expect((await saveHomescreen(page)).status()).toBe(200);
  111 |       await expect(homescreenWidget(page, 'CHART')).toHaveCount(0);
  112 |     });
  113 | 
  114 |   test('a starred dashboard shows up in the favourites widget and opens from there', async ({page}) => {
  115 |     await openPortalAs(page, USER.username, USER.password);
  116 |     await waitForHomescreen(page);
  117 |     await startCustomising(page);
  118 |     await addWidget(page, 'Favourites');
  119 |     await saveHomescreen(page);
  120 |     const favourites = homescreenWidget(page, 'FAVOURITES');
  121 |     await expect(favourites.getByTestId('favourites-empty')).toBeVisible();
  122 | 
  123 |     const showcaseRow = homescreenWidget(page, 'DASHBOARDS').getByRole('row')
  124 |       .filter({has: page.getByRole('cell', {name: SHOWCASE_DASHBOARD, exact: true})});
  125 |     await showcaseRow.getByTestId('favourite-star').click();
  126 |     await expect(favourites.getByRole('link', {name: SHOWCASE_DASHBOARD})).toBeVisible();
  127 | 
  128 |     await page.reload();
  129 |     await waitForHomescreen(page);
  130 |     await favourites.getByRole('link', {name: SHOWCASE_DASHBOARD}).click();
  131 |     await expect(page).toHaveURL(/\/my-dashboards\/detail\//);
  132 |   });
  133 | 
  134 |   // two windows of the same user, each signed in on its own: a second tab of one browser context loses the portal session
  135 |   // to the sign-in page, which has nothing to do with the homescreen
  136 |   test('a save from a second window that loaded the old layout is refused instead of overwriting', async ({browser}) => {
  137 |     const contexts = [await browser.newContext(), await browser.newContext()];
  138 |     try {
  139 |       const [first, second] = await Promise.all(contexts.map(context => context.newPage()));
  140 |       for (const page of [first, second]) {
  141 |         await openPortalAs(page, USER.username, USER.password);
  142 |         await waitForHomescreen(page);
  143 |         await startCustomising(page);
  144 |       }
  145 | 
  146 |       await addWidget(first, 'Recently used');
  147 |       expect((await saveHomescreen(first)).status()).toBe(200);
  148 |       await addWidget(second, 'Favourites');
  149 |       expect((await saveHomescreen(second)).status()).toBe(409);
  150 | 
  151 |       const conflict = second.getByRole('dialog', {name: 'Homescreen changed elsewhere'});
  152 |       await expect(conflict).toBeVisible();
  153 |       await conflict.getByRole('button', {name: 'Reload'}).click();
  154 |       await expect(conflict).toBeHidden();
  155 |       await expect(homescreenWidget(second, 'RECENT')).toBeVisible();
  156 |       await expect(homescreenWidget(second, 'FAVOURITES')).toHaveCount(0);
  157 |     } finally {
  158 |       await Promise.all(contexts.map(context => context.close()));
  159 |     }
  160 |   });
  161 | });
  162 | 
```