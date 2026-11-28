# Claude UX Close-out Implementation Plan

> **For agentic workers:** This plan is executed inline; keep the branch isolated and do not run the full suite until every implementation and scope audit is closed.

**Goal:** Close Claude's outstanding, already-approved UX and workflow items without touching frozen screens, then run one complete verification pass.

**Architecture:** Treat the user's approved page specifications as source of truth. First preserve and reconcile the staged Claude drafts; then close the global style collision, the Mine page and wallet stack, numeric presentation, and the explicitly assigned route/audit items. Each UI change gets a focused regression assertion; full `lab/runall.sh` runs only after the close-out ledger has no unresolved implementation item.

**Tech Stack:** WeChat Mini Program WXML/WXSS/JS, Node lab assertions, existing V2 design tokens.

**Spec:** `docs/设计/我的页业务工具重做-20261006/说明.md`; `docs/设计/逐页规格-20261002/`; `docs/设计/动效光效-20261004/盘点表.md`; Claude's 2026-10-07 progress screenshots and local worktree drafts.

## Global Constraints

- No production deploy, cloud upload, WeChat review submission, or production-data/config changes.
- Keep Wenxi warehouse page, customer spot first screen, and `ROLE_TABS` frozen. User explicitly authorized the dashboard four-scene carousel; no other dashboard structure or business numbers may change.
- Keep business logic, role conditions, ordering, navigation, and data scope unchanged unless an approved fix explicitly requires it.
- Preserve user changes in the primary checkout; work only in `/private/tmp/codex-claude-finish-20261007`.
- Do not run the full test suite until all implementation and route-scope audits are closed.

## Review Focus

- Role-specific tool visibility remains exactly as before the Mine visual refactor.
- Wallet stack tap targets and navigation remain identical when expanded/collapsed.
- Global CSS scoping does not alter plan lever colors or other local `.lv` content.
- Number formatting preserves exact numeric values, units, and status text.
- Frozen pages remain byte-identical in the final diff.

### Task 1: Reconcile Claude's source drafts and scope ledger

**Files:** worktree changes already staged; Claude scratchpad clones; `docs/设计/逐页规格-20261002/`.

- [x] Inventory each staged file against its source commit and approved requirement.
- [x] Reconcile all four source lanes. Screenshot does not define “three todo routes”; execution mapped this to Mine todo cards, business-manager entry/tool cards, and leader approval cards, while cross-role route tests cover data-other behavior.
- [x] Record source lane and page/file/test mapping in the worktree close-out ledger.

### Task 2: Finish the approved approval-page visual remnants

**Files:** `miniprogram/pages/planapprove/*`, `miniprogram/pages/approve/*`, `miniprogram/pages/detail/*`, corresponding `pg-*` components.

- [x] Add/update focused lab assertions for gross-margin number grid, returned/rejected card tint, detail confirmation sheet, and rejection copy.
- [x] Verify RED on current draft, then minimal fixes to GREEN.

### Task 3: Close global style leakage and number presentation

**Files:** `miniprogram/app.wxss`, affected page WXSS/WXML, focused lab tests.

- [x] Scope `.lv` styles to its lever widget; verify report/AI `.lv` values are unaffected.
- [x] Audit the pages named in the approved number-grid specification and close identified deviations; preserve underlying values. Frozen dashboard/customer first-screen deviations are recorded, not changed.

### Task 4: Implement Mine direction C and wallet stack

**Files:** `miniprogram/pages/mine/*`; role-specific wallet surface as explicitly identified by the specs.

- [x] Add role/width regression tests before implementation.
- [x] Replace only the business-tool layout with direction C two-column ledger panel, preserving role gates and order.
- [x] Convert wallet todo presentation to the approved overlapping stack/expand behavior on Mine and the business-manager surface; preserve task destinations.

### Task 5: Close four route audits, three todo routes, style conflict and render checks

**Files:** per Task 1 map; focused tests/visual render artifacts.

- [x] Resolve source lane/page routes and test path × role × state using d492, d909, d972, d974, d493, and d449b. “Three todo routes” lacks an authoritative route list in the available handoff, so the tested surfaces are documented as an execution mapping.
- [x] Document and fix the approved style conflicts; frozen pages unchanged.
- [x] Run available static/component checks. Actual WeChat DevTools/device rendering remains unverified; no mini-program renderer is installed, and the user has prohibited controlling the Mac UI.

### Task 6: Full verification and handoff

- [ ] Confirm frozen-page diff is empty apart from the explicitly authorized carousel scope.
- [ ] Finish approved-preview frame-by-frame reconciliation (registered page coverage is not preview acceptance).
- [ ] Close remaining composite regressions and freeze-baseline authorization conflicts.
- [ ] Run focused tests, then obtain a passing complete `bash lab/runall.sh` after all implementation and scope audits are closed. Previous failed runs are retained, not completion evidence.
- [ ] Report per-item disposition, final SHA, exact test output summary, and unverified items. No deployment.

### Final verification disposition (2026-10-07)

- Focused tests: d449b, d492, d493, d749, d909, d972–d985 passed; d975 rerun after adding a background-scroll assertion and passed. `pgmod.py --check`, `git diff --check`, syntax checks, and consistency check passed (the latter still reports six pre-existing long button labels).
- Full run: exit 1; drills 728 passed / 183 failed; API fuzz 5,328 / 0 missed; tap fuzz 7,609 / 0 exceptions / 0 duplicates; preflight has one failure for five stale generated `docs/清单` lists. The failing drill set is not fully classified; do not call it a clean pass.
- Main package estimate is 1,917,261 bytes (limit 1,939,865). `pages/register/index` moved to the existing subpackage layout without changing its route or any tab.
- True WeChat DevTools/device rendering remains unverified because the user prohibited controlling the Mac. No upload/deploy/review submission/production writes.
