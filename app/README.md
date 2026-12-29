# PPS Guard Management ERP: React prototype

Built from `FRD Parwest.pdf` (Phases 0 to 8) and `FRD Parwest - Conflicts and Resolutions.pdf`. React 18 + Vite. No backend: all data is mock data kept in the browser's local storage.

## Run it locally
Requires Node 18 or later.

```bash
cd app
npm install
npm run dev
```

Open http://127.0.0.1:5173 and sign in with an account from `../1 - Credentials.md` (for example `super@pps.test` / `Super#2026`).

Other commands:
- `npm run build` produces a single self-contained `dist/index.html`.
- `npm run preview` serves the built version.

## Where things are
- `src/data/frd.json`: the FRD content (210 modules, 1,052 requirements, 289 conflicts, 175 open items) with FRD page numbers.
- `src/workspaces/`: custom screens (deployment, attendance, payroll, billing, stock, admin, reports, supporting modules).
- `src/engines.js`: business rules (deployment gate, payroll, billing, stock).
- `src/fieldsFD.js`: field lists curated from requirement text for modules the FRD gives no field table for.
- Tools menu in the app: Test console, Specification audit, Requirement traceability, Conflicts, Open items, Demo accounts.

Every module screen, workspace and form carries a source tag: FRD file, phase, module number, requirement range and FRD page.
