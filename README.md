# Lanyard

ID badges for a K-12 district: people, photos, badge templates and printing, in one web app.

- Import people and the photographer's photos in bulk, and keep them up to date.
- Design badge templates in the browser and print to any card printer with a Windows driver.
- Sign in with Microsoft Entra ID. Roles (Admin, Operator, Viewer) come from Entra groups.
- Runs as one Docker container with SQLite. Everything it stores lives in one data folder.

| Doc | For |
|---|---|
| [docs/ADMIN.md](docs/ADMIN.md) | Running it: configuration, imports, printing, backup and restore |
| [SPEC.md](SPEC.md) | What Lanyard does and how it's built |
| [mockup/](mockup/README.md) | The original screen designs |

## Setup

1. [Register Lanyard in Microsoft Entra](#1-register-lanyard-in-microsoft-entra)
2. [Create the role groups](#2-create-the-role-groups)
3. [Configure and start](#3-configure-and-start)

You need: a Docker host on the district network, a hostname for Lanyard with an HTTPS reverse proxy
in front of it (cameras only work over HTTPS), and an Entra account that can create app
registrations and security groups.

### 1. Register Lanyard in Microsoft Entra

In the [Entra admin center](https://entra.microsoft.com) → **Identity → Applications → App
registrations** → **New registration**:

1. **Name:** `Lanyard`.
   **Supported account types:** *Accounts in this organizational directory only*.
2. **Redirect URI:** platform **Web**, value `https://<your host>/auth/callback`.
   It must be exactly `PUBLIC_URL` followed by `/auth/callback`.
3. Click **Register**. From the **Overview** page, copy:
   - **Directory (tenant) ID** → `ENTRA_TENANT_ID`
   - **Application (client) ID** → `ENTRA_CLIENT_ID`
4. **Certificates & secrets** → **New client secret**. Copy the **Value** (not the Secret ID) into
   `ENTRA_CLIENT_SECRET`. It's shown only once. Put the expiry date in your calendar: sign-in stops
   working when the secret expires, until you make a new one and update `.env`.
5. **API permissions:** `Microsoft Graph → User.Read` (delegated) is there by default and is
   enough. Click **Grant admin consent**.
6. **Token configuration** → **Add groups claim** → tick **Groups assigned to the application**,
   and under **ID** choose **Group ID**. Save.
7. Go to **Enterprise applications → Lanyard**:
   - **Properties** → set **Assignment required?** to **Yes**, so only assigned people can sign in.
   - **Users and groups** → **Add user/group** → add the three role groups from step 2.

> Sending only the groups assigned to Lanyard keeps sign-in tokens small. If you choose
> *Security groups* instead and someone is in more than 200 groups, Entra leaves the list out of
> the token. Lanyard then asks Microsoft Graph, which needs `GroupMember.Read.All` (delegated)
> with admin consent.

### 2. Create the role groups

In **Groups → New group**, create three **Security** groups (or reuse existing ones). Copy each
group's **Object ID**:

| Role | Can do | Env var |
|---|---|---|
| Admin | Everything: templates, imports, custom fields, users, audit log, backups | `ROLE_ADMIN_GROUP` |
| Operator | Edit people, import photos, retake photos and print, only in their assigned buildings | `ROLE_OPERATOR_GROUP` |
| Viewer | Search and view | `ROLE_VIEWER_GROUP` |

- Someone in several groups gets the highest role. Someone in none can't sign in.
- Roles are read at every sign-in. Removing someone from a group takes effect at their next sign-in.
  Sessions end 6 to 12 hours after someone last used Lanyard.
- Operators start with no buildings. An admin assigns them under **Admin → Users** (click the
  Buildings cell). Building names come from imported people, so import people first.

### 3. Configure and start

```sh
git clone https://github.com/TheQuib/lanyard.git
cd lanyard
cp .env.example .env
```

Fill in `.env`:

| Variable | Required | Notes |
|---|---|---|
| `PUBLIC_URL` | yes | e.g. `https://badges.district.internal`. Used for the sign-in redirect and form protection. |
| `ENTRA_TENANT_ID` | yes | From step 1.3 |
| `ENTRA_CLIENT_ID` | yes | From step 1.3 |
| `ENTRA_CLIENT_SECRET` | yes | From step 1.4 |
| `ROLE_ADMIN_GROUP` / `ROLE_OPERATOR_GROUP` / `ROLE_VIEWER_GROUP` | at least one | Group object IDs from step 2 |
| `SESSION_SECRET` | yes | 32+ random characters: `openssl rand -base64 48`. Changing it signs everyone out. |
| `DATA_DIR` | no | Defaults to `/data` in the container |
| `PORT` | no | Defaults to `3000` |

Point your reverse proxy at port 3000 (change the published port in `docker-compose.yml` if
needed), then start it:

```sh
docker compose up -d
docker compose logs -f lanyard
```

`docker-compose.yml` runs a pinned release image, `ghcr.io/thequib/lanyard:<version>`. The image is
private while the repository is: on the Docker host, sign in once with a GitHub token that has
`read:packages` (`docker login ghcr.io -u <github-user>`). To build from source instead, swap
`image:` for `build: .` as the comment in the file shows, and run `docker compose up -d --build`.

The container won't start if a required value is missing, and the log says which one. Open
`PUBLIC_URL` and sign in with an account in the Admin group.

**If sign-in fails:**

| Message or symptom | Check |
|---|---|
| Entra says the redirect URI doesn't match | Step 1.2 matches `PUBLIC_URL` exactly, including `https` and no trailing slash |
| "Your account doesn't have access" | The person is in a role group, and that group's Object ID is in `.env` |
| Worked before, now fails for everyone | The client secret expired (step 1.4) |
| Entra says the user isn't assigned to the app | Add their role group under **Enterprise applications → Lanyard → Users and groups** |

Next: [import people and photos](docs/ADMIN.md#importing-people-and-photos), then
[set up a printer](docs/ADMIN.md#printing).

## Development

```sh
npm install
npm run dev        # http://localhost:5173
```

With no Entra settings, the dev server shows a **Development sign-in** with Admin, Operator and
Viewer buttons. It only exists in `npm run dev`, never in a production build.

| Command | What it does |
|---|---|
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Browser tests (Playwright). Run `npx playwright install` once first. |
| `npm run check` | Type check |
| `npm run db:generate` | Create a migration after editing `src/lib/server/db/schema.ts` |
