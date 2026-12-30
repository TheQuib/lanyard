# Lanyard: ID badge app

Build a web app that replaces IDVille ID Maker 3.0 for a K-12 school district. Staff design badge templates, manage a roster of students and staff, take photos and print CR80 badges to existing card printers.

The working name is Lanyard. Keep the name in one config constant so it's easy to change.

## Decisions already made

- **Hosting:** one Docker container on a district server, behind the district's reverse proxy (proxy-agnostic), internal network only.
- **Database:** SQLite file on a Docker volume.
- **Photos:** stored on the same volume.
- **Sign-in:** Microsoft Entra ID (OIDC). No local passwords.
- **Printing:** browser printing through the Windows printer driver. No mag stripe or smart card encoding in v1.
- **Portability:** a Cloudflare deployment (Workers + D1 + R2) may be added later. Keep database, storage and auth behind interfaces so that's an adapter swap, not a rewrite. Build only the local adapters now.

## Stack

- SvelteKit + TypeScript, `adapter-node`. Use web-standard APIs (fetch, Web Crypto), not Node-only APIs, outside the adapter layer.
- Drizzle ORM, SQLite dialect, `better-sqlite3` driver. Migrations run on container start.
- Arctic for Entra OIDC. Sessions stored in the database, HTTP-only cookie.
- bwip-js for barcodes and QR codes, rendered client-side.
- Cropper.js (or similar) for photo cropping, client-side.
- Vitest for unit tests, Playwright for end-to-end and print-layout tests.

## Data model (starting point)

- **people:** id, external_id (student/staff ID, unique), type (student | staff), first_name, last_name, building, grade, title, custom_fields (JSON), photo_id, active, updated_at
- **photos:** id, person_id, file_path, width, height, created_by, created_at. Keep previous photos and mark one as current.
- **templates:** id, name, person_type, front (JSON), back (JSON, nullable), updated_by, updated_at
- **print_jobs:** id, person_id, template_id, printed_by, printed_at, reason (new | replacement | reprint)
- **users:** id, entra_oid, name, email, role, buildings (JSON), last_login
- **buildings:** id, name (unique), short_name, abbreviation. people.building and users.buildings hold the name; only listed buildings are accepted, and a rename updates them.
- **audit_log:** id, user_id, action, target, details (JSON), created_at

## Roles

Map Entra group object IDs to roles with environment variables.

- **Admin:** everything, including templates, imports and settings.
- **Operator:** take photos, edit people and print, limited to assigned buildings.
- **Viewer:** search and view only.

## Features

### 1. Roster
- CSV import with a column-mapping screen. Save mappings for reuse.
- Upsert on external_id. People missing from a full import are marked inactive, never deleted.
- Preview changes (added, updated, deactivated) before applying.
- Search by name, ID or any custom field value. Filter by building, grade, type and "no photo".
- Add and edit people manually.
- Bulk tools: tick people (or everyone matching the filters) to edit fields, print, or mark active/inactive at once.
- Custom fields (Homeroom, Bus, …) are defined once by admins for everyone, students and staff alike. They show in the person editor, the person panel, optionally as People list columns, in bulk edit and imports, and as data fields in templates.

### 2. Photos
- Most districts contract photo day out: photos arrive afterwards from the photographer, often with a data file. Bulk import is the main path.
- Bulk upload: a zip or loose images, matched by a photo file name column in the data file, or by files named by external_id.
- One-off retakes from a person's page with `getUserMedia` (webcam, iPad or phone camera). No photo-day queue.
- Uploading a file from a person's page opens it in the same cropper.
- Fixed-aspect crop before saving.
- Resize and compress in the browser before upload (max about 1200 px tall, JPEG).

### 3. Template designer
- Templates are JSON: a list of elements with position and size in inches on a 3.375 × 2.125 in card (portrait or landscape).
- Element types: static text, data field, photo, image/logo, barcode, QR code, rectangle, line.
- Drag, resize, align and snap-to-grid. Front and back sides.
- Drag on empty canvas (or Shift-click) to select several elements; move, nudge, line up or delete them together.
- Reorder layers by dragging them in the Layers list.
- New templates start blank in one click; any template can be duplicated.
- Badge settings in the designer hold the template's settings: who it's for (students or staff, switchable unless it's the current default), make default, orientation, sides, background, duplicate and delete.
- Live preview with real people or with made-up preview data saved on the template (also used by Print test).
- Text: font, size, weight, color, alignment, auto-shrink to fit, and quarter-turn rotation (90° either way or 180°) for vertical text.
- Photo: corner radius and an optional border (solid, dashed, dotted or double) with its own color, width and gap from the photo.
- Placeholders: text, QR content and data fields in pro mode take `{fieldKey}` placeholders mixed with fixed text; `[…]` is an optional part dropped when a field inside is blank.
- Building fields: name, short name and abbreviation, from the building list with fallbacks.
- Live preview with sample or real person data.
- Render every card as SVG. The same renderer is used for preview and print.

### 4. Printing
- Print one person or a batch from filtered search results.
- Generate a print page with `@page { size: 3.375in 2.125in; margin: 0 }`, one card per page. For two-sided templates, output front then back for duplex.
- Calibration page: a border and crosshair test card to check alignment.
- Log every print run in print_jobs quietly (no reason prompt, no "did it print?" step). Badges are often printed by the photographer, so Lanyard doesn't track whether everyone has one.

### 5. Admin
- Users and roles view.
- Organization name and short name, shown on sign-in and through badge fields.
- Audit log view.
- Download a backup (consistent SQLite backup plus the photos folder as a zip).

## UI text rules

- Say what happened or what to do next, in as few words as possible.
- Errors: what failed, then the next step. Example: "Photo didn't save. Try again."
- Status messages: just the outcome ("Saved", "Printed 24 badges").
- No internal terms in the UI (no SQLite, volumes, OIDC or file paths). Setup details go in the admin docs.
- Use one word for one thing everywhere: "badge" (not card/ID), "print", "photo", "template".
- UI must work on iPad Safari and Windows Edge/Chrome.
- District colors: #d38229 (primary), near-black, #a4a5a5.

## Repo layout

```
src/lib/server/db/        # Drizzle schema, migrations, db interface
src/lib/server/storage/   # Storage interface + filesystem adapter
src/lib/server/auth/      # Entra OIDC + session handling
src/lib/badge/            # Template types, SVG renderer, barcode helpers
src/routes/               # Pages
docs/ADMIN.md             # Setup, env vars, backup and restore
Dockerfile
docker-compose.yml        # Example with /data volume, no proxy-specific config
```

## Environment variables

`DATA_DIR`, `PUBLIC_URL`, `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `ROLE_ADMIN_GROUP`, `ROLE_OPERATOR_GROUP`, `ROLE_VIEWER_GROUP`, `SESSION_SECRET`.

## Build order

1. Project scaffold, Docker, database, Entra sign-in, roles.
2. Roster: CSV import and search.
3. Photo capture, crop and bulk upload.
4. SVG badge renderer with a hard-coded template, then print page and calibration card.
5. Template designer.
6. Batch printing, print log, reprint reasons.
7. Audit log, backup download, admin docs.
8. Data import hub: one Import page for the photographer's data file and photos, and any CSV export (see below).

Stop after each step, summarize what changed and list anything that needs a decision.

## Data import hub (step 8)

One **Import** page in the sidebar (people data for admins, photos for operators too).

- **People data:** any CSV, usually the photographer's data file or a student information system export. Match columns (saved per source), preview adds/updates/inactive, apply all at once. Extra columns can become custom fields. A blank template with the built-in columns and custom fields can be downloaded. A "photo file name" column links photos to people.
- **Photos:** a zip or loose images. Matched by the data file's photo column, then by ID file names. Optionally only fill in missing photos. Earlier photos are kept.
- Year rollover is a normal full import plus bulk edit on People (for example, select a grade and change building).

- **Recent imports:** the last 15 people and photo imports (who, when, counts) at the bottom of the page, linked to the full history in the audit log.

## Out of scope for v1

- Mag stripe and smart card encoding.
- Direct student information system API sync (CSV only).
- Cloudflare adapters.
- Public internet access.
