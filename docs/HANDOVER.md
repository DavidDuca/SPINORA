# SPINORA handover

Version: virtual-credit prototype. This document is the final handover: what exists, how to run and deploy it, what was tested, and what is **not** done. Setup, environment variables and the Atlas / Render / Vercel guides are in the [README](../README.md); game maths is in [GAME_RULES.md](GAME_RULES.md).

## 1. Summary of implemented features
**Player platform**
- Registration (full name, username, email, mobile, date of birth, password + confirmation, terms/privacy acceptance; 18+ enforced on the server), login by email or username, remember me, logout, forgot/reset password, change password.
- Dashboard (balance, session count, recent wallet and game activity, deposit and verification status, available games), game lobby, profile (details, password, transactions, deposits, game history), notifications (live over Socket.IO), responsive layout with a bottom tab bar on phones.
- Three original games on server-side RNG: **Color Game** (shared timed rounds, live over Socket.IO), **Super Ace** (original three-card showdown), **Scatter Slots** (5 reels, 10 paylines, paytable, sound toggle, spin history).
- Central wallet: integer minor units, append-only ledger (previous/new balance, reference, description), atomic debit/credit, idempotency keys, never negative.
- QRPH deposit requests: amount, reference, mobile, date, time, optional receipt, duplicate-reference detection, status tracking, cancel while pending. Clearly labelled sandbox; submitting never credits.

**Administrator platform** (single admin, created by a seed script)
- Overview, player management (search, suspend/reactivate, verification review with reviewer and timestamp), deposit verification (filters, receipt viewer, history, under-review/approve/reject with confirmation and required rejection reason, exactly-once crediting), wallet ledger and adjustments (reason required, idempotent, never negative), game settings and sessions, reports with CSV export, read-only audit log, QRPH settings and starting credits, announcements.

**Platform**
- Security hardening, S3-compatible receipt storage, Render blueprint, Vercel configuration with security headers and CSP, documentation.

## 2. Project structure
```
SPINORA/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── games/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── scripts/
│   │   ├── services/
│   │   ├── sockets/
│   │   ├── utils/
│   │   ├── validators/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   │   ├── .gitkeep
│   │   ├── admin.test.ts
│   │   ├── auth.test.ts
│   │   ├── colorgame.test.ts
│   │   ├── db.ts
│   │   ├── deposit.test.ts
│   │   ├── games.api.test.ts
│   │   ├── games.engine.test.ts
│   │   ├── helpers.ts
│   │   ├── security.test.ts
│   │   ├── setup.ts
│   │   └── wallet.test.ts
│   ├── .env.example
│   ├── package-lock.json
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── docs/
│   └── GAME_RULES.md
├── frontend/
│   ├── public/
│   │   ├── .gitkeep
│   │   └── favicon.svg
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── context/
│   │   ├── features/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── utils/
│   │   ├── App.tsx
│   │   ├── index.css
│   │   ├── main.tsx
│   │   └── vite-env.d.ts
│   ├── .env.example
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   ├── postcss.config.js
│   ├── tailwind.config.js
│   ├── tsconfig.json
│   ├── vercel.json
│   └── vite.config.ts
├── .gitignore
├── README.md
└── render.yaml
```
Backend request path: `routes → middleware (auth, role, validation) → controllers → services → models`. Money logic is only in `services/wallet.service.ts`; game maths only in `games/`; payment logic would plug in beside `services/deposit.service.ts`.

## 3. Environment variables, Atlas, Vercel, Render, admin setup
See the README sections *Environment variables*, *MongoDB Atlas setup*, *Deploy the backend on Render*, *Deploy the frontend on Vercel*, *Cookies and domains*, and step 6 of the Render section for **administrator initialization** (`npm run seed:admin`).

## 4. Test results
Run in the sandbox that built the project (Node 22, MongoDB 8 replica set).

| Check | Result |
|---|---|
| Backend automated tests (Vitest + Supertest, real MongoDB replica set) | **123 passed / 123**, 8 files: wallet 7, auth 17, deposits 23, game engines 14, game API 28, Color Game rounds + Socket.IO 6, admin 18, security + deployment 10 |
| Backend TypeScript build (`npm run build`) | passes |
| Frontend type-check + production build | passes (main bundle about 350 kB; admin pages and each game load on demand) |
| `npm audit --omit=dev`, backend | 0 vulnerabilities (after upgrading bcrypt 6, zod 4) |
| `npm audit --omit=dev`, frontend | 3 reported, all `ws` reached through `socket.io-client`. `ws` is Node-only and is **not** in the browser bundle (checked), so they do not apply to the shipped app. React Router was upgraded to v7 to clear its advisories |
| Browser end-to-end (headless Chromium, real backend + database) | Register with validation errors, login, route guards (guest and player blocked from admin), deposit submit with receipt, play all three games with header balance equal to server balance, Color Game live round + bet + settlement, admin player review, deposit review and approval (+250 exactly once), wallet adjustment, game setting change visible to players, CSV download, audit entries. No page errors |
| Production CSP | Built app served with the exact `vercel.json` headers: no CSP violations across player, game and admin pages |
| Accessibility (axe-core, WCAG 2 A/AA, automated) | 0 violations on 20 pages after two fixes (button contrast, an ARIA misuse) |
| Phone width (390 px) | no horizontal overflow on all pages checked |
| Production-mode smoke test (compiled server, `NODE_ENV=production`) | health ok; cookies HttpOnly + Secure, `SameSite=None` or `Lax` with `COOKIE_DOMAIN`; CORS preflight correct; POST without client header gets 403; SIGTERM exits 0; unreachable database exits 1 with a clear error |
| Return-to-player (prototype maths) | Color Game 92.13% (exact); Scatter Slots 94.72% (exact, all 7.96 M combinations); Super Ace about 95.7% (simulated, 1 M rounds). Uncertified |

Bugs found by this testing and fixed along the way: deposit upload crashing on malformed `FILE_STORAGE_CONFIG` (now rejected at startup), NoSQL operator injection through query strings (now rejected), card corner text overflowing on Super Ace, low-contrast primary buttons, an unused `INITIAL_VIRTUAL_CREDITS` setting (replaced by an admin control).

**Not verified** (could not be, from the build sandbox): an actual deployment to Vercel, Render or Atlas; the S3 provider against a real bucket (unit-tested with a fake client only); browsers other than Chromium, including Safari's handling of cookies; Google Fonts loading (blocked in the sandbox, so screenshots use fallback fonts); screen-reader and keyboard-only manual testing; load and soak testing; email delivery.

## 5. Known limitations
- **No email is sent.** The notification service has an email hook, but no provider is configured, so **forgot-password emails are not delivered** until one is added (`setEmailProvider` in `services/notification.service.ts`). Until then the administrator can only recover access by re-seeding or editing the database.
- **Single instance only.** Color Game rounds use an in-process timer and Socket.IO has no adapter. Do not scale out without a shared scheduler and adapter. Free Render instances sleep and would stop rounds.
- **Games are prototypes.** Maths is original, uncertified and untested by a laboratory. Super Ace RTP is simulated, not exact. Slots payouts are floored to minor units.
- **Deposits are manual.** There is no payment-provider integration and no automatic payment confirmation. Approval in this build credits virtual credits only.
- **Single administrator, no MFA, no admin password-change screen.** Add MFA and an operational admin model before production.
- **Rate limiting is per IP**, not per account; there is no account lockout.
- **Receipts:** stored in your bucket with the provider's own encryption only; no antivirus scanning, no retention or deletion policy, no automated data-subject export or erasure.
- **Policies and responsible gaming:** terms, privacy and responsible-gaming pages are draft text; there are no deposit/loss limits, cool-offs or self-exclusion tools.
- **KYC:** the verification status is a manual label, not an identity-verification workflow.
- **Cookies:** the `*.vercel.app` + `*.onrender.com` combination uses third-party cookies and fails in Safari and other browsers. Use sibling subdomains with `COOKIE_DOMAIN`.
- **Reel strips and paylines** are not editable from the admin (by design); the paytable is.
- The frontend has no automated component tests; its checks are the type-checker, the production build and the browser scripts described above (not included as a test suite in the repo).

## 6. What is virtual or sandbox, and what is needed before real money
Everything is virtual credits: starting credits, game stakes and wins, deposit approvals and administrator adjustments. Nothing connects to a payment account. `REAL_MONEY_ENABLED` is a hard-coded `false`; no configuration or admin screen can turn it on.

Before any real-money operation the licensed operator needs, at minimum:
1. The gaming licence(s) and regulatory approvals for its jurisdiction, and written approval of this platform's use.
2. An **approved payment-provider integration** with independent payment confirmation (provider callbacks or reconciliation) and a secure secrets setup. The administrator must never credit real money because a screenshot or reference looks right.
3. **Independent certification** of the game maths, payout tables and RNG (this repository's figures are prototype values), and a fixed, controlled release process for them.
4. Operator-approved legal text, KYC/AML procedures, data-protection compliance (retention, access, erasure), and responsible-gaming tooling (limits, self-exclusion, support contacts).
5. Production hardening beyond this prototype: admin MFA, per-account lockout, an email provider, monitoring and alerting, backups and a restore drill, load testing, and an external security review or penetration test.
6. A deliberate, reviewed code change that enables real-money mode.
