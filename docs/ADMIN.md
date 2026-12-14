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

## Importing people and photos

Everything comes in through **Import** in the sidebar. Admins import people data and photos;
operators can import photos for their buildings.

**People data** (CSV): usually the photographer's data file, or an export from your student
information system or HR system, with one header row. Lanyard guesses which column is which;
check the choices, then save them under a name to reuse next time.

- People are matched by ID (case doesn't matter). Matching people are updated, new IDs are added.
- **This file lists everyone** marks people inactive when they're missing from the file. It only
  looks at people with the same type (student/staff) and building as the rows in the file, so a
  one-building export never affects other buildings. Nobody is ever deleted.
- Set extra columns (Homeroom, Teacher, Bus…) to **Custom field** to keep them. New ones are added
  under **Admin → Fields** automatically.
- If the photographer's file has a column with each photo's file name (`IMG_0412.JPG`), set it to
  **Photo file name**. Photos uploaded next are matched with it.
- Rows with no ID, no name, an unknown student/staff value or a repeated ID are skipped and listed
  by line number in the preview.
- The whole import saves at once; if anything fails, nothing changes.
- UTF-8 and older Excel (Windows-1252) files both work. Comma, semicolon and tab separators work.

**Photos**: a zip or a set of JPEG/PNG files. Each is matched by the data file's photo column
(when you imported one just before), otherwise by a file name that is the person's ID
(`240318.jpg`). The preview lists anything that didn't match.

**Year rollover:** import the new full export with **This file lists everyone**, then use bulk
edit on **People** for anything the export doesn't carry (for example, tick grade 9 and set the
building).

## Custom fields

**Admin → Fields** lists the extra fields every person has, students and staff alike. Add, rename
(values move with it), reorder, or delete (removes the values from everyone). Tick **Column in
People list** to show one in the list. Custom fields can go on badges as data fields in the
designer.

## Bulk changes

On **People**, tick the boxes (the top box picks the whole page, then **Select all N matching**
picks everyone the filters match). Then:

- **Edit fields:** tick the fields to change and enter the new value. Leave a ticked field blank
  to clear it.
- **Print badges:** opens the print page for them.
- **Mark inactive / Mark active.**

Operators can only change people in their buildings. Every bulk change is in the audit log.

## Photos

- **The camera only works over HTTPS** (browsers block it on plain `http://` except on
  `localhost`). Serve Lanyard through the HTTPS proxy, with a certificate the iPads trust.
- The first time, each iPad or PC asks to allow the camera. If someone taps Don't Allow, reset it in
  Safari: **aA → Website Settings → Camera → Allow** (iPad), or the camera icon in the address bar
  (Edge/Chrome). Upload photo still works without a camera.
- Photos are cropped to badge shape (4:5) and resized to 960 × 1200 JPEG in the browser before
  upload, with a 192 × 240 thumbnail. Each is about 100–250 KB.
- Photographer zips are imported under **Import** (see above). Folders inside the zip are fine.
  Photos are center-cropped; retake any that look off from the person's page.
- Earlier photos are kept. Pick a different one from the person's **Edit** page.
- Files live in `/data/photos/people/<person>/`. Back them up with the database.
- **Retakes:** on a person's panel, **Take photo** or **Retake photo** uses the computer's,
  iPad's or phone's camera (over HTTPS). On a phone, **Upload photo** also offers the phone's own
  camera app.

## Templates

- Admins edit badge designs under **Templates**. Each person type (students, staff) has one
  **default** template; every badge for that type prints with it.
- To change the design for a new school year, use **New template** to copy the current one, edit
  the copy, then **Make default** when it's ready. The old one stays for the print log.
- Templates that have printed badges can't be deleted.
- Fonts are limited to Inter, Arial, Georgia and Courier New so badges look the same on every PC.
- Logos are stored inside the template (PNG or JPEG, up to about 500 KB).
- The district's return address and phone on the badge back are plain text in the template.

## Printing

Lanyard prints through the browser and the normal Windows card printer driver.

**Setting up a printer computer (once):**

1. Install the card printer's Windows driver. Set its card size to CR80 and turn on duplex if
   badges are two-sided.
2. In Lanyard, open **Print** and check **Print settings for this computer**:
   - *Page shape*: most card printer drivers expect **Landscape**. Lanyard turns portrait badges to
     fit.
   - *Back prints upside down*: tick this if test badges come out with the back flipped.
3. Click **Print alignment test badge**. In the print dialog pick the card printer, set
   **Margins: None**, **Scale: 100%** (or "Actual size") and turn off **Headers and footers**.
4. The orange border should be an even 1/16 in from every edge. If it isn't, change **Nudge** (in
   millimetres) and print the test again.

Settings are saved in that computer's browser. A different computer or browser needs its own setup.

**Printing badges:**

- One badge: **Print badge** on the person's panel.
- Several: tick people on **People** and press **Print badges**, or use **Print**, pick a list
  (Everyone, a grade, Staff), untick anyone to skip, then **Print**. Up to 500 at a time.
- Each print run is noted in **Recent prints** on the Print page and in the audit log. Lanyard
  doesn't ask why or whether it came out: if a badge misprints, print it again.

## Audit log

**Admin → Audit log** lists everything people change: sign-ins, edits, bulk changes, imports,
photos, prints, template and field changes, building assignments and backups. Filter by kind or by person, page back with
**Older**, or **Download CSV** for a spreadsheet. Entries are never deleted.

## Updating

```sh
git pull
docker compose up -d --build
```

Migrations apply on start. Download a backup first (**Admin → Backup**).

## Backup and restore

**From the app:** **Admin → Backup → Download backup** gives a zip with:

- `lanyard.db`: a consistent copy of the database, taken while Lanyard keeps running
- `photos/`: every photo
- `README.txt`: how to restore

Backups contain student names and photos: store them where only district staff can reach them.
The in-app download refuses if the backup would be over 4 GB; use the server backup below instead.

**Nightly from the server:** schedule this on the Docker host (cron or Task Scheduler). It takes
a safe copy of the database while Lanyard runs, then archives the whole data volume:

```sh
docker compose exec -T lanyard node -e "require('better-sqlite3')('/data/lanyard.db').exec(\"VACUUM INTO '/data/backup.db'\")"
docker run --rm -v lanyard-data:/data -v "$PWD/backups":/out alpine \
  tar czf /out/lanyard-$(date +%F).tar.gz -C /data backup.db photos
docker compose exec -T lanyard rm /data/backup.db
```

Keep at least a week of these, and copy them off the server.

**To restore** (from either kind of backup):

1. `docker compose down`
2. Empty the data volume, then put the backup's database in it as `lanyard.db` (rename
   `backup.db` if it came from the server backup) and copy in the `photos` folder.
   Don't copy any old `lanyard.db-wal` or `lanyard.db-shm` files.
3. `docker compose up -d`. Migrations bring an older backup up to date.

Test a restore on a spare machine once a year, before photo day.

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
