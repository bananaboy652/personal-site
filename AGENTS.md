# For agents working on this site

Will's personal site (Next.js 14 on Vercel) and the three worlds in it. [README.md](README.md) is the map: the worlds, the engine, the address options and the debug menu. [WORLD-TEXT.md](WORLD-TEXT.md) is every line of text in the worlds, in one file for Will to rewrite.

## Branches

- `master` is the live site. Nothing is pushed to it without Will saying so.
- `redesign/resin-frame` is where the work is (December 2026). Its preview deployment is what Will plays and leaves notes on; every other pushed branch gets a preview of its own. Hoplite does not let a thread push to it: a thread pushes a branch of its own and opens a pull request into it, which is merged once its preview has built (Will need not see it first: it is not the live site).
- Commit messages and comments say what changed, or what a thing is, in the world and in plain words ("The bend's arrow board is whole, and out of the shelter"). Write like the file you are in.

## Notes from inside the world

On a preview deployment or in development, `N` leaves a note: the words, a picture of the frame, and where the view was (README, "Leaving notes from inside the world").

- **From a preview**, the site keeps it in a private Blob store and passes it to Hoplite's *World notes* automation, which starts a thread on it with the note in its context. There, `npm run notes -- get <id>` fetches the whole note and its picture into `.world-notes/`, and `npm run notes -- list` gives every note kept. Both need `WORLD_NOTES_BLOB_TOKEN`, a Hoplite project variable.
- **From a development server**, a Preview you are running here included, a note lands in `.world-notes/` in your own workspace. If Will is leaving notes on your Preview, read them there.
- **To stand where Will stood**, open the note's page with `?debug&intro=none&world=<where.world>&cam=<where.eye>`, adding `&mood=<where.mood>` when it has one, and compare what you see with his picture.

## Looking at the world

Headless Chrome draws the worlds with SwiftShader (`--disable-gpu-sandbox`). The engine drops lines when frames come slowly, so a still from a slow machine is coarser than what Will sees; `?lines=720` is the most it draws (480 by default).
