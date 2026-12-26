# Wild Rovers – Frontend

The web app of the Wild Rovers team: a public website, a members' forum and the team's own tools
for events, packing lists, finances and member fees. The UI is in German.

This repository holds the frontend (React 19, TypeScript, MUI, Vite). The REST API is the Quarkus
backend in `wildrovers-backend`.

## Features

### Roles

| Role | Who | Can |
| --- | --- | --- |
| Besucher | Registered visitor | Read public forum categories, view events and RSVP as a guest |
| Frischling | New team member | Everything team members can do (see below) |
| Mitglied | Team member | Team-only forum categories, rules, inventory and packing lists, Teamkasse (read), member fees |
| Vorstand | Board | Additionally: user management, Teamkasse bookings, approving member fees, special topics |
| Admin | Administrator | Everything |

Forum categories each have their own visibility level, so content can be public, for team members
only, or for the board only.

### Public website
- **Landing page** introducing the team.
- **Team** (`/team`): the members, with the board shown separately.
- **Events** (`/events`): upcoming and past events, filterable by year.
- **Gallery** (`/galerie`): photo albums with title, date and location, linked to the team's Immich
  photo server; team members get an upload link.
- **Privacy policy** (`/Datenschutz`) and a consent banner for optional usage monitoring.

### Accounts and login
- Sign-up with e-mail verification; the board can turn sign-up off.
- Login with username and password, or single sign-on via OIDC.
- Password reset by e-mail.
- Sessions use HttpOnly cookies with automatic refresh; an expired session prompts to log in again.

### Profile (`/Profil`)
- Profile photo and background image.
- Username, name and e-mail; an e-mail change is confirmed with a code sent to the new address.
- Activity summary: forum posts and answers, events attended, and whether this year's
  member fee is paid.
- **Notifications** per area (events, forum, gallery, and new sign-ups for the board), by e-mail
  (with a daily digest) and/or a personal webhook. The webhook is signed with a secret that can be
  tested and rotated.

### Forum (`/Forum`)
- Categories → topics → posts → answers, with breadcrumbs.
- Rich-text editor (Quill) with image upload; images get thumbnails and open in a lightbox.
- Likes and dislikes on posts.
- Polls in posts: single or multiple choice, a generator for date polls, voter lists, editing and
  closing.
- Read tracking: view counts, unread markers and the latest posts.
- Special topics, which Vorstand or Admin create once each:
  - **Teamkasse**: the team's finances instead of posts (see below).
  - **Mitgliedsbeiträge**: one post per year with that year's member fee list (see below). Shown
    with its own icon in the topic list.

### Events
- Events with title, description, start and end, and location.
- Each new event gets a discussion post in the forum.
- RSVP: members and guests confirm attendance; the list shows team members who have not answered.
- Events are synced to the team's shared calendar.
- Every event has a packing list (see below).

### Inventory and packing lists (`/inventar`, team members)
- **Inventory**: the team's equipment with stock, storage location, purchase price, date and place,
  and the total value.
- **Templates** (Vorlagen): standard packing lists that are added automatically to events of the
  same name, with quantities per person.
- **Material sets** (Materialsets): reusable groups of items that can be attached to any event.
- **Event packing list** (`/events/:id/packliste`): what is needed, what is packed, and
  *Mitbringsel*: what each member brings along.

### Teamkasse (team finances)
- Two accounts, bank and PayPal, with their balances and the total.
- Bookings for income (member fees, donations), expenses and transfers between the accounts, with
  payer or recipient; filterable by year and account.
- Receipt images (photos or scans) attached to bookings.
- Team members can read everything; Vorstand and Admin record, edit and delete bookings. Every booking
  keeps who entered it and who last changed it.

### Member fees (Mitgliedsbeiträge)
- Vorstand or Admin start a fee year with an amount and optional text, such as the bank details.
  This creates the year's post in the Mitgliedsbeiträge topic.
- The post shows the list of all members with their status: open, reported, rejected or paid.
- Members report their own payment (account, date, note) and can take the report back.
- The board approves a report, which books the fee in the Teamkasse and marks it paid on the
  member's profile, or rejects it with a reason. The board can also mark a payment directly.

### Rules (`/Regeln`, team members)
The team's rules: general rules (minimum age, team camouflage, play style and more) and the numbered
bylaws.
- Every change is published as a version with an optional change note and effective date; older
  versions stay readable.
- Vorstand and Admin edit the rules: publish a new version or correct an existing one.
- Two versions can be compared, showing what changed.
- The rules can be downloaded as a PDF.

### User management (`/Admin/UserManagement`, Vorstand and Admin)
- Search and edit users; change roles.
- Activate, block or delete accounts.
- Allow a user to create forum categories.
- Mark this year's member fee as paid.
- Turn public sign-up on or off.

## Development

Requirements: [Bun](https://bun.sh) and a running backend.

```sh
cp .env.example .env     # then fill in the values below
bun install --frozen-lockfile
bun run dev              # http://localhost:5173
```

| Script | Does |
| --- | --- |
| `bun run dev` | Dev server with hot reload |
| `bun run build` | Type check and production build into `dist/` |
| `bun run preview` | Serve the production build |
| `bun run typecheck` | Type check only |
| `bun run test` | Unit tests in `tests/` |
| `bun lint` | Bun's built-in linter (needs Bun 1.5; no config or plugins) |

### Configuration (`.env`)

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | Backend URL, e.g. `http://localhost:8080` |
| `VITE_OIDC_AUTHORITY`, `VITE_OIDC_CLIENT_ID`, `VITE_OIDC_REDIRECT_URI` | Single sign-on |
| `VITE_IMMICH_PROXY_URL`, `VITE_IMMICH_KIOSK_URL` | Photo server for the gallery |
| `VITE_OPENOBSERVE_*` | Optional usage monitoring (only after consent) |
| `CSP_FRAME_SOURCES` | Container only, required: space-separated HTTPS origins that may be embedded, e.g. the photo kiosk |

## Deployment

The `Dockerfile` builds the app with Bun and serves it with nginx. The configuration values are
placeholders in a `<meta name="app-config">` tag of `index.html`, replaced from environment variables when
the container starts (`entrypoint.sh`), so one image works for every environment. Code reads them from
`src/helper/config.ts`, not from `import.meta.env`: browsers keep the JavaScript files for good, but check
`index.html` on every visit, so a changed value reaches everyone on their next visit. The GitHub workflow
`build-frontend.yml` builds the image when a tag points to a commit on `master`; a tag on any other
commit fails the workflow.
