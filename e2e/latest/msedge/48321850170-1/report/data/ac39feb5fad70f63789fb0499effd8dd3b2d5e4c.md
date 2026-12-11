# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: portal/data-domain-isolation.spec.ts >> Data domain isolation of the DAGs >> Extra Data Domain >> extra-data-domain-viewer@hellodata.ch sees only the DAGs of its data domain
- Location: tests/portal/data-domain-isolation.spec.ts:144:11

# Error details

```
Error: expected the Airflow 3 DAGs e2e_xd_mxg9b79j and none of e2e_dd_mxg9b79j, the api reported: none
Timeout 240000ms exceeded while waiting on the predicate
```

# Test source

```ts
  69  |   await navigate(page, DATA_ENG_MENU, entry);
  70  |   await expect(page).toHaveURL(new RegExp(`/${path}$`));
  71  |   const frame = subsystemFrame(page);
  72  |   // the iframe logs in to Airflow through Keycloak first and then opens the DAG list
  73  |   await expect(frame.getByText(SHOWCASE_DAG, {exact: true}).first()).toBeVisible({timeout: 90_000});
  74  |   return frame;
  75  | }
  76  | 
  77  | /** The breadcrumb of the portal header. */
  78  | export function breadcrumb(page: Page) {
  79  |   return page.locator('app-breadcrumb');
  80  | }
  81  | 
  82  | /** Checks that the logged in user has no entry in the Data Eng. menu, which is hidden when no entry is left. */
  83  | export async function expectNoDataEngEntry(page: Page, entry: string) {
  84  |   // wait for the home page content, so the menu is built before asserting what is missing
  85  |   await expect(page.locator('#mainContentDiv').getByText('FAQ', {exact: true})).toBeVisible();
  86  |   const dataEng = page.locator('#appSidebar').getByRole('button', {name: DATA_ENG_MENU, exact: true});
  87  |   if (await dataEng.count() > 0) {
  88  |     const drawer = await openMenu(page, DATA_ENG_MENU);
  89  |     await expect(drawer.getByRole('button', {name: entry, exact: true})).toHaveCount(0);
  90  |   }
  91  | }
  92  | 
  93  | // The portal lists only DAGs with a visible tag in the pipeline status (hello-data.pipelines.tag-filter, PROD by
  94  | // default; HELLODATA-2184), so the DAGs of the tests carry it unless a test checks an untagged one.
  95  | export const VISIBLE_DAG_TAG = 'PROD';
  96  | 
  97  | /** A DAG file without tasks, enough for Airflow to list it and for the sidecar to publish it. */
  98  | function dagFile(version: AirflowVersion, dagId: string, tags: string[]) {
  99  |   const tagList = `[${tags.map(tag => `'${tag}'`).join(', ')}]`;
  100 |   if (version === '3') {
  101 |     // Airflow 3 moved DAG to the task SDK and dropped schedule_interval
  102 |     return [
  103 |       'from datetime import datetime',
  104 |       'from airflow.sdk import DAG',
  105 |       '',
  106 |       `dag = DAG('${dagId}', description='e2e test DAG', schedule=None, start_date=datetime(2024, 1, 1), catchup=False, tags=${tagList})`,
  107 |       '',
  108 |     ].join('\n');
  109 |   }
  110 |   return [
  111 |     'from datetime import datetime',
  112 |     'from airflow import DAG',
  113 |     '',
  114 |     `dag = DAG('${dagId}', description='e2e test DAG', schedule_interval=None, start_date=datetime(2024, 1, 1), catchup=False, tags=${tagList})`,
  115 |     '',
  116 |   ].join('\n');
  117 | }
  118 | 
  119 | /**
  120 |  * Writes a DAG into the dags folder of a data domain (the folder name is the data domain key). The portal shows a DAG
  121 |  * only to users with a role in the data domain whose key is part of the file location.
  122 |  * The dags folder belongs to root, so the file is written as root in a container that mounts the shared storage.
  123 |  */
  124 | export function addDag(version: AirflowVersion, contextKey: string, dagId: string, tags = [VISIBLE_DAG_TAG]) {
  125 |   const file = `${airflow(version).dagsDir}/${contextKey}/${dagId}.py`;
  126 |   exec('hello-data-portal-api', ['sh', '-c', 'mkdir -p "$(dirname "$1")" && cat > "$1.tmp" && mv "$1.tmp" "$1"', 'sh', file],
  127 |     {input: dagFile(version, dagId, tags), user: '0'});
  128 | }
  129 | 
  130 | /** Removes a DAG written by addDag, and the data domain folder if it is empty then. */
  131 | export function removeDag(version: AirflowVersion, contextKey: string, dagId: string) {
  132 |   exec('hello-data-portal-api', ['sh', '-c', 'rm -f "$1/$2.py" && rmdir "$1" 2>/dev/null || true', 'sh',
  133 |     `${airflow(version).dagsDir}/${contextKey}`, dagId], {user: '0'});
  134 | }
  135 | 
  136 | /**
  137 |  * Reloads the portal and returns the ids of the DAGs of one Airflow the api reports to the current user (status panel
  138 |  * of the summary). The api lists the DAGs of all Airflows together, the module type tells them apart (a pipeline
  139 |  * without one comes from an Airflow 2 sidecar older than Airflow 3).
  140 |  */
  141 | export async function pipelineIds(page: Page, version: AirflowVersion): Promise<string[]> {
  142 |   // the pipelines are loaded once after the login, so reload to get the current ones
  143 |   const loaded = page.waitForResponse(r => r.url().endsWith('/api/pipelines') && r.request().method() === 'GET');
  144 |   await page.goto('summary');
  145 |   const response = await loaded;
  146 |   expect(response.ok(), 'GET .../api/pipelines failed').toBe(true);
  147 |   const {moduleType} = airflow(version);
  148 |   return (await response.json() as {id: string, moduleType?: string}[])
  149 |     .filter(pipeline => (pipeline.moduleType ?? 'AIRFLOW') === moduleType)
  150 |     .map(pipeline => pipeline.id);
  151 | }
  152 | 
  153 | /**
  154 |  * Reloads the portal until the api reports the expected DAGs of an Airflow (and none of the unexpected ones) to the
  155 |  * current user.
  156 |  */
  157 | export async function expectPipelines(page: Page, version: AirflowVersion,
  158 |                                       {listed = [], notListed = []}: {listed?: string[], notListed?: string[]},
  159 |                                       timeout = PIPELINE_SYNC_TIMEOUT) {
  160 |   // toPass reports only its timeout, so keep the last answer of the api for the error
  161 |   let ids: string[] = [];
  162 |   await expect(async () => {
  163 |     ids = await pipelineIds(page, version);
  164 |     expect(ids).toEqual(expect.arrayContaining(listed));
  165 |     for (const id of notListed) {
  166 |       expect(ids, `${id} must not be listed`).not.toContain(id);
  167 |     }
  168 |   }).toPass({timeout, intervals: [10_000, 15_000]}).catch(error => {
> 169 |     throw new Error(`expected the Airflow ${version} DAGs ${listed.join(', ')} and none of ${notListed.join(', ') || '-'}, `
      |           ^ Error: expected the Airflow 3 DAGs e2e_xd_mxg9b79j and none of e2e_dd_mxg9b79j, the api reported: none
  170 |       + `the api reported: ${ids.join(', ') || 'none'}\n${error.message}`);
  171 |   });
  172 | }
  173 | 
  174 | // The DWH Viewer embeds <portal origin>/cloudbeaver/, which an ingress routes to the CloudBeaver gateway on Kubernetes.
  175 | // The portal container of the compose stack serves only /app, so the tests route those requests to the gateway
  176 | // themselves. Set E2E_CLOUDBEAVER_URL to an empty value when the portal installation routes them on its own.
  177 | const CLOUDBEAVER_URL = process.env.E2E_CLOUDBEAVER_URL ?? (process.env.E2E_BASE_URL ? '' : 'http://localhost:8087');
  178 | 
  179 | /** Routes the CloudBeaver requests of the portal to the gateway of the compose stack (see CLOUDBEAVER_URL). */
  180 | export async function routeCloudbeaver(context: BrowserContext, portalOrigin: string) {
  181 |   if (!CLOUDBEAVER_URL) {
  182 |     return;
  183 |   }
  184 |   const prefix = `${portalOrigin}/cloudbeaver/`;
  185 |   await context.route(url => url.href.startsWith(prefix), async route => {
  186 |     const url = new URL(route.request().url());
  187 |     // the gateway reads the portal's access token from the auth.access_token cookie, which is sent to every port of the host
  188 |     try {
  189 |       const response = await route.fetch({url: CLOUDBEAVER_URL + url.pathname + url.search});
  190 |       await route.fulfill({response});
  191 |     } catch (error) {
  192 |       // CloudBeaver cancels requests it no longer needs (and the page may be closed at the end of a test); the route
  193 |       // of such a request cannot be fulfilled any more, which must not fail the test
  194 |       if (!/disposed|closed|cancel/i.test(String(error))) {
  195 |         throw error;
  196 |       }
  197 |     }
  198 |   });
  199 |   // a web socket cannot be routed to another port, so CloudBeaver's event socket is answered by a silent mock
  200 |   await context.routeWebSocket(url => url.href.startsWith(prefix.replace(/^http/, 'ws')), () => undefined);
  201 | }
  202 | 
  203 | /** Signs in on the Keycloak login form if a new tab shows it: on http the tab does not reuse the Keycloak session. */
  204 | async function signInIfAsked(tab: Page, user: User) {
  205 |   if (await tab.locator('#kc-login').isVisible()) {
  206 |     await signIn(tab, user.username, user.password);
  207 |   }
  208 | }
  209 | 
  210 | /** Opens Data Eng. -> DWH Viewer, which the portal opens in a new tab, and returns that tab once it shows the viewer. */
  211 | export async function openDwhViewer(page: Page, user: User): Promise<Page> {
  212 |   const drawer = await openMenu(page, DATA_ENG_MENU);
  213 |   const viewerPage = page.context().waitForEvent('page');
  214 |   await drawer.getByRole('button', {name: 'DWH Viewer', exact: true}).click();
  215 |   const viewer = await viewerPage;
  216 |   // the new tab starts at the portal root with ?redirectTo=..., goes through Keycloak and then opens the viewer; wait for
  217 |   // either end of that redirect chain instead of checking a page that is still navigating
  218 |   const login = viewer.locator('#kc-login');
  219 |   await expect(login.or(viewer.locator('#data-warehouse-component'))).toBeVisible({timeout: 60_000});
  220 |   if (await login.isVisible()) {
  221 |     await signIn(viewer, user.username, user.password);
  222 |     // after a login in the tab the portal can open home instead of the redirectTo page, open the viewer then
  223 |     await expect(viewer).toHaveURL(/\/(home|data-warehouse-viewer)$/, {timeout: 30_000});
  224 |     if (!viewer.url().endsWith('/data-warehouse-viewer')) {
  225 |       await viewer.goto('data-warehouse-viewer');
  226 |     }
  227 |   }
  228 |   await expect(viewer).toHaveURL(/\/data-warehouse-viewer$/, {timeout: 30_000});
  229 |   return viewer;
  230 | }
  231 | 
  232 | // the folder of initial-data-sources.conf with the DataMarts and DWH connections of the data domains
  233 | export const CLOUDBEAVER_FOLDER = `${BUSINESS_DOMAIN_NAME} DBs`;
  234 | export const DM_CONNECTION = 'Default Data Domain DataMarts';
  235 | export const DWH_CONNECTION = 'Default Data Domain DWH';
  236 | export const EXTRA_DM_CONNECTION = 'Extra Data Domain DataMarts';
  237 | export const EXTRA_DWH_CONNECTION = 'Extra Data Domain DWH';
  238 | 
  239 | /** Opens Data Marts -> DataMarts Viewer, which embeds CloudBeaver in the portal, and returns CloudBeaver. */
  240 | export async function openDataMartsViewer(page: Page): Promise<FrameLocator> {
  241 |   await navigate(page, 'Data Marts', 'DataMarts Viewer');
  242 |   await expect(page).toHaveURL(/\/embedded-dm-viewer$/);
  243 |   return subsystemFrame(page);
  244 | }
  245 | 
  246 | /**
  247 |  * Waits until CloudBeaver shows the shared connections folder and expands it. Right after the session of another user
  248 |  * ended, CloudBeaver can fail to load the connections ("datasource registry is null after init"); its Retry button
  249 |  * loads them again.
  250 |  */
  251 | export async function expandConnectionsFolder(cloudbeaver: FrameLocator) {
  252 |   const folder = cloudbeaver.locator(`[title="${CLOUDBEAVER_FOLDER}"]`);
  253 |   await expect(async () => {
  254 |     const retry = cloudbeaver.getByRole('button', {name: /^retry$/i});
  255 |     if (await retry.count() > 0) {
  256 |       await retry.first().click();
  257 |     }
  258 |     await expect(folder).toBeVisible({timeout: 10_000});
  259 |   }).toPass({timeout: 90_000, intervals: [2_000, 5_000]});
  260 |   // the row of a navigator node holds its Expand button next to its name; nested elements come later in the document,
  261 |   // so the last element with both is the row itself (and not the navigator, which holds the other folders too)
  262 |   const expand = cloudbeaver.getByRole('button', {name: 'Expand', exact: true});
  263 |   const row = cloudbeaver.locator('div').filter({has: folder}).filter({has: expand}).last();
  264 |   await row.getByRole('button', {name: 'Expand', exact: true}).click();
  265 | }
  266 | 
  267 | /** A connection in the CloudBeaver navigator, by its name. */
  268 | export function cloudbeaverConnection(cloudbeaver: FrameLocator, name: string) {
  269 |   return cloudbeaver.locator(`[title="Name: ${name}"]`);
```