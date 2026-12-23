# ASTROVERSE

An open-access 3D solar system explorer. Click the Sun or a planet, then look inside it layer by layer.
Built with A-Frame (3D), Node.js + Express (server) and SQLite (database).

## Run it
1. Install Node.js **22.13 or newer** (the current LTS is fine).
2. In this folder: `npm install`, then `npm start`.
3. Open http://localhost:3000

The first run creates `data/astroverse.db` and fills it from the JSON files in `data/`.
`npm run reseed` wipes the database and rebuilds it (this also deletes suggestions and view counts).

## Keeping your edits
Edits made in the admin page live in the database file, which is not in git. To save them into the project:
`npm run export` (writes `data/*.json`). `npm run reseed` rebuilds the database from those files.
`npm run check` warns you if the two are out of sync, or if credits are unfinished.

## VR mode
On a VR headset browser (Meta Quest Browser, for example) open the site over HTTPS or on `localhost` through a USB or Wi-Fi
connection, then press the headset button at the bottom right of the page.
- Point a controller at a planet and pull the trigger to open it. The planet moves to the left and a 3D panel appears on the right.
- The panel has the same tabs as the website: Overview, Layers, Surface, Atmosphere, About and Trivia. Long text is split into pages (Prev and Next).
- In Layers, point at a layer on the cutaway model or choose it in the panel.
- The thumbstick turns the model. Headsets without controllers use a gaze dot: look at a button for about a second.
- No headset? Open http://localhost:3000/?vrpreview to see the VR layout on a normal screen.

The 3D panel only mirrors the normal page (tabs, text, selected layer), so there is one source of truth.
I could not test on a real headset while building this, so please try it on one and report anything odd.

## Admin page
Open http://localhost:3000/admin. User name: `admin`. Password: the `ADMIN_PASSWORD` environment variable.
If you do not set one, the server prints a temporary password each time it starts.

- **Suggestions**: read what visitors sent, edit it, approve (it becomes trivia), reject or delete.
- **Trivia**: add, edit, move to another planet, delete.
- **Planet text**: edit the summary, quick facts, Overview tabs and About sections of any body.
- **Stats**: how many times each close-up was opened.

Windows (PowerShell): `$env:ADMIN_PASSWORD="choose-something-long"; npm start`
Mac/Linux: `ADMIN_PASSWORD=choose-something-long npm start`

## How it fits together
| Part | File | Job |
| --- | --- | --- |
| 3D and interface | `public/` | A-Frame scene, panels, About tab, "Suggest a fact" form, `vr.js` (VR panel) |
| Database | `db.js` | SQLite tables, seeding, all queries |
| API | `api.js`, `admin.js`, `util.js` | Routes, validation, rate limits, admin login |
| Admin site | `admin/index.html` | Moderation and editing |
| Seed files | `data/*.json` | The content the database is built from. `npm run export` and `npm run reseed` |
| Tests and checks | `test/`, `scripts/preflight.js` | `npm test`, `npm run check` |

Tables: `bodies`, `facts`, `layers`, `tabs`, `about`, `trivia`, `suggestions`, `views`.

## API
Public:
- `GET /api/bodies`, `GET /api/bodies/:id`
- `GET /api/trivia` (general) or `?body=earth`
- `GET /api/search?q=iron`
- `GET /api/compare?a=earth&b=mars`
- `GET /api/stats`
- `POST /api/views/:id` (counts one close-up, no personal data)
- `POST /api/suggestions` with `{ "body": "mars", "text": "..." }` (5 per hour per visitor)

Admin (login required): `/api/admin/suggestions`, `/api/admin/trivia`, `/api/admin/bodies/:id`, `/api/admin/stats`.

No accounts are used. Visitors are never identified or tracked; view counts are plain totals.

## Deploying
See `DEPLOY.md` for GitHub, Render (`render.yaml` is included), free-plan limits and headset testing.
Environment variables: `ADMIN_PASSWORD` (required in production), `NODE_ENV=production`, `TRUST_PROXY=1` and `FORCE_HTTPS=1` behind a host's proxy,
`DB_FILE` (database path) and `PORT`. `/healthz` is the health check.

## Credits and sources
See `SOURCES.md` for every source, texture credit and licence.
