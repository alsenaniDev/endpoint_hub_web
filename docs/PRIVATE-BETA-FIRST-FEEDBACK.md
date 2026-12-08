# Private Beta — first feedback matrix

This is local-only work. It neither changes the tester's existing LocalDB database
nor authorizes deployment or invitations.

| # | Feedback | Status | Evidence / next check |
| --- | --- | --- | --- |
| 1 | Team creation | Fixed for a newly bootstrapped Private Beta database: beta account has the existing Administrator role and an explicit unlimited `teams.max` entitlement. | API `bffc42d`, `f9af01c`; isolated handler regression `private-beta-resource-handlers.trx` (68/68). Existing beta DB is intentionally unchanged. |
| 2 | System creation and clear quota error | Fixed: explicit unlimited `systems.max`; Teams and Systems forms retain entered data and show translated subscription/quota feedback. The System create/edit form is now a keyboard-dismissible side drawer. | API `bffc42d`; UI `8d112ba`, `f4c3ceb`, `8ed1275`; focused Systems/Environments component regression 14/14. |
| 3 | Duplicate Environment icons | The workbench environment actions render one semantic icon per visible action; focused DOM coverage prevents a duplicate from returning. A live visual replay remains pending. | UI `669c134`; `environments.component.spec.ts` 7/7. |
| 4 | Browser environment delete confirmation | Fixed with an in-app accessible confirmation dialog; cancellation and synthetic confirmation are tested. | UI `9d49681`; `environments.component.spec.ts` 5/5. |
| 5 | New environment sync | Fixed for a fresh beta bootstrap: manual `swagger-sync` is granted, while schedules/workers stay disabled. A source still needs a loopback-only Swagger document. | API `bffc42d`; manual browser replay remains pending. |
| 6 | Environments page consistency | Fixed: environment search and filters use the shared semantic Workbench resource toolbar, with 40px controls, focus treatment, mobile reflow, and translated labels. Its create/edit form now uses the same responsive side drawer, while deletion stays an in-app confirmation. | UI `ef9a046`, `8ed1275`; focused Systems/Environments tests 14/14. |
| 7 | Systems search/filter consistency | Fixed: the Systems explorer uses the same shared resource toolbar and search semantics as Environments, including the responsive side-drawer create/edit form. | UI `ef9a046`, `8ed1275`; focused Systems/Environments tests 14/14. |
| 8 | Hide endpoint code generation | Fixed: the endpoint-detail actions no longer render code generation in either workbench or standard detail surfaces; routes and stored code remain intact. | UI `d951bdf`; `viewer-usability.spec.ts` 28/28. |
| 9 | Duplicate Swagger icons | The workbench template has one icon per visible action; focused component coverage prevents duplication. A live visual regression still requires the isolated browser replay. | UI `5f73474`; `swagger-sync.component.spec.ts` 22/22. |
| 10 | Environment → sync → endpoint → Swagger journey | Pending local browser replay using only a deterministic loopback Swagger document. |
| 11 | One member directory / in-place roles | Fixed and verified: the settings workspace now renders one searchable directory only; authorized lifecycle controls are bound to its selected member instead of a second list. RTL behavior remains covered. | UI `1ea5aca`; `members-workspace.spec.ts` 28/28. |
| 12 | Settings structure | Fixed: the organization workspace now identifies its scope and links personal account preferences separately, preventing the two concerns from being conflated. | UI pending commit; `members-workspace.spec.ts` 28/28. |
| 13 | Organization administration clarity | Fixed: the header identifies organization administration, states its active-organization boundary, and retains only organization actions in the workspace. | UI pending commit; `members-workspace.spec.ts` 28/28. |
| 14 | Auth profiles and standards navigation | Existing navigation is permission-gated and retains Viewer guards. The beta Administrator has no credential-profile or governance grant, so those routes stay correctly hidden rather than bypassing access control. | `workbench-navigation.spec.ts` 7/7. |

## UI standards applied

The shared design guide is [PRIVATE-BETA-UI-DESIGN-SYSTEM.md](PRIVATE-BETA-UI-DESIGN-SYSTEM.md). The implemented forms use translated `role=alert` messages without losing input; Teams, Systems, and Environments use the documented side-drawer form pattern; destructive actions use `role=alertdialog` rather than a browser confirmation.

## Verification boundary

The focused Angular regressions and loopback health checks confirm the changed components compile and the local beta web/API listeners respond. They do not replace a signed-in visual replay against the tester's existing database. That replay must use the tester's normal session and the approved local Swagger fixture only; no rejected destination has been contacted or allow-listed.

## Safety and renewal of a local beta database

The entitlement corrections apply when creating a new isolated
`EndpointsHub_PrivateBeta_<guid>` database. Do not modify the tester's existing
database. A future non-destructive upgrade must be explicitly prepared and
reviewed before it is applied to any existing beta data.
