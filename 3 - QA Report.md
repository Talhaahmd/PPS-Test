# PPS ERP prototype: QA report against FRD Parwest.pdf

## Result
**Not every FRD requirement is met.**

**Functional requirements** (959 in FRD Parwest.pdf, plus 93 from the signed Phase 0 document, which the PDF does not reproduce):

| Phase | Requirements | Met | Built with a substitute | Not met |
|---|---|---|---|---|
| 0 (separate signed document) | 93 | 92 | 1 | 0 |
| 1 | 139 | 138 | 1 | 0 |
| 2 | 320 | 313 | 1 | 6 |
| 3 | 69 | 68 | 0 | 1 |
| 4 | 118 | 111 | 1 | 6 |
| 5 | 92 | 79 | 4 | 9 |
| 6 | 72 | 70 | 0 | 2 |
| 7 | 64 | 54 | 0 | 10 |
| 8 | 85 | 70 | 0 | 15 |
| **Total** | **1,052** | **995** | **8** | **49** |

**Non-functional requirements** (69 in the PDF): 6 met, 44 partly met, 19 not met. Earlier reports left these out.

## What was checked in this round
| Check | Result |
|---|---|
| The app's requirement text and acceptance criteria against the PDF | 959 of 959 match |
| Permission flags in the PDF tables against the app | All 193 names found |
| Settings tables | Several wrong defaults fixed (below); some rows have no setting |
| Acceptance criteria, line by line | Phases 5 to 8 in this round; 1 to 4 in the previous round |
| Automated checks | 2,957 run, 0 failing (they do not exercise file reading or writing) |
| Click-through as superuser | 210 module pages, 1,045 tabs, 5,126 button clicks; 1 crash and 2 warnings found and fixed. Not repeated after the fixes |
| Page load for every role | 16 accounts, all 210 pages each, none failed to load |

"Met" means a named check of mine passes. It is not independent acceptance testing, and nobody has signed off any requirement. Clicking buttons shows they do not crash, not that each one does the right thing. The field tables in the PDF's appendices were not re-compared in this round.

## Found and fixed in this round
- Downloading a client document could crash the screen.
- Saving a setting without changing it stored an empty value.
- Defaults that did not match the PDF: CNIC warning days, invoice retention, audit online window and export size, report queue size, import row limit, assistant log retention, maximum loan, payroll backdate window, payroll export retention, overage age.
- No separate upload for branches in client bulk import.
- Client bulk import rejected every row: its template lacked mandatory columns.
- Queued report exports never became ready.
- A posted invoice refusal did not name the invoice; a removed branch showed as a dash.
- Family report showed masked rows where it should show counts only.
- Missing: recovering session on the loan report, header terms on the invoice, template date in the workbook warning, link to fix a billing exception, replacement successor on issues, printable purchase order, average cost and licence columns, tokens per assistant message.
- A stock balance breach was reported but did not block further movements.

## Built with a substitute (8, not met as written)
| Requirements | The FRD asks for | The prototype does |
|---|---|---|
| FR-USR-09, CLM-16, BSI-01 | Upload of .xlsx **or .xls** | .xlsx and CSV; the old .xls format is refused with a message |
| FR-CWB-01 | Template as .xlsx **or .ods** | .xlsx only |
| FR-BSL-01, PST-04, BRO-02, BRO-03 | A stored PDF | A page you print to PDF from the browser |

## Real .xlsx (added with ExcelJS 4.4.0)
Exports are written as .xlsx, uploads and templates read .xlsx, and client workbook templates are filled and downloaded as .xlsx. Tested in the browser: leading zeros and CNICs survive a round trip, text starting with "=" stays text, a renamed text file is refused, a two-sheet client file stages both sheets, and one export button and one upload screen were driven on screen. Not every export and upload screen was driven by hand, and file downloads from the single-file app were not tested.

`npm audit` reports 5 vulnerabilities (2 moderate, 2 high, 1 critical) in the installed packages. Those shown in the part of the report reviewed come from ExcelJS's dependencies (unzipper, uuid) and from the Vite development server (esbuild). Review them before any real deployment.

## Not met (49)
Many have the screen or rule built; the reason says what is missing.

| Phase | Requirement | Reason |
|---|---|---|
| 2 | FR-PHO-03 | Private server storage and a permission-checked server route need a backend. The prototype only simulates them: random per-guard file reference and a permission check before opening. |
| 2 | FR-LRD-05 | Two truly simultaneous saves need a server transaction. In a single browser the second request is evaluated after the first and refused at capacity. |
| 2 | FR-SRX-01 | A single SQL statement with indexes and a load test needs a database. |
| 2 | FR-BDI-03 | Set-based database aggregation is a server performance requirement; the prototype aggregates in one in-memory pass. |
| 2 | FR-DLR-02 | There is no storage server or URL space in the prototype to protect. |
| 2 | FR-DLR-03 | Migrating and counting legacy files needs the legacy file store. |
| 3 | FR-RFC-02 | Built: the course-name master with add, rename, deactivate and validity. Not done: carrying over the legacy free-text names needs the legacy data. |
| 4 | FR-HOL-05 | Built: the holiday calendar is the only holiday store. Not done: archiving the three 2019 rows of the legacy table needs the legacy data. |
| 4 | FR-STD-06 | Built: the legacy total and per-region tables are not read. Not done: checking their values against the defaults at migration needs the legacy data. |
| 4 | FR-UNP-05 | Built: one register with every change audited. Not done: migrating the 368 legacy records and the second table needs the legacy data. |
| 4 | FR-LEG-02 | Needs the legacy database: 7.69M rule rows, 12,758 posted and 2,439 generated rows are not supplied. A read-only archive screen with mock counts and export is built. |
| 4 | FR-LEG-03 | Migration of live legacy records needs the legacy data, which is not supplied. The mock records already refer to guard records. |
| 4 | FR-LEG-04 | Comparing and archiving the legacy reference, orphan and paid tables needs their data, which is not supplied. Named placeholders are in the archive screen. |
| 5 | FR-RUN-07 | An unattended monthly run needs a server scheduler. The run function, its failure notification and safe retry are built and can be started from the screen. |
| 5 | FR-INR-05 | Needs a database constraint; there is no database. The single write path refuses a second live invoice for the same client, branch and month. |
| 5 | FR-STS-03 | A daily scheduled run needs a server scheduler. The rule with once-per-threshold notices is built and can be started from the screen. |
| 5 | FR-DLV-01 | Sending e-mail needs a mail server. The send screen records recipients, time, user and a simulated outcome. |
| 5 | FR-DLV-02 | Real delivery failures and bounces need a mail server. Failure, retry and bounce recording work on simulated results. |
| 5 | FR-DLV-04 | Bulk sending needs a mail server; per-invoice results are simulated. |
| 5 | FR-CWB-04 | An .xlsx template is now filled and returned with its values, formulas and styles kept in the test file, but the result is not byte-identical, charts and images were not tested, and .ods is not supported. |
| 5 | FR-SEC-03 | Registered, monitored and retried jobs and missed-run alerts need a server scheduler. Job runs are logged when started from the screen. |
| 5 | FR-SEC-04 | Needs the legacy database (6,162 invoices and 7,984 lines); it is not supplied. |
| 6 | FR-SCH-04 | A queued job that builds and e-mails due reports needs a server and a mail service. Runs can be started from the screen and outcomes are recorded with simulated sending. |
| 6 | FR-SCH-06 | Cut-over of the legacy every-minute schedule and migration of its 10 definitions and 9 recipients need the legacy system, which is not supplied. |
| 7 | FR-TKM-01 | Needs a server secret store and rotation of the legacy mailbox password. The prototype holds no mail credential. |
| 7 | FR-TKM-02 | A scheduled mailbox read needs a server and a real mailbox. A manual run with a lock and last-run marker works on a mock mailbox. |
| 7 | FR-TKM-04 | Sending an acknowledgement needs a mail server. Attachment validation, private storage and run history work on the mock mailbox. |
| 7 | FR-TKQ-01 | Real mail sending needs a mail server. Comment and delivery are separate steps with queued, sent, failed and retry on simulated delivery. |
| 7 | FR-AUS-03 | Archiving and partitioning the audit table need a database. The browser keeps only the latest 4,000 entries. |
| 7 | FR-AUS-04 | A browser-held log can be edited by anyone with developer tools, so it cannot be made unchangeable without a server. No screen edits it, and reading others’ entries is logged. |
| 7 | FR-AIC-03 | Speech transcription needs an external service. The heartbeat is built. |
| 7 | FR-AIQ-01 | Generated queries need a database with a read-only account and a language model. Questions are answered only from registered reports. |
| 7 | FR-AIS-01 | Needs a server secret store and rotation of the legacy credentials. The screen shows only whether each credential is set. |
| 7 | FR-MQU-01 | The 123 legacy mail queues need the legacy system. Creating, editing and deactivating queues is built. |
| 8 | FR-STO-01 | Built: store code, name, type, office, address and active flag, with a code required. Not done: the 12 legacy stores cannot be migrated without the legacy data. |
| 8 | FR-PCT-01 | Built: mandatory fields, unique code and the four explicit properties. Not done: migration of 217 products, 61 categories and 22 brands needs the legacy data. |
| 8 | FR-PCT-04 | Built: categories nest by parent, a category with products cannot be deleted, and category, unit and brand are checked on save. Not done: there is no database to enforce the relationships. |
| 8 | FR-VND-01 | Built: vendor fields, active flag and dated price list. Not done: the 12 legacy vendors cannot be migrated without the legacy data. |
| 8 | FR-IVL-04 | Each posting is applied in one step within a browser tab, but two tabs or users cannot lock a shared row without a server and database. |
| 8 | FR-PUR-01 | Built: numbered orders with vendor, store, lines, vendor invoice number and attachments. Not done: migration of 287 purchases and 1,519 lines needs the legacy data. |
| 8 | FR-ADJ-01 | Built: numbered adjustment with store, mandatory reason, lines and approver. Not done: the 654 legacy adjustments cannot be migrated without the legacy data. |
| 8 | FR-GIA-02 | Built: issues point to the Phase 2 guard record and show the Secure Ops ID; name, client and branch are read, not copied. Not done: matching 84,472 legacy assignments needs the legacy data. |
| 8 | FR-EIA-02 | Built: only categories assigned to employees are offered. Not done: migration of 9,144 legacy assignments and 41 employees needs the legacy data. |
| 8 | FR-DEM-01 | Built: numbered demand with from and to store, lines and status trail. Not done: the 291 legacy demands cannot be migrated without the legacy data. |
| 8 | FR-LIC-01 | Built: mandatory licence fields, optional numbers, validated private attachments. Not done: the 2,577 legacy licences cannot be migrated without the legacy data. |
| 8 | FR-SER-02 | Built: each item shows every movement, holder and condition. Not done: migration of 1,643 legacy items needs the legacy data. |
| 8 | FR-SPM-01 | Built: store users are Phase 0 users and store roles are Phase 0 roles. Not done: migration of 26 store users and 67 assignments needs the legacy data. |
| 8 | FR-ITG-02 | Built: matching by guard, item and date with each difference resolved by a person, run on sample rows. Not done: the migration reconciliation needs the legacy ERP and Store records. |
| 8 | FR-ITG-03 | Depends on the legacy migration. The unassigned-inventory report is built in Phase 6. |

## Non-functional requirements (69)
| ID | Area | Status | Note |
|---|---|---|---|
| NFR-AUD-03 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-04 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-05 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-06 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-07 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-08 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-09 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-AUD-10 | Audit | Partly | Actions are logged with actor, time, IP (simulated), before and after. The log can be edited in the browser, keeps 4,000 entries and cuts long values at 600 characters. |
| NFR-DAT-01 | Data | Not met | JavaScript stores money as floating-point numbers, rounded per line. Not exact decimals. |
| NFR-DAT-02 | Data | Partly | Months come from dates and lines are rounded, but amounts are floating-point. |
| NFR-DAT-03 | Data | Met | Every invoice has its own billed month. |
| NFR-INT-03 | Data integrity | Not met | No database, so no transactions. |
| NFR-INT-04 | Data integrity | Met | Records are dated and soft-deleted. |
| NFR-INT-05 | Data integrity | Not met | No concurrent users to protect against without a server. |
| NFR-INT-06 | Data integrity | Not met | No database transactions or concurrency control. |
| NFR-INT-07 | Data integrity | Met | History is dated; hard delete is restricted and audited. |
| NFR-INT-08 | Data integrity | Met | Session counters are now derived from rows (fixed in this round). |
| NFR-INT-09 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-INT-10 | Data integrity | Met | Attendance, training and residence history are kept; balances are derived. |
| NFR-INT-11 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-INT-12 | Data integrity | Met | Payroll records point to the guard record. |
| NFR-INT-13 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-INT-14 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-INT-15 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-INT-16 | Data integrity | Partly | The rule is applied in the app; database transactions and constraints are missing. |
| NFR-MIG-01 | Migration | Not met | Legacy files were not supplied. |
| NFR-MNT-01 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-02 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-03 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-04 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-05 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-06 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-MNT-07 | Maintainability | Partly | Many values are settings, but some names and limits remain in code. Not audited line by line. |
| NFR-PRF-03 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-04 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-05 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-06 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-07 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-08 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-09 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-10 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-11 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-12 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-13 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-14 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-PRF-15 | Performance | Not met | Performance at the stated volumes needs the real server, database and load testing. |
| NFR-SEC-05 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-06 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-07 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-08 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-09 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-10 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-11 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-12 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-13 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-14 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-15 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-16 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-17 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-SEC-18 | Security | Partly | Checked in the browser only. There is no server-side permission check, private file storage or malware scan. |
| NFR-USA-04 | Usability | Not met | Dropdowns are plain lists, not searchable. This one can be built; it has not been. |
| NFR-USA-05 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-06 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-07 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-08 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-09 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-10 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-11 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |
| NFR-USA-12 | Usability | Partly | Present on the screens and rules that were checked; not verified on every screen. |

## Other things the prototype cannot do
- Mail, notifications, mail intake and delivery results are simulated. Scheduled jobs run from a button or a short in-page timer.
- Files are kept as name, type and size. The first bytes are checked when a file is chosen; contents are not stored.
- The Store is called in-process, the map is a coordinate plot and the assistant is rule-based (and on by default, although the FRD default is off).
- Legacy migration and reconciliation run on sample rows only.
- Permissions are enforced in the browser, so they are not a security control.
- These settings in the FRD's tables are not editable in the app: medical form overdue days, deserted days, scheduled report recipient limit and retries, assistant token limit, mail poll and lock times, net-pay warning switch, number of approvers, wage components per office.

## Waiting on PPS
- Open items keep the FRD default until PPS answers.
- Payroll flag mapping and the wording of Terms 10.8 and 10.10.
- Sub-phase 2A was not supplied.

## Defects in the FRD itself
- Module 2B.2 cites open item O-06, which is not in the open-items register (it starts at O-11).
- 47 of the 175 open items are not cited by any module.
