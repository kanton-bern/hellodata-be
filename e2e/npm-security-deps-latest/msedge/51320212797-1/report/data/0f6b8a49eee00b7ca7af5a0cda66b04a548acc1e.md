# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: data-eng/dwh-viewer.spec.ts >> DWH Viewer >> HELLODATA_ADMIN >> sees only the connections of its role in the DataMarts Viewer
- Location: tests/data-eng/dwh-viewer.spec.ts:120:11

# Error details

```
Error: "route.fetch: Test ended.
Call log:
  - → GET http://localhost:8087/cloudbeaver/api/events
    - user-agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.8078.4 Safari/537.36
    - accept: application/json
    - accept-encoding: gzip,deflate,br
    - accept-language: en-US
    - cookie: hd-cb-teams=5fa95ee5f2e11d34f4a7deb3e881649db56d2e4425f93f839ee636933731ecc6; cb-session-id=18f6fel9xtm2z114sldih04ffu2; hd_lang=en; auth.access_token=eyJhbGciOiJSUzI1NiIsInR5cCIgOiAiSldUIiwia2lkIiA6ICJFWDJadUZjZjZaVU96OE0wY21wN01yRHYyRENQaWM4TlhEZ0ZWNjR2VGQ4In0.eyJleHAiOjE3OTgwMjc3MTAsImlhdCI6MTc5ODAyNzQxMCwiYXV0aF90aW1lIjoxNzk4MDI3NDA5LCJqdGkiOiJvZnJ0YWM6MWEyNGNjMGUtNzRjZS03ODUxLWYzNmYtYzc0MjkxNWQ1MWU5IiwiaXNzIjoiaHR0cDovL2tleWNsb2FrLmxvY2FsaG9zdDozODA4MC9yZWFsbXMvaGVsbG9kYXRhIiwiYXVkIjoiYWNjb3VudCIsInN1YiI6IjcyOTA2OTRhLWE0N2UtNDEyZC1iMTI3LTQ2ZTIzOTEwYjA4OCIsInR5cCI6IkJlYXJlciIsImF6cCI6ImZyb250ZW5kLWNsaWVudCIsInNpZCI6IlR5dE9vcm01YzNyd1AyMHM2Q1VkVVBSNyIsImFjciI6IjEiLCJhbGxvd2VkLW9yaWdpbnMiOlsiaHR0cDovL2xvY2FsaG9zdDo4MDgwIiwiaHR0cDovL2xvY2FsaG9zdDo4MDgxIiwiKiIsImh0dHA6Ly9sb2NhbGhvc3QiLCJodHRwOi8vbG9jYWxob3N0OjQyMDAiLCJodHRwOi8vbG9jYWxob3N0OjgwODgiLCJodHRwOi8vbG9jYWxob3N0OjgwODciLCJodHRwOi8vbG9jYWxob3N0OjgwODkiXSwicmVhbG1fYWNjZXNzIjp7InJvbGVzIjpbIkREX0RlZmF1bHRfRGF0YV9Eb21haW4iLCJvZmZsaW5lX2FjY2VzcyIsIkREX0V4dHJhX0RhdGFfRG9tYWluIiwiYWlyZmxvd19iYXNlIiwiZGVmYXVsdC1yb2xlcy1oZWxsb2RhdGEiLCJ1bWFfYXV0aG9yaXphdGlvbiIsImFpcmZsb3dfYWRtaW4iXX0sInJlc291cmNlX2FjY2VzcyI6eyJhY2NvdW50Ijp7InJvbGVzIjpbIm1hbmFnZS1hY2NvdW50IiwibWFuYWdlLWFjY291bnQtbGlua3MiLCJ2aWV3LXByb2ZpbGUiXX19LCJzY29wZSI6Im9wZW5pZCBlbWFpbCBvZmZsaW5lX2FjY2VzcyBwcm9maWxlIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsIm5hbWUiOiJhZG1pbiBhZG1pbiIsInByZWZlcnJlZF91c2VybmFtZSI6ImFkbWluIiwiZ2l2ZW5fbmFtZSI6ImFkbWluIiwiZmFtaWx5X25hbWUiOiJhZG1pbiIsImVtYWlsIjoiYWRtaW5AaGVsbG9kYXRhLmNoIn0.YBTOH5zvUanREkEonxIcljX0VH5vic_ejmnKgLK9KGItIk8MabANiOpOzWLt-ubbF_xBh0kHghb5k1A1De2RyL1G8A3BFyBped2Y4llK6xvv7Zhkh7aytRBjELNbEI808xtrjxBHefcfowTBSXBnPCpRBrFfvgDKUGLkreTZqdMiwoenNqkfl72uz9wFoEkzp3_oF_eIOm_F3e9QLMmQKwrzuuJqPtY3Xjtf5DkPyVpYWWAznbrVYKvxIZ3YgspPza7kOcb_XO5OaiopbWhtA78ypwugeTf5EXoX3SyUnlt9Hb5uo4L4w5VO7v-MIdY6SKIHdbmJQ0NvtwW4Sbzzqw; cloudbeaver-session-renewal-timer=active
    - sec-ch-ua: "Microsoft Edge";v="159", "Not/A)Brand";v="8", "Chromium";v="159"
    - sec-ch-ua-mobile: ?0
    - sec-ch-ua-platform: "Windows"
" while running route callback.
Consider awaiting `await page.unrouteAll({ behavior: 'ignoreErrors' })`
before the end of the test to ignore remaining routes in flight.
```

# Page snapshot

```yaml
- generic [ref=f3e3]:
  - generic [ref=f3e4]:
    - generic [ref=f3e5]:
      - img "logo" [ref=f3e6] [cursor=pointer]
      - generic: HelloDATA BE
    - list "Main navigation" [ref=f3e7]:
      - listitem [ref=f3e8]:
        - button "Dashboards" [ref=f3e9] [cursor=pointer]
      - listitem [ref=f3e12]:
        - button "Lineage" [ref=f3e13] [cursor=pointer]
      - listitem [ref=f3e16]:
        - button "Data Marts" [ref=f3e17] [cursor=pointer]
      - listitem [ref=f3e20]:
        - button "Data Eng." [ref=f3e21] [cursor=pointer]
      - listitem [ref=f3e24]:
        - button "Administration" [ref=f3e25] [cursor=pointer]
      - listitem [ref=f3e28]:
        - button "Monitoring" [ref=f3e29] [cursor=pointer]
      - listitem [ref=f3e32]:
        - button "DevTools" [ref=f3e33] [cursor=pointer]
    - button [ref=f3e36] [cursor=pointer]
  - navigation "Sub navigation"
  - generic [ref=f3e38]:
    - generic [ref=f3e39]:
      - generic [ref=f3e40]:
        - generic [ref=f3e41]:
          - generic [ref=f3e42]:
            - generic [ref=f3e43]:
              - text: HelloDATA BE Portal
              - subscript: PREVIEW
            - generic: HelloDATA Product Development
          - generic [ref=f3e45]:
            - generic [ref=f3e46] [cursor=pointer]: All Data Domains
            - generic [ref=f3e47] [cursor=pointer]
        - generic [ref=f3e49]:
          - generic [ref=f3e50]:
            - generic [ref=f3e51] [cursor=pointer]: DE
            - generic [ref=f3e52]: "|"
            - generic [ref=f3e53] [cursor=pointer]: EN
            - generic [ref=f3e54]: "|"
            - generic [ref=f3e55] [cursor=pointer]: FR
          - generic [ref=f3e56] [cursor=pointer]: admin@hellodata.ch
      - navigation [ref=f3e62]:
        - list [ref=f3e63]:
          - listitem [ref=f3e64]:
            - link [ref=f3e65] [cursor=pointer]:
              - /url: /app/home
          - listitem [ref=f3e67]
          - listitem [ref=f3e70]:
            - generic [ref=f3e71]: Data Marts
    - iframe [active] [ref=f3e77]:
      - generic [ref=f4e3]:
        - navigation "Skip navigation":
          - button "Skip to Navigator" [ref=f4e4] [cursor=pointer]
          - button "Skip to Main Content" [ref=f4e5] [cursor=pointer]
          - button "Shortcuts" [ref=f4e6] [cursor=pointer]
        - banner [ref=f4e7]:
          - img "CloudBeaver Community ver. 26.3.1" [ref=f4e9] [cursor=pointer]
          - menubar [ref=f4e11]:
            - menuitem "Connection" [ref=f4e12] [cursor=pointer]
            - menuitem "Open SQL Editor" [ref=f4e19] [cursor=pointer]
            - menuitem "Tools" [ref=f4e23] [cursor=pointer]
            - menuitem "Activate AI Database assistant" [ref=f4e30] [cursor=pointer]
          - button "Merry Christmas" [ref=f4e34] [cursor=pointer]
          - generic "Profile" [ref=f4e37] [cursor=pointer]: adminadmin
          - menubar [ref=f4e41]:
            - menuitem "Shortcuts" [ref=f4e42] [cursor=pointer]
            - menuitem "Settings" [ref=f4e46] [cursor=pointer]
        - main [ref=f4e50]:
          - generic [ref=f4e51]:
            - generic [ref=f4e53]:
              - tablist "Left Side Bar" [ref=f4e54]
              - group
              - tabpanel "Explorer" [ref=f4e56]:
                - generic [ref=f4e58]:
                  - generic [ref=f4e60]:
                    - button "Settings" [ref=f4e61] [cursor=pointer]
                    - menubar [ref=f4e66]:
                      - menuitem "New folder" [ref=f4e67] [cursor=pointer]
                      - menuitem "New Connection" [ref=f4e71] [cursor=pointer]
                      - menuitem "Collapse all (SHIFT + CTRL + /)" [ref=f4e75] [cursor=pointer]
                    - button "Refresh" [ref=f4e79] [cursor=pointer]
                  - generic [ref=f4e87]:
                    - generic "Shared" [ref=f4e89]
                    - generic [ref=f4e91]:
                      - generic [ref=f4e93]:
                        - button "Expand" [ref=f4e94]
                        - generic "HelloDATA DBs" [ref=f4e95]
                      - generic [ref=f4e97]:
                        - generic [ref=f4e98]:
                          - button "Expand" [expanded] [active] [ref=f4e99] [cursor=pointer]
                          - generic "HelloDATA Product Development DBs" [ref=f4e102]
                          - button "Actions for HelloDATA Product Development DBs" [ref=f4e105] [cursor=pointer]
                        - generic [ref=f4e108]:
                          - generic [ref=f4e110]:
                            - button "Expand" [ref=f4e111] [cursor=pointer]
                            - 'generic "Name: Default Data Domain DataMarts" [ref=f4e114]': Default Data Domain DataMarts
                          - generic [ref=f4e117]:
                            - button "Expand" [ref=f4e118] [cursor=pointer]
                            - 'generic "Name: Default Data Domain DWH" [ref=f4e121]': Default Data Domain DWH
                          - generic [ref=f4e124]:
                            - button "Expand" [ref=f4e125] [cursor=pointer]
                            - 'generic "Name: Extra Data Domain DataMarts" [ref=f4e128]': Extra Data Domain DataMarts
                          - generic [ref=f4e131]:
                            - button "Expand" [ref=f4e132] [cursor=pointer]
                            - 'generic "Name: Extra Data Domain DWH" [ref=f4e135]': Extra Data Domain DWH
            - generic [ref=f4e138]:
              - button "Collapse panel" [ref=f4e139] [cursor=pointer]
              - button "Expand panel" [ref=f4e141] [cursor=pointer]
            - generic [ref=f4e149]:
              - generic [ref=f4e153]: CloudBeaver Community
              - generic [ref=f4e155]:
                - heading "Start" [level=2] [ref=f4e156]
                - generic [ref=f4e157]:
                  - generic "Create a new connection" [ref=f4e158] [cursor=pointer]:
                    - generic [ref=f4e162]:
                      - text: New Connection
                      - generic [ref=f4e163]: Create a new connection
                  - generic "Open SQL Editor" [ref=f4e164] [cursor=pointer]:
                    - generic [ref=f4e168]:
                      - text: SQL
                      - generic [ref=f4e169]: Open SQL Editor
                  - link "Documentation Learn how to use CloudBeaver" [ref=f4e170] [cursor=pointer]:
                    - /url: https://dbeaver.com/docs/cloudbeaver/26.3/
                    - generic [ref=f4e174]:
                      - text: Documentation
                      - generic [ref=f4e175]: Learn how to use CloudBeaver
                  - generic "Activate AI Database assistant" [ref=f4e176] [cursor=pointer]:
                    - generic [ref=f4e180]:
                      - text: AI Chat
                      - generic [ref=f4e181]: Activate AI Database assistant
  - generic:
    - generic:
      - alertdialog
```

# Test source

```ts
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
  169 |     throw new Error(`expected the Airflow ${version} DAGs ${listed.join(', ')} and none of ${notListed.join(', ') || '-'}, `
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
> 189 |       const response = await route.fetch({url: CLOUDBEAVER_URL + url.pathname + url.search});
      |                                    ^ Error: "route.fetch: Test ended.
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
  270 | }
  271 | 
  272 | /** Opens Data Eng. -> Filebrowser, which the portal opens in a new tab, and returns that tab once SFTPGo logged the user in. */
  273 | export async function openFilebrowser(page: Page, user: User): Promise<Page> {
  274 |   const drawer = await openMenu(page, DATA_ENG_MENU);
  275 |   const filebrowserPage = page.context().waitForEvent('page');
  276 |   const loginRequest = page.context().waitForEvent('request', r => r.url().includes('/web/client/oidclogin'));
  277 |   await drawer.getByRole('button', {name: 'Filebrowser', exact: true}).click();
  278 |   const filebrowser = await filebrowserPage;
  279 |   const loginUrl = (await loginRequest).url();
  280 |   // SFTPGo logs in through Keycloak, but knows the user only after its sidecar created it
  281 |   await expect(async () => {
  282 |     await signInIfAsked(filebrowser, user);
  283 |     if (await filebrowser.locator('#kc-login').count() === 0 && !/\/web\/client\/files/.test(filebrowser.url())) {
  284 |       await filebrowser.goto(loginUrl);
  285 |       await signInIfAsked(filebrowser, user);
  286 |     }
  287 |     await expect(filebrowser).toHaveURL(/\/web\/client\/files/, {timeout: 10_000});
  288 |   }).toPass({timeout: FILEBROWSER_SYNC_TIMEOUT, intervals: [5_000, 10_000]});
  289 |   return filebrowser;
```