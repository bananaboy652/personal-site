Hey there potential employer, or someone trying to copy my bad code.

This is a [Next.js](https://nextjs.org/) project bootstrapped with [`create-next-app`](https://github.com/vercel/next.js/tree/canary/packages/create-next-app) and deployed on [Vercel](https://vercel.com/)

## Getting Started

Use Node 24. To start a local copy, run

```bash
npm ci
npm run dev
```

`npm run test:world` exercises the movement, vehicles, crossings and route geometry without a graphics card. `npm run lint` and `npm run build` check the Next.js site.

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

Each page opens onto a different window on the same place. The top of the page is live. Click something in the picture, press **Play** to join Will, or follow the little link at the bottom of the window to read the page. Scrolling carries on changing the weather. The portfolio, games and library still have their own links.

| Window | What you see when you arrive | Further afield |
| --- | --- | --- |
| [Overlook](app/(default-layout)/world/levels/overlook) at `/` | The log, a fire, the tent, an owl and the tower across the bay | A cut through the firs, the trestle, a working boat shed, a breakwater with a crane, sea arches and the island watch room |
| [Switchback](app/(default-layout)/world/levels/switchback) at `/games` | A ploughed bend, the pickup, a fox, the drinks machine and the gate below the road | A spring, the koi pond, a dry garden, the bath, the shrine and a snow road that crosses itself twice on the way down to the station |
| [Relay](app/(default-layout)/world/levels/relay) at `/media` | A cat on the hill, a guyed mast and the lights of the rest of the chain above the cloud | The service hut, pastures, an airstrip, a descent through the weather, an underground exchange and a railway cut off below |

The animal in each view notices you. Will is there for the same reason you are. There is no job to finish or level to earn. On the pass, a bus, a train and a plough all run without needing you to drive them.

### Walking about

Use **Play** or `E` to step in. `Esc` comes back to the page. `/` brings up the controls for where you are, `M` switches the sound, and `F` fills the screen where the browser allows it. On a phone, move with your left thumb, look with the other, tap to use something, and tap **Back** to return to the page.

| Where | Controls |
| --- | --- |
| On foot | `W A S D` move, `Shift` runs, `Space` jumps. Carry speed by holding jump through a landing. Look with the mouse or drag. `E` uses what you're looking at. |
| Dash | Tap `Q` or **Dash**. With no direction held it follows your eyes. Watch the two ticks beside the dot for recovery. |
| Grapple | Hold `R`, the right mouse button or **Hook**. Steer forward to reel in, back to pay out. Let go to carry your speed. You can catch moving things. Try a jump as the line brings you close. |
| Parachute | Press `C` or **Chute** in the air or on a line. Aim at the ground a little way ahead, hold the hook and open the chute to take off. `S` slows you down. |
| Wingsuit | Press `X` or **Wing** in the air. Look down to build speed and up to trade it for height. Steer with the mouse, bank with `A D`, pull back on the stick or hold `S` to flare. |
| In a vehicle | `E` gets out even at speed. `V` changes camera. `H` sounds the horn. `W S` drive ahead and astern, `A D` steer. On land, `Space` is the handbrake. |
| Car stereo | With sound on, `R` or **Radio** cycles between 88.6 FM, 96.2 FM and off. The dial is remembered separately from the site sound switch. |
| In a plane | `W S` set the throttle. `A D` roll, `Space` pulls back and `Shift` pushes forward. The up and down arrows also work as a stick. The throttle holds when you let go. |

Try this from the fire. Hook the slope beyond the cliff, open the chute, then switch to the suit as you rise. Let go of the line, dive towards the pier and level out just over the water. Use a dash to get through the gate. Both rigs keep the view in first person. Swap between them on a line, or tap the same key again to fold.

There is no fall damage. Leave a moving seat and you take the velocity with you. If you end up a long way from the road, stepping out to the page puts the vehicles back.

<details>
<summary>Routes and things worth trying, including a few surprises</summary>

The three lit gates still take you round the original circuit from Overlook to Switchback to Relay and back to the bay. Fly through one and you can see the next hillside through the opening. You come out above it with your speed and heading relative to the gate. You can also travel between any two places in either direction without getting into a vehicle.

| Between | One way | Coming back |
| --- | --- | --- |
| The bay and the pass | Follow the track behind camp to the lower ropeway. The cord is inside the car. A stair runs beside the cable if you want to walk. | Find the snow stair above the road to the upper station. Fly through the saddle between the pylons or come down on the inspection walk. |
| The pass and the moor | Step through the side door of the snow shed on the lower road, or head on to the railway and take a bunk on the sleeper. | Follow the cables out of the side of the exchange, or sit a while at the abandoned halt below the cloud. |
| The bay and the moor | Follow the breakwater to the spillway. You can swim, walk the service ledge or fly through. | Follow the wet channel out of the exchange. Open the chute over a fan to get back above the weather. |
| The distant towers | Fly to the service doors at the snowfield or the moor. Both goods lifts open onto the same works. | A plane can depart from the ground outside either lift. On the island the incline runs down to a launch at the jetty. |

- **Overlook.** The moonlit bay is big enough for a floatplane. Try the relief wheel down on the quay, jump off the crane as it swings out over the water, or play a rhythm across the bay. Take the long way back through the trees and look up.
- **Switchback.** Catch a bus at either stop, pull the bell, get on the roof, slide down the frozen stream or follow the fox uphill. Look for the dish on the cedar landing and the seat in front of the round window. Upstream, follow the sound of the falls. Try gliding under the viaduct on the way down. Take Will along for a drive. The track off the next-to-last hairpin runs to the lower cable station.
- **The coast.** Stay awake on the train and the second tunnel brings you back to town. You can ride on the roof, jump into the sea or walk the line. At the little pier, pull the handle and wait on the bench under the shelter.
- **Relay.** Follow a feeder from the poles to the hut. There is a test panel under the monitor, an aerial on the roof, four circuits, a kettle and a return line. The stays themselves make a sound. Below the weather, walk the length of the aisle and look through the wired glass. Try the dampers on the floor of the fan hall.

</details>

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

Character models live in `world/cast/` (`human.ts`, `will.ts`, `visitor.ts`, `pilot.ts`), sharing the rig in `body.ts` and outfit in `outfit.ts`. `looks.ts` configures the default (`WORN`) and unlockable alternate (`ANSWERED`) looks handled by `engine/people.ts`.

The visitor's own character has two looks (`visitor.ts`). The debug menu can dress either of them in any of theirs: Will's lasts for the visit or until the towers have all answered, the visitor's is remembered in that browser.

### Scrolling

The view stays put. As the page passes the camera, Overlook moves toward morning, the moor darkens and the lights stand out, and snow closes in around the bend. The opening plays on a fresh visit. An arrival on foot keeps you in the world. Reduced motion skips the introduction.

### How it is put together

All paths below start in `app/(default-layout)/world/`. The levels, models, textures, type and sounds are made in code. The six WebP files in `public/images/world/` are frames from the game for visitors without WebGL2 or JavaScript. They use different lenses for landscape and portrait screens.

| To change | Where to look |
| --- | --- |
| The view in a page | `World.tsx` and `runtime.ts` measure the title and window. `../components/Opening.tsx` holds the title, controls and link down the page. Each level sets its camera and opening. |
| Distance and texture | `engine/engine.ts` sets the pixel budget. `engine/shaders.ts` samples depth to give close subjects larger pixels while keeping the far horizon fine. The HUD uses its own grid. `engine/sky.ts` carries the curtains of light round the observer. |
| Draw cost | `engine/visibility.ts` selects runs of triangles for each view. `engine/forest.ts` changes tree detail near the eye. `engine/reflection.ts` and `engine/mirror.ts` handle secondary views. The level's walking ground and distant sites can be built on demand. |
| Momentum | `engine/player.ts`, `momentum.ts` and `line.ts` cover the walker, dash and line. `solid.ts` and `deck.ts` put feet on the drawn surfaces, including moving ones. `vehicle.ts`, `plane.ts` and `airframe.ts` handle driving and flight. |
| Flight on foot | `engine/flight.ts` steers in moving air. `thermal.ts` describes rising columns. `flightView.ts` draws the hands, lines and fabric, and `fall.ts` gives them sound. |
| Walking and flying between worlds | `engine/through.ts` carries a crossing between two surveys. `gallery.ts`, `tailrace.ts` and `ropeway.ts` give both sides common ground. `approach.ts` builds the next scene in stages. `skyline.ts` looks through the gates. `horizon.ts` joins the distant edges of each map. |
| Through journeys | `runtime.ts` takes the destination and passage across a page change. `engine/cable.ts`, `tram.ts` and `ropeway.ts` share one surveyed line. `serviceLift.ts` and `shaft.ts` map the two lift interiors. `levels/switchback/ride.ts` and `levels/relay/halt.ts` meet at the sleeper. `railway.ts` carries it around the coast, `bore.ts` joins both tunnel mouths and `flag.ts` runs the request stop. |
| The station network | `levels/relay/links.ts` calculates both fittings of each radio link. `feeders.ts`, `breakers.ts`, `monitor.ts`, `receiver.ts` and `stays.ts` cover local power, operation and rigging. |
| Sound | `engine/audio.ts` runs the Web Audio graph. `foley.ts` makes a small bank of short sounds for `steps.ts` and the machinery. `motor.ts` and `planevoice.ts` follow the vehicles. `levels/switchback/railSound.ts` keeps the diesel at the head of the train and the wheel beats at the joints in the rails. `tracks.ts`, `sampler.ts` and `stereo.ts` play two original stations over the quieter ambient score. |
| People and words | `cast/` contains the figures, `talk/` the conversations and `engine/people.ts` their behaviour. [WORLD-TEXT.md](WORLD-TEXT.md) indexes the copy, including signs and prompts. |

### Trying a view

`/?intro=none`, `/games?walk` and `/media?walk` go straight to a view or a walk. `intro` takes `full`, `quick` or `none`. `world` accepts `overlook`, `switchback` or `relay`. `cam` takes `x,y,z,yaw,pitch,fov` in metres and degrees. A view from a note can also specify `mood`. The renderer starts with a ceiling of 720 lines and a 1.2 megapixel budget. `lines` can lower that ceiling. The frame can scale down further under load.

When changing the ground or a route, run `npm run test:world`. Then try it in both directions with the sound on. A good check on a crossing is to walk into it, back out, ride all the way through and try the trip back. Check the opening on a wide screen and on a phone with the controls showing. `Esc` or **Back** should return to the page you arrived at.

### Owner tools

Debug and note-taking tools are disabled for public visitors and require owner sign-in via `/api/auth/login` (Google OAuth restricted to `OWNER_EMAIL`). With owner access, use the backtick key for the panel and `N` to take a note. Local development without OAuth keeps notes in `.world-notes/`. See [AGENTS.md](AGENTS.md) for the protected preview and note workflow.

## APIs

This site uses the SteamAPI and YoutubeV3 API for functionality on the games and media pages, in order for it to function correctly locally, you'll need to generate these keys for yourself.
