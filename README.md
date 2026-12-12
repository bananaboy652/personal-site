Hey there potential employer, or someone trying to copy my bad code.

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app) and deployed on [Vercel](https://vercel.com/)

## Getting Started

First, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

- Headings are set in Clash Grotesk and body text in Supreme, both loaded from [Fontshare](https://www.fontshare.com/). Small labels use JetBrains Mono through [`next/font`](https://nextjs.org/docs/basic-features/font-optimization).
- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

## Look and feel

Every frame on the site, the bezel around it and the footer are one material: stone in a deliberately low-resolution texture (32x32 texels, five tones, no filtering, each texel the same size as a pixel of the 3D scene), lit by a single light from the upper left, with dark glass set into it. None of that shading is drawn by hand. `scripts/build-materials.mjs` generates the texture and small SVGs that turn each shape into a height map and light it, and writes them to `app/(default-layout)/materials.css` as CSS variables.

To change the look (stone colours, texel size, strength of the light, frame thickness), edit the script and regenerate:

```bash
npm run materials
```

- Frame thicknesses and corner radii in the script must match the tokens at the top of `globals.css`.
- Corners are concentric by rule: a frame's inner corner is its outer radius less its thickness, and anything set inside takes the outer radius less its distance from the outer edge. The nav sits `--site-gap` in from the bezel, and the bezel's radius is the nav's radius plus that gap.
- The accent colour is one variable, `--accent`, in `globals.css`.

## Projects

The projects on the home page are one list, `app/(default-layout)/projects/data.ts`, in the order they are shown. Each has a page of its own at `/projects/<slug>` with its picture and summary and three sections ("What it is", "How it was built", "What I learned") that say "Not written yet" until the project's `writeup` is filled in in that file. Adding, rewording or reordering a project is done there and nowhere else.

## The world behind the page

The background is a small 3D game world, drawn live in the browser the way a late-90s console would have drawn it: a few hundred lines tall and scaled up with hard pixels, vertices snapped to a coarse grid so things wobble as the camera moves, textures warped by affine mapping, lighting and fog worked out per vertex, and the frame cut down to 15-bit colour with an ordered dither.

The texture warp is the one part of that which is held back: it eases off within a dozen metres of the eye and is never allowed to carry a texture far (`uCalm` in `engine/shaders.ts`). From the page's camera it is the full effect; walked up to, a wall or the ground under your feet keeps its texture instead of smearing into streaks.

Everything in it is generated in code from seeds: terrain, models, textures (usually 64×64 or smaller), the typeface, the little films and all the sound. No assets are loaded and none are taken from any game.

### Three worlds, one to a page

| World | Page | What it is | Its animal | Its gate | Where Will is |
| --- | --- | --- | --- | --- | --- |
| Overlook (`levels/overlook`) | `/` | A camp on a cliff over a bay, and the tower with the broken ring. | An owl | The ruined arch out in the bay, which leads to the Switchback | Sat against the log by the fire, playing a handheld |
| Switchback (`levels/switchback`) | `/games` | A hairpin on a snowy mountain road, a little truck, a chairlift, a town far below. | A fox | The lower shrine at the foot of the knoll below the bend (two great stone posts and a lintel, at the end of a lantern way), which leads to the Relay | In the back of the truck, playing a racing game |
| Relay (`levels/relay`) | `/media` | A transmitter station on a hilltop above a sea of cloud, at blue hour: a guyed mast with its red lamps, and a chain of others blinking away to the horizon. | A cat | The doorway of a roofless bothy by the road, which leads back to the Overlook | Flat on his back in the grass, looking at the sky, a storm lantern turned low at his side |

They are one place seen from three spots: the tower stands on the horizon of each, and does what it does by itself. Going to a page brings up its world. Every world has the same fixtures, so that what you learn in one works in all of them:

- **the radio** switches the music and sound on and off. They are off until somebody switches them on, and the choice is remembered (a browser lets nothing be heard before the first click, tap or key press on a page, so on a later visit that is when they start). The page's own sound button and the `M` key do the same;
- **the gate**, a doorway with something alight in it, leads on to the next world round: use it from the page, or walk into it. The Overlook's leads to the Switchback, the Switchback's to the Relay, the Relay's back to the Overlook (`nextWorld` in `engine/worlds.ts`). Walk in and you come out under the next camera, still moving; take a road or fly and you stay at the controls (see below);
- **an aeroplane**, kept somewhere out of the way with room to take off, for anybody who finds it;
- **Will**, in the page's own view of each world, who can be talked to.

Each world also has things of its own to click and an animal that notices the pointer.

### Walking about

**Play** (the button under each page's title, or the `E` key) steps you into the world: the page gets out of the way and you are standing in the scene. The round button beside it does the same and fills the screen; the one beside that is the sound. The three are the page's own buttons (`components/WorldControls.tsx`), made half of the page (its resin ring) and half of the world (a face in the world's own pixels and typeface); they reach the world through `world/controls.ts`, so nothing on the page loads the engine.

- `W A S D` move, mouse looks, `Shift` runs, `Space` jumps (the same jump every time; keep it held at a run and each hop taken as the feet touch down carries a little more speed than the last, up to nearly seven times a run, some twenty seconds of hopping from a standstill; whoever gets there and keeps it up takes out a karambit and does tricks with it, and puts it away as soon as any of that speed is lost or the feet stay down, `engine/knife.ts`), `E` uses what is in front of you, `F` toggles full screen, `Escape` steps back out.
- On a phone there is a stick at the bottom left (push it to the rim to run), jump, dash and line buttons on the right, and the other thumb looks; a tap uses. Hold Line to cast and drag the same thumb to look. The sound switch is also at the top. Back and (where the browser allows it) Full screen are along the top. Everything a finger has to hit is sized in real pixels of screen, and taps are measured against the frame itself, which on a phone is taller than the visible window (`Engine.frameRect`).
- `C` dashes in the direction of movement, or straight ahead. It is available again on the ground, on the water or after catching the line. Hold `Q` or the right mouse button to cast at a surface, a trunk or a passing vehicle. Move sideways to swing, forward to wind in faster, back to pay out. Release to keep the speed. `H` brings the keys back.
- The walker has some weight: a moment to get up to speed, a quick stop, a jump that comes down faster than it goes up, a dip of the knees on landing. Footsteps, landings and splashes follow what the ground is made of (`Walk.surface`, `engine/surface.ts`, `engine/steps.ts`).
- Some things can be driven (a truck, a pickup, a buggy, boats): `W` drives, `S` brakes and then backs up, `A D` steer, `Space` is the handbrake, `H` the horn, `V` switches between the view from behind and the seat, `E` gets out. The prompt to get into one is a single word for what is done with it ("Drive", "Sail", "Pilot"). Getting out of a boat leaves you stood on its boards, and can be done under way: it carries on with nobody at the tiller, and you with it, until it stops or hits something. On a phone the stick drives and steers and there are buttons for the handbrake, the horn, the view and getting out. A small read-out shows the gear, the speed and the revs. Hold the handbrake and steer or give it throttle in the air to roll or pitch. Bail out with `E` at any speed and take that velocity with you. A car that has gone over is set back on its wheels by the horn, or by walking up to it and using it.
- A car is a proper small model of one (`engine/vehicle.ts`): an engine through an automatic gearbox, one allowance of grip per axle shared between driving, braking and cornering (so it holds its line until it is pushed past the limit, and then slides and recovers), steering that takes time to wind on and never turns the front wheels further than their tyres can use, a body on four springs that comes down from a fall with a thump and stays down, and grip that follows the surface. Nothing keeps it on its wheels: a hard turn at speed, a slope too steep to cross or the edge of a cliff will put it over, and from then on it is a box with corners that tumbles until it lies still. Wheels can rest on a steep face (`Solid.surface`); a last good parking spot is kept for recovery after a fall into the void, not as a boundary. Each make (`kei`, `pickup`, `buggy`; `outboard` and `skiff` for boats) has its own weight, gearing and voice. Its sound (`engine/motor.ts`) is synthesised and continuous: the engine note from revs and load, gear changes, tyres by surface, a slide, wheels spinning free in the air, the landing, knocks.
- With sound enabled, cars have a dial of their own. `R` or Radio goes from the late-night broadcast on 88.7 to the house station on 104.2, to off and back round. `M` is the master switch. Exit, roll or crash and the cab mix drops out. The radio keeps its place while nobody is listening.
- The aeroplane (`engine/plane.ts`, with its model in `airframe.ts` and its voice in `planevoice.ts`) is the same small high-wing bush plane in every world, on wheels, skis or floats. `W` and `S` move the throttle, which stays where it is put; `A D` roll it for as long as they are held, right over if that is what is wanted (and steer it on the ground); `Space` pulls the nose up toward the plane's own top and `Shift` pushes it down (the arrow keys are a stick, for those who want one). So a turn is a roll and then a pull, `Space` held is a loop, and there is no rudder to work. `S` with the throttle shut is the brakes; `V` is the view from the seat; `H` the klaxon, or the way home when it is stuck; `E` gets out wherever it is: on the water that leaves you stood on its float, and in the air it is a jump, and the plane flies on by itself until it comes down. With the throttle open and hands off it leaves the ground by itself. Nothing stops it being put on its back, and it forgives: let go, it keeps the bank and the climb it was left in and holds its height round a turn; it has the power to go over the top of a loop from its ordinary speed; it stalls only when it is run out of speed with the stick held back, and then it mushes and puts its own nose down; a crash is a crunch and a skid and the plane is whole afterwards; nothing brings it back from the edge of the map (it is told once that it has left it, and may go on). The camera behind stays level and watches a loop or a roll go by; the view from the seat goes round with it. On a phone the stick rolls and pulls and the right thumb has a throttle lever.
- You look out of your own eyes, so your own character is hardly ever seen: a little of your front, your paws and your feet when you look down; all of you at the wheel of whatever you are driving, from the camera behind; and in a mirror (`Figure.shown` in `engine/figure.ts`).
- A mirror can be a real one (`engine/mirror.ts`): the Switchback's road mirror is drawn into from where it stands, a few times a second from the page and smoothly for somebody close to it, only while it can be seen. Things on three.js layer 1 are drawn in mirrors and nowhere else, which is how somebody looking out of their own eyes still has a head in the glass.
- You can lie down (`Engine.rest`): at the Relay, beside Will, to look at the sky; and in the bunk of the Overlook's cabin, to sleep until another hour of the day (the picture goes dark, and comes back at the hour that was asked for). Whoever is lying down when one world gives way to another wakes lying down, if the next has somewhere for them to (`Engine.asleep`): asleep in the bunk of the Switchback's train, they wake in the grass beside Will at the Relay, looking up.
- There are no invisible fences. What is solid is worked out from the scene's own triangles (`engine/solid.ts`): near-level ones are floor, steep ones are walls. Walk off a cliff and you fall; walk into the sea and you swim. Something that moves can be stood on too if it is given a deck (`engine/deck.ts`: a small shape of floors and walls kept in the moving thing's own space, asked along with the level's): the boards of the Overlook's boat, and the floats, nose and wing of every aeroplane. Whoever is stood on a deck, or jumping about on it, goes where it goes. The Overlook's boat sits in the swell as it is drawn (`Vehicle`'s `swell`, the level's `seaAt`), and a lid over its hull that is only written to the depth of the picture keeps the sea from being drawn inside it.
- In the air what speed there is is kept (`engine/player.ts`). With forward held, the way you are going comes round to the way you look. With forward let go, the sideways and back keys push as they did in the shooters of a certain age: hold one and turn the view the same way and the flight bends round and gains a little; back stops it short. Run into a wall and only what was carrying you into it is lost.
- A long fall is felt (`engine/fall.ts`): the air is heard going past, low and gusting, and seen going past as long thin streaks that stand in the world all round you and rush up past the eye whichever way it looks, the lens opens, and the landing is a thump, the ground giving, and grit. There is no fall damage. A level can sit somebody down on the ground (`Engine.sit`) or take hold of them and move them itself, as a rope does (`Engine.hold`).
- Stepping back out puts the scene back exactly as it is framed for the page.
- What a world adds for somebody on foot is out of sight of the page's camera, far enough off to be a few dark pixels, or drawn only while somebody is in the world. The framed view is not changed by any of it.
- Far places hold up when you get to them: what a place looks like close to is registered with `engine/detail.ts` and built the first time the eye comes within range, so nothing is drawn (or even made) until somebody is near.

### Past the edge of the picture

Nothing here is a job. There is no list of stops to clear, and the site is always available without going inside. The old arch, shrine, bothy, stone routes and night train still run. Take the tunnel behind the drive-in or enter the summit tunnel on the pass and the same stretch of road comes out by the other place. The cloud road has its own way out. In flight, the turning rings on the horizon are real passages. Rides change to the local model, keeping the approach speed, view and radio; the plane keeps its bank, pitch and power as well. There is open sky outside the rings.

- **Overlook.** Behind the fire is a projector running unattended in a clearing. What happens in front of the screen changes the film. Two of the cans on the shelf have pictures of places from the first five-world version: the drowned Nave and the cavern under the Hollow's well. On the other side of the hill, follow the stair, the rope or the pickup trestle to the shore. A net loft, sea organ and spring nets stretch out from the pier towards the arch. There's a lightship on the far side, a floatplane around the point and a way into the tower itself.
- **Switchback.** The little truck is Will's weekend out. A snow ramp and bell stand by the chairlift near the loop bridge. Ride on top of the avalanche galleries or follow the cables down to the lit square, bath, arcade, frozen crossing and the sleeper. Most things needn't be ridden the way they were meant to be.
- **Relay.** One way off the tor leads to the cat, mast, beacon, airstrip and lamp; the other to the listening bowl and a maintenance cradle. Its open sides are deliberate. Under the cloud, the exchange, rows of poles, lamps, empty kiosks, crossing and numbered doors belong to a place that doesn't quite fit together. Nothing with a red lamp for a face moves. The sky from the gallery is worth the climb.

The game keeps a few local memories (`store.note`), not scores. The old alternate look for Will still belongs to the first continuous outing on which all three towers have answered. A spectacle seen from the page doesn't count.

### Will, and talking to him

Will is in the page's own view of every world (`Level.cast` says where, and what he is doing; `engine/people.ts` puts him there). From the page, a click gets a word out of him, and on a project's page he passes a remark about that project. On foot, walk up to him and he says hello; `E` starts a conversation: his lines are written out a letter at a time in his own voice, and there are things to say back (`W S` to choose, `E` to say it, `Q` to leave; on a phone, tap).

Leave him a little space and he may start a game of catch. The ball is a real object: kick it, strike it with a wheel, land on it or pull it back with the line. Will notices dodgy landings. He also has opinions about the horn, and about being used as a grapple point.

His conversations are plain text, one file to a world, in `world/talk/`, and are meant to be rewritten. The format is explained at the top of `world/talk/index.ts`; in short:

```
# start
[wave] Hey. Mind the cable.
(He takes a plug out of his pocket.)
Actually, you're grand. It's this end that's loose.
-> menu

# menu
> What is this place? -> place
> See you around. -> bye

# place
It's my website. Sort of.
```

`# name` begins a beat; a plain line is something he says; `[wave]` at the start of a line is something he does or a face he pulls; a line in round brackets is something that happens; `>` is something the visitor can say back and `->` where it leads; `a | b | c` is said one way or another at random; `*stars*` light a word up. A beat with no replies and no arrow goes back to the last set of replies. Beats called `hello`, `project`, `project:<slug>` and `answered` are what he calls out, one line at a time.

Character models live in `world/cast/` (`human.ts`, `will.ts`, `visitor.ts`, `pilot.ts`), sharing the rig in `body.ts` and outfit in `outfit.ts`. `looks.ts` configures the default (`WORN`) and unlockable alternate (`ANSWERED`) looks handled by `engine/people.ts`.

The visitor's own character has two looks (`visitor.ts`). The debug menu can dress either of them in any of theirs: Will's lasts for the visit or until the towers have all answered, the visitor's is remembered in that browser.

### Scrolling

The camera does not move when the page scrolls. Each world changes instead (`Level.scroll`):

- **The Overlook:** the sky turns, the moon climbing out of the top of the picture, so that by the foot of the page the night has passed.
- **The Relay:** blue hour runs on into the small hours. The sky darkens, every star comes out, the town's glow under the cloud dies down, and the chain of masts is alight to the horizon.
- **The Switchback:** cloud comes up the valley and the snow sets in, until only the bend and the tower stand out.

### How it is put together

- `world/engine/` is the runtime and knows nothing about any particular world: the renderer and low-resolution frame (`engine.ts`), the shaders (`shaders.ts`), a small modelling kit (`builder.ts`), generated textures (`textures.ts`), sky, particles, flames, rain and snow (`sky.ts`, `fx.ts`), atmosphere records that blend into one another (`atmos.ts`), cutscene timelines (`timeline.ts`), the in-frame interface and its pixel font (`hud.ts`, `font.ts`), the sound engine (`audio.ts`), the fixtures every world shares (`kit.ts`), the standing stones that call on a world's gate (`warp.ts`), the walker and the ground (`player.ts`, `solid.ts`, `deck.ts`, `surface.ts`, `steps.ts`), the karambit taken out at the top speed of a hop (`knife.ts`), things that can be driven and their sound (`vehicle.ts`, `motor.ts`), the aeroplane (`plane.ts`, `airframe.ts`, `planevoice.ts`), mirrors that work (`mirror.ts`), people (`figure.ts` is the jointed figure every character is made on, `people.ts` puts them in a world, `talk.ts` is conversation), detail that is built on approach (`detail.ts`), and the list of worlds (`worlds.ts`).
- `world/cast/` is who the characters are and how each looks (several looks to a character); `world/talk/` is what Will says, as plain text.
- `world/levels/<name>/` is one world: a class that extends `BaseLevel` and builds its scene, its camera positions (one set for wide windows, one for upright phones), its opening, its sound, what is solid, and the things you can do there. Adding a world is a new folder and one line in `worlds.ts`.
- `world/runtime.ts` runs it on a page (loading worlds, travel, input); `world/World.tsx` is the React shell; `world/notes.ts` is the notes that can be left from inside it (below).
- **The interface is part of the picture.** Prompts, menus, conversations and the place-name card are drawn inside the low-resolution frame in the world's own font, before the final dither pass. When a world has something to say out loud (the boards at the Overlook's cliff, its cabin's stove) it is `Hud.shout`: big type in a black box in the middle of the frame, with nothing to press. Nothing the world says is HTML. (The way in is the exception: Play, full screen and sound are buttons of the page's, so that somebody expecting an ordinary website finds them.)
- **The opening.** Each world has one, and it plays every time its page is opened or come to from another page. The Overlook starts in the afternoon and runs the day out: dusk, lamps coming on down the valley, the moon coming up over the sea at a slant and climbing behind the tower, the tower waking. (Its sky is one sky that turns about a pole, `levels/overlook/heavens.ts`: the moon, the stars and the tower's constellation all ride on it, in the opening, at rest and when the page scrolls.) On a fresh load the page's own bezel, nav and panels step in after the world has had a moment alone. Clicking on the world or stepping into it hurries the opening along; scrolling does not, and what scrolling changes in the scene comes in once the opening is over. Arriving on foot through a gate gets a short arrival instead, and anyone who has asked their system for reduced motion gets the settled scene as a still.
- **Sound** is synthesised with the Web Audio API: slow generative music (a drone, cross-fading chords, a few bell notes on a long echo, all drifting slightly out of tune like tape), a soundscape for each world, and soft effects. Sound is off by default. Once requested, it starts at the first opportunity the browser gives it and the choice is remembered. The sound is asked for as soon as the world has loaded (`AudioEngine.ready`), because there are times a browser lets it out at once and it cannot say so until asked: a visitor who has allowed sound for the site in the browser's own settings, one the browser has learnt listens to it, and a page reloaded from itself. That last is why the refresh keys (`F5`, `Ctrl+R`, `Cmd+R`) reload from the page while sound is wanted: a browser's own reload forgets that the visitor ever clicked, and holds the sound back until they click again. Held back, every click, tap and key asks again until the sound is really out (`AudioEngine.wake`: a browser does not count every one of them), and until then the waves on the page's sound button are faint; pressing that button in the silence starts the sound and does not switch it off.
- **Framing.** A world names something that holds the edge of its picture on any shape of window (`Level.anchor`: the pine at the right of the Overlook's camp, the vending machine at the Switchback, the mast at the Relay), and the camera turns to keep it there. The page tells the scene where its panels stand on the first screen; if one would cover what the picture is about (`anchor.keep`: the tower), the camera turns just enough to bring that clear, and no further than the anchor can go. The view does not turn as the page scrolls.
- **Three shapes of window.** Up to 2.2 times as wide as it is tall, the page is docked in the corner of the bezel. Wider than that (a 21:9 monitor), the page keeps to a stage in the middle and the world shows more to both sides (`--stage-inset` in `globals.css`, `stageShare` in `engine.ts`: the two must agree). Narrower than 9:10 (a phone, or a tablet held upright) every page opens as a title screen: the nav and the page's name at the top, the rest of the first screen left clear as a window on the world, the content from the fold down (`max-aspect-ratio: 9/10` in the CSS, `UPRIGHT` in `engine.ts`: these must agree too). The title block of a page carries `data-world-title` so the frame's own interface knows where it ends.
- It loads after the page is interactive, runs at half rate once you scroll past the opening view, drops resolution by itself on a machine that can't keep up, and falls back to the still image in `public/images/overlook.png` without WebGL2.

### Working on free play

- `engine/towline.ts` uses the same spatial buckets as the walker and transforms a moving catch into the deck's own space. `spool.ts` draws the little brass reel. `wake.ts` batches transient marks and particles into a single draw; `contact.ts` follows the ground under nearby vehicles.
- `engine/passage.ts` carries the rider, not scene objects, between worlds. A road arrival is part of the destination's `Walk`; a flight is re-established over open ground. Keep the original framed shots independent of both.
- The shared effects and music live in `engine/audio.ts`. The stations in `engine/radio.ts` synthesize their own kit, instruments and deliberately indistinct hosts. No music files or remote streams are needed.
- To playtest, use `npm run dev` and the Play button, or add `?walk` to any of the three pages. Check the turn back towards the page, a moving exit, a crossing at speed and Escape on the far side. Check the thumb controls in portrait and landscape. Compare settled shots with `?intro=none`; the live gauges are in the owner panel. Use `npm run lint`, `npx tsc --noEmit` and `npm run build` for the code checks.

### Owner tools

Debug and note-taking tools are disabled for public visitors and require owner sign-in via `/api/auth/login` (Google OAuth restricted to `OWNER_EMAIL`).

## APIs

This site uses the SteamAPI and YoutubeV3 API for functionality on the games and media pages, in order for it to function correctly locally, you'll need to generate these keys for yourself.