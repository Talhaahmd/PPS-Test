# PPS Guard Management ERP

A front-end prototype of an ERP for a security guard company: clients and branches, guard records, deployment, attendance, payroll, billing, reporting, support and store.

Built with React 18 and Vite. There is **no backend**: all data is mock data stored in the browser.

![Landing page](screenshots/01-landing.png)

## Try it

**Live demo: https://pps-test-app.vercel.app**

Also on GitHub Pages: https://talhaahmd.github.io/PPS-Test/

To run it offline, download [`PPS ERP Prototype.html`](PPS%20ERP%20Prototype.html) and open it in a browser. It is a single self-contained file, so no install or server is needed.

Sign in with a demo account:

| Email | Password | Role | Login type |
|---|---|---|---|
| `super@pps.test` | `Super#2026` | Administrator (sees all offices) | System User |
| `sup.lahore@pps.test` | `Super#Lhr26` | Field Supervisor (Lahore only) | System User |
| `payroll@pps.test` | `Payroll#2026` | Payroll Officer | System User |
| `auditor@pps.test` | `Audit#2026` | Auditor (read only) | System User |
| `employee@pps.test` | `Employee#2026` | Employee | Employee |

All accounts are listed in [`1 - Credentials.md`](1%20-%20Credentials.md). **Reset data** in the profile menu restores the seed data.

## Screenshots

### Sign in
![Sign-in panel with demo accounts](screenshots/02-sign-in.png)

### Dashboard
![Dashboard](screenshots/03-dashboard.png)

### Client master
![Client master list](screenshots/04-clients.png)

### Deployment
![Deployment screen](screenshots/05-deployment.png)

### Guard search
![Guard search](screenshots/06-guard-search.png)

### Daily attendance
![Supervisor attendance marking](screenshots/07-attendance.png)

### Salary run
![Salary run](screenshots/08-payroll.png)

### Billing run
![Billing run](screenshots/09-billing.png)

## Modules

| Area | What it covers |
|---|---|
| Access and users | Sign-in, users, roles, permission matrix, regional offices, system settings |
| Clients and branches | Client and branch masters, contracts, rates, staffing capacity, documents |
| Guard management | Enrolment records, eligibility-gated deployment, status changes, search, forms |
| Operations | Attendance, bulk import, training, refresher courses, residences |
| Payroll | Loans, deductions, holidays, salary run with maker and checker, slips |
| Billing | Billing run, invoices, posting, payments, tax rates |
| Reports and audit | Operational reports, scheduled reports, audit search and export |
| Support and store | Tickets and notifications, stock ledger, receiving, issue and return |

## Business rules implemented

- **Deployment gate:** rate resolution (city, then province, then all), branch capacity and guard readiness checks.
- **Payroll:** days worked, allowances, holidays, overtime, loans and penalties; the maker cannot approve their own run and locked runs are immutable.
- **Billing:** one invoice per client, branch and month, with province tax, due date, payment cap and derived overdue status.
- **Stock:** balances derived from the ledger, no negative stock, expired licences block weapon issue.

## Run from source

Requires Node 18 or later.

```bash
cd app
npm install
npm run dev
```

Then open http://127.0.0.1:5173.

- `npm run build` produces a self-contained `app/dist/index.html`.
- `npm run preview` serves the built version.

The live demo is served from the `gh-pages` branch, which holds a copy of `PPS ERP Prototype.html` as `index.html`. It does not update when `main` changes.

## Project layout

```
app/src/workspaces/   custom screens per area
app/src/engines.js    deployment, payroll, billing and stock rules
app/src/landing/      signed-out home page
app/src/data/         requirement data that drives the module screens
screenshots/          images used in this README
```

## Requirement status

Measured against the functional requirements document (FRD):

| | Met | Substitute or partial | Not met |
|---|---|---|---|
| Functional (1,052) | 995 | 8 | 49 |
| Non-functional (69) | 6 | 44 | 19 |

Details: [development report](2%20-%20Development%20Report.md), [QA report](3%20-%20QA%20Report.md), [coverage](4%20-%20SRS%20Coverage.md). The source FRD documents are not part of this repository.

## Limitations

This is a prototype, not production software.

- Permissions are enforced in the browser only, so they are **not** a security control.
- Data lives in browser local storage.
- Email, notifications, the Store service, the map and the assistant are simulated.
- Uploaded files are kept as name, type and size; contents are not stored.
