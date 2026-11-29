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

Everything in it is generated in code from seeds: terrain, models, every texture (64x64 and under), the typeface, and all of the sound. No assets are loaded and none are taken from any game.

### Three worlds, one to a page

| World | Page | What it is | Its animal | Its gate | Where Will is |
| --- | --- | --- | --- | --- | --- |
| Overlook (`levels/overlook`) | `/` | A camp on a cliff over a bay, and the tower with the broken ring. | An owl | The ruined arch out in the bay, which leads to the Switchback | Sat against the log by the fire, playing a handheld |
| Switchback (`levels/switchback`) | `/games` | A hairpin on a snowy mountain road, a delivery truck, a town far below. | A fox | The lower shrine at the foot of the knoll below the bend (two great stone posts and a lintel, at the end of a lantern way), which leads to the Relay | In the back of the truck, among the parcels |
| Relay (`levels/relay`) | `/media` | A transmitter station on a hilltop above a sea of cloud, at blue hour: a guyed mast with its red lamps, and a chain of others blinking away to the horizon. | A cat | The doorway of a roofless bothy by the road, which leads back to the Overlook | Flat on his back in the grass, looking at the sky, a storm lantern turned low at his side |

They are one place seen from three spots: the tower stands on the horizon of each, and does what it does by itself. Going to a page brings up its world. Every world has the same fixtures, so that what you learn in one works in all of them:

- **the radio** switches the music and sound on and off. They are off until somebody switches them on, and the choice is remembered (a browser lets nothing be heard before the first click, tap or key press on a page, so on a later visit that is when they start). The page's own sound button and the `M` key do the same;
- **the gate**, a doorway with something alight in it, leads on to the next world round: use it from the page, or walk into it. The Overlook's leads to the Switchback, the Switchback's to the Relay, the Relay's back to the Overlook (`nextWorld` in `engine/worlds.ts`). Whoever arrives on foot is put down where the page's own view of that world is from;
- **an aeroplane**, kept somewhere out of the way with room to take off, for anybody who finds it;
- **Will**, in the page's own view of each world, who can be talked to.

Each world also has things of its own to click and an animal that notices the pointer.

### Walking about

**Play** (the button under each page's title, or the `E` key) steps you into the world: the page gets out of the way and you are standing in the scene. The round button beside it does the same and fills the screen; the one beside that is the sound. The three are the page's own buttons (`components/WorldControls.tsx`), made half of the page (its resin ring) and half of the world (a face in the world's own pixels and typeface); they reach the world through `world/controls.ts`, so nothing on the page loads the engine.

- `W A S D` move, mouse looks, `Shift` runs, `Space` jumps (the same jump every time; keep it held at a run and each hop taken as the feet touch down carries a little more speed than the last, up to about four times a run), `E` uses what is in front of you, `F` toggles full screen, `Escape` steps back out.
- On a phone there is a stick at the bottom left (push it to the rim to run), a jump button at the bottom right, and the other thumb looks; a tap uses. Back and (where the browser allows it) Full screen are along the top. Everything a finger has to hit is sized in real pixels of screen, and taps are measured against the frame itself, which on a phone is taller than the visible window (`Engine.frameRect`).
- The walker has some weight: a moment to get up to speed, a quick stop, a jump that comes down faster than it goes up, a dip of the knees on landing. Footsteps, landings and splashes follow what the ground is made of (`Walk.surface`, `engine/surface.ts`, `engine/steps.ts`).
- Some things can be driven (a truck, a pickup, a buggy, boats): `W` drives, `S` brakes and then backs up, `A D` steer, `Space` is the handbrake, `H` the horn, `V` switches between the view from behind and the seat, `E` gets out. The prompt to get into one is a single word for what is done with it ("Drive", "Sail", "Pilot"). Getting out of a boat leaves you stood on its boards, and can be done under way: it carries on with nobody at the tiller, and you with it, until it stops or hits something. On a phone the stick drives and steers and there are buttons for the handbrake, the horn, the view and getting out. A small read-out shows the gear, the speed and the revs. A car that has gone over is set back on its wheels by the horn, or by walking up to it and using it.
- A car is a proper small model of one (`engine/vehicle.ts`): an engine through an automatic gearbox, one allowance of grip per axle shared between driving, braking and cornering (so it holds its line until it is pushed past the limit, and then slides and recovers), steering that takes time to wind on and never turns the front wheels further than their tyres can use, a body on four springs that comes down from a fall with a thump and stays down, and grip that follows the surface. Nothing keeps it on its wheels: a hard turn at speed, a slope too steep to cross or the edge of a cliff will put it over, and from then on it is a box with corners that tumbles until it lies still. It cannot leave the world: a wheel with no floor under it rests on the face of the cliff (`Solid.surface`), and a car that gets under the land or falls out of it is put back. Each make (`kei`, `pickup`, `buggy`; `outboard` and `skiff` for boats) has its own weight, gearing and voice. Its sound (`engine/motor.ts`) is synthesised and continuous: the engine note from revs and load, gear changes, tyres by surface, a slide, wheels spinning free in the air, the landing, knocks.
- The aeroplane (`engine/plane.ts`, with its model in `airframe.ts` and its voice in `planevoice.ts`) is the same small high-wing bush plane in every world, on wheels, skis or floats. `W` and `S` move the throttle, which stays where it is put; `A D` roll it for as long as they are held, right over if that is what is wanted (and steer it on the ground); `Space` pulls the nose up toward the plane's own top and `Shift` pushes it down (the arrow keys are a stick, for those who want one). So a turn is a roll and then a pull, `Space` held is a loop, and there is no rudder to work. `S` with the throttle shut is the brakes; `V` is the view from the seat; `H` the klaxon, or the way home when it is stuck; `E` gets out wherever it is: on the water that leaves you stood on its float, and in the air it is a jump, and the plane flies on by itself until it comes down. With the throttle open and hands off it leaves the ground by itself. Nothing stops it being put on its back, and it forgives: let go, it keeps the bank and the climb it was left in and holds its height round a turn; it has the power to go over the top of a loop from its ordinary speed; it stalls only when it is run out of speed with the stick held back, and then it mushes and puts its own nose down; a crash is a crunch and a skid and the plane is whole afterwards; nothing brings it back from the edge of the map (it is told once that it has left it, and may go on). The camera behind stays level and watches a loop or a roll go by; the view from the seat goes round with it. On a phone the stick rolls and pulls and the right thumb has a throttle lever.
- You look out of your own eyes, so your own character is hardly ever seen: a little of your front, your paws and your feet when you look down; all of you at the wheel of whatever you are driving, from the camera behind; and in a mirror (`Figure.shown` in `engine/figure.ts`).
- A mirror can be a real one (`engine/mirror.ts`): the Switchback's road mirror is drawn into from where it stands, a few times a second from the page and smoothly for somebody close to it, only while it can be seen. Things on three.js layer 1 are drawn in mirrors and nowhere else, which is how somebody looking out of their own eyes still has a head in the glass.
- You can lie down (`Engine.rest`): at the Relay, beside Will, to look at the sky; and in the bunk of the Overlook's cabin, to sleep until another hour of the day (the picture goes dark, and comes back at the hour that was asked for).
- There are no invisible fences. What is solid is worked out from the scene's own triangles (`engine/solid.ts`): near-level ones are floor, steep ones are walls. Walk off a cliff and you fall; walk into the sea and you swim. Something that moves can be stood on too if it is given a deck (`engine/deck.ts`: a small shape of floors and walls kept in the moving thing's own space, asked along with the level's): the boards of the Overlook's boat, and the floats, nose and wing of every aeroplane. Whoever is stood on a deck, or jumping about on it, goes where it goes. The Overlook's boat sits in the swell as it is drawn (`Vehicle`'s `swell`, the level's `seaAt`), and a lid over its hull that is only written to the depth of the picture keeps the sea from being drawn inside it.
- In the air what speed there is is kept (`engine/player.ts`). With forward held, the way you are going comes round to the way you look. With forward let go, the sideways and back keys push as they did in the shooters of a certain age: hold one and turn the view the same way and the flight bends round and gains a little; back stops it short. Run into a wall and only what was carrying you into it is lost.
- A long fall is felt (`engine/fall.ts`): the air is heard going past, low and gusting, and seen going past as long thin streaks that stand in the world all round you and rush up past the eye whichever way it looks, the lens opens, and the landing is a thump, the ground giving, and grit. There is no fall damage. A level can sit somebody down on the ground (`Engine.sit`) or take hold of them and move them itself, as a rope does (`Engine.hold`).
- Stepping back out puts the scene back exactly as it is framed for the page.
- What a world adds for somebody on foot is out of sight of the page's camera, far enough off to be a few dark pixels, or drawn only while somebody is in the world. The framed view is not changed by any of it.
- Far places hold up when you get to them: what a place looks like close to is registered with `engine/detail.ts` and built the first time the eye comes within range, so nothing is drawn (or even made) until somebody is near.

What there is to find on foot:

| World | Places | Things to do |
| --- | --- | --- |
| Overlook | A stair down the cliff (its rails can be jumped), the tent, a cabin by the shore (an iron stove, a bunk, a candle in one window and the tower in the other), the pier, the arch's island, a headland with a cairn, a jetty and a landing stage at the foot of the tower, and the tower itself: its door opens, and it is hollow; an old log ramp down from the back of the camp to the valley; a raft under the east cliff, along a cobbled path up the shore from the pier, where the floatplane is kept; a few boards to jump from by the telescope, and a rope from a stake in the notch down to the foot of the cliff; three standing stones on the beach, one for each world: use another world's and the gate out in the bay takes you from where you stand, use the Overlook's own and the tower answers | Talk to Will by the fire, sit down on the blanket beside it, jump off the boards (they have something to say about fall damage), go up and down the rope hand over hand (walk into it and it is taken hold of: forward climbs, back goes down, nothing held hangs, a jump lets go), drive the old pickup parked under the pines, take the boat out, fly the floatplane, sit on the swing (forward and back work it up past level; a jump at the top of a forward swing throws you out toward the bay), read what has been left lying about, look back at the camp through a second telescope, find out what the lamps in the tower are for |
| Relay | The tor with its bench, the path down to an old wall and the road, the fenced yard, the hut (walk in), the mast with a ladder to three galleries, 1.2 km of service road down through the cloud to a lay-by with a bus shelter and a phone box, a mown airstrip on the nose of the hill north of the mast (a fingerpost at the yard gate points to it) | Lie down beside Will and look at the sky, stroke the cat, climb the mast, aim the signal lamp, sound the horn and hear the chain answer, tune the set, throw the breakers (they really switch things), boil the kettle, sit on a bench, drive the buggy, fly off the end of the hill |
| Switchback | The summit tunnel at the far end of the shelf road, by which the road comes into the valley (go on into the dark past its middle and you come out where you went in), a loop bridge down from the lay-by and a road along the bench that runs straight on into the road down, 2.5 km of it, to a town (a street, a depot, a frozen river, a station the train comes through); at the head of that road the lower shrine, where the gate is (a lantern way under a torii, a terrace under a crag), and the yard in front of it where the plough that keeps the road open turns round; the village's bath on a stone terrace beside the bench road (a nook to leave the truck in, a changing hut, a pool at the brink that looks down the valley to the town), a wreck below the cliff, a shrine up the mountain (a timber stair up the cutting across the road from the lay-by, a red gate, stepping stones, and a stage of boards on a lattice of posts, with three stones on it, one for each world, and a second red gate at its front: open the way at a stone, walk through that gate, and the world's gate takes you from where you stand), a snowfield with an airstrip behind the spur (follow the lamps down from the closed road); along the road below the bench, what the road office keeps there (snow poles, distance posts, chevron boards and a mirror at each bend, a grit bin and an emergency telephone at the middle one), a heap of ploughed snow outside each bend, and the town's children's snowmen on the last stretch | Talk to Will in the back of the truck, drive it (he rides along) and deliver its three parcels against the clock: it starts on the bridge and stops at the third door, time in the air off the plough's heaps and snowmen knocked down come off it, the best time is kept, and pulling up at the depot afterwards starts it again (`levels/switchback/run.ts`, `wayside.ts`); buy a can from the machine and drink it; pick up the road telephone; sound the horn, follow the fox, ring the shrine's bell, sit on its bench and look out over the valley, find what its offering box is owed, look in the road mirror, get into the bath (Will gets in too if he came in the truck), fly the ski plane |

A world can keep small notes of its own between visits (`store.note`), and one thing of a kind in place of another (`store.swap`: the Switchback's best time).

### Will, and talking to him

Will is in the page's own view of every world (`Level.cast` says where, and what he is doing; `engine/people.ts` puts him there). From the page, a click gets a word out of him, and on a project's page he passes a remark about that project. On foot, walk up to him and he says hello; `E` starts a conversation: his lines are written out a letter at a time in his own voice, and there are things to say back (`W S` to choose, `E` to say it, `Q` to leave; on a phone, tap).

What he says is plain text, one file to a world, in `world/talk/`, and is meant to be rewritten. The format is explained at the top of `world/talk/index.ts`; in short:

```
# start
[wave] Oh, hey. Welcome to the Overlook.
I'd get up, but I'm *right* at a boss.
(He does not look like he is at a boss.)
-> menu

# menu
> What is this place? -> place
> See you around. -> bye

# place
It's my website. Sort of.
```

`# name` begins a beat; a plain line is something he says; `[wave]` at the start of a line is something he does or a face he pulls; a line in round brackets is something that happens; `>` is something the visitor can say back and `->` where it leads; `a | b | c` is said one way or another at random; `*stars*` light a word up. A beat with no replies and no arrow goes back to the last set of replies. Beats called `hello`, `project`, `project:<slug>` and `answered` are what he calls out, one line at a time.

How he looks is `world/cast/`: him as a person (`human.ts`) and his sona three ways (`will.ts`), all in the one outfit (`outfit.ts`: change his clothes there and every one of them changes). **He is a person, and stays one, unless the towers of all three worlds are got to answer on the one visit, each by somebody who has stepped into that world and is out in it.** A tower answering from a page's own view does not count, and nothing toward it is saved: load the page again and it starts from none. Each world's tower can be got to answer (the frame says "The tower answers" when it does); when the last of the three does, he turns into his sona where he sits, in a flare of white, says something about it (the `answered` beat of his script), and is his sona in every world until the page is next loaded. A level calls `People.towerAnswers` (`engine/people.ts`) when its tower answers; `WORN` and `ANSWERED` at the top of `looks.ts` name the two looks (the sona is C, the soft cat).

The visitor's own character has two looks (`visitor.ts`). The debug menu can dress either of them in any of theirs: Will's lasts for the visit or until the towers have all answered, the visitor's is remembered in that browser.

### Scrolling

The camera does not move when the page scrolls. Each world changes instead (`Level.scroll`):

- **The Overlook:** the sky turns, the moon climbing out of the top of the picture, so that by the foot of the page the night has passed.
- **The Relay:** blue hour runs on into the small hours. The sky darkens, every star comes out, the town's glow under the cloud dies down, and the chain of masts is alight to the horizon.
- **The Switchback:** cloud comes up the valley and the snow sets in, until only the bend and the tower stand out.

### How it is put together

- `world/engine/` is the runtime and knows nothing about any particular world: the renderer and low-resolution frame (`engine.ts`), the shaders (`shaders.ts`), a small modelling kit (`builder.ts`), generated textures (`textures.ts`), sky, particles, flames, rain and snow (`sky.ts`, `fx.ts`), atmosphere records that blend into one another (`atmos.ts`), cutscene timelines (`timeline.ts`), the in-frame interface and its pixel font (`hud.ts`, `font.ts`), the sound engine (`audio.ts`), the fixtures every world shares (`kit.ts`), the standing stones that call on a world's gate (`warp.ts`), the walker and the ground (`player.ts`, `solid.ts`, `deck.ts`, `surface.ts`, `steps.ts`), things that can be driven and their sound (`vehicle.ts`, `motor.ts`), the aeroplane (`plane.ts`, `airframe.ts`, `planevoice.ts`), mirrors that work (`mirror.ts`), people (`figure.ts` is the jointed figure every character is made on, `people.ts` puts them in a world, `talk.ts` is conversation), detail that is built on approach (`detail.ts`), and the list of worlds (`worlds.ts`).
- `world/cast/` is who the characters are and how each looks (several looks to a character); `world/talk/` is what Will says, as plain text.
- `world/levels/<name>/` is one world: a class that extends `BaseLevel` and builds its scene, its camera positions (one set for wide windows, one for upright phones), its opening, its sound, what is solid, and the things you can do there. Adding a world is a new folder and one line in `worlds.ts`.
- `world/runtime.ts` runs it on a page (loading worlds, travel, input); `world/World.tsx` is the React shell; `world/notes.ts` is the notes that can be left from inside it (below).
- **The interface is part of the picture.** Prompts, menus, conversations and the place-name card are drawn inside the low-resolution frame in the world's own font, before the final dither pass. When a world has something to say out loud (the boards at the Overlook's cliff, its cabin's stove) it is `Hud.shout`: big type in a black box in the middle of the frame, with nothing to press. Nothing the world says is HTML. (The way in is the exception: Play, full screen and sound are buttons of the page's, so that somebody expecting an ordinary website finds them.)
- **The opening.** Each world has one, and it plays every time its page is opened or come to from another page. The Overlook starts in the afternoon and runs the day out: dusk, lamps coming on down the valley, the moon coming up over the sea at a slant and climbing behind the tower, the tower waking. (Its sky is one sky that turns about a pole, `levels/overlook/heavens.ts`: the moon, the stars and the tower's constellation all ride on it, in the opening, at rest and when the page scrolls.) On a fresh load the page's own bezel, nav and panels step in after the world has had a moment alone. Clicking on the world or stepping into it hurries the opening along; scrolling does not, and what scrolling changes in the scene comes in once the opening is over. Arriving on foot through a gate gets a short arrival instead, and anyone who has asked their system for reduced motion gets the settled scene as a still.
- **Sound** is synthesised with the Web Audio API: slow generative music (a drone, cross-fading chords, a few bell notes on a long echo, all drifting slightly out of tune like tape), a soundscape for each world, and soft effects. It is on unless the visitor switches it off (and starts at their first click, tap or key press, which is as soon as a browser allows); switched off, it stays off on later visits. The sound is asked for as soon as the world has loaded (`AudioEngine.ready`), because there are times a browser lets it out at once and it cannot say so until asked: a visitor who has allowed sound for the site in the browser's own settings, one the browser has learnt listens to it, and a page reloaded from itself. That last is why the refresh keys (`F5`, `Ctrl+R`, `Cmd+R`) reload from the page while sound is wanted: a browser's own reload forgets that the visitor ever clicked, and holds the sound back until they click again. Held back, every click, tap and key asks again until the sound is really out (`AudioEngine.wake`: a browser does not count every one of them), and until then the waves on the page's sound button are faint; pressing that button in the silence starts the sound and does not switch it off.
- **Framing.** A world names something that holds the edge of its picture on any shape of window (`Level.anchor`: the pine at the right of the Overlook's camp, the vending machine at the Switchback, the mast at the Relay), and the camera turns to keep it there. The page tells the scene where its panels stand on the first screen; if one would cover what the picture is about (`anchor.keep`: the tower), the camera turns just enough to bring that clear, and no further than the anchor can go. The view does not turn as the page scrolls.
- **Three shapes of window.** Up to 2.2 times as wide as it is tall, the page is docked in the corner of the bezel. Wider than that (a 21:9 monitor), the page keeps to a stage in the middle and the world shows more to both sides (`--stage-inset` in `globals.css`, `stageShare` in `engine.ts`: the two must agree). Narrower than 9:10 (a phone, or a tablet held upright) every page opens as a title screen: the nav and the page's name at the top, the rest of the first screen left clear as a window on the world, the content from the fold down (`max-aspect-ratio: 9/10` in the CSS, `UPRIGHT` in `engine.ts`: these must agree too). The title block of a page carries `data-world-title` so the frame's own interface knows where it ends.
- It loads after the page is interactive, runs at half rate once you scroll past the opening view, drops resolution by itself on a machine that can't keep up, and falls back to the still image in `public/images/overlook.png` without WebGL2.

### Debug menu

Add `?debug` to the address (or press the backtick key) for a scene-select menu: world, time of day (or weather), which look Will and the visitor's own character wear, notes (where they can be left), resolution, wobble, texture warp, colour depth, replaying the opening, and a free camera (drag to look, `W A S D` to move, `Q`/`E` down and up, `Shift` for speed, `[` `]` to zoom). The address bar follows your choices, including the free camera's position, so a look or a view can be shared as a link. Other address options: `?world=relay` (a world other than the page's own), `?mood=dusk` (a mood other than the one the world rests in also leaves the opening out; the Relay's are `dusk`, `bluehour` and `smallhours`), `?lines=360`, `?intro=full|quick|none`, `?walk` (start on foot).

### Leaving notes from inside the world

For whoever is building it. On a preview deployment and in development (never on the live site), `N` anywhere holds the world still, takes a picture of the frame, and opens a line along the foot of it. Say what is wrong; `Enter` keeps the note and the world goes on from where it stopped, `Tab` (or `Enter` on nothing) drops it. The mouse stays held, a full screen stays full, and the page stays out of the way. `Esc` drops a note too, but a browser makes something of that key before a page hears of it: in a full screen Chrome and Edge are asked to hand it over (the Keyboard Lock API), and elsewhere, where the browser lets go of the mouse or leaves the full screen, both are taken back at the next key press. The same goes for a mouse lost to another window while the note was open (a dictation tool's): `Enter` takes it back. The line is an ordinary text box, so dictation can type into it, and the sound is turned down while it is open. By thumb there is a Note button along the top.

A note is the words, the picture, and where the view was (`Engine.where`: the world, the eye as the six numbers `?cam=` takes, what was being driven, the hour, who was wearing what, the size of the frame and how fast it was drawing). `world/notes.ts` puts it away in the browser at once and sends it to `app/api/world-notes`, which keeps it and gives it back: `GET /api/world-notes?list` lists the notes it has, `?id=` is one of them, `&shot` its picture. In development they are kept in `.world-notes/` beside the site; on a preview deployment, in a private Vercel Blob store (`world-notes`, connected to the preview and development environments, so `BLOB_READ_WRITE_TOKEN` is set there and nowhere else). A note that could not be sent waits in the browser it was left in and goes the next time; the debug menu says how many are waiting and can copy their words.

`next.config.mjs` decides where notes can be left, and the debug menu can switch them off in one browser.

## APIs

This site uses the SteamAPI and YoutubeV3 API for functionality on the games and media pages, in order for it to function correctly locally, you'll need to generate these keys for yourself.