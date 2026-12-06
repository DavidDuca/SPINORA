# SPINORA

A full-stack online gaming platform **prototype**: three original games, one central wallet ledger, a QRPH deposit-request workflow with administrator verification, and an admin dashboard.

> **Status: virtual credits only.** Real-money deposits, wagering, withdrawals and payouts are **disabled and cannot be switched on by configuration** (`REAL_MONEY_ENABLED` is hard-coded `false`). SPINORA is **not** licensed, certified or approved. The licensed operator must obtain all required authorizations, an approved payment-provider integration and independent game certification before any real-money use. See [Going live](#going-live-what-must-happen-first).

| | |
|---|---|
| Frontend | React 18, Vite, TypeScript, Tailwind, React Router 7, Axios, Socket.IO client, Lucide |
| Backend | Node 20+/22, Express, TypeScript, Mongoose, Socket.IO, JWT (httpOnly cookies), bcrypt, Zod 4, Helmet, express-rate-limit |
| Data | MongoDB (Atlas). Wallet writes use transactions, so a replica set is required (Atlas always is one) |
| Deploy | Vercel (frontend), Render (backend), MongoDB Atlas, S3-compatible bucket for receipts |

Other docs: [docs/GAME_RULES.md](docs/GAME_RULES.md) (rules, payouts, return-to-player) and [docs/HANDOVER.md](docs/HANDOVER.md) (test results, limitations, approvals needed).

## What is in the box
- **Players:** register (18+, terms), log in/out, remember me, forgot/reset password, profile, change password, wallet and ledger, deposit requests with receipt upload, notifications (live over Socket.IO), game history.
- **Games (server-side, CSPRNG):** Color Game (shared timed rounds), Super Ace (original three-card showdown), Scatter Slots (5 reels, 10 lines). Clients can only send a bet (and a colour); any other field is rejected.
- **Wallet:** integer minor units (1 credit = 100), append-only ledger with before/after balance, atomic debit/credit, idempotency keys, never negative.
- **Deposits:** pending → under review → approved/rejected/cancelled. Approval credits virtual credits exactly once, audit-logged. Duplicate references blocked after normalization. Receipts in private storage, served only through authenticated endpoints.
- **Admin:** overview, players (suspend, verification review), deposit verification, wallet ledger and adjustments (reason required), game settings and sessions, reports with CSV export, read-only audit log, QRPH settings, announcements. One administrator, created by a seed script (no public admin signup).

## Repository layout
```
backend/   Express API  (src/{config,controllers,games,middleware,models,routes,scripts,services,sockets,utils,validators}, tests/)
frontend/  React app    (src/{components,context,features,hooks,layouts,pages,services,types,utils})
docs/      GAME_RULES.md, HANDOVER.md
render.yaml  Render blueprint for the API
```

## Environment variables
### Backend (`backend/.env`, or Render environment)
| Variable | Required | Purpose |
|---|---|---|
| `NODE_ENV` | yes | `development`, `test` or `production`. Production turns on Secure cookies. |
| `PORT` | no | HTTP port (default 5000). Render sets it for you; the server listens on `0.0.0.0`. |
| `MONGODB_URI` | yes | MongoDB connection string including the database name (`/spinora`). |
| `JWT_SECRET` | yes | 32+ random characters; signs access tokens. |
| `JWT_REFRESH_SECRET` | yes | 32+ random characters, different from `JWT_SECRET`; signs refresh tokens. |
| `FRONTEND_URL` | yes | Exact origin of the frontend, e.g. `https://app.example.com` (CORS and Socket.IO allow only this origin). |
| `COOKIE_DOMAIN` | recommended in production | e.g. `.example.com` when frontend and API are sibling subdomains. Switches cookies to `SameSite=Lax`. See [Cookies and domains](#cookies-and-domains-read-this-before-deploying). |
| `FILE_STORAGE_PROVIDER` | yes | `local` (development only) or `s3`. |
| `FILE_STORAGE_CONFIG` | yes | JSON object for the provider (see [File storage](#file-storage)). The server refuses to start if it is not valid JSON. |
| `ADMIN_EMAIL` | seeding only | Email of the first administrator. |
| `ADMIN_PASSWORD` | seeding only | 12+ characters. Only `npm run seed:admin` reads it. **Remove it afterwards.** |
| `ADMIN_SETUP_SECRET` | seeding only | 16+ random characters; the seed script refuses to run without it. |

Starting virtual credits for new players are set in **Admin → Settings**, not by environment variable.

### Frontend (`frontend/.env`, or Vercel environment)
| Variable | Purpose |
|---|---|
| `VITE_API_URL` | API base URL including `/api`, e.g. `https://api.example.com/api`. |
| `VITE_SOCKET_URL` | API origin for Socket.IO, e.g. `https://api.example.com`. |

Vite inlines these **at build time**: change them, then redeploy. They are public. Never put secrets in `VITE_*` variables.

## Local development
Requires Node 20+ and MongoDB running as a **replica set** (single-node is fine).
```bash
# MongoDB (one-time): mongod --replSet rs0   then, in mongosh:  rs.initiate()
cd backend && cp .env.example .env     # edit MONGODB_URI and the secrets
npm install && npm run dev             # http://localhost:5000/api/health
cd ../frontend && cp .env.example .env
npm install && npm run dev             # http://localhost:5173
```
Create the administrator once (reads `ADMIN_*` from `.env`):
```bash
cd backend && npm run seed:admin       # then delete ADMIN_PASSWORD from .env
```
Then open `/login` with that email. In **Admin → Settings** set the QRPH image and switch deposits on.

### Tests
```bash
cd backend && npm test        # Vitest + Supertest against an in-memory MongoDB replica set
cd backend && npm run sim     # return-to-player figures for the game math
cd frontend && npm run build  # type-check + production build
```
`mongodb-memory-server` downloads a MongoDB binary. If your network blocks that, point it at a local one:
`MONGOMS_SYSTEM_BINARY=/path/to/mongod MONGOMS_VERSION=<its version> npm test`.

## MongoDB Atlas setup
1. Create a project and a cluster. **M0 (free) supports transactions**; use a paid tier with backups for anything beyond a demo.
2. **Database Access:** add a database user with a long random password and the `readWrite` role on `spinora` only.
3. **Network Access:** allow the IPs that connect. For Render without static outbound IPs this means `0.0.0.0/0`; the database password and TLS then protect the cluster, so use a strong password. Paid Render plans can use static outbound IPs, which you can allow instead.
4. **Connect → Drivers:** copy the `mongodb+srv://…` string, replace `<password>`, and add the database name before the `?`: `mongodb+srv://user:pass@cluster0.xxxx.mongodb.net/spinora?retryWrites=true&w=majority`. This is `MONGODB_URI`.
5. Indexes (unique usernames, emails, deposit references, ledger idempotency keys) are created automatically on first start.
6. Enable backups and alerts. The ledger is append-only: restore, don't edit.

## File storage
Receipts and the QRPH image are stored privately and only returned through authenticated API calls.
- `local` writes to disk. **Render's disk is wiped on every deploy: use `s3` in production.**
- `s3` works with AWS S3, Cloudflare R2, Backblaze B2 and MinIO. Create a **private** bucket (block all public access) and a key limited to that bucket. Examples for `FILE_STORAGE_CONFIG`:
```json
{"bucket":"spinora-private","region":"ap-southeast-1","accessKeyId":"…","secretAccessKey":"…","prefix":"prod/"}
{"bucket":"spinora-private","region":"auto","endpoint":"https://<account-id>.r2.cloudflarestorage.com","accessKeyId":"…","secretAccessKey":"…"}
```
The S3 provider is covered by unit tests with a fake client; **test it once against your real bucket** (upload a QR image in Admin → Settings, submit a receipt, open it as admin) before relying on it.

## Deploy the backend on Render
1. Push the repo to GitHub/GitLab. In Render choose **New → Blueprint** and select the repo; it reads `render.yaml` (root directory `backend`, build `npm ci && npm run build`, start `npm start`, health check `/api/health`).
2. Fill the prompted secrets: `MONGODB_URI`, `FRONTEND_URL`, `FILE_STORAGE_CONFIG` (and `COOKIE_DOMAIN`). `JWT_SECRET` and `JWT_REFRESH_SECRET` are generated for you.
3. Keep **one instance** on a **paid, always-on plan**. Color Game rounds run on an in-process timer and the service must not sleep. Scaling out would need a shared scheduler and a Socket.IO adapter first.
4. Add your API custom domain (e.g. `api.example.com`) under **Settings → Custom Domains**.
5. After the first successful deploy, check `https://api.example.com/api/health` returns `{"success":true,"data":{"status":"ok","db":true}}`.
6. **Create the administrator.** On your own machine, with the production values:
   ```bash
   cd backend && npm ci
   MONGODB_URI='…' JWT_SECRET='…' JWT_REFRESH_SECRET='…' FRONTEND_URL='https://app.example.com' \
   ADMIN_EMAIL='you@example.com' ADMIN_PASSWORD='a-long-unique-passphrase' ADMIN_SETUP_SECRET='$(openssl rand -hex 16)' \
   npm run seed:admin
   ```
   (Or use a Render Shell on a paid plan with `npm run seed:admin:prod`.) It refuses to create a second administrator. Never store `ADMIN_PASSWORD` on Render.

## Deploy the frontend on Vercel
1. **Add New → Project**, import the repo, set **Root Directory** to `frontend`. Framework preset: Vite. Build command `npm run build`, output `dist` (already in `vercel.json`).
2. Add environment variables `VITE_API_URL` (`https://api.example.com/api`) and `VITE_SOCKET_URL` (`https://api.example.com`), then deploy.
3. `vercel.json` rewrites every route to `index.html` (so refreshing `/admin/deposits` works) and sets security headers including a Content-Security-Policy that allows only your own scripts, Google Fonts, and `https:`/`wss:` connections. If you host the API on a non-HTTPS origin (don't), loosen `connect-src`.
4. Add your app domain (e.g. `app.example.com`) and make sure the backend `FRONTEND_URL` matches it exactly.

## Cookies and domains (read this before deploying)
Sessions are httpOnly cookies. If the frontend and API are on **unrelated domains** (`*.vercel.app` and `*.onrender.com`), the cookies are third-party. Safari and several other browsers block these, so **login will fail for many users**. For production use **sibling subdomains of one domain you own**: frontend `app.example.com`, API `api.example.com`, and set `COOKIE_DOMAIN=.example.com` (cookies then use `SameSite=Lax`). The `*.vercel.app` + `*.onrender.com` setup is acceptable only for a quick demo in Chrome.
State-changing requests also require the `x-spinora-client: web` header (CSRF defence), which the frontend adds automatically.

## Security notes
Passwords hashed with bcrypt (cost 12). Short-lived access cookie plus refresh cookie, invalidated on logout, password change/reset and suspension. Zod validation on every body; strict schemas reject unknown fields (no mass assignment, no client-supplied outcomes). Query parameters must be plain strings (operator injection such as `?status[$ne]=x` is rejected). Role checks on every admin route. Rate limits on the API, login/registration, deposits and play. Helmet headers, CORS limited to `FRONTEND_URL`, `no-store` on API responses. Uploads are validated by content (magic bytes), limited to 3 MB and never served from a public path. Ledger and audit-log models refuse updates and deletes. Dependencies were audited with `npm audit` (see HANDOVER for the result).

## Going live: what must happen first
These are outside the code and are the operator's responsibility:
1. All gaming licences and regulatory approvals for the operator and jurisdiction.
2. An approved payment-provider integration for QRPH, with **independent confirmation of payment** (provider callbacks or reconciliation). A screenshot or reference number is never proof of payment. Add it behind the existing deposit service and keep payment secrets on the backend only.
3. **Independent testing and certification** of the game mathematics, payout tables and random number generation. Figures in this repo are uncertified prototype numbers.
4. Operator-approved legal text (terms, privacy policy, responsible-gaming page), KYC/identity-verification procedures, data-protection compliance, and responsible-gaming tools (limits, self-exclusion, support contacts).
5. A deliberate code change to enable real-money mode, plus a security review and load test. Nothing in configuration can enable it.

## Known limitations
See [docs/HANDOVER.md](docs/HANDOVER.md#known-limitations) for the full, current list.
