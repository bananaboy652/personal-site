# For agents working on this site

Will's personal site (Next.js 14 on Vercel) and the three worlds in it. [README.md](README.md) is the map: the worlds, the engine, the address options and the debug menu. [WORLD-TEXT.md](WORLD-TEXT.md) is every line of text in the worlds, in one file for Will to rewrite.

## Branches

- `master` is the live site. Nothing is pushed to it without Will saying so.
- `redesign/resin-frame` is where the work is (December 2026). Its preview deployment is what Will plays and leaves notes on; every other pushed branch gets a preview of its own. Hoplite does not let a thread push to it: a thread pushes a branch of its own and opens a pull request into it, which is merged once its preview has built (Will need not see it first: it is not the live site).
- Commit messages and comments say what changed, or what a thing is, in the world and in plain words ("The bend's arrow board is whole, and out of the shelter"). Write like the file you are in.

## Notes from inside the world

Notes and debug tools are gated behind owner authentication (`/api/auth/login` via Google OAuth restricted to `OWNER_EMAIL`; open locally in development when OAuth is not configured). Once signed in, `N` leaves a note: the words, a picture of the frame, and where the view was.

- **From a preview**, the site keeps it in a private Blob store and passes it to Hoplite's *World notes* automation, which starts a thread on it with the note in its context. There, `npm run notes -- get <id>` fetches the whole note and its picture into `.world-notes/` (prefer `get <id>` over `list`, which counts against the store's monthly cap). It uses `VERCEL_TOKEN` (a Hoplite project variable) to read the store's token from Vercel, or `WORLD_NOTES_BLOB_TOKEN` directly.
- **From a development server**, a Preview you are running here included, a note lands in `.world-notes/` in your own workspace. If Will is leaving notes on your Preview, read them there.
- **To stand where Will stood**, open the note's page with `?debug&intro=none&world=<where.world>&cam=<where.eye>`, adding `&mood=<where.mood>` when it has one, and compare what you see with his picture.

## Vercel

- Every pushed branch gets a preview deployment. Production is `master`'s, and the redesign is not to go live yet: nothing is deployed or promoted to production until Will says so.
- Previews stay behind Vercel's login. The notes route takes a note from anybody who can open a preview, hands the notes back to them, and an agent is started on each: so Deployment Protection is not switched off and no way round it is made. (`vercel curl` reaches a protected preview with a Vercel token.)
- The notes store is already there: a private Blob store, `world-notes`, connected to the Preview and Development environments (`BLOB_READ_WRITE_TOKEN`). Do not make another. On the free plan it allows 2,000 writes and listings a month and is shut for thirty days once that is passed; a note costs two and every `npm run notes -- list` one, so fetch a note by its id and list only when nothing else will do.

## Looking at the world

Headless Chrome draws the worlds with SwiftShader (`--disable-gpu-sandbox`). The engine drops lines when frames come slowly, so a still from a slow machine is coarser than what Will sees; `?lines=720` is the most it draws (480 by default).
