# SRS coverage: what is covered, what is not, and what should be

Compared: "3. Software Requirements Specification.docx" against the prototype (PPS ERP/app) and FRD Parwest.

**Why there are gaps:** the prototype was built from FRD Parwest, which was built from the Phase 0 to 8 documents. FRD Parwest does not mention this SRS. The earlier figure (995 of 1,052 met) measures the FRD only, not this SRS.

**How this was checked:** by searching and reading the app's code and the FRD text. The items below were not each clicked through on screen.

**Meaning of the marks:** Yes = built. Part = some of it. No = not built.
Even a "Yes" runs on mock data in the browser, with no server.

## Scorecard (functional)

| SRS section | Yes | Part | No |
|---|---|---|---|
| 3.1 Enrolment | 1 | 2 | 1 |
| 3.2 Compliance | 2 | 1 | 2 |
| 3.3 Deployment | 1 | 4 | 3 |
| 3.4 Store | 0 | 2 | 2 |
| 3.5 Training | 0 | 1 | 2 |
| 3.6 Salary and finance | 1 | 1 | 2 |
| 3.7 Dashboards | 0 | 2 | 1 |
| 3.8 Weapons | 3 | 6 | 9 |
| **Total (49)** | **8** | **19** | **22** |

## Line by line

### 3.1 HR and guard enrolment
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Complete profile (personal, CNIC, medical, training, bank) | Yes | Guard records, documents, mental-health date, courses, bank accounts |
| Mandatory document upload at enrolment | Part | Enrolment saves without them. At deployment, by default, a missing photo, CNIC or ex-service papers blocks; some other documents only warn |
| Approval by Training Head, then COO, with mandatory comments | No | One "requisition" decision (Pending / Accepted / Rejected); comment required only on rejection; no Training Head or COO role |
| Automatic statuses | Part | Has Present, Default, Pending, On Training, Resigned, Terminated, Blacklisted, Inactive. No 7-day "Pending Deployment" flag; "Default" applies at once, not after 1 month idle |

### 3.2 Compliance and risk
| Requirement | Status | What exists / what is missing |
|---|---|---|
| CNIC expiring within 30 days | Yes | Guard Compliance Dashboard report |
| Expired CNIC highlighted on dashboard | Part | In that report, not on the home dashboard |
| Age limit 55, configurable | Yes | Company-wide. No separate limit per client |
| Mark guards covered by insurance, EOBI, social security | No* | *Health insurance identifiers only. No EOBI or social security |
| Capacity per scheme, filled vs vacant, additions/deletions by region and client | No | Not built |

### 3.3 Deployment and operations
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Deployed count by region and client | Yes | Home dashboard and deployment reports |
| Location-wise shortage | Part | Short Deployment Report; not a live dashboard |
| Shortage report auto-generated daily at 5 PM | No | Run by hand. Needs a server scheduler |
| Missed attendance: notify an authorised user who opens a temporary window | Part | 7-day edit window; later changes need a permission and a reason. No request, notification or timed unlock |
| Rotation rules per client, 6-month lock that blocks redeployment | No | Only a report of guards over 180 days at one branch; nothing is blocked |
| Flag guard changes more than twice a week/month | No | Not built |
| Client-wise, location-wise deployment report with history and filters | Part | Start, end, supervisor, manager, filters. No duration column, no region/supervisor combination as written |
| Replacement: outgoing, incoming, date, mandatory reason | Part | Only shift changes link old to new. No guard-for-guard replacement record |

### 3.4 Store and inventory
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Uniform every 6 months, shoes every year | Part | One cooldown (6 months) for all items; shoes cannot be set to 12 |
| Second issue needs approval | Part | Early re-issue goes to approval (default on), following the same single cooldown |
| No inventory and absent 2 months: flag for resignation | No | Not built |
| Uniform and shoes validity reports | No | Not built |

### 3.5 Training
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Training Head approves all trainings | No | No approval step |
| Monthly and quarterly progress by region and supervisor | Part | Training session search and branch reports; no progress dashboard |
| Block deployment if training incomplete (optional) | No | The FRD says the opposite: "Not a gate" (FR-ONT-04). Only guards currently "On Training" are excluded |

### 3.6 Salary and finance
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Salary by guard, client, region | Part | By guard and by regional office; client is a filter only, no client-wise report |
| Billing by client and region | Yes | Invoices with regional summary |
| Salary vs billing; profit and loss by client, branch, region | No | Not built |
| Margin threshold alerts | No | Not built |

### 3.7 Dashboards and reports
| Requirement | Status | What exists / what is missing |
|---|---|---|
| CEO, HR Compliance, Operations, Finance dashboards | Part | One home dashboard whose cards follow permissions, plus a compliance report. Not four dashboards |
| Export to Excel | Part | Reports export; not dashboards |
| Export to PDF | No | Only browser printing |

### 3.8 Weapons and ammunition
| Requirement | Status | What exists / what is missing |
|---|---|---|
| Central weapon store | Yes | Inventory stores and weapon receiving |
| Weapon record (type, make, serial, licence, validity, condition, region) | Yes | Region comes from the store |
| Dashboard: in Koth, at client sites, by region | Part | Stock reports only |
| Issue only to approved armed posts | No | No "Armed Post" flag |
| Do not exceed approved weapon count per location | No | Not built |
| Record client, branch, period, supervisor | Part | Client and branch; no period or responsible supervisor |
| Confirm weapon continuity on guard replacement | No | Not built |
| Deployment history kept | Yes | Stock ledger and serial history |
| Block issue unless weapon training, certificate and validity | No | Not checked |
| Training Head approval for first authorisation and upgrades | No | Not built |
| Eligibility expires when training lapses | No | Not built |
| Record authorised guards, serial and shift for each location | No | Not built |
| Block unauthorised guards | No | Not built |
| Ammunition norms by weapon type and client category | Part | Limit by weapon type and calibre only |
| Excess consumption: alert and justification | No | Over-limit issue is refused; consumption is not tracked |
| Weapon reports (armed deployment, training compliance, authorisation, movement) | Part | Movement and licence reports only |
| Block on expired licence / unapproved post | Part | Expired licence is blocked; post approval does not exist |
| Alerts: training expiry, weapon at site without authorised guard | Part | Licence expiry alerts only |

## 4. Non-functional

| Requirement | Status | Note |
|---|---|---|
| Role-based access | Part | Works on screen; anyone with browser tools can bypass it. SRS roles COO, Training Head do not exist |
| Audit logs for all actions | Part | Kept in the browser, so editable and lost if storage is cleared |
| Dashboard under 5 seconds | Not proven | Fast on mock data; never tested at real volume |
| Real-time refresh | No | Each browser has its own data |
| Ready for a mobile app | No | No API |
| 99% uptime | No | Nothing is hosted |

Section 5 (mobile app, biometrics, GPS, client portal) is marked out of scope and is not built.

## What should technically be covered

**A. Needed before anyone can use it for real**
1. Server and shared database, so all users see the same data.
2. Server-side sign-in, permissions and regional scoping.
3. Encryption in transit and at rest, especially CNIC, bank and medical data.
4. Private file storage for documents and photos, with size and type checks and virus scanning.
5. Audit log that users cannot edit.
6. Scheduler for the 5 PM shortage report, expiry checks and monthly runs.
7. Notifications (in-app plus email or SMS).
8. Backups with tested restore, and monitoring to show 99% uptime.
9. Migration of the legacy data.
10. Load testing against real volumes, security testing, and user acceptance testing.

**B. Functional gaps to build from this SRS, in suggested order**
1. Weapon control: armed posts, approved quantity, guard authorisation, training and licence gates. This is the largest gap and carries the most risk.
2. Two-step enrolment approval with the missing roles.
3. Rotation lock, replacement record, shuffling detection.
4. Profit and loss with margin alerts.
5. EOBI and social security coverage and capacity.
6. Store rules: separate shoe period, validity reports, absence flag.
7. The four named dashboards and PDF export.

**C. Things the SRS leaves out and should state**
Expected number of guards, users and records; backup frequency and recovery time; how long data is kept; supported browsers and phones; attendance rules in detail (salary depends on them); payroll tax and deductions; which outside systems it must connect to.

## Decisions needed
1. Which document governs when they differ, this SRS or FRD Parwest? The clearest clash is training: the SRS wants a block on deployment (mandatory for weapons), the FRD says training is not a gate.
2. Is the SRS part of the agreed scope? If so, the missing items need to be added to the FRD before they are built.
