# Deploying ASTROVERSE

You need two things: your code on GitHub, and a host. These steps use Render because it has a free plan and reads `render.yaml`.

## 0. Before anything else
Run `npm run check` and `npm test`. Fix every FAIL line. A WARN about textures means you still need to confirm the credits in `SOURCES.md`.

## 1. Put the project on GitHub
In the project folder (not inside `node_modules`):

```
git init
git add .
git commit -m "ASTROVERSE"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/astroverse.git
git push -u origin main
```

Create the empty repository on github.com first. `.gitignore` already leaves out `node_modules`, the database and `.env`.
Before you make the repository public, read the licence notes at the bottom.

## 2. Deploy on Render
1. Sign up at render.com and connect your GitHub account.
2. **New > Blueprint**, choose your repository, and approve.
3. Wait for the build. Open the address Render gives you (it ends in `.onrender.com`).
4. For the admin password: your service > **Environment** > `ADMIN_PASSWORD`. Log in at `/admin` with user name `admin`.

The blueprint sets `NODE_ENV=production`, HTTPS-only (`FORCE_HTTPS`), `TRUST_PROXY`, and a health check at `/healthz`.
In production the server refuses to start without `ADMIN_PASSWORD`.

## What the free plan does (from Render's documentation, checked December 2026)
- A free service goes to sleep after 15 minutes with no visitors, and takes about a minute to wake on the next request.
- The filesystem is not kept. Each restart, redeploy or wake-up starts with a fresh database rebuilt from `data/*.json`.
  The app always works, but **suggestions, view counts and admin edits are lost**.
- Persistent disks are only on paid plans.

Good enough for a demo. For your presentation, open the site a couple of minutes early so it is awake.
**So the files in `data/` are what visitors see.** Make your edits on your own computer in the admin page, then:

```
npm run export     # writes your admin edits into data/*.json
npm run check      # warns if anything is out of sync or unfinished
git add . && git commit -m "Update content" && git push
```

Render redeploys by itself after the push. Edits made in the admin page of the live site are lost at the next restart.
To keep live edits, upgrade the plan, add a disk in the Render dashboard (for example mounted at `/var/data`), and set
`DB_FILE=/var/data/astroverse.db`.

Other hosts (Railway, Fly.io, a small VPS) work too. You need Node 22.13+, the same environment variables, and a disk that persists.

## 3. Trying VR on a headset
VR only works on a secure address: HTTPS, or `localhost`.
- **Deployed site:** open the `.onrender.com` address in the headset browser and press the VR button.
- **Free, from your own computer (Meta Quest):** turn on developer mode, connect by USB and run
  `adb reverse tcp:3000 tcp:3000`. Then open `http://localhost:3000` in the headset browser.
- **A tunnel:** tools such as Cloudflare Tunnel or ngrok give your local server a temporary HTTPS address.

## Licences to check before the repository is public
- Textures: a Solar System Scope download needs credit under its licence. Add it to `SOURCES.md`.
- The title font (if you add `display.otf`) may not allow sharing. Keep it out of the repository unless its licence says it is fine.
- Roboto (in `public/fonts/roboto/`) is Apache 2.0 and its licence file is included.
