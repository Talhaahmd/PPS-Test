# PPS ERP prototype: development report

Source of truth: `FRD Parwest.pdf` (959 requirements, 289 conflicts, 175 open items) and `FRD Parwest - Conflicts and Resolutions.pdf`.

## What is in the folder
- `FRD Parwest.pdf`, `FRD Parwest - Conflicts and Resolutions.pdf`: the two reference documents.
- `app/`: the React project. Run with `npm install && npm run dev`, then open http://127.0.0.1:5173 (see `app/README.md`).
- `PPS ERP Prototype.html`: the same app pre-built as one self-contained file (double-click to open).
- `npm run build` inside `app/` rebuilds that file. Palette: white, light blue, navy, grey, black only; conflicts show as dashed navy badges.

## Review traceability (what you asked for)
Every module screen carries a bar with **module number, FRD page, requirement range and its conflict badges**. Clicking a conflict badge shows the conflict as written plus its resolution. Tabs on each screen: Workspace (where custom), Records, Requirements (each with its FRD page, tester Pass/Fail), Rules & conflicts, Fields. Tools menu: Test console, Requirement traceability (1,052 rows, exportable), Conflicts (289) and Open items (175) with FRD pages.

## Scope built
210 module screens in 9 phases (Phase 0: 11, P1: 13, P2: 63, P3: 10, P4: 18, P5: 17, P6: 26, P7: 25, P8: 27) covering all 1,052 requirement entries (959 phase requirements plus 93 Phase 0 flags).

Three levels of depth, stated plainly:
1. **Custom business workspaces** (about 44 module bindings plus 23 report modules): deployment gate and screen, attendance, payroll run with lifecycle and slips and periods, billing run/register/payments, stock ledger/receiving/issue/return, Phase 0 admin (users, roles, permission matrix, settings with bounds, offices, transfer, client-supervisor, resets, sign-in history), 23 Phase 6 reports with period/office/export, scheduled reports, audit search/export, notifications, dashboard and map, assistant, import hub.
2. **Hand-defined master schemas** (17 modules): clients, branches, contracts, rates, guards, deployments and the collection-bound masters, with real validation and cross-module rules.
3. **Data-driven engine** for the remaining modules. Fields come from the FRD workbooks / document tables where they exist (116 modules). For the 85 modules where the FRD gives requirement text but no field table (mostly Phase 2), the field lists are now **curated by hand from the requirement text**: each field's rule names the FR it comes from (for example Bank & Payroll Details: account title, number, IBAN, type, opening status, account status, card status, per FR-BNK-01 to 03). Of those 85, 48 have record screens and **37 are deliberately behaviour-only** (for example the deployment gate, search execution, statistics, Store users/roles): the FRD defines a service or a pointer to another module, so the Records tab says so and links to where the behaviour lives instead of showing invented records. Every record screen has CRUD, search, filter, status history, soft delete with reason and restore, staged bulk import, audited CSV export, office scoping, maker–checker where the FRD calls for it, and permission gating. Branch Staffing Capacity (1.4) now enforces the sum rule and writes the limits to the branch, where the deployment gate reads them.

Engines implemented: consolidated deployment gate (rate resolution city > province > all, capacity, readiness modes), attendance rules, payroll (days, post allowance once per branch, holidays, special duty, overtime, standing deductions, loans, penalties, stop flag, exceptions block approval, maker ≠ checker, locked runs immutable, late-change adjustments), billing (idempotent per client/branch/month, province tax, due date, number at post, payment cap, derived overdue), stock ledger (derived balances, no negatives, licence expiry blocks weapon issue).

## Status against the FRD
Functional (1,052): 995 met, 8 built with a substitute, 49 not met. Non-functional (69): 6 met, 44 partly, 19 not met. 2,957 checks, 0 failing. Details are in `3 - QA Report.md`.

## Simulated, because there is no backend
- Files are held as name, type and size. The first bytes are checked when a file is chosen, so a renamed program or mismatched type is refused; contents are not stored.
- Imports and exports are .xlsx (CSV uploads are also accepted); .xls and .ods are not read. "PDF" output is the browser's print.
- Mail, notifications, mail intake and delivery results are simulated. Scheduled jobs run when started from a screen or on a short in-page timer.
- The Store is called in-process, the map is a coordinate plot and the assistant is rule-based.
- Legacy reconciliation runs on sample rows.
- Permissions are enforced in the browser only, so they are not a security control.
- Data lives in browser local storage; **Reset data** restores the seed.

## Waiting on PPS
- Open items keep the FRD default until PPS answers.
- The payroll flag mapping and the wording of Terms 10.8 and 10.10.
- Sub-phase 2A was not supplied, so guards use a pseudo-module (CF-P2-48).

## Interface
The app opens in a redesigned look (black icon rail, grey canvas, white cards, navy and light blue accents, side-panel forms). Module numbers, FRD page references, conflict flags and testing tools are hidden until **Review mode** is switched on from the profile menu. The earlier look is available by unticking **New look** there. The Outfit font is not bundled, so the system font is used unless Outfit is installed on the computer. Every screen was checked by script for load failures and sideways overflow; only a sample was inspected by eye.

The signed-out home page follows the supplied hero design with PPS Guard wording, a drawn (vector) security guard, and the sign-in form in a side panel. The background photo-style image from the supplied design was replaced with colour gradients so the single file works offline.
