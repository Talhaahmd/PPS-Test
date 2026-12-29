# PPS ERP prototype: demo accounts

Open `PPS ERP Prototype.html` in any browser (no server, no backend). Data is mock and lives in the browser's local storage; **Reset data** (top bar) restores the seed. Login type 1 = System User, 2 = Employee.

| Email | Password | Role | Office | Login type |
|---|---|---|---|---|
| super@pps.test | Super#2026 | Administrator + superuser flag | Lahore (sees all) | 1 |
| admin@pps.test | Admin#2026 | Administrator | Lahore | 1 |
| rm.lahore@pps.test | RegMgr#Lhr26 | Regional Manager | Lahore | 1 |
| rm.karachi@pps.test | RegMgr#Khi26 | Regional Manager | Karachi (+ Quetta) | 1 |
| sup.lahore@pps.test | Super#Lhr26 | Field Supervisor | Lahore | 1 |
| sup.karachi@pps.test | Super#Khi26 | Field Supervisor | Karachi | 1 |
| hr@pps.test | HrOffice#2026 | HR Officer | Lahore | 1 |
| ops@pps.test | OpsOffice#2026 | Operations Officer | Lahore | 1 |
| payroll@pps.test | Payroll#2026 | Payroll Officer | Lahore | 1 |
| finance@pps.test | Finance#2026 | Finance Approver | Lahore | 1 |
| billing@pps.test | Billing#2026 | Billing Officer | Lahore | 1 |
| store@pps.test | Store#2026 | Store Keeper | Lahore | 1 |
| support@pps.test | Support#2026 | Support Desk | Lahore | 1 |
| auditor@pps.test | Audit#2026 | Auditor (read only) | Lahore | 1 |
| reports@pps.test | Reports#2026 | Reports Viewer | Islamabad (+ Lahore, Karachi) | 1 |
| employee@pps.test | Employee#2026 | Employee | Lahore | **2** |
| locked@pps.test | Locked#2026 | Inactive account (refused after correct credentials) | Lahore | 1 |

Things to try: payroll maker ≠ approver (payroll@ makes, finance@ approves); auditor@ is denied every write; sup.lahore@ sees only Lahore data; five wrong passwords lock an account for the configured minutes.
