# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: portal/homescreen.spec.ts >> Homescreen >> a save from a second window that loaded the old layout is refused instead of overwriting
- Location: tests/portal/homescreen.spec.ts:81:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByTestId('homescreen-grid')
Expected: visible
Timeout: 15000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByTestId('homescreen-grid') with timeout 15000ms
  - waiting for getByTestId('homescreen-grid')

```

```yaml
- banner: hellodata
- main:
  - heading "Sign in to your account" [level=1]
  - text: Username or email
  - textbox "Username or email"
  - text: Password
  - textbox "Password"
  - button "Show password"
  - button "Sign In"
```

# Test source

```ts
  1  | import {APIRequestContext, Locator, Page} from '@playwright/test';
  2  | import {expect, selectOption} from './fixtures';
  3  | import {sql} from './docker';
  4  | import {PORTAL_DB} from './instance';
  5  | import {PortalApi, portalUserId} from './user-audit';
  6  | 
  7  | // The personal homescreen (HELLODATA homescreen epic): one layout row and the favourites per user in the portal db,
  8  | // edited on the home page in an edit mode with Save/Cancel, served by <portal api>/homescreen for the caller only.
  9  | 
  10 | /** Removes the user's stored homescreen, so the next load shows the default layout. */
  11 | export function resetHomescreen(email: string) {
  12 |   const userId = portalUserId(email);
  13 |   if (userId) {
  14 |     sql(PORTAL_DB, `delete from homescreen_favourite where user_id = '${userId}'::uuid`);
  15 |     sql(PORTAL_DB, `delete from homescreen_layout where user_id = '${userId}'::uuid`);
  16 |   }
  17 | }
  18 | 
  19 | export function homescreenWidget(page: Page, type: string): Locator {
  20 |   return page.getByTestId(`homescreen-widget-${type}`);
  21 | }
  22 | 
  23 | /** The widget types shown, top to bottom and left to right. */
  24 | export async function shownWidgetTypes(page: Page): Promise<string[]> {
  25 |   const widgets = page.locator('[data-testid^="homescreen-widget-"]');
  26 |   const boxes = await widgets.evaluateAll(elements => elements.map(element => {
  27 |     const rect = element.getBoundingClientRect();
  28 |     return {type: element.getAttribute('data-testid')!.replace('homescreen-widget-', ''), top: Math.round(rect.top), left: Math.round(rect.left)};
  29 |   }));
  30 |   return boxes.sort((a, b) => a.top - b.top || a.left - b.left).map(box => box.type);
  31 | }
  32 | 
  33 | export async function waitForHomescreen(page: Page) {
> 34 |   await expect(page.getByTestId('homescreen-grid')).toBeVisible();
     |                                                     ^ Error: expect(locator).toBeVisible() failed
  35 |   await expect(homescreenWidget(page, 'DASHBOARDS')).toBeVisible();
  36 | }
  37 | 
  38 | export async function startCustomising(page: Page) {
  39 |   await page.getByTestId('homescreen-customise').click();
  40 |   await expect(page.getByTestId('homescreen-save')).toBeVisible();
  41 | }
  42 | 
  43 | export async function addWidget(page: Page, label: string) {
  44 |   await selectOption(page.getByTestId('homescreen-add-widget-select'), label);
  45 |   await page.getByTestId('homescreen-add-widget').click();
  46 | }
  47 | 
  48 | /** Saves the edit mode and waits until the portal stored the layout. */
  49 | export async function saveHomescreen(page: Page) {
  50 |   const saved = page.waitForResponse(r => r.url().endsWith('/homescreen/layout') && r.request().method() === 'PUT');
  51 |   await page.getByTestId('homescreen-save').click();
  52 |   return saved;
  53 | }
  54 | 
  55 | export function addFavourite(request: APIRequestContext, api: PortalApi, favourite: {type: string, contextKey: string, instanceName?: string, refId: string}) {
  56 |   return request.post(`${api.url}/homescreen/favourites`, {
  57 |     data: favourite,
  58 |     headers: {Authorization: api.authorization},
  59 |     maxRedirects: 0,
  60 |   });
  61 | }
  62 | 
  63 | export type ListedDashboard = {id: number, instanceName: string, contextKey: string, dashboardTitle: string};
  64 | 
  65 | export async function myDashboards(request: APIRequestContext, api: PortalApi): Promise<ListedDashboard[]> {
  66 |   const response = await request.get(`${api.url}/superset/my-dashboards`, {headers: {Authorization: api.authorization}});
  67 |   expect(response.status()).toBe(200);
  68 |   return response.json();
  69 | }
  70 | 
```