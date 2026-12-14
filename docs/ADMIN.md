# Lanyard admin guide

Setup and operations for the people who run the server. Nothing here appears in the app.

## What runs where

- One Docker container (Node 24) serving the app on port 3000.
- A reverse proxy of your choice (nginx, Caddy, IIS, Traefik, …) in front of it handles HTTPS.
  Keep it on the internal network.
- Everything Lanyard stores lives in `/data` inside the container (mount a volume there):
  - `/data/lanyard.db` – SQLite database (plus `-wal` and `-shm` files while running)
  - `/data/photos/` – photo files
- Database migrations run automatically every time the container starts.

## 1. Register the app in Microsoft Entra

In the Entra admin center → **App registrations** → **New registration**:

1. Name: `Lanyard`. Supported account types: **this organizational directory only**.
2. Redirect URI: platform **Web**, value `https://<your host>/auth/callback`
   (must match `PUBLIC_URL` exactly, plus `/auth/callback`).
3. **Certificates & secrets** → new client secret. Copy the value into `ENTRA_CLIENT_SECRET`.
   Note the expiry date; sign-in stops working when it expires.
4. **API permissions**: `User.Read` (delegated) is enough. Grant admin consent.
5. **Token configuration** → **Add groups claim** → choose **Groups assigned to the application**
   and **Group ID** for the ID token. Then in **Enterprise applications → Lanyard → Users and groups**,
   assign the three role groups below.

   Assigning only the role groups keeps tokens small. If you instead emit all security groups and a
   user is in more than 200, Entra drops the list from the token and Lanyard asks Microsoft Graph
   instead; that needs `GroupMember.Read.All` (delegated) with admin consent.

## 2. Create the role groups

Create three security groups (or reuse existing ones) and copy each **Object ID**:

| Role | Can do | Env var |
|---|---|---|
| Admin | Everything: templates, imports, settings, users | `ROLE_ADMIN_GROUP` |
| Operator | Take photos, edit people, print – only in their assigned buildings | `ROLE_OPERATOR_GROUP` |
| Viewer | Search and view | `ROLE_VIEWER_GROUP` |

A person in several groups gets the highest role. A person in none can't sign in.
Roles are re-read at every sign-in, so removing someone from a group takes effect at their next
sign-in (sessions last at most 12 hours).

Operators start with no buildings and see no one until an admin assigns theirs on the **Admin**
page (click the Buildings cell). Building names come from the roster, so import people first.

## 3. Configure and start

Copy `.env.example` to `.env` next to `docker-compose.yml` and fill it in:

| Variable | Required | Notes |
|---|---|---|
| `PUBLIC_URL` | yes | e.g. `https://badges.district.internal`. Used for the sign-in redirect and form protection. |
| `ENTRA_TENANT_ID` | yes | Directory (tenant) ID |
| `ENTRA_CLIENT_ID` | yes | Application (client) ID |
| `ENTRA_CLIENT_SECRET` | yes | From step 1.3 |
| `ROLE_ADMIN_GROUP` / `ROLE_OPERATOR_GROUP` / `ROLE_VIEWER_GROUP` | at least one | Group object IDs |
| `SESSION_SECRET` | yes | 32+ random characters: `openssl rand -base64 48`. Changing it signs everyone out. |
| `DATA_DIR` | no | Defaults to `/data` in the container |
| `PORT` | no | Defaults to `3000` |

The container refuses to start if a required value is missing, and logs which one.

Point your reverse proxy at port 3000 (change the published port in `docker-compose.yml` if needed),
then:

```sh
docker compose up -d --build
docker compose logs -f lanyard
```

## Importing people

**People → Import CSV** (admins only). Export from your student information system or HR system
with one header row. Lanyard guesses which column is which; check the choices, then save them
under a name to reuse next time.

- People are matched by ID (case doesn't matter). Matching people are updated, new IDs are added.
- **This file lists everyone** marks people inactive when they're missing from the file. It only
  looks at people with the same type (student/staff) and building as the rows in the file, so a
  one-building export never affects other buildings. Nobody is ever deleted.
- Rows with no ID, no name, an unknown student/staff value or a repeated ID are skipped and listed
  by line number in the preview.
- The whole import saves at once; if anything fails, nothing changes.
- UTF-8 and older Excel (Windows-1252) files both work. Comma, semicolon and tab separators work.

## Photos

- **The camera only works over HTTPS** (browsers block it on plain `http://` except on
  `localhost`). Serve Lanyard through the HTTPS proxy, with a certificate the iPads trust.
- The first time, each iPad or PC asks to allow the camera. If someone taps Don't Allow, reset it in
  Safari: **aA → Website Settings → Camera → Allow** (iPad), or the camera icon in the address bar
  (Edge/Chrome). Upload photo still works without a camera.
- Photos are cropped to badge shape (4:5) and resized to 960 × 1200 JPEG in the browser before
  upload, with a 192 × 240 thumbnail. Each is about 100–250 KB.
- Picture-day zips: photos named by student or staff ID (`240318.jpg`). Folders inside the zip are
  fine. Photos are center-cropped; retake any that look off from the person's page.
- Earlier photos are kept. Pick a different one from the person's **Edit** page.
- Files live in `/data/photos/people/<person>/`. Back them up with the database.

## Updating

```sh
git pull
docker compose up -d --build
```

Migrations apply on start. Take a backup first (below).

## Backup and restore

An in-app backup download is planned (build step 7). Until then, with the container running:

```sh
docker compose exec lanyard node -e "require('better-sqlite3')('/data/lanyard.db').backup('/data/backup.db').then(()=>console.log('ok'))"
docker compose cp lanyard:/data/backup.db ./lanyard-backup.db
docker compose cp lanyard:/data/photos ./lanyard-photos
```

To restore: stop the container, copy `lanyard.db` and `photos/` back into the volume (remove any
`lanyard.db-wal` / `lanyard.db-shm`), start it again.

## Local development

```sh
npm install
npm run dev        # http://localhost:5173
```

With no Entra settings, the dev server shows a **Development sign-in** with Admin / Operator /
Viewer buttons. That option only exists in `npm run dev`, never in a production build.

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright). Run `npx playwright install` once first. |
| `npm run check` | Type check |
| `npm run db:generate` | Create a migration after editing `src/lib/server/db/schema.ts` |
