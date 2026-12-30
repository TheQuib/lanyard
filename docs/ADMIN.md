# Lanyard admin guide

Setup and operations for the people who run the server. Nothing here appears in the app.

## What runs where

- One Docker container (Node 26) serving the app on port 3000.
- A reverse proxy of your choice (nginx, Caddy, IIS, Traefik, …) in front of it handles HTTPS.
  Keep it on the internal network.
- Everything Lanyard stores lives in `/data` inside the container (mount a volume there):
  - `/data/lanyard.db` – SQLite database (plus `-wal` and `-shm` files while running)
  - `/data/photos/` – photo files
- Database migrations run automatically every time the container starts.

## Setup

Entra app registration, role groups, `.env` and first start are in the
[README](../README.md#setup).

## Light and dark

Lanyard follows the computer's light or dark setting. Anyone can override it for their browser with
the three **Theme** buttons in the account menu (match computer, light, dark). Badges, badge previews,
the designer's card and the print pages always stay light, because that's how badges print.

## Importing people and photos

Everything comes in through **Import** in the sidebar. Admins import people data and photos;
operators can import photos for their buildings.

**People data** (CSV): usually the photographer's data file, or an export from your student
information system or HR system, with one header row. Lanyard guesses which column is which;
check the choices, then save them under a name to reuse next time.

- Starting from scratch? **Download template** on the Import page gives you a blank CSV with every
  column, including your custom fields. Fill in one person per row. First name, last name, ID and
  type (`student` or `staff`) are required; delete any optional columns you don't need.
- For people already in Lanyard, a blank cell in an imported column clears the saved value. Remove
  the column, or set it to **Don't import**, to leave those values alone.
- People are matched by ID (case doesn't matter). Matching people are updated, new IDs are added.
- **This file lists everyone** marks people inactive when they're missing from the file. It only
  looks at people with the same type (student/staff) and building as the rows in the file, so a
  one-building export never affects other buildings. Nobody is ever deleted.
- Set extra columns (Homeroom, Teacher, Bus…) to **Custom field** to keep them. New ones are added
  under **Admin → Fields** automatically. Columns named like an existing custom field are matched to it.
- If the photographer's file has a column with each photo's file name (`IMG_0412.JPG`), set it to
  **Photo file name**. Photos uploaded next are matched with it.
- Buildings in the file are matched to **Admin → Buildings** by name, short name or abbreviation
  (case doesn't matter), so `JSHS` and `Jersey Shore Area High School` land in the same place. A
  building that isn't on the list stops the import: the preview lists it with a row count. Fix the
  file, give the building that name or abbreviation, or tick **Add them as new buildings**.
- The preview warns when a column doesn't fit the person type, such as **Title / department** filled
  in for students or **Grade** for staff. Change where the column goes, for example to **Custom
  field** for a graduation year, or import it as is.
- Rows with no ID, no name, an unknown student/staff value or a repeated ID are skipped and listed
  by line number in the preview.
- The whole import saves at once; if anything fails, nothing changes.
- UTF-8 and older Excel (Windows-1252) files both work. Comma, semicolon and tab separators work.

**Photos**: a zip or a set of JPEG/PNG files. Each is matched by the data file's photo column
(when you imported one just before), otherwise by a file name that is the person's ID
(`240318.jpg`). The preview lists anything that didn't match.

**Recent imports** at the bottom of the Import page lists the last 15 imports with who ran them
and what changed. **Full history** opens the audit log filtered to imports.

**Year rollover:** import the new full export with **This file lists everyone**, then use bulk
edit on **People** for anything the export doesn't carry (for example, tick grade 9 and set the
building).

## Organization

**Admin → Organization** sets the organization's name and an optional short name (blank means use
the name). The name shows on the sign-in page.

Badges show them through the **Organization** and **Organization short name** fields in the
designer. New installs start with templates that use these fields. Templates made before this
setting existed have the name typed in as plain text: open the template, click the name, and
replace the text with `{organization}` or `{organizationShort}`.

## Buildings

**Admin → Buildings** is the list of the district's buildings. People, bulk edits, imports and
operator assignments can only use buildings on it, so a typo can't create a new building.

- Each building has a **name**, an optional **short name** (`Jersey Shore HS`) and an optional
  **abbreviation** (`JSHS`). All three must be unique across buildings, because imports match on any
  of them.
- Badges can show any of the three (**Building**, **Building short name**, **Building
  abbreviation** in the designer). A blank abbreviation falls back to the short name, and a blank
  short name to the name.
- Renaming a building moves its people, operators and saved import choices to the new name.
- A building can be deleted once nobody is in it.
- The list started from every building already in use when this feature was added.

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
- **Upload photo** on a person's panel or **Edit** page picks a file and opens it ready to crop.
  Files in OneDrive or another cloud folder must be downloaded to the computer first.
- Click a photo on the **Edit** page to see it enlarged.

## Templates

- Admins edit badge designs under **Templates**. Each person type (students, staff) has one
  **default** template; every badge for that type prints with it.
- **New template** opens a blank badge in the designer. **Duplicate** (on the Templates page or in
  the designer) copies one, design and preview data included.
- Everything else lives in the designer's **Badge settings** (click empty space on the canvas):
  - **For:** Students or Staff. The current default can't switch until another template becomes
    the default for its type.
  - **Make default for students/staff.**
  - **Preview data:** a made-up person to design with (long names, a grade, custom fields), saved
    with the template. **Print test** uses it too. It never prints otherwise.
  - Orientation, two-sided, background, **Duplicate** and **Delete template**.
- To change the design for a new school year, duplicate the current one, edit the copy, then make it
  the default when it's ready. The old one stays for the print log.
- Templates that have printed badges can't be deleted.
- Fonts are limited to Inter, Arial, Georgia and Courier New so badges look the same on every PC.
- Logos are stored inside the template (PNG or JPEG, up to about 500 KB).
- The return address and phone on the badge back, and the mark and tagline on the front, are plain
  text in the template.
- Text and data fields can be turned 90° either way or 180° (**Rotate** in the text properties),
  for example a vertical grade or year along the edge of the badge.
- **Placeholders (pro mode):** text can mix fixed words with fields. Static text always supports
  them; a data field does when you tick **Pro mode**, which swaps its field for a format.
  - `{firstName}`, `{grade}`, `{buildingAbbr}`, `{custom:Bus}` and so on are replaced by the
    person's value. **Insert a field** adds one where the cursor is.
  - Square brackets mark an optional part that disappears when a field inside is blank:
    `{typeLabel}[ · Grade {grade}] · {buildingAbbr}` prints `Student · Grade 10 · JSHS` for a
    student and `Staff · JSHS` for staff. Type `\[` for a real bracket.
  - `{title}` works for students too, for example a graduation year imported into
    **Title / department**. The **Role line** field only shows it for staff.
  - The editor shows what the preview person's badge will say and flags placeholders that aren't
    fields; those print as typed.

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

## Versions and updating

The running version shows in the account menu (for example **Lanyard v0.3.0**) and at
`/healthz`, which anyone on the network can read without signing in:

```sh
curl http://localhost:3000/healthz
# {"status":"ok","version":"0.3.0","commit":"3f2a9c1"}
```

**Image tags** (`ghcr.io/thequib/lanyard`):

| Tag | What it is |
|---|---|
| `0.3.0` | Exactly that release. Pin this for schools. |
| `0.3` | The newest 0.3.x: bug fixes only, no new features |
| `latest` | The newest release |
| `edge`, `sha-3f2a9c1` | Unreleased builds from `main`, for testing |

**To update:** download a backup first (**Admin → Backup**), change the tag on the `image:` line in
`docker-compose.yml`, then:

```sh
docker compose pull
docker compose up -d
```

Migrations apply on start. **To roll back,** put the old tag back and restore the backup you took:
an older version can't read a database a newer one has migrated.

**Making a release (maintainers):** `npm version patch` (or `minor`, `major`) bumps
`package.json` and creates the tag, then `git push --follow-tags`. The **Release image** workflow
checks, builds and pushes the image with its tags. It refuses a tag that doesn't match
`package.json`.

**Security updates:** the repository scans the published `latest` image every Monday. When that
check fails, a fixed patch release (for example 0.1.1) follows; update your pinned tag to it.
See `SECURITY.md` for what's checked and how to report a problem.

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

See [Development](../README.md#development) in the README.
