# Roles and authorization concept


## Platform Authentication Authorization

Authentication and authorizations within the various logical contexts or domains of the HelloDATA system are handled as follows.   
Authentication is handled via the OAuth 2 standard. In the case of the Canton of Bern, this is done via the central KeyCloak server. Authorizations to the various elements within a subject or Data Domain are handled via authorization within the HelloDATA portal.  
To keep administration simple, a role concept is applied. Instead of defining the authorizations for each user, roles receive the authorizations and the users are then assigned to the roles. The roles available in the portal have fixed defined permissions.

### Business Domain

In order for a user to gain access to a Business Domain, the user must be authenticated for the Business Domain.  
Users without authentication who try to access a Business Domain will receive an error message.  
The following two logical roles are available within a Business Domain:

- HELLODATA_ADMIN
- BUSINESS_DOMAIN_ADMIN

#### HELLODATA_ADMIN

- Can act fully in the system.

#### BUSINESS_DOMAIN_ADMIN

- Can manage users and assign roles (except HELLODATA_ADMIN).
- Can manage dashboard metadata.
- Can manage announcements.
- Can manage the FAQ.
- Can manage the external documentation links.

BUSINESS_DOMAIN_ADMIN is automatically DATA_DOMAIN_ADMIN in all Data Domains within the Business Domain (see Data Domain Context).

### Data Domain

A Data Domain encapsulates all data elements and tools that are of interest for a specific issue.  
HelloDATA supports 1 - n Data Domains within a Business Domain.

The resources to be protected within a Data Domain are:

- Schema of the Data Domain.
- Data mart tables of the Data Domain.
- The entire DWH environment of the Data Domain.
- Data lineage documents of the dbt projects of the Data Domain.
- Dashboards, charts, datasets within the Superset instance of a Data Domain.
- Airflow DAGs of the Data Domain.

The following four logical roles are available within a Data Domain:

- DATA_DOMAIN_VIEWER
- DATA_DOMAIN_BUSINESS_SPECIALIST
- DATA_DOMAIN_EDITOR
- DATA_DOMAIN_ADMIN

Depending on the role assigned, users are given different permissions to act in the Data Domain.  
A user who has not been assigned a role in a Data Domain will generally not be granted access to any resources of that Data Domain.

#### DATA_DOMAIN_VIEWER

- The DATA_DOMAIN_VIEWER role is granted potential read access to dashboards of a Data Domain.
- Which dashboards of the Data Domain a DATA_DOMAIN_VIEWER user is allowed to see is administered within the user management of the HelloDATA portal.
- Only assigned dashboards are visible to a DATA_DOMAIN_VIEWER.
- Only dashboards in "Published" status are visible to a DATA_DOMAIN_VIEWER. A DATA_DOMAIN_VIEWER can view all data lineage documents of the Data Domain.
- A DATA_DOMAIN_VIEWER can access the links to external dashboards associated with its Data Domain. It is not checked whether the user has access in the systems outside the HelloDATA system boundary.

#### DATA_DOMAIN_BUSINESS_SPECIALIST

Same as DATA_DOMAIN_VIEWER plus:

- A DATA_DOMAIN_BUSINESS_SPECIALIST can view the data marts of the Data Domain.

#### DATA_DOMAIN_EDITOR

Same as DATA_DOMAIN_VIEWER plus:

- The DATA_DOMAIN_EDITOR role is granted read and write access to the dashboards of a Data Domain. All dashboards are visible and editable for a DATA_DOMAIN_EDITOR. All charts used in the dashboards are visible and editable for a DATA_DOMAIN_EDITOR. All data sets used in the dashboards are visible and editable for a DATA_DOMAIN_EDITOR.
- A DATA_DOMAIN_EDITOR can create new dashboards.
- A DATA_DOMAIN_EDITOR can view the data marts of the Data Domain.
- A DATA_DOMAIN_EDITOR has access to the SQL lab in Superset.

#### DATA_DOMAIN_ADMIN

Same as DATA_DOMAIN_EDITOR plus:

The DATA_DOMAIN_ADMIN role can view the airflow DAGs of the Data Domain.  
A DATA_DOMAIN_ADMIN can view all database objects in the DWH of the Data Domain.

### Extra Data Domain

Beside the standard Data Domains there are also extra Data Domains  
An Extra Data Domain provides additional permissions, functions and database connections such as :

- CSV uploads to the Data Domain.
- Read permissions from one Data Domain to additional other Data Domain(s).
- Database connections to Data Domains of other databases.
- Database connections via AD group permissions.
- etc.

These additional permissions, functions or database connections are a matter of negotiation per extra Data Domain.  
The additional permissions, if any, are then added to the standard roles mentioned above for the extra Data Domain.

  

Row Level Security settings on Superset level can be used to additionally restrict the data that is displayed in a dashboard (e.g. only data of the own domain is displayed).

### System Role to Portal Role Mapping

Each system role has a portal role of the same name. The permissions of these portal roles are fixed in the code
(`SystemDefaultPortalRoleName`) and are written to the database every time the portal starts, so changes made to them by hand
are overwritten.

A user gets one portal role for each Business Domain and Data Domain role they hold, and their portal permissions are the
sum of the permissions of all these portal roles. A user who is DATA_DOMAIN_ADMIN in one Data Domain and DATA_DOMAIN_VIEWER
in another gets the DATA_DOMAIN_ADMIN portal permissions. Which Data Domains a menu shows is still decided by the user's
role in each Data Domain.

| Portal Permission | HELLODATA_ADMIN | BUSINESS_DOMAIN_ADMIN | DATA_DOMAIN_ADMIN | DATA_DOMAIN_EDITOR | DATA_DOMAIN_BUSINESS_SPECIALIST | DATA_DOMAIN_VIEWER |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| DASHBOARDS | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| DATA_LINEAGE | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| DATA_MARTS | ✓ | ✓ | ✓ | ✓ | ✓ | |
| DATA_FILEBROWSER | ✓ | ✓ | ✓ | ✓ | | |
| DATA_DWH | ✓ | ✓ | ✓ | | | |
| DATA_ENG | ✓ | ✓ | ✓ | | | |
| DATA_JUPYTER | ✓ | ✓ | ✓ | | | |
| DASHBOARD_COMMENTS_IMPORT_EXPORT | ✓ | ✓ | ✓ | | | |
| RLS_ROLES_MANAGEMENT | ✓ | ✓ | ✓ | | | |
| USER_MANAGEMENT | ✓ | ✓ | | | | |
| USERS_OVERVIEW | ✓ | ✓ | | | | |
| DASHBOARD_ACCESS | ✓ | ✓ | | | | |
| DASHBOARD_GROUPS_MANAGEMENT | ✓ | ✓ | | | | |
| DASHBOARD_IMPORT_EXPORT | ✓ | ✓ | | | | |
| ANNOUNCEMENT_MANAGEMENT | ✓ | ✓ | | | | |
| FAQ_MANAGEMENT | ✓ | ✓ | | | | |
| DOCUMENTATION_MANAGEMENT | ✓ | ✓ | | | | |
| EXTERNAL_DASHBOARDS_MANAGEMENT | ✓ | ✓ | | | | |
| ROLE_MANAGEMENT | ✓ | | | | | |
| WORKSPACES | ✓ | | | | | |
| QUERIES | ✓ | | | | | |
| DEVTOOLS | ✓ | | | | | |
| MONITORING | ✓ | | | | | |

HELLODATA_ADMIN always gets every portal permission, including ones added in later versions.

### Portal Permissions

| Portal Permission | Menu / Page in Portal | Info |
|---|---|---|
| DASHBOARDS | Dashboards | Lists the dashboards of all Data Domains the user has access to, plus External dashboards, PDF export and PDF layouts. Also needed to see announcements on the home page. |
| DATA_LINEAGE | Lineage | One lineage link for each Data Domain the user has access to. |
| DATA_MARTS | Data Marts | One Data Mart link for each Data Domain the user has access to. |
| DATA_DWH | Data Eng / DWH Viewer | Opens the DWH Viewer (CloudBeaver). |
| DATA_ENG | Data Eng / Orchestration | Embedded Airflow (and Orchestration (airflow3) when Airflow 3 is installed). |
| DATA_JUPYTER | Data Eng / Advanced Analytics | One link for each Data Domain with a JupyterHub in which the user is DATA_DOMAIN_ADMIN. |
| DATA_FILEBROWSER | Data Eng / Filebrowser | Shown when SFTPGo is installed. |
| DASHBOARD_COMMENTS_IMPORT_EXPORT | Dashboard comments panel | Import and export of dashboard comments. The user must also be allowed to review comments in the Data Domain. |
| RLS_ROLES_MANAGEMENT | Administration / RLS Groups | Manage Row Level Security groups. |
| USER_MANAGEMENT | Administration / User management, Monitoring / Subsystem users | Invite users, assign roles and dashboards, bulk assignments. |
| USERS_OVERVIEW | Administration / Users overview | Read only overview of all users and their roles. |
| DASHBOARD_ACCESS | Administration / Dashboard access | Overview of which user can access which dashboard. |
| DASHBOARD_GROUPS_MANAGEMENT | Administration / Dashboard groups | One entry for each Data Domain. |
| DASHBOARD_IMPORT_EXPORT | Administration / Dashboard import-export | Copy dashboards between Data Domains. |
| ANNOUNCEMENT_MANAGEMENT | Administration / Announcements | |
| FAQ_MANAGEMENT | Administration / Faq management | |
| DOCUMENTATION_MANAGEMENT | Administration / Documentation management | |
| EXTERNAL_DASHBOARDS_MANAGEMENT | Dashboards / External dashboards | Create and edit entries on the External dashboards page. |
| ROLE_MANAGEMENT | Administration / Portal role management | |
| WORKSPACES | Monitoring / Workspaces | |
| QUERIES | DevTools / Queries | One entry for each Data Domain. |
| DEVTOOLS | DevTools | Mailbox and the SFTPGo admin Filebrowser. |
| MONITORING | - | Currently not checked by any page. |

### System Role to Superset Role Mapping

|   |   |   |
|---|---|---|
|**System Role**|**Superset Role**|**Info**|
|HELLODATA_ADMIN|Admin|Gets the Superset Admin role in addition to the roles of his Data Domain role.|
|No Data Domain role (NONE)|BI_NO_ACCESS|User should not get access to Superset functions so he gets a role that only allows to log in and see an empty dashboard list, without any access to datasources, charts, datasets or SQL Lab. Public cannot be used as it is the role of anonymous requests.|
|DATA_DOMAIN_VIEWER|BI_VIEWER plus roles for Dashboards he was granted access to i. e. the slugified dashboard names with prefix "D_"|Example: User is "DATA_DOMAIN_VIEWER" in a Data Domain. We grant the user access to the "Hello World" dashboard. Then user gets the role "BI_VIEWER" plus the role "D_hello_world" in Superset.|
|DATA_DOMAIN_BUSINESS_SPECIALIST|BI_VIEWER plus roles for Dashboards he was granted access to (prefix "D_")|Same Superset roles as DATA_DOMAIN_VIEWER.|
|DATA_DOMAIN_EDITOR|BI_EDITOR plus sql_lab|Has access to all Dashboards as he is owner of the dashboards  plus he gets SQL Lab permissions.|
|DATA_DOMAIN_ADMIN|BI_EDITOR plus BI_ADMIN|Has access to all Dashboards as he is owner of the dashboards  plus he gets SQL Lab permissions.|

### System Role to Airflow Role Mapping

|   |   |   |
|---|---|---|
|**System Role**|**Airflow Role**|**Info**|
|HELLODATA_ADMIN|Admin|User gets DATA_DOMAIN_ADMIN role for all existing Data Domains and thus gets his permissions by that roles.<br><br>User additionally gets the Admin role.|
|BUSINESS_DOMAIN_ADMIN||User gets DATA_DOMAIN_ADMIN role for all existing Data Domains and thus gets his permissions by that roles.|
|No Data Domain role|Public|User should not get access to Airflow functions so he gets a role with no permissions.|
|DATA_DOMAIN_VIEWER|Public|User should not get access to Airflow functions so he gets a role with no permissions.|
|DATA_DOMAIN_BUSINESS_SPECIALIST|Public|User should not get access to Airflow functions so he gets a role with no permissions.|
|DATA_DOMAIN_EDITOR|Public|User should not get access to Airflow functions so he gets a role with no permissions.|
|DATA_DOMAIN_ADMIN|AF_OPERATOR plus role corresponding to his Data Domain Key with prefix "DD_"|Example: User is "DATA_DOMAIN_ADMIN" in a Data Domain with the key "data_domain_one". Then user gets the role "AF_OPERATOR" plus the role "DD_data_domain_one" in Airflow.|

