// Run the same geometry and movement code as the game, without a GPU.
// Resolve the world's extensionless imports just for this test process.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const root = new URL('../app/(default-layout)/world/', import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (context.parentURL?.startsWith(root.href) && name.startsWith('.') && !name.endsWith('.ts')) name += '.ts';
    return next(name, context);
  },
  load(url, context, next) {
    if (!url.startsWith(root.href) || !url.endsWith('.ts')) return next(url, context);
    const { outputText } = ts.transpileModule(readFileSync(new URL(url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    });
    return { format: 'module', source: outputText, shortCircuit: true };
  },
});

const world = (name) => import(new URL(name + '.ts', root));
const { Player, HOP_TOP } = await world('engine/player');
const { ISLANDS, CRAG, Land, islandHeight, nearRoad, ROAD_HALF } = await world('levels/relay/land');
const { HUB, LINKS, spread } = await world('levels/relay/links');
const { span } = await world('levels/relay/stays');
const { poleRoute } = await world('levels/relay/feeders');

const field = new Land();
const ground = (x, z) => field.ground(x, z);
const delta = (a, b) => a.map((x, i) => x - b[i]);
const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const length = (a) => Math.hypot(...a);
const between = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);

test('A call from any signal box reaches every mast. Each site has a return route.', () => {
  const all = [HUB, ...ISLANDS.filter((o) => o.mast).map((o) => o.seed)];
  for (const id of all) {
    const heard = spread(id);
    assert.equal(heard[0], id);
    assert.equal(heard.length, all.length);
    assert.deepEqual(new Set(heard), new Set(all));
    assert.ok(LINKS.filter(({ first, second }) => first.site === id || second.site === id).length >= 2);
    for (const site of heard.slice(1)) {
      const before = new Set(heard.slice(0, heard.indexOf(site)));
      assert.ok(LINKS.some(({ first: a, second: b }) =>
        (a.site === site && before.has(b.site)) || (b.site === site && before.has(a.site))));
    }
  }
});

test('Opposing dishes face each other, clear of the hills and guy wires', () => {
  const hills = ISLANDS.concat(CRAG);
  for (const { first, second, length: distance } of LINKS) {
    const context = 'link ' + first.site + ' to ' + second.site;
    for (const [a, b] of [[first, second], [second, first]]) {
      const h = Math.cos(a.el);
      const axis = [Math.sin(a.az) * h, Math.sin(a.el), -Math.cos(a.az) * h];
      const line = delta(b.at, a.at);
      assert.ok(dot(line, axis) / length(line) > 1 - 1e-10, context);
      if (a.site !== HUB) continue;
      for (let i = 0; i < 4; i++) for (let n = 0; n < 3; n++) {
        const stay = span(ground, i, n);
        for (let j = 0; j <= 300; j++) {
          const to = delta(stay.at(j / 300), a.at);
          const along = dot(axis, to);
          if (along < 0) continue;
          const clearance = Math.sqrt(dot(to, to) - along * along);
          assert.ok(clearance > a.r + 0.3, context + ' passes too close to stay ' + i);
        }
      }
    }
    for (let metres = 0; metres <= distance; metres += 2) {
      const t = metres / distance;
      const [x, y, z] = between(first.at, second.at, t);
      let top = Math.abs(x) < 400 && Math.abs(z) < 400 ? ground(x, z) : -150;
      for (const o of hills) if (Math.hypot(o.x - x, o.z - z) < o.r * 2) top = Math.max(top, islandHeight(o, x, z));
      // A 3 cm wavelength for the clearance estimate.
      const zone = Math.sqrt(0.03 * distance * t * (1 - t));
      assert.ok(y - top > 0.6 * zone, context + ' obstructed at ' + metres + ' m');
    }
  }
});

test('The lines have headroom over the service road and keep their order on the bends', () => {
  function check([x, y, z]) {
    const { d, p } = nearRoad(x, z);
    if (d <= ROAD_HALF + 0.45) assert.ok(y - p.y > 5, 'Only ' + (y - p.y) + ' m at ' + [x, z]);
  }
  for (let i = 0; i < 4; i++) for (let n = 0; n < 3; n++) {
    const stay = span(ground, i, n);
    for (let j = 0; j <= 200; j++) check(stay.at(j / 200));
  }
  const route = poleRoute(ground);
  for (let i = 1; i < route.length; i++) {
    const a = route[i - 1].wires, b = route[i].wires;
    for (let j = 0; j <= 48; j++) {
      const t = j / 48;
      const points = a.map((p, n) => {
        const q = between(p, b[n], t);
        q[1] -= 0.7 * 4 * t * (1 - t);
        check(q);
        return q;
      });
      assert.ok(length(delta(points[0], points[2])) > 0.8);
    }
  }
});

const floor = { floor: (x, z, y) => y < 0 ? -100 : 0, push: () => false };
const keys = () => ({ f: 0, r: 0, jump: false, run: false, up: 0 });
function run(hz, jump, swing) {
  const p = new Player();
  p.place(0, 0, 0, 0);
  p.onGround = true;
  const c = { ...keys(), dash: !swing, jump };
  if (swing) {
    p.vx = 18;
    p.y = 6;
    p.onGround = false;
    c.r = 1;
    p.motion.catch(p, 0, 20, -19);
  }
  let height = p.y;
  for (let i = 0; i < hz * 2; i++) {
    if (swing && i === Math.round(hz * 0.51)) c.dash = true;
    if (swing && i === Math.round(hz * 0.85)) {
      const speed = [p.vx, p.vy, p.vz];
      p.motion.release();
      assert.deepEqual([p.vx, p.vy, p.vz], speed);
      c.r = 0;
    }
    p.update(1 / hz, c, floor, null);
    height = Math.max(height, p.y);
    assert.ok(Number.isFinite(p.x + p.y + p.z) && p.y >= 0);
  }
  return { forward: -p.z, height };
}

for (const hz of [15, 60, 144]) {
  test('Dash can carry into a hop or out of a swing at ' + hz + ' Hz', () => {
    const dash = run(hz, false, false);
    assert.ok(dash.forward > 5 && dash.forward < 9);
    assert.ok(run(hz, true, false).forward > 42);
    assert.ok(run(hz, false, true).height > 12);
  });
}

test('A low hook, both rigs and a dash cross a flat field at any frame rate', () => {
  for (const hz of [15, 30, 60, 144]) {
    const p = new Player(), c = { ...keys(), hook: true, deploy: 'chute' };
    p.place(0, 0, 0, 0);
    p.onGround = true;
    // Open even if the request preceded the hook striking the tarmac.
    p.update(0.14, c, floor, null);
    assert.equal(p.flight.mode, null);
    p.motion.catch(p, 0, 0, -55);
    for (let i = 0; i < hz * 7; i++) {
      if (i === hz) {
        assert.ok(p.y > 12 && p.motion.attached);
        assert.equal(p.flight.mode, 'chute');
        c.deploy = 'wing';
      }
      if (i === hz * 2) {
        assert.equal(p.motion.attached, false);
        c.dash = true;
      }
      p.update(1 / hz, c, floor, null);
      if (i === hz) assert.ok(p.motion.attached && p.vy > 0);
      assert.equal(p.hopping, false);
    }
    assert.equal(p.flight.mode, 'wing');
    assert.ok(-p.z > 288 && -p.z < 300 && p.y > 0 && p.y < 3, [hz, p.z, p.y]);
    assert.ok(p.flight.skim > 0.78);
    c.deploy = 'wing';
    p.update(1 / hz, c, floor, null);
    assert.equal(p.flight.mode, null);
    assert.ok(p.vz < -36);
  }
});

test('A dive builds speed and a flare spends it. A stall still falls.', () => {
  const sail = (pitch, speed, f = 0) => {
    const p = new Player(), c = { ...keys(), deploy: 'wing', f };
    p.place(0, 70, 0, 0);
    p.vz = -speed;
    p.pitch = pitch;
    for (let i = 0; i < 120; i++) p.update(1 / 60, c, floor, null);
    return p;
  };
  const straight = sail(0, 38), dive = sail(-23, 38), climb = sail(25, 38), flare = sail(0, 38, -1);
  assert.ok(dive.y + 20 < straight.y && -dive.vz > -straight.vz + 5);
  for (const p of [climb, flare]) assert.ok(p.y > 83 && -p.vz < 27);
  assert.ok(sail(50, 0).y < 62);
});

test('A parachute can arrest a long fall and turn. The sea and a landing pack it away.', () => {
  for (const sea of [false, true]) {
    const p = new Player(), c = { ...keys(), deploy: 'chute', r: 1 };
    p.place(0, 9, 0, 0);
    p.vy = -65;
    for (let i = 0; i < 360; i++) {
      p.update(1 / 60, c, floor, sea ? 3 : null);
      if (i === 60) {
        assert.ok(p.vy > -3 && p.y > 5 && p.x > 1);
        assert.equal(p.flight.mode, 'chute');
      }
    }
    assert.equal(p.flight.mode, null);
    assert.equal(p.swimming, sea);
    assert.equal(p.onGround, !sea);
  }
});

test('A wing hears the nearby side once, then the bridge overhead after a stretch of clear air', async () => {
  const { Solid } = await world('engine/solid');
  const { Fall } = await world('engine/fall');
  for (const side of [-1, 1]) {
    const g = new Solid().slab(-5, -94, 5, -62, 16);
    g.circle(side * 1.7, -33, 0.6, 0, 30);
    const p = new Player(), air = new Fall(), returns = [];
    p.place(0, 10, 0, 0);
    p.flight.mode = 'wing';
    p.vz = -56;
    const sound = { noise: ({ pan }) => returns.push([p.z, pan]) };
    for (let i = 0; i < 120; i++) {
      p.z = -i;
      air.pass(1 / 56, p, 56, g, sound);
      assert.deepEqual([p.x, p.y, p.z, p.vz], [0, 10, -i, -56]);
    }
    assert.equal(returns.length, 4);
    assert.ok(returns.slice(0, 2).every(([z, pan]) => z > -33 && pan * side > 0));
    assert.ok(returns.slice(2).every(([z, pan]) => z < -55 && z > -63 && pan === 0));
    assert.ok(Math.abs(returns[0][1]) > Math.abs(returns[1][1]));
    air.dispose();
  }
});

test('A canopy fills over the exhaust and clears the cloud. The jet disperses above it.', async () => {
  const { shafts, Y } = await world('levels/relay/exchangePlan');
  const g = { floor: () => Y, push: () => false };
  for (const shaft of shafts) {
    for (const hz of [15, 60, 144]) {
      const flow = (x, y, z) => shaft.at(x, y, z);
      const p = new Player(), c = { ...keys(), f: -1, deploy: 'chute' };
      p.place(shaft.x, shaft.y, shaft.z, 0);
      p.onGround = true;
      for (let i = 0; i < hz * 8; i++) p.update(1 / hz, c, g, null, false, flow);
      assert.equal(p.flight.mode, 'chute');
      assert.ok(p.y > -10 && p.y < Y + shaft.rise);
      assert.equal(flow(p.x, Y + shaft.rise + 1, p.z), 0);
      assert.equal(flow(shaft.x + shaft.radius + 1, Y, shaft.z), 0);
      c.f = 1;
      c.deploy = 'wing';
      p.pitch = -25;
      for (let i = 0; i < hz * 3; i++) p.update(1 / hz, c, g, null, false, flow);
      assert.ok(p.z < shaft.z - 29 && p.y > Y + 45);
    }
  }
});

test('The exchange stairs, machine hall and both sides of the glass have continuous footing', async () => {
  const { Group, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { createShared } = await world('engine/shaders');
  const { Exchange } = await world('levels/relay/exchange');
  const { room, X, Y, Z, MID } = await world('levels/relay/exchangePlan');
  const g = new Solid();
  const pins = [];
  const e = { shared: createShared(), turnLine: about => pins.push(about(X - 6, Z + MID + 4)) };
  const t = new Texture();
  const site = new Exchange(e, { metal: t, concrete: t, white: t }, g, new Group(), []);
  const c = { ...keys(), f: 1, run: true };
  const p = new Player();
  p.place(...room(-37, -3.1, 0), 90);
  for (let i = 0; i < 6 * 30; i++) p.update(1 / 30, c, g, null);
  assert.ok(p.x > X + 14 && p.onGround);
  for (const dir of [-1, 1]) {
    const x = X + dir * 5.3;
    p.place(x, Y + 0.02, Z + 24, 180);
    let last = 0;
    for (let i = 0; i < 30 * 5; i++) {
      p.update(1 / 30, c, g, null);
      site.walk(p);
      const s = Math.sign(p.x - X) * (p.z - Z - MID) * dir + MID - 24;
      assert.ok(s >= last && s - last < 0.34);
      assert.ok(Math.abs(p.y - Y) < 0.03);
      last = s;
    }
    assert.ok(last > 45 && p.vz < -9 && Math.abs(2 * X - x - p.x) < 0.002);
    assert.deepEqual(pins.pop(), [X + 6, Z + MID - 4]);
    assert.equal(pins.length, 0);
  }
  p.place(...room(-5, 0, 46), 90);
  for (let i = 0; i < 60; i++) p.update(1 / 30, c, g, null);
  assert.ok(p.x < X && p.x > X - 1.2, 'the wired glass is solid');
});

test('The arch, relief wheels and sloping shore can all be reached from the sea', async () => {
  const { Group, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { createShared } = await world('engine/shaders');
  const { Breakwater, QUAY } = await world('levels/overlook/breakwater');
  const { SEA } = await world('levels/overlook/terrain');
  const g = new Solid(), t = new Texture();
  const e = { time: 0, shared: createShared(), audio: { tone() {}, noise() {} } };
  const stops = [];
  const station = new Breakwater(e, new Group(), { metal: t, concrete: t, white: t }, t, g, { add() {} }, stops);
  const c = { ...keys(), f: 1, run: true };
  for (const hz of [15, 60, 144]) {
    const p = new Player();
    const yaw = 180 - QUAY.yaw * 180 / Math.PI;
    p.place(...QUAY.point(0, -2.95, -25), yaw);
    for (let i = 0; i < hz * 2.85; i++) p.update(1 / hz, c, g, SEA);
    assert.ok(QUAY.along(p.x, p.z) > -10 && Math.abs(QUAY.y - p.y) < 0.02);
    // Run from the dock to the landing, turn, run up onto the wall.
    p.place(...QUAY.point(80, 0, -10.21), yaw + 90);
    for (let i = 0; i < hz * 6; i++) p.update(1 / hz, c, g, SEA);
    assert.ok(QUAY.across(p.x, p.z) < 26 && p.onGround);
    p.place(...QUAY.point(26, 0, -6.93), yaw + 90);
    for (let i = 0; i < hz * 5 && QUAY.across(p.x, p.z) > 6.16; i++) p.update(1 / hz, c, g, SEA);
    assert.ok(QUAY.across(p.x, p.z) < 6.17 && p.y - QUAY.y > 9.24 && p.onGround, String([p.y, QUAY.across(p.x, p.z)]));
  }
  for (const u of [-49.5, -22]) for (let s = -18; s < 26; s += 0.25) {
    const [x, y, z] = QUAY.point(u, 1.7, s);
    assert.ok(g.floor(x, z, y + 2.4) < SEA, String([u, s]));
    assert.equal(g.push({ x, z }, y, 0.4), false, String([u, s]));
  }
  const pos = QUAY.point(25, 9.25, 3);
  const normal = station.air(...pos);
  stops.find(o => o.id === 'release').onClick();
  assert.ok(normal > 14 && station.air(...pos) > normal * 1.5);
});

test('A fast pass in the suit follows the spillway between the two rooms, both ways', async () => {
  const { Group, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { createShared } = await world('engine/shaders');
  const { buildTailrace, tailrace } = await world('engine/tailrace');
  const { CONDUIT } = await world('levels/relay/exchangePlan');
  const { OUTLET } = await world('levels/overlook/breakwater');
  const t = new Texture();
  const ends = [OUTLET, CONDUIT].map((line, i) => {
    const g = new Solid();
    buildTailrace({ shared: createShared() }, new Group(), { metal: t, concrete: t, white: t }, g, line, !i);
    for (const u of [-3.9, 0, 3.9]) for (let s = -46; s <= 46; s += 0.5) {
      const [x, y, z] = line.point(u, u ? 0.18 : 0, s);
      assert.ok(Math.abs(g.floor(x, z, y + 1) - y) < 0.001);
      assert.equal(g.push({ x, z }, y, 0.35), false);
    }
    return { g, line, door: tailrace(line, !i) };
  });
  for (const hz of [15, 60, 144]) for (const dir of [-1, 1]) {
    const p = new Player();
    const c = { ...keys(), f: 1, deploy: 'wing' };
    let end = ends[dir > 0 ? 0 : 1], n = 0;
    p.place(...end.line.point(0.21, 1.8, -43 * dir), (dir > 0 ? 180 : 0) - end.line.yaw * 180 / Math.PI);
    p.vx = dir * 43 * end.line.dx;
    p.vz = dir * 43 * end.line.dz;
    for (let j = 0; j < hz * 2.6; j++) {
      const { x, y, z } = p;
      p.update(1 / hz, c, end.g, null);
      if (end.door.crossed(x, y, z, p)) {
        const to = ends[1 - ends.indexOf(end)];
        to.door.receive(p, end.door);
        end = to;
        n++;
      }
      assert.equal(p.flight.mode, 'wing');
      assert.ok(Math.abs(end.line.across(p.x, p.z) - 0.21) < 0.005);
      if (dir * end.line.along(p.x, p.z) > 42) break;
    }
    assert.equal(n, 1);
    assert.ok(dir * end.line.along(p.x, p.z) > 42);
    assert.ok(Math.hypot(p.vx, p.vz) > 36);
  }
});

test('The crane takes a rider out across open water and sets the floor back onto the quay', async () => {
  const { Group, PerspectiveCamera, Texture, Vector3 } = await import('three');
  const { Solid } = await world('engine/solid');
  const { createShared } = await world('engine/shaders');
  const { Derrick } = await world('levels/overlook/derrick');
  const e = { shared: createShared(), camera: new PerspectiveCamera(), hooked: () => false, audio: { tone() {}, noise() {} } };
  const t = new Texture(), stops = [];
  const crane = new Derrick(e, new Group(), { metal: t, white: t }, new Solid(), stops);
  const [floor] = crane.decks;
  assert.ok(floor.launch);
  for (const hz of [15, 60, 144]) {
    const p = new Player();
    floor.refresh();
    const home = floor.object.getWorldPosition(new Vector3()).toArray();
    p.place(...home, 0);
    stops[0].onClick();
    let top = 0, slew = 0;
    for (let j = 0; j < hz * 16; ++j) {
      const { x, z } = p;
      floor.hold(p);
      crane.tick(1 / hz);
      floor.refresh();
      assert.ok(floor.carry(p));
      assert.ok(Math.abs(floor.floor(p.x, p.z, p.y + 0.01) - p.y) < 0.001);
      top = Math.max(top, p.y);
      slew = Math.max(slew, hz * Math.hypot(p.x - x, p.z - z));
    }
    assert.ok(top > 26 && slew > 15 && slew < 16);
    assert.ok(length(delta(home, [p.x, p.y, p.z])) < 0.001);
  }
});

test('Both ends of the cable gallery have the same floor, recesses and sightline', async () => {
  const { Group, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { createShared } = await world('engine/shaders');
  const { gallery, galleryLink } = await world('engine/gallery');
  const { PASS_GALLERY } = await world('levels/switchback/avalanche');
  const { EXCHANGE } = await world('levels/relay/land');
  const t = new Texture();
  const ends = [PASS_GALLERY, EXCHANGE].map((line, i) => {
    const g = new Solid();
    gallery({ shared: createShared() }, new Group(), { metal: t, concrete: t, white: t }, g, line, !i);
    for (let s = -21; s <= 21; s += 0.25) {
      const [x, y, z] = line.point(0, 0, s);
      assert.ok(Math.abs(g.floor(x, z, y + 1) - y) < 0.001);
      assert.equal(g.push({ x, z }, y, 0.35), false);
    }
    for (let u = -7.65; u < 1; u += 0.25) {
      const [x, y, z] = line.point(u, 0, i ? 17.5 : -17.5);
      assert.ok(Math.abs(g.floor(x, z, y + 1) - y) < 0.001);
      assert.equal(g.push({ x, z }, y, 0.35), false);
    }
    return galleryLink(line, !i);
  });
  const p = new Player();
  p.place(...PASS_GALLERY.point(1.05, 0.2, 0.4), 104);
  p.vx = 42; p.vz = 14; p.vy = 3;
  ends[1].receive(p, ends[0]);
  assert.ok(Math.abs(p.yaw - 180) < 0.01);
  ends[0].receive(p, ends[1]);
  assert.ok(length(delta([p.vx, p.vy, p.vz], [42, 3, 14])) < 1e-8);
  assert.ok(length(delta([p.x, p.y, p.z], PASS_GALLERY.point(1.05, 0.2, 0.4))) < 1e-8);
});

test('Only a deliberate chain of quick ground jumps at full speed brings out the flourish', () => {
  for (const hz of [15, 60, 144]) {
    const p = new Player();
    const c = { ...keys(), f: 1, run: true, jump: true };
    p.place(0, 0, 0, 0);
    p.vz = -HOP_TOP;
    p.onGround = true;
    for (let i = 0; i < 2 * hz; i++) {
      p.update(1 / hz, c, floor, null);
      if (i < hz * 1.6) assert.equal(p.hopping, false);
    }
    assert.equal(p.hopping, true);
    p.motion.catch(p, 0, p.y + 3, p.z - 10);
    p.motion.flick(p, true);
    assert.equal(p.hopping, false);
    p.place(0, 150, 0, 0);
    p.vz = -HOP_TOP * 1.34;
    for (let i = 0; i < 2 * hz; i++) {
      p.update(1 / hz, c, floor, null);
      assert.equal(p.hopping, false);
    }
    p.place(0, 0, 0, 0);
    p.vz = -HOP_TOP;
    p.onGround = true;
    c.f = 0;
    for (let i = 0; i < 3 * hz; i++) {
      p.update(1 / hz, c, floor, null);
      assert.equal(p.hopping, false);
    }
  }
});

test('A moving anchor transmits velocity. A vehicle reset lets go of the line.', () => {
  const p = new Player();
  p.place(0, 0, 0, 0);
  p.motion.catch(p, 0, 10, -25);
  p.motion.move(0.5, 10, -25, 0.025);
  assert.equal(p.motion.pin.vx, 20);
  p.motion.move(250, 10, -25, 0.025);
  assert.equal(p.motion.attached, false);
});

const { Behind } = await world('levels/relay/behind');
test('The other boots stop when you turn, stop walking or leave the fog', () => {
  const s = { who: { x: 0, y: 0, z: 0 }, fx: 0, fz: -1 };
  const b = new Behind(() => 0.4);
  function walk(time, move = true, active = true) {
    const out = [];
    for (let i = 0; i < time * 60; i++) {
      if (move) s.who.z -= 0.069;
      const step = b.update(1 / 60, s, active, move && i % 24 === 0);
      if (step) out.push(step);
    }
    return out;
  }
  assert.equal(walk(10).length, 0);
  assert.equal(walk(2.9).length, 1);
  const extra = walk(3, false);
  assert.ok(extra.length >= 1 && extra.length <= 3);
  assert.ok(extra.every((f) => f.back > 0 && f.right < 0));
  assert.equal(walk(28).length, 0);
  s.who.z = 0;
  b.reset();
  assert.equal(walk(12.9).length, 1);
  s.fz = 1;
  assert.equal(walk(5, false).length, 0);
  s.fz = -1;
  b.reset();
  assert.equal(walk(12.9).length, 1);
  assert.equal(walk(2, true, false).length, 0);
  assert.equal(walk(3).length, 0);
});

test('The staff only walk. They stop when watched and fade before a fast approach.', async () => {
  const { Staff } = await world('levels/relay/staff');
  const { Group, ShaderMaterial } = await import('three');
  const root = new Group();
  const s = { who: { x: 0, y: 0, z: 0 }, under: 1, vis: 45, still: 0, fx: 0, fz: -1, seen: () => true };
  const sf = new Staff({
    ground: () => 0, sense: s, c: { root }, mats: {},
    glows: { take: () => 1, drop() {}, pos() {}, color() {} },
    own: () => new ShaderMaterial({ uniforms: { uBaked: { value: 1 }, uAlpha: { value: 0 } } }),
  });
  const update = () => sf.update(1 / 30, s, () => true);
  sf.gather(1);
  update();
  assert.equal(sf.count, 0);
  s.seen = () => false;
  update();
  const xy = () => sf.where(s)[0];
  let first = xy();
  assert.ok(first.d > 30);
  for (let i = 0; i < 37; i++) {
    update();
    const f = xy();
    assert.ok(Math.hypot(f.x - first.x, f.z - first.z) < 0.06);
    first = f;
  }
  s.seen = () => true;
  s.fx = first.x / first.d;
  s.fz = first.z / first.d;
  for (let i = 0; i < 90; i++) update();
  assert.deepEqual([xy().x, xy().z], [first.x, first.z]);
  for (let d = 29; d >= 10; d -= 3) {
    s.who.x = first.x - d * s.fx;
    s.who.z = first.z - d * s.fz;
    update();
    if (d > 12) assert.ok(xy().d >= 12);
  }
  assert.equal(sf.count, 0);
  sf.dispose();
  assert.equal(root.children.length, 0);
});

const { BAY_LINE, PASS_LINE, SADDLES, RUN, floorAt, Winding } = await world('engine/cable');

test('Both approaches clear the underside of the carrier and agree on saddle heights', async () => {
  const { Solid } = await world('engine/solid');
  const { Mesh } = await import('three');
  for (const [id, line] of [['overlook', BAY_LINE], ['switchback', PASS_LINE]]) {
    const { buildTerrain, plantPines } = await world('levels/' + id + '/terrain');
    const ground = new Solid().add(new Mesh(buildTerrain([4.25, -8.95])));
    for (let s = 0; s <= RUN; s += 0.5) {
      for (const x of [-1, 0, 1]) {
        const [px, y, pz] = line.point(x, floorAt(s), s);
        assert.ok(Math.abs(line.across(px, pz) - x) < 1e-8);
        assert.ok(Math.abs(line.along(px, pz) - s) < 1e-8);
        const clearance = y - ground.floor(px, pz);
        assert.ok(clearance > 0.57, id + ' clearance ' + clearance.toFixed(2) + ' m at ' + s);
      }
    }
    for (const tree of plantPines().filter((p) => !line.clear(p.x, p.z))) {
      const s = line.along(tree.x, tree.z);
      if (s > 0 && s < RUN) assert.ok(Math.abs(line.across(tree.x, tree.z)) > 5);
    }
  }
  for (const s of SADDLES.slice(1, -1)) {
    assert.ok(floorAt(s) - floorAt(s - 0.1) > floorAt(s + 0.1) - floorAt(s));
  }
});

test('The walkway joins both berths and crosses the pass in one unbroken run', async () => {
  const { Group, MeshBasicMaterial } = await import('three');
  const { Solid } = await world('engine/solid');
  const { span: crossing } = await world('engine/ropeway');
  const { finish } = await world('engine/approach');
  const { catwalk, walkway } = await world('engine/tram');
  const m = new MeshBasicMaterial();
  const ends = [BAY_LINE, PASS_LINE].map((line, i) => {
    const group = new Group();
    group.position.set(line.x, line.y, line.z);
    group.rotation.y = line.yaw;
    const solid = new Solid();
    finish(catwalk(group, { wood: m, paint: m, lamp: m, stone: m }, solid, (_, s) => walkway(s) - 12));
    return { solid, link: crossing(line, !!i), line };
  });
  const point = (line, s) => line.point(3.13, walkway(s), s);
  const c = { ...keys(), f: 1, run: true };
  for (const dir of [-1, 1]) {
    const p = new Player();
    let at = dir > 0 ? 0 : 1, hops = 0;
    p.place(...point(ends[at].line, at ? RUN - 6 : 6), (at ? 0 : 180) - ends[at].line.yaw * 180 / Math.PI);
    p.onGround = true;
    for (let i = 0; i < 960; i++) {
      const { link, solid, line } = ends[at];
      const { x, y, z } = p;
      p.update(1 / 30, c, solid, null);
      const s = line.along(p.x, p.z);
      assert.ok(Math.abs(line.across(p.x, p.z) - 3.13) < 0.01 && p.onGround);
      assert.ok(Math.abs(p.y - line.y - walkway(s)) < 0.15);
      if (link.crossed(x, y, z, p)) {
        const speed = Math.hypot(p.vx, p.vz);
        at = 1 - at;
        hops++;
        ends[at].link.receive(p, link);
        assert.ok(Math.abs(speed - Math.hypot(p.vx, p.vz)) < 1e-8);
        assert.ok(Math.abs(s - ends[at].line.along(p.x, p.z)) < 1e-8);
      }
      if (dir > 0 ? s > RUN - 6 : s < 6) break;
    }
    assert.equal(hops, 1);
    const s = ends[at].line.along(p.x, p.z);
    assert.ok(dir > 0 ? s > RUN - 6 : s < 6);
  }
  m.dispose();
});

test('Flight through the pass works at speed and does not take anyone flying past the side', async () => {
  const { span: crossing } = await world('engine/ropeway');
  const a = crossing(PASS_LINE, true), b = crossing(BAY_LINE, false);
  const p = new Player();
  for (const offset of [2, 67]) {
    const before = a.line.point(offset, 10, 4);
    p.place(...a.line.point(offset, 9.5, -4), 35);
    p.pitch = -16;
    p.flight.mode = 'wing';
    p.vx = 35; p.vy = -9; p.vz = -25;
    assert.equal(a.crossed(...before, p), offset === 2);
    b.receive(p, a);
    assert.equal(p.flight.mode, 'wing');
    assert.ok(Math.abs(b.line.across(p.x, p.z) - offset) < 1e-6);
    a.receive(p, b);
    assert.ok(Math.abs(p.vx - 35) < 1e-6 && Math.abs(p.vz + 25) < 1e-6 && p.vy === -9);
    assert.ok(Math.abs(p.yaw - 35) < 1e-6 && p.pitch === -16);
  }
});

test('The brake holds mid-span and the car stops level with both sills', () => {
  for (const rate of [15, 60, 144]) {
    const car = new Winding(0);
    const advance = (t) => {
      let arrivals = 0;
      for (let i = 0; i < t * rate; i++) if (car.step(1 / rate)) arrivals++;
      return arrivals;
    };
    car.ring();
    advance(9);
    car.ring();
    advance(6);
    const held = car.s;
    assert.ok(held > 68 && held < 97);
    assert.equal(car.v, 0);
    advance(5);
    assert.equal(car.s, held);
    car.ring();
    assert.equal(advance(38), 1);
    assert.equal(car.s, RUN);
    assert.equal(car.v, 0);
    car.ring();
    assert.equal(advance(38), 1);
    assert.equal(car.s, 0);
  }
});

test('The hook can pass through clear space between needles to a solid behind', async () => {
  const { Mesh, MeshBasicMaterial, PlaneGeometry, Scene } = await import('three');
  const { psxMaterial, createShared } = await world('engine/shaders');
  const { makeTexture } = await world('engine/textures');
  const { Line } = await world('engine/line');
  const player = new Player();
  player.place(-0.5, 0, 0, 0);
  const scene = new Scene(), hook = new Line();
  const sheet = makeTexture(2, 2, (x) => [1, 1, 1, x], false);
  const foliage = new Mesh(new PlaneGeometry(3, 5), psxMaterial(createShared(), { map: sheet, cut: true }));
  const tree = new Mesh(new PlaneGeometry(3, 5), new MeshBasicMaterial());
  foliage.position.z = -5;
  tree.position.z = -11;
  scene.add(foliage, tree);
  assert.equal(hook.aim(player, scene), true);
  assert.equal(hook.point.z, -11);
  player.x = 0.5;
  assert.equal(hook.aim(player, scene), true);
  assert.equal(hook.point.z, -5);
  hook.dispose();
});

test('There is a way on foot from the shoulder to the head platform, both ways', async () => {
  const { Group, Mesh } = await import('three');
  const { createTextures } = await world('engine/textures');
  const { createShared } = await world('engine/shaders');
  const { Solid } = await world('engine/solid');
  const { createLocalTextures } = await world('levels/switchback/textures');
  const { TRACE } = await world('levels/switchback/traverse');
  const { at, buildTerrain } = await world('levels/switchback/terrain');
  const { passWalk } = await world('levels/switchback/passWalk');
  const { Ropeway } = await world('engine/ropeway');
  const ground = new Solid().add(new Mesh(buildTerrain()));
  const root = new Group(), engine = { shared: createShared() }, tex = createTextures();
  const floor = (x, z) => ground.surface(x, z);
  const lift = new Ropeway(engine, root, tex, { solid: ground }, [], PASS_LINE, true, floor);
  passWalk({ engine, tex, root, ground, floor, local: createLocalTextures() });
  const path = [[71.12, -3.2, -1.99], ...TRACE, [137.5, 113.8, 27.1], [134.6, 116.2, 27.6]];
  for (const route of [path, path.slice().reverse()]) {
    for (const run of [false, true]) {
      const pl = new Player();
      const [a, b] = at(route[0][0], route[0][1]);
      pl.place(a, ground.floor(a, b, route[0][2] + 0.36), b, 0);
      for (const [t, n, y] of route.slice(1)) {
        const [x, z] = at(t, n);
        const left = () => Math.hypot(x - pl.x, z - pl.z);
        for (let i = 0; left() > 0.26 && i < 340; i++) {
          pl.yaw = Math.atan2(x - pl.x, pl.z - z) * 180 / Math.PI;
          pl.update(1 / 60, { f: 1, r: 0, jump: false, run, up: 0 }, ground, null);
        }
        assert.ok(left() <= 0.26 && Math.abs(y - pl.y) < 0.32, 'clear route to ' + t + ', ' + n);
      }
    }
  }
  lift.dispose();
});

test('The boat can ride out of the swell, stay still on the hoist and back out again', async () => {
  const { Group, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { Vehicle } = await world('engine/vehicle');
  const { createShared } = await world('engine/shaders');
  const { Shed, SLIP } = await world('levels/overlook/shed');
  const { SEA } = await world('levels/overlook/terrain');
  const solid = new Solid();
  const engine = { shared: createShared(), camera: new Group(), audio: { graph: () => null }, explore: {} };
  let flip;
  const shed = new Shed({
    engine, root: new Group(), solid, tex: { metal: new Texture(), wood: new Texture(), white: new Texture() }, boards: [], rand: () => 0.5, spray: { spawn() {} }, lamp() {},
    thing(id, label, at, size, click) { if (id === 'hoist') flip = click; return {}; },
  });
  let t = 0;
  const boat = new Vehicle(engine, {
    object: new Group(), kind: 'boat', half: [1.25, 2.95], draft: 0.22, maxSpeed: 13,
    swell: (x, z) => SEA + Math.sin(t * 2.7 + x * 0.8 - z) * 0.15,
  });
  boat.cradle = shed.deck;
  const run = (secs, throttle) => {
    for (let i = 0; i < secs * 60; i++) {
      t += 1 / 60;
      shed.update(1 / 60);
      boat.update(1 / 60, 0, throttle, false, solid, SEA);
    }
  };
  const start = () => {
    boat.place(SLIP.x + 0.613, SEA, SLIP.z - 18, 180);
    boat.occupied = true;
    run(6, 0.61);
  };
  start();
  assert.ok(Math.abs(boat.z - SLIP.z) < 1.3);
  boat.occupied = false;
  flip();
  run(6, 0);
  const up = boat.y;
  assert.ok(up > SLIP.y + 0.25);
  assert.ok(Math.abs(boat.roll) < 1e-7);
  run(2, 0);
  assert.equal(boat.y, up);
  flip();
  run(1, 0);
  assert.ok(boat.y < up - 0.4);
  flip();
  run(3, 0);
  assert.equal(boat.y, up);
  flip();
  run(5, 0);
  assert.ok(boat.y < SEA);
  boat.occupied = true;
  run(10, -1);
  assert.ok(boat.z < SLIP.z - 11);
  flip();
  run(6, 0);
  start();
  assert.ok(boat.z < SLIP.z - 6, 'the raised lip catches the bow');
});

test('A catch keeps the swing across the line and the dash ready in either direction', () => {
  for (const back of [true, false]) {
    const p = new Player();
    p.place(0, 21, 0, 0);
    p.motion.catch(p, 0, 0.5, -12);
    Object.assign(p, { vx: 17.3, vy: -23, vz: -43 });
    p.motion.flick(p, back);
    assert.equal(p.vx, 17.3);
    assert.ok(p.vy > 24);
    assert.ok(back ? p.vz > 33 : p.vz <= -43);
    assert.ok(!p.motion.attached && !p.onGround);
    assert.equal(p.motion.ready, 1);
  }
});

test('The approach piers clear the carriageway on both lower turns of the spiral', async () => {
  const { loopPath, loopWorks, Hull, across, ROAD_W } = await world('levels/switchback/road');
  const { Solid } = await world('engine/solid');
  const { Builder } = await world('engine/builder');
  const ground = new Solid();
  const hull = new Hull();
  const concrete = new Builder();
  const loop = loopPath(-0.2, -19.26);
  loopWorks(concrete, new Builder(), hull, loop, () => -31);
  hull.commit(ground, concrete, concrete.build());
  loop.pts.forEach(({ x, y, z }, i) => {
    const [a, b] = across(loop.pts, i);
    for (const side of [-1, 0, 1]) {
      const w = side * (ROAD_W / 2 - 0.93);
      assert.ok(!ground.push({ x: x + a * w, z: z + b * w }, y, 0.8, [0.32, 1.2, 1.9]), 'turn at ' + i);
    }
  });
});

test('Both stations can play the whole arrangement through the loop seam', async () => {
  const { house, night } = await world('engine/tracks');
  const { reference } = await world('engine/sampler');
  for (const score of [house, night]) {
    const bars = [];
    for (let i = 0; i < 65 * 16; i++) {
      const bar = i >> 4;
      bars[bar] ??= [];
      score(i, (name, level, pan = 0, key = 1, length = 40, slide = 0, late = 0) => {
        const note = reference[name];
        const speed = note ? 2 ** ((key - note) / 12) : key;
        assert.ok(speed > 0.2 && speed < 4 && Number.isFinite(slide));
        assert.ok(level > 0 && level <= 1 && Math.abs(pan) <= 1 && length > 0 && late >= 0);
        bars[bar].push([i % 16, name, key, slide]);
      });
    }
    assert.deepEqual(bars[0], bars[64]);
    assert.ok(bars.every(bar => bar.length));
    assert.notDeepEqual(bars.slice(0, 8), bars.slice(8, 16));
  }
});

test('The cab remembers Off, even when the visitor turns on the site sound later', async (t) => {
  const { store } = await world('engine/store');
  let raw = JSON.stringify({ sound: true, notes: { relay: ['test'] } });
  globalThis.window = { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value; } } };
  t.after(() => { delete globalThis.window; });
  assert.equal(store.sound, false);
  assert.equal(store.station, 1);
  store.station = 0;
  store.sound = true;
  assert.equal(store.station, 0);
  assert.equal(store.sound, true);
  store.station = 2;
  assert.equal(store.station, 2);
  assert.deepEqual(store.notes('relay'), ['test']);
});

test('A noise stays beside its source as the listener turns, banks or walks away', async () => {
  const { PerspectiveCamera } = await import('three');
  const { hearing } = await world('engine/hearing');
  const ear = new PerspectiveCamera();
  const source = { x: 10, y: 0, z: 0 };
  const h = () => hearing(ear, source, 10);
  assert.equal(h().gain, 0.5);
  assert.ok(h().pan > 0.8);
  ear.rotateY(Math.PI);
  assert.ok(h().pan < -0.8);
  ear.rotateZ(Math.PI / 2);
  assert.ok(Math.abs(h().pan) < 0.001);
  ear.position.set(10, 0, 0);
  assert.equal(h().gain, 1);
  assert.equal(Math.abs(h().pan), 0);
  ear.position.set(10, 100, 0);
  assert.ok(h().gain < 0.01);
});

test('The camera and mirror see different stretches of the same hill, and the line sees both', async () => {
  const { Sectors, cast } = await world('engine/visibility');
  const { Mesh, BufferGeometry, Float32BufferAttribute, PerspectiveCamera, Matrix4, Raycaster, Vector3 } = await import('three');
  const points = [];
  // One long mesh in the same order as a builder, with a short last run.
  for (let i = 0; i < 401; i++) {
    const d = 5 + i * 0.02;
    points.push(-1, -1, -d, 1, -1, -d, 0, 1, -d);
  }
  for (let i = 0; i < 401; i++) {
    const d = 5 + i * 0.02;
    points.push(0, 1, d, 1, -1, d, -1, -1, d);
  }
  const full = new BufferGeometry();
  full.setAttribute('position', new Float32BufferAttribute(points, 3));
  const m = new Mesh(full);
  m.material.userData.fixedFaces = true;
  const cam = new PerspectiveCamera(60, 1, 0.1, 120);
  const mirror = cam.clone();
  mirror.rotateY(Math.PI);
  mirror.updateMatrixWorld();
  const sectors = new Sectors(full);
  const main = sectors.select(cam, cam.projectionMatrix, m.matrixWorld);
  const reverse = sectors.select(mirror, new Matrix4().multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse), m.matrixWorld);
  assert.notEqual(main, reverse);
  for (const view of [main, reverse]) {
    assert.ok(view.drawRange.count < points.length / 4);
    assert.ok(view.drawRange.count >= 3 * 401);
  }
  assert.equal(main.index.getX(0), 0);
  assert.equal(reverse.index.getX(reverse.drawRange.count - 1), points.length / 3 - 1);
  const version = main.index.version;
  sectors.select(cam, cam.projectionMatrix, m.matrixWorld);
  assert.equal(main.index.version, version);
  for (const z of [1, -1]) {
    const ray = new Raycaster(new Vector3(), new Vector3(0, 0, z), 0, 9);
    const hits = [], expected = [];
    cast(m, ray, hits);
    m.raycast(ray, expected);
    assert.deepEqual(hits.map(h => h.faceIndex), expected.map(h => h.faceIndex));
    assert.ok(hits.length > 0);
    assert.equal(m.geometry.index, null);
    assert.equal(m.geometry.drawRange.count, Infinity);
  }
  let disposed = 0;
  for (const view of [main, reverse]) view.addEventListener('dispose', () => disposed++);
  full.dispose();
  assert.equal(disposed, 2);
});

test('Trees behind the camera still catch the line immediately after a turn', async () => {
  const { Stand } = await world('engine/visibility');
  const { BoxGeometry, InstancedMesh, MeshBasicMaterial, PerspectiveCamera, Matrix4, Raycaster, Vector3 } = await import('three');
  const src = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 2);
  src.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, 12));
  src.setMatrixAt(1, new Matrix4().makeTranslation(0, 0, -8));
  const stand = new Stand(src);
  const camera = new PerspectiveCamera(55, 1, 0.1, 100);
  stand.select(camera.projectionMatrix);
  assert.equal(stand.count, 1);
  const hits = [];
  stand.raycast(new Raycaster(new Vector3(), new Vector3(0, 0, 1)), hits);
  assert.equal(hits[0].distance, 11.5);
  assert.equal(hits[0].object, stand);
  src.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -6));
  src.instanceMatrix.needsUpdate = true;
  stand.select(camera.projectionMatrix);
  assert.equal(stand.count, 2);
});

test('The summit road has two clear lanes right up to the tunnel apron', async () => {
  const { at, buildTerrain, shelfY } = await world('levels/switchback/terrain');
  const { Solid } = await world('engine/solid');
  const { Mesh } = await import('three');
  const land = new Solid();
  land.add(new Mesh(buildTerrain()));
  for (let t = -20; t < 151.9; t += 0.25) {
    const y = shelfY(t);
    for (const n of [-6.3, -5.95, -4.2, -2.57, -2.31]) {
      const [x, z] = at(t, n);
      assert.ok(Math.abs(land.floor(x, z, y + 0.42) - y) < 0.28, 'lane at ' + [t, n]);
    }
  }
});

test('A dash carries over the ice. Sloping ice adds speed and letting go still stops it', () => {
  for (const hz of [15, 30, 60, 144]) {
    const coast = (ice, slope = 0) => {
      const p = new Player();
      p.place(0, 0, 0, 0);
      p.onGround = true;
      const c = { ...keys(), f: 1, run: true };
      p.vz = -18;
      const rink = { floor: (_, z) => slope * z, push: () => false };
      for (let i = 0; i < hz; i++) p.update(1 / hz, c, rink, null, ice);
      assert.equal(p.gliding, ice);
      const speed = -p.vz;
      c.f = 0;
      for (let i = 0; i < hz / 2; i++) p.update(1 / hz, c, rink, null, ice);
      assert.equal(Math.abs(p.vz), 0);
      return speed;
    };
    assert.ok(coast(false) < 10);
    assert.ok(coast(true) > 16);
    assert.ok(coast(true, 0.18) > 20);
  }
});

test('Everything attached to the little truck stays within its mirrors, bumpers and roof', async () => {
  const { Box3, Texture, Vector3 } = await import('three');
  const { buildTruck } = await world('levels/switchback/props');
  const truck = buildTruck({}, { panel: new Texture(), white: new Texture() });
  const limits = new Box3(new Vector3(-0.96, -0.01, -1.8), new Vector3(0.96, 1.91, 1.8));
  for (const piece of truck.group.children) {
    if (piece.material === truck.cones) continue;
    const bounds = new Box3().setFromObject(piece, true);
    assert.ok(limits.containsBox(bounds), JSON.stringify(bounds));
  }
});

test('Snow follows the roof of a moving car and clears at the eave', async () => {
  const { Group, Vector3 } = await import('three');
  const { Roofs } = await world('engine/roofs');
  const under = new Roofs();
  const line = new Group();
  const car = new Group();
  line.add(car);
  line.rotation.y = 1.26;
  line.position.set(42, 0, -43);
  under.add([0, 1.1, 0], [2, 2.3, 3], 0, car);
  const eye = new Vector3(42, 1.7, -43);
  under.update(eye);
  assert.equal(under.count.value, 1);
  const dry = (v) => v.clone().applyMatrix4(under.near[0]).toArray().every((n) => Math.abs(n) < 1);
  assert.ok(dry(eye));
  car.position.z = 5;
  car.rotation.x = 0.08;
  under.update(eye);
  assert.ok(!dry(eye));
  assert.ok(dry(car.localToWorld(new Vector3(0.93, 1.85, 1.4))));
  assert.ok(!dry(car.localToWorld(new Vector3(1.01, 1.85, 1.4))));
  assert.ok(!dry(car.localToWorld(new Vector3(0.85, 2.31, 1.4))));
  car.position.z = 148;
  under.update(eye);
  assert.equal(under.count.value, 0);
});

test('The half turn under the mountain takes both ends of a grapple with it', async () => {
  const { Scene, Mesh, BoxGeometry, MeshBasicMaterial } = await import('three');
  const { Line } = await world('engine/line');
  const { summitTurn, summitAbout } = await world('levels/switchback/tunnel');
  const { at, shelfY } = await world('levels/switchback/terrain');
  const p = new Player(), line = new Line(), scene = new Scene();
  const wall = new Mesh(new BoxGeometry(4, 4, 4), new MeshBasicMaterial());
  const [x0, z0] = at(251, -5.3);
  p.place(x0, shelfY(160), z0, 104);
  const [x, z] = at(283, -5.3);
  wall.position.set(x, p.y + 1.8, z);
  scene.add(wall);
  const quiet = { noise() {}, tone() {} };
  line.before(p, { hook: true }, 0.2, scene, quiet);
  assert.ok(p.motion.attached);
  const distance = () => Math.hypot(p.x - p.motion.pin.x, p.z - p.motion.pin.z);
  const started = distance();
  [p.x, p.z] = summitTurn(p.x, p.y, p.z);
  line.turn(p, summitAbout);
  assert.equal(summitTurn(p.x, p.y, p.z), null);
  for (const hz of [15, 60, 144]) {
    line.before(p, { hook: true }, 1 / hz, scene, quiet);
    assert.ok(p.motion.attached);
    assert.ok(Math.abs(started - distance()) < 0.004);
    assert.ok(Math.hypot(p.motion.pin.vx, p.motion.pin.vz) < 0.0001);
    assert.ok(p.x > p.motion.pin.x);
  }
  line.dispose();
});

test('The valley road has two real underpasses, banked corners and room for both lanes', async () => {
  const { Mesh } = await import('three');
  const { Builder } = await world('engine/builder');
  const { Solid } = await world('engine/solid');
  const { buildTerrain } = await world('levels/switchback/terrain');
  const { VIADUCT, marks, way } = await world('levels/switchback/alignment');
  const { across, banks, descentPath, Hull, levelAt, ribbon } = await world('levels/switchback/road');
  const { viaduct } = await world('levels/switchback/viaduct');
  const { heapSites } = await world('levels/switchback/wayside');
  const solid = new Solid().add(new Mesh(buildTerrain()));
  const floor = (x, z) => solid.floor(x, z);
  const road = descentPath(floor, 672);
  const hull = new Hull(), b = new Builder();
  hull.add(b, () => ribbon(b, road, 7.6, [1, 1, 1]));
  hull.add(b, () => banks(b, road, 7.6, [1, 1, 1], floor, 3.8, undefined, VIADUCT), true, false);
  viaduct(road, hull, b, new Builder(), floor);
  hull.commit(solid, b, b.build());

  assert.ok(way.at(-1).s > 1150);
  assert.ok(heapSites(road).every(h => Math.abs(h.exit) < 18));
  for (const [above, below] of [[5, 12], [6, 10]]) {
    const a = road[marks[above]], b = road[marks[below]];
    assert.equal(a.x, b.x);
    assert.equal(a.z, b.z);
    assert.ok(a.y - b.y > 12);
    assert.ok(Math.abs(floor(a.x, a.z) - a.y) < 0.02);
    assert.ok(Math.abs(solid.floor(b.x, b.z, b.y + 5) - b.y) < 0.02);
  }
  for (let i = 1; i < way.length - 1; i++) {
    const a = road[i - 1], p = road[i], q = road[i + 1];
    const d = Math.hypot(p.x - a.x, p.z - a.z);
    const turn = Math.atan2(q.z - p.z, q.x - p.x) - Math.atan2(p.z - a.z, p.x - a.x);
    assert.ok(13 * Math.acos(Math.cos(turn)) < (way[i + 1].s - way[i - 1].s) / 2, 'radius at ' + i);
    assert.ok(Math.abs(p.y - a.y) < d * 0.156, 'grade at ' + i);
    const [dx, dz] = across(road, i);
    for (const w of [-2.32, 2.32]) {
      const x = p.x + w * dx, z = p.z + w * dz, y = levelAt(p, w);
      assert.ok(Math.abs(solid.floor(x, z, y + 3.4) - y) < 0.04, 'wheel at ' + [i, w]);
      assert.equal(solid.push({ x, z }, y, 0.64, [0.45, 1.65, 2.92]), false);
    }
  }
});

test('The slate and its broken faces leave the mountain road and both shoulders clear', async () => {
  const { Builder } = await world('engine/builder');
  const { ledge } = await world('engine/strata');
  const { heightAt } = await world('levels/switchback/terrain');
  const { BRIDGE } = await world('levels/switchback/town');
  const { descentPath, nearest } = await world('levels/switchback/road');
  const { outcrops } = await world('levels/switchback/outcrops');
  const road = descentPath(heightAt, BRIDGE[0]);
  const rock = new Builder(), snow = new Builder();
  const slabs = outcrops(rock, snow, heightAt);
  assert.ok(slabs.length);
  for (const slab of slabs) ledge(rock, snow, slab, slab.seed);
  for (const layer of [rock, snow]) {
    const xyz = layer.build().attributes.position.array;
    let clear = Infinity;
    for (let i = 0; i < xyz.length; i += 3) {
      clear = Math.min(clear, nearest(road, xyz[i], xyz[i + 2]).d);
    }
    assert.ok(clear > 3.8 + 1.65, 'Edge of cutting ' + clear + ' m from centre');
  }
});

test('The ropeway service road has a steady grade, a clear track and a level turning yard', async () => {
  const { Mesh } = await import('three');
  const { PASS_LINE } = await world('engine/cable');
  const { Solid } = await world('engine/solid');
  const { Builder } = await world('engine/builder');
  const { buildTerrain, plantPines } = await world('levels/switchback/terrain');
  const { BRIDGE } = await world('levels/switchback/town');
  const { across, descentPath, Hull, nearest } = await world('levels/switchback/road');
  const { serviceRoad } = await world('levels/switchback/serviceRoad');
  const land = new Solid().add(new Mesh(buildTerrain()));
  const floor = (x, z) => land.floor(x, z);
  const road = descentPath(floor, BRIDGE[0]);
  const snow = new Builder();
  const path = serviceRoad(road, floor, new Hull(), snow, new Builder());
  const surface = new Solid().add(new Mesh(snow.build()));
  assert.ok(nearest(road, path[0].x, path[0].z).d < 0.3);
  for (const tree of plantPines()) assert.ok(nearest(path, tree.x, tree.z).d > 4);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1], b = path[i];
    assert.ok(Math.abs(a.y - b.y) < 0.1251 * Math.hypot(a.x - b.x, a.z - b.z));
    const [dx, dz] = across(path, i);
    for (const w of [-0.73, 0.73]) {
      const x = b.x + w * dx, z = b.z + w * dz;
      const fill = surface.floor(x, z) - floor(x, z);
      if (i === path.length - 1) assert.ok(Math.abs(fill) < 0.08, 'end of tracks at ' + w);
      else assert.ok(fill > 0, 'ground through rut at ' + [i, w]);
    }
  }
  for (const u of [8.6, 13, 16]) {
    const [x, y, z] = PASS_LINE.point(u, -1.07, 0);
    assert.ok(Math.abs(y - floor(x, z)) < 0.01, 'across yard at ' + u);
  }
});

test('The mountain bus keeps a continuous turning circle from the lay-by to the platform and back', async () => {
  const { loopPath, descentPath, benchPath, nearest } = await world('levels/switchback/road');
  const { heightAt } = await world('levels/switchback/terrain');
  const { BRIDGE } = await world('levels/switchback/town');
  const { service } = await world('levels/switchback/service');
  const road = descentPath(heightAt, BRIDGE[0]);
  const loopWay = loopPath(-0.08, -19.26).pts;
  const benchWay = benchPath(heightAt, -19.26, (x, z) => nearest(road, x, z).y);
  const { up, down, back } = service({ road, loopWay, benchWay }, { floor: () => -Infinity });
  for (const [run, next] of [[down, up], [up, back], [back, down]]) {
    const a = run.at(run.length), b = next.at(0);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z, a.y - b.y) < 0.001);
    assert.ok(Math.cos(a.yaw - b.yaw) > 0.9999);
    let prev = run.at(0);
    for (let i = 0.25; i <= run.length; i += 0.25) {
      const p = run.at(i);
      const turn = 4 * Math.acos(Math.min(1, Math.cos(p.yaw - prev.yaw)));
      assert.ok(turn < 0.265, i + ' m, one radian in ' + 1 / turn + ' m');
      assert.ok(turn * run.speed(i) < 0.87, i + ' m, corner taken too fast');
      if (run.reverse) assert.ok(run.speed(i) < 2.2);
      prev = p;
    }
  }
});

test('A fresh jump near the end of the line can clear a roof, moving or stationary', async () => {
  const { Group } = await import('three');
  const { Deck, DeckShape, Ground } = await world('engine/deck');
  for (const hz of [15, 30, 60, 144]) {
    for (const speed of [0, 3.5]) {
      const bus = new Group();
      const roof = new Deck(bus, new DeckShape().box(-2, 2, -6, 0, 0, 2.81).build());
      const g = new Ground();
      g.decks.push(roof);
      g.solid = floor;
      const p = new Player();
      p.place(0, 0, 5.12, 0);
      p.eye = 1.86;
      p.onGround = true;
      p.motion.catch(p, 0, 2.67, 0);
      let land = false;
      for (let i = 0; i < hz; i++) {
        const t = i / hz;
        bus.position.z = -t * speed;
        roof.refresh();
        if (p.motion.attached) p.motion.move(0, 2.67, bus.position.z, 1 / hz);
        const c = { ...keys(), f: t > 0.085 && t < 0.66 ? 1 : 0, hook: true, jump: i === Math.round(0.15 * hz) };
        p.update(1 / hz, c, g, null);
        if (p.onGround && p.y > 2.6) {
          assert.ok(Math.abs(p.y - 2.81) < 0.001 && p.z < bus.position.z);
          land = true;
          break;
        }
      }
      assert.ok(land, hz + ' Hz at ' + speed + ' m/s');
    }
  }
});

const { Watch, characteristic } = await world('levels/overlook/signal');

test('the seaward light keeps its own time and repeats a visitor’s rhythm', () => {
  for (const rate of [15, 30, 60, 144]) {
    const watch = new Watch();
    const calls = [0, 0.403, 1.271, 1.64].map(t => Math.round(rate * t));
    const flashes = [];
    for (let f = 0; f < 4.82 * rate; f++) {
      if (calls.includes(f)) assert.equal(watch.signal(), false);
      if (watch.tick(1 / rate)) flashes.push(f);
    }
    assert.equal(flashes.length, calls.length);
    for (let i = 0; i < calls.length; i++) assert.ok(Math.abs(flashes[i] - flashes[0] - calls[i]) <= 1);
    assert.ok(watch.signal());
    for (let f = 0; f < 11 * rate; f++) assert.equal(watch.tick(1 / rate), false);
    assert.equal(watch.lamp, characteristic((Math.ceil(4.82 * rate) + 11 * rate) / rate));
    assert.equal(watch.signal(), false);
  }
});

test('a held button cannot accumulate a queue of flashes', () => {
  const watch = new Watch();
  for (let i = 0; i < 100; i++) watch.signal();
  let replies = 0;
  for (let i = 0; i < 600; i++) if (watch.tick(1 / 60)) replies++;
  assert.equal(replies, 1);
  assert.equal(watch.signal(), false);
});

test('The little truck can crawl over a kerb and still roll off a high bank at speed', async () => {
  const { Group } = await import('three');
  const { Vehicle } = await world('engine/vehicle');
  const { createShared } = await world('engine/shaders');
  const engine = { shared: createShared(), camera: new Group(), audio: { graph: () => null }, explore: {}, controls: {} };
  for (const hz of [15, 30, 60, 120, 144]) {
    for (const bank of [false, true]) {
      const v = new Vehicle(engine, {
        object: new Group(), kind: 'car', make: 'kei', half: [0.74, 1.72], axles: [1.12, 1.08],
        track: 0.63, wheel: 0.27, chase: [6.2, 2.7],
      });
      const floor = (x, z) => z > 0 ? 0 : bank ? (x > 0 ? Math.min(-z * 0.74, 1.3) : 0) : 0.19;
      const ground = { floor, surface: floor, push: () => false };
      const speed = bank ? 16 : 2;
      v.occupied = true;
      v.place(0, 0, 2.15, 0);
      v.vz = -speed;
      for (let i = 0; i < 2 * hz && !v.over; i++) {
        v.update(1 / hz, 0, Math.max(-1, Math.min(1, (speed - v.speed) * 0.9 + 0.1)), false, ground, null, () => 'snow');
        if (!bank) assert.ok(v.y < 0.34 && Math.abs(v.pitch) < 0.33, 'kerb at ' + hz + ' Hz');
      }
      assert.equal(v.over, bank);
      if (!bank) assert.ok(v.z < -1, 'rear wheels clear');
    }
  }
});

test('The pickup climbs the logging incline from a standstill and comes down with the road in view', async () => {
  const { Group, Mesh, Texture } = await import('three');
  const { Solid } = await world('engine/solid');
  const { Vehicle } = await world('engine/vehicle');
  const { Shade } = await world('engine/shade');
  const { createShared } = await world('engine/shaders');
  const { buildTerrain, SEA } = await world('levels/overlook/terrain');
  const { TRESTLE, Trestle, deckY } = await world('levels/overlook/trestle');
  const solid = new Solid();
  const engine = { shared: createShared(), camera: new Group(), audio: { graph: () => null }, explore: {}, controls: {} };
  const fire = { x: 4.25, z: -8.95 };
  solid.add(new Mesh(buildTerrain([fire.x, fire.z])));
  const tex = Object.fromEntries(['stone', 'wood', 'metal', 'white', 'ground'].map(k => [k, new Texture()]));
  const shade = new Shade(-60, -155, 122, 173);
  const bridge = new Trestle({ engine, root: new Group(), solid, tex, fire }, shade, [], []);
  const v = new Vehicle(engine, {
    object: new Group(), kind: 'car', make: 'pickup', half: [0.88, 2.2], axles: [1.3, 1.28],
    track: 0.74, wheel: 0.33, chase: [7, 2.9],
  });
  const [x, z] = TRESTLE.top, [fx, fz] = TRESTLE.foot;
  const len = Math.hypot(fx - x, fz - z);
  const dx = (fx - x) / len, dz = (fz - z) / len;
  for (const direction of [-1, 1]) {
    const start = direction === 1 ? -8 : len + 6;
    const xx = x + dx * start, zz = z + dz * start;
    v.place(xx, solid.floor(xx, zz, 8), zz, Math.atan2(direction * dx, -direction * dz) * 180 / Math.PI);
    v.occupied = true;
    let s = start, end = false;
    for (let i = 0; i < 30 * 40; i++) {
      v.update(1 / 30, 0, Math.max(-1, Math.min(1, (8.5 - v.speed) * 1.2 + 0.15)), false, solid, SEA,
        (x, z, y) => bridge.spans(x, z, y) ? 'wood' : 'dirt');
      s = (v.x - x) * dx + (v.z - z) * dz;
      assert.ok(!v.over && !v.bumped && v.knocked < 0.5, 'step or obstruction at ' + s);
      if (s > 38 && s < len - 26) {
        assert.ok(Math.abs(v.y - deckY(s)) < 0.22);
        assert.ok(-direction * v.camPitch > 9);
      }
      if (direction === 1 ? s > len + 5 : s < -7) { end = true; break; }
    }
    assert.ok(end, 'stuck at ' + s);
  }
  shade.dispose();
});

test('The buggy clears the gate, the three turns and the crown of the hill road', async () => {
  const { ROAD, GATEWAY } = await world('levels/relay/land');
  const { BAY } = await world('levels/relay/yard');
  assert.ok(BAY[0] - GATEWAY[0] > 1.95 && GATEWAY[1] - BAY[0] > 1.95);
  assert.equal(BAY[0], ROAD[0].x);
  const edge = (p, w) => [p.x + w * p.dz, p.y + 0.02, p.z - w * p.dx];
  for (let i = 1; i < ROAD.length; i++) {
    const a = ROAD[i - 1], b = ROAD[i], metres = b.s - a.s;
    const turn = Math.abs(Math.atan2(b.dx * a.dz - a.dx * b.dz, b.dx * a.dx + b.dz * a.dz));
    assert.ok(8 * turn <= metres, 'Tight bend at ' + a.s);
    assert.ok(a.y >= b.y && a.y - b.y < 0.125 * metres, 'Grade at ' + a.s);
    // Check both triangles against the same coarse mesh a foot lands on.
    const left = edge(a, -ROAD_HALF), right = edge(a, ROAD_HALF);
    const next = edge(b, ROAD_HALF), other = edge(b, -ROAD_HALF);
    for (const tip of [other, right]) for (let j = 0; j <= 12; j++) {
      const l = between(left, tip, j / 12), r = between(next, tip, j / 12);
      for (let n = 0; n <= 14; n++) {
        const [x, y, z] = between(l, r, n / 14);
        assert.ok(ground(x, z) + 0.025 < y, 'Peat through the road at ' + [x, y, z]);
      }
    }
  }
});

test('The cattle fence stops before the next road and the signs leave the passing places clear', async () => {
  const { Mesh } = await import('three');
  const { Solid } = await world('engine/solid');
  const { Shade } = await world('engine/shade');
  const { scarps } = await world('levels/relay/bank');
  const { Builder } = await world('engine/builder');
  const { makeBuilders } = await world('levels/relay/station');
  const { hillRoad, vergeAt } = await world('levels/relay/hillRoad');
  const { GRID, ROAD, PASSING, turnout, groundKind } = await world('levels/relay/land');
  const b = makeBuilders(), tar = new Builder(), bank = new Builder();
  hillRoad(b, tar, bank, ground);
  const shade = new Shade(-267, -149, 512, 448);
  const rock = scarps(ground, shade);
  shade.dispose();
  const solid = new Solid();
  for (const g of [tar, bank, rock, b.gravel, b.conc, b.wood, b.rock, b.paint]) {
    if (g.triangles) solid.add(new Mesh(g.build()));
  }
  assert.equal(groundKind(GRID.x, GRID.z, GRID.y), 'metal');
  for (const o of ROAD.slice(1, -1)) {
    // Half a metre to each side of the roll bar. Also test the
    // lower limb of the hairpin where the fence leaves the grid.
    for (const u of [-1.03, 0, 1.03]) for (const s of [-0.83, 0, 0.83]) {
      const [x, y, z] = vergeAt(o, u, 0, s);
      assert.ok(Math.abs(solid.floor(x, z, y + 2) - y) < 0.224, 'Something on the road at ' + o.s);
      assert.ok(!solid.push({ x, z }, y, 0.813, [0.27, 0.8, 1.42]), 'Blocked lane at ' + [x, y, z]);
    }
  }
  for (const centre of PASSING) {
    const o = ROAD.find(p => p.s >= centre);
    assert.ok(turnout(o.s) > 2.7);
    const [x, y, z] = vergeAt(o, -3.49);
    assert.ok(!solid.push({ x, z }, y, 1.1));
    assert.ok(Math.abs(solid.floor(x, z, y + 1) - y) < 0.16);
    assert.equal(groundKind(x, z, y), 'gravel');
  }
});

test('The buggy shows the spring travel at each hub, the speed of its driven wheels and the stop lamps', async () => {
  const { Group, Texture, ShaderMaterial } = await import('three');
  const { Vehicle } = await world('engine/vehicle');
  const { createShared } = await world('engine/shaders');
  const { makeBuilders } = await world('levels/relay/station');
  const { Runabout } = await world('levels/relay/runabout');
  const engine = { shared: createShared(), camera: new Group(), audio: { inCar: true, enabled: true, station: 1 }, explore: {}, controls: {} };
  const body = new Group(), frame = makeBuilders();
  const gear = new Runabout(engine, body, frame, new ShaderMaterial(), new Texture());
  const v = new Vehicle(engine, { object: body, kind: 'car', make: 'buggy', half: [0.72, 1.2], wheels: gear.wheels });
  v.occupied = true;
  v.speed = 7;
  v.spin = 30 / 3.6 - 7;
  v.steerAngle = -0.4;
  for (let i = 0; i < 4; i++) v.wheels[i].travel = -0.16 + 0.1 * i;
  v.sync();
  gear.update(v, 0.1);
  assert.ok(Math.abs(gear.needle.rotation.z) < 1e-5, '30 km/h is straight up');
  assert.deepEqual(gear.channels.map(m => m.visible), [true, false]);
  for (const [i, hub] of gear.wheels.entries()) {
    assert.ok(Math.abs(hub.position.y - 0.3 - v.wheels[i].travel) < 1e-5);
    assert.ok(Math.abs(hub.rotation.y - (i < 2 ? 0.4 : 0)) < 1e-5);
    const arm = gear.arms[i];
    const rise = Math.sin(arm.rotation.z) * arm.scale.x * (i % 2 ? 0.361 : -0.361);
    assert.ok(Math.abs(v.wheels[i].travel - rise) < 1e-5);
  }
  const dim = gear.rear.material.uniforms.uTint.value.x;
  v.pedal = 0.4;
  gear.update(v, 0.1);
  assert.ok(gear.rear.material.uniforms.uTint.value.x > 2 * dim);
  v.occupied = false;
  gear.update(v, 0.1);
  assert.ok(!gear.lamps.visible && !gear.rear.visible && !gear.channels.some(m => m.visible));
  gear.dispose();
});

test('Long interaction names fit around the two thumbs and the first hints', async () => {
  const { Hud } = await world('engine/hud');
  let notes = 0;
  const engine = {
    touch: true, player: new Player(), explore: { hint: 3 }, talk: {}, controls: {},
    audio: { ui: () => notes++ }, hovered: { label: 'Look through the telescope' },
  };
  const hud = new Hud(engine);
  hud.canNote = hud.canFull = true;
  hud.safe = { x0: 0.012, x1: 0.988, y0: 0.012, y1: 0.988 };
  const boxes = [];
  hud.panel = (x, y, w, h) => boxes.push({ x, y, w, h });
  const overlap = (a, b) => Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x)
    && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);
  for (const [width, height] of [[320, 568], [375, 580], [390, 844], [568, 320], [844, 390]]) {
    for (const lines of [320, 480, 720]) {
      const scale = height / lines;
      hud.resize(Math.ceil(width / scale), lines, scale);
      hud.n = 0;
      hud.drawWalking(0.08);
      boxes.length = 0;
      hud.drawWalking(0.04);
      const [hints, offer] = boxes;
      assert.ok(offer.x >= 0 && offer.x + offer.w <= hud.w && offer.y >= 0 && offer.y + offer.h <= hud.h);
      assert.ok(!overlap(hints, offer), 'help on ' + [width, height, lines]);
      for (const [id, spot] of Object.entries(hud.spots)) {
        assert.ok(!overlap(offer, spot), id + ' on ' + [width, height, lines]);
        assert.ok(!overlap(hints, spot), 'hint on ' + id + ' at ' + [width, height, lines]);
        assert.equal(hud.touchSpot(spot.x + spot.w / 2, spot.y + spot.h / 2), id);
        for (const [other, b] of Object.entries(hud.spots)) {
          if (other !== id) assert.ok(!overlap(spot, b), [id, other, width, height, lines]);
        }
      }
    }
  }
  assert.equal(notes, 1);
  hud.dispose();
});

test('Both ends of a goods lift agree on where you are standing and looking', async () => {
  const { Group, Texture } = await import('three');
  const { ServiceLift, outerBay } = await world('engine/serviceLift');
  const { createShared } = await world('engine/shaders');
  const { innerBays } = await world('levels/overlook/keep');
  const { TOWER, TOWER_BASE } = await world('levels/relay/land');
  const { polar } = await world('levels/switchback/terrain');
  const bays = [
    outerBay('moor', TOWER, 0.82, TOWER_BASE, -0.691),
    outerBay('icefield', polar(22, 5990), 2.3, -150, 104.042),
  ];
  const p = new Player(), trips = [];
  const engine = { shared: createShared(), player: p, explore: {}, audio: {}, onTravel: (...args) => trips.push(args) };
  const car = b => new ServiceLift(engine, new Group(), new Texture(), b);
  const stand = (b, w, u) => {
    const [x, y, z] = b.at, s = Math.sin(b.angle), c = Math.cos(b.angle);
    p.place(x + c * w + s * u, y + 0.024, z - s * w + c * u, 23 - b.angle * 180 / Math.PI);
    p.pitch = -14;
  };
  for (const b of innerBays({ floor: -29.81 })) {
    const outside = bays.find(o => b.via === o.via);
    for (const [a, dest] of [[b, outside], [outside, b]]) for (const fps of [15, 60, 144]) {
      const src = car(a);
      const advance = (lift, seconds) => {
        for (let i = 0; i < seconds * fps; i++) lift.tick(1 / fps, []);
      };
      stand(a, -0.38, 1.62);
      advance(src, 1.2);
      assert.equal(src.open, 1);
      stand(a, -0.38, -1.79);
      advance(src, 1);
      assert.equal(src.phase, 'closing');
      // Backing out before the shutter comes down cancels the trip.
      stand(a, -0.38, -0.68);
      advance(src, 2);
      assert.equal(src.open, 1);
      assert.equal(trips.length, 0);
      stand(a, -0.38, -1.79);
      advance(src, 3);
      assert.deepEqual(trips.splice(0), [[a.to, a.via]]);
      const dst = car(dest);
      const { pos, pitch, yaw } = dst.landing(src.passage());
      stand(dest, 0.38, -1.25);
      assert.ok(Math.hypot(pos[0] - p.x, pos[2] - p.z) < 1e-6);
      assert.equal(pitch, p.pitch);
      assert.ok(Math.abs(Math.cos((yaw - p.yaw) * Math.PI / 180) + 1) < 1e-6);
      dst.receive();
      advance(dst, 0.35);
      assert.equal(dst.open, 0);
      advance(dst, 6);
      assert.equal(dst.open, 1);
      assert.equal(trips.length, 0);
      stand(dest, 0.38, 2);
      advance(dst, 1);
      stand(dest, 0.38, -1.05);
      advance(dst, 3);
      assert.deepEqual(trips.splice(0), [[dest.to, dest.via]]);
    }
  }
});

test('A swimmer only breaks the surface once, and can grapple or dash out through the crest', () => {
  const deep = { floor: () => -48, push: () => false };
  for (const hz of [15, 60, 144]) for (const reel of [true, false]) {
    const p = new Player(), c = keys();
    p.place(0, 8, 0, 0);
    let entries = 0, hits = 0, level;
    for (let i = 0; i < hz * 14; i++) {
      const t = i / hz;
      level = 0.3 * (Math.sin(t * 0.8) + Math.cos(t * 1.67));
      const swimming = p.swimming;
      p.update(1 / hz, c, deep, level);
      if (p.swimming && !swimming) entries++;
      if (p.splashed) hits++;
      if (t >= 1.5) assert.ok(p.swimming && Math.abs(p.y + 1.3 - level) < 0.16);
    }
    assert.equal(entries, 1);
    assert.equal(hits, 1);
    p.pitch = 68;
    if (reel) p.motion.catch(p, 0, 22, -7);
    else c.dash = true;
    for (let i = 0; i < hz * 0.2; i++) p.update(1 / hz, c, deep, level);
    assert.ok(!p.swimming && p.y > level && p.vy > 0, 'cleared the water at ' + hz + ' Hz');
  }
});

test('The water takes the fall. Walking out on a step makes no second impact', () => {
  for (const hz of [15, 30, 60, 144]) {
    const p = new Player(), c = keys();
    p.place(0, 13, 0, 0);
    let hits = 0;
    const shore = { floor: (x, z) => z < -3 ? -1.17 : -10, push: () => false };
    for (let i = 0; i < hz * 4; i++) {
      if (i >= hz * 2) c.f = 1;
      p.update(1 / hz, c, shore, 0);
      if (p.splashed) hits++;
      assert.equal(p.landed, 0, 'no hard landing on the step at ' + hz + ' Hz');
    }
    assert.equal(hits, 1);
    assert.ok(p.onGround && !p.swimming && p.z < -3);
  }
});

test('The speed dial has the same markings on its own as it has beside a second gauge', async () => {
  const { lettering } = await world('engine/dials');
  const one = lettering([6], 10), pair = lettering([6, 7], 10);
  const W = one.image.width * 4;
  for (let i = 0; i < one.image.height; i++) {
    assert.deepEqual(one.image.data.subarray(i * W, i * W + W), pair.image.data.subarray(i * W * 2, i * W * 2 + W));
  }
});

test('A rider can brake the island trolley, finish the trip and send it back down', async () => {
  const { Camera, Group, Texture } = await import('three');
  const { createShared } = await world('engine/shaders');
  const { Solid } = await world('engine/solid');
  const { Haul } = await world('levels/overlook/haul');
  const { islet } = await world('levels/overlook/islets');
  const { INCLINE, RAIL, shore, underfoot } = await world('levels/overlook/incline');
  const { TOWER } = await world('levels/overlook/keep');
  const { top, foot, floor, w } = INCLINE;
  const player = new Player(), shared = createShared(), root = new Group();
  const e = { player, shared, camera: new Camera(), audio: {} };
  const walk = { solid: new Solid(), decks: [] };
  const tex = new Proxy({}, { get: () => new Texture() });
  const controls = [];
  islet({ at: TOWER, keep: true, root, shared, solid: walk.solid, tex, slate: new Texture(), detail: { add: detail => detail.build() } });
  const board = new Haul(e, tex, controls);
  const [upper, lower, switchOnCar] = controls;
  const at = z => shore(TOWER, w, RAIL(z) + floor, z);
  const low = at(foot), high = at(top);
  root.add(board.root);
  const position = () => Math.hypot(player.x - high.x, player.y - high.y, player.z - high.z);
  for (const hz of [15, 60, 144]) {
    board.reset();
    player.place(...low.toArray(), 22.5);
    board.update(0, walk);
    assert.equal(walk.decks.length, 1);
    const deck = walk.decks[0];
    deck.refresh();
    const wait = seconds => {
      for (let i = 0; i < hz * seconds; i++) {
        deck.hold(player);
        board.update(1 / hz, walk);
        deck.refresh();
        assert.ok(deck.carry(player));
        assert.ok(Math.abs(deck.floor(player.x, player.z) - player.y) < 1e-6);
      }
    };
    assert.equal(lower.hidden(), true);
    assert.equal(upper.hidden(), false);
    switchOnCar.onClick();
    wait(5);
    assert.equal(switchOnCar.label(), 'Brake');
    switchOnCar.onClick();
    const remaining = position();
    assert.ok(remaining > 30 && remaining < 60);
    wait(2);
    assert.ok(Math.abs(position() - remaining) < 1e-6);
    switchOnCar.onClick();
    wait(12);
    assert.ok(position() < 1e-6);
    assert.equal(lower.hidden(), false);
    assert.equal(upper.hidden(), true);
    lower.onClick();
    wait(15);
    assert.ok(Math.hypot(player.x - low.x, player.y - low.y, player.z - low.z) < 1e-6);
    assert.equal(lower.hidden(), true);
  }
  for (const z of [top, foot]) {
    const p = shore(TOWER, w - 1.27, RAIL(z) + floor, z);
    assert.ok(Math.abs(walk.solid.floor(p.x, p.z) - p.y) < 1e-4);
    assert.equal(underfoot(TOWER, p.x, p.z, p.y), 'wood');
  }
  // Nobody needs the car. Walk the flights beside it both ways.
  for (const sign of [-1, 1]) for (const hz of [15, 60, 144]) {
    const from = sign < 0 ? 121 : 25;
    const p = shore(TOWER, 0, 0, from);
    const c = { ...keys(), f: 1 };
    player.place(p.x, walk.solid.floor(p.x, p.z) + 0.01, p.z, sign < 0 ? 22.5 : -157.5);
    for (let i = 0; i < hz * 22; i++) player.update(1 / hz, c, walk.solid);
    assert.ok(Math.hypot(player.x - p.x, player.z - p.z) > 95, 'stairs at ' + hz + ' Hz going ' + sign);
  }
});

test('The lift leaves a clear walk to a plane on the right gear and a straight departure for home', async () => {
  const { Group, Mesh, Texture } = await import('three');
  const { createShared } = await world('engine/shaders');
  const { Builder } = await world('engine/builder');
  const { Solid } = await world('engine/solid');
  const { Plane } = await world('engine/plane');
  const { FarTower } = await world('engine/kit');
  const { Outfield } = await world('engine/outfield');
  const { outerBay } = await world('engine/serviceLift');
  const { buildTerrain, polar } = await world('levels/switchback/terrain');
  const { ridge, TOWER, TOWER_BASE } = await world('levels/relay/land');
  for (const skis of [true, false]) {
    const solid = new Solid(), parent = new Group();
    const scale = skis ? 2.3 : 0.82;
    const tower = skis ? polar(22, 5990) : TOWER;
    const base = skis ? -150 : TOWER_BASE;
    const bay = outerBay(skis ? 'icefield' : 'moor', tower, scale, base, skis ? 104.042 : -0.691);
    const e = { shared: createShared(), camera: new Group(), audio: { graph: () => null },
      explore: {}, hud: {}, talk: {}, controls: keys() };
    const tex = new Proxy({}, { get: () => new Texture() });
    const b = new Builder();
    if (!skis) ridge(b, CRAG);
    solid.add(new Mesh(skis ? buildTerrain() : b.build()));
    new FarTower(e, parent, { add: () => 0 }, {
      x: tower[0], z: tower[1], base, scale, metal: tex.metal, white: tex.white, solid,
    });
    const v = new Plane(e, { gear: skis ? 'skis' : 'wheels', at: [20, 0, 70], heading: 0, parent });
    const { field } = new Outfield({ e, bay, parent, tower, tex, solid, plane: () => v,
      topping: tex.snow, windsock: () => new Builder().box(1, 0.2, 0.3), wind: 0.8 });
    assert.equal(v.x, 20);
    bay.arrive();
    const p = new Player(), k = { ...keys(), f: 1 };
    const [x, y, z] = bay.at;
    p.place(x + Math.sin(bay.angle), y + 0.051, z + Math.cos(bay.angle), 0);
    const walk = ([x, , z]) => {
      for (let j = 0; j < 600; j++) {
        if (Math.hypot(x - p.x, z - p.z) < 0.3) return;
        p.yaw = Math.atan2(x - p.x, p.z - z) * 180 / Math.PI;
        p.update(1 / 30, k, solid, null);
      }
      assert.fail('blocked approaching ' + [x, z]);
    };
    walk([x + Math.sin(bay.angle) * 8.26, y, z + Math.cos(bay.angle) * 8.26]);
    walk(field.at(skis ? 79 : -53, skis ? 55 : 36));
    walk(field.at(field.side * 24, skis ? 41 : 37));
    walk(field.at(field.side * 2, 33));
    assert.ok(Math.hypot(p.x - v.x, p.z - v.z) < 2.4);
    for (const hz of [15, 60, 144]) {
      v.reset();
      bay.arrive();
      v.occupied = true;
      for (let i = 0; i < hz * 12 && field.local(v.x, v.z)[1] < 167; i++) {
        v.update(1 / hz, 0, 1, false, solid, null);
        assert.ok(!v.bumped && !v.stuck);
      }
      const [drift, along] = field.local(v.x, v.z);
      assert.ok(v.airborne && Math.abs(drift) < 0.56 && along >= 167 && v.y > field.grade(along) + 7,
        JSON.stringify({ skis, hz, along, drift, clearance: v.y - field.grade(along) }));
      v.occupied = false;
    }
    v.reset();
    assert.equal(v.x, 20);
    v.dispose();
  }
});

test('There is footing all the way from the last winding stone onto the upper shrine', async () => {
  const { Mesh } = await import('three');
  const { Builder } = await world('engine/builder');
  const { Ground, Hull } = await world('levels/switchback/road');
  const { at, buildTerrain, tOf, nOf } = await world('levels/switchback/terrain');
  const { buildShrine } = await world('levels/switchback/shrine');
  const floor = new Ground().add(new Mesh(buildTerrain()));
  const hull = new Hull(), ghost = new Builder(), fence = new Builder();
  const wood = new Builder(), stone = new Builder(), snow = new Builder(), bits = new Builder();
  const shrine = buildShrine({ wood, stone, snow, bits, hull, fence, ghost, ground: (x, z) => floor.surface(x, z) });
  for (const b of [wood, stone, snow, bits]) hull.commit(floor, b, b.build());
  floor.add(new Mesh(ghost.build()), { wall: false });
  const start = shrine.way.at(-4), end = shrine.way.at(-3);
  const n = nOf(end.x, end.z);
  for (let t = tOf(start.x, start.z); t > tOf(end.x, end.z); t -= 0.003) {
    for (const offset of [-0.2, 0, 0.2]) {
      const [x, z] = at(t, n + offset);
      assert.ok(Math.abs(floor.floor(x, z, end.y + 0.16) - end.y) < 0.09, 'gap at ' + t + ', ' + (n + offset));
    }
  }
});

test('A long note or a sound change leaves the touch buttons and the way ahead clear', async () => {
  const { Hud } = await world('engine/hud');
  const engine = {
    touch: true, exploring: true, player: new Player(), explore: { hint: 4 }, talk: {},
    audio: { ui() {} }, hovered: { label: 'Let a day go by' }, controls: {},
  };
  const hud = new Hud(engine);
  hud.canNote = hud.canFull = true;
  hud.safe = { x0: 0.012, x1: 0.988, y0: 0.012, y1: 0.988 };
  const boxes = [];
  hud.panel = (x, y, w, h) => boxes.push({ x, y, w, h });
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390]]) {
    for (const lines of [320, 480, 720]) {
      hud.resize(Math.ceil(width * lines / height), lines, height / lines);
      hud.n = 0;
      hud.drawWalking(0.1);
      hud.clearToasts();
      hud.toast('Sound on', 1.8);
      hud.toast('Three places. Somebody has painted out the names. Each of them is seven miles.');
      boxes.length = 0;
      hud.drawWalking(0.02);
      const first = boxes.length;
      hud.drawToasts(0.02);
      assert.ok(boxes.length > first);
      for (let i = first; i < boxes.length; i++) {
        const a = boxes[i];
        assert.ok(a.x >= 0 && a.x + a.w <= hud.w && a.y + a.h < hud.h);
        for (const b of boxes.slice(0, i)) {
          assert.ok(a.x >= b.x + b.w || a.y >= b.y + b.h || a.x + a.w <= b.x || a.y + a.h <= b.y,
            'overlap at ' + [width, height, lines] + ' ' + JSON.stringify([a, b]));
        }
      }
      hud.clearToasts();
    }
  }
  hud.dispose();
});

test('Every wheelset beats once per rail joint, in the same place at every frame rate', async () => {
  const { railJoints } = await world('levels/switchback/railSound');
  const { runTrain, RUN_IN, STOP_T } = await world('levels/switchback/town');
  const record = hz => {
    const train = { t: RUN_IN, dwell: 0 };
    const beats = [];
    for (let i = 0; train.t < STOP_T && i < hz * 90; i++) {
      const from = train.t;
      runTrain(train, 1 / hz, true);
      railJoints(from, train.t, (joint, axle) => {
        assert.ok(from + axle < joint && train.t + axle >= joint);
        beats.push([joint, axle]);
      });
    }
    assert.equal(train.t, STOP_T);
    assert.equal(beats.filter(([joint]) => joint === STOP_T - 109).length, 16);
    assert.equal(new Set(beats.map(pair => pair.join(","))).size, beats.length);
    return beats.sort(([a, u], [b, v]) => a - b || u - v);
  };
  const normal = record(60);
  for (const hz of [15, 24, 144]) assert.deepEqual(record(hz), normal);
  for (const from of [STOP_T, RUN_IN, STOP_T + 0.01]) railJoints(from, STOP_T, () => assert.fail('No impact on a reset'));
});

test('The summit railway joins both snow sheds in both directions with no lost distance', async () => {
  const { lineAt, crossing, inFrame, EAST, WEST, FIRST, LAST, CIRCUIT, END } = await world('levels/switchback/railway');
  const { runTrain, STOP_T } = await world('levels/switchback/town');
  // Stand between the rails. Walk through either shed, turn round,
  // come home. A walker outside a wall or on its roof stays outside.
  for (const [t, x, dir] of [[EAST, FIRST, 1], [WEST, LAST, -1]]) {
    const start = t - STOP_T + dir * 4.4;
    const delta = crossing(start, -0.2, 0, false);
    assert.ok(delta !== null);
    assert.ok(Math.abs(start + delta - (x + dir * 4.4)) < 1e-7);
    assert.equal(crossing(start + delta, -0.2, 0, true), null);
    assert.equal(crossing(x - dir * 4.4, -0.2, 0, true), -delta);
    for (const [y, z] of [[0, 4.1], [7.3, 0], [-6, 0]]) assert.equal(crossing(start, y, z, false), null);
  }
  for (const hz of [15, 24, 60, 144]) for (const car of [-74.3, -55, -21.6, -2]) {
    const tr = { t: STOP_T + 0.02, dwell: 24 };
    let sea = false;
    let last = lineAt(tr.t, sea) + car;
    let meters = last - car;
    let joins = 0;
    for (let i = 0; i < hz * 180 && tr.t !== STOP_T; i++) {
      runTrain(tr, 1 / hz, true);
      if (tr.t >= END) tr.t -= CIRCUIT;
      assert.ok(inFrame(tr.t, sea));
      const x = lineAt(tr.t, sea) + car;
      assert.ok(x > last && (x - last) <= 29 / hz + 1e-7);
      meters += x - last;
      const shift = crossing(x, 4.04, 0, sea);
      if (shift !== null) {
        joins++;
        sea = !sea;
        assert.ok(inFrame(tr.t, sea));
        assert.ok(Math.abs(lineAt(tr.t, sea) + car - x - shift) < 1e-6);
      }
      last = x + (shift ?? 0);
    }
    assert.equal(tr.t, STOP_T);
    assert.equal(joins, 2);
    assert.ok(Math.abs(meters - CIRCUIT) < 1e-5);
  }
});

test('Raising the arm late leaves the driver room to brake on the next pass', async () => {
  const { RequestStop, PIER_STOP, PIER_NOSE, PIER } = await world('levels/switchback/railway');
  const { runTrain, STOP_T } = await world('levels/switchback/town');
  const { CARS, DOORS } = await world('levels/switchback/train');
  assert.ok(PIER_NOSE + CARS[0].x0 > PIER + 6);
  for (const [a, b] of DOORS) {
    assert.ok(PIER_NOSE + a > PIER + 7.17 && PIER_NOSE + b < PIER + 69.42);
  }
  for (const hz of [15, 30, 144]) {
    const call = new RequestStop();
    call.signal();
    const tr = { t: PIER_STOP - 310, dwell: 0 };
    while (tr.t < PIER_STOP + 36) {
      assert.equal(call.station(tr.t), STOP_T);
      runTrain(tr, 1 / hz, true, call.station(tr.t));
    }
    assert.ok(call.raised && !call.accepted);
    // The train comes round again. No need to pull twice.
    tr.t = PIER_STOP - 530;
    let speed = 29;
    for (let i = 0; i < hz * 54; i++) {
      const start = tr.t;
      runTrain(tr, 1 / hz, true, call.station(tr.t));
      const moving = (tr.t - start) * hz;
      assert.ok(moving <= speed + 1e-6 && moving >= 0);
      speed = moving;
    }
    assert.equal(tr.t, PIER_STOP);
    assert.ok(call.accepted && !call.raised);
    tr.t += 0.02;
    for (let i = 0; i < hz * 59; i++) runTrain(tr, 1 / hz, true, call.station(tr.t));
    assert.ok(!call.accepted && !call.raised);
  }
  const call = new RequestStop();
  const tr = { t: 10 };
  call.wait(tr);
  assert.equal(tr.t, 10);
  call.signal();
  call.wait(tr);
  assert.equal(call.station(tr.t), PIER_STOP);
  assert.ok(tr.t < PIER_STOP);
  call.clear();
  assert.equal(call.station(tr.t), STOP_T);
});

test('Baking a yard of lamps agrees with lighting every face one lamp at a time', async () => {
  const { Builder } = await world('engine/builder');
  const lamps = Array.from({ length: 60 }, (_, i) => ({
    pos: [(i % 6) * 8 - 21, i % 4, Math.floor(i / 6) * 12 - 48],
    color: [0.8, 0.3 + i * 0.01, 0.25], range: 4 + i % 14,
  }));
  function make() {
    const b = new Builder();
    for (let x = -24; x <= 24; x += 6) {
      for (let z = -60; z <= 60; z += 6) b.reset().translate(x, -1, z).box(2, 1, 2, [1, 1, 1]);
    }
    return b;
  }
  const one = make();
  for (const l of lamps) one.bake([l], 21);
  const a = one.build(), b = make().bake(lamps, 21).build();
  assert.ok(a.attributes.light.array.some(n => n > 0));
  assert.deepEqual(b.attributes.light.array, a.attributes.light.array);
  a.dispose();
  b.dispose();
});

test('Both walks around the carp pond are passable. The moon seat looks through the wall.', async () => {
  const { Group, Texture } = await import('three');
  const { createShared } = await world('engine/shaders');
  const { Garden } = await world('levels/switchback/garden');
  const { at, GARDEN_Y: y } = await world('levels/switchback/terrain');
  const { Ground } = await world('levels/switchback/road');
  const ground = new Ground();
  ground.triangle(-80, y, -260, 200, y, -260, 200, y, 14);
  ground.triangle(-80, y, -260, 200, y, 14, -80, y, 14);
  const p = new Player(), seats = [], particles = [];
  const engine = {
    player: p, camera: new Group(), exploring: true, explore: {}, mirrors: new Set(), shared: createShared(),
    audio: { tone() {}, noise() {} }, sit: (...args) => seats.push(args),
  };
  const tex = new Proxy({}, { get: () => new Texture() });
  const garden = new Garden({
    engine, ground, root: new Group(), tex, local: tex, roofs: { add() {} }, glows: { add() {} },
    puffs: { spawn: o => particles.push(o) },
  }, y - 10);
  const pos = (t, n, h = 0) => {
    const [x, z] = at(t, n);
    p.place(x, y + h, z, 0);
  };
  const walk = (path, run = false) => {
    for (const [t, n] of path) {
      const [x, z] = at(t, n);
      for (let i = 0; i < 180 && Math.hypot(x - p.x, z - p.z) > 0.19; ++i) {
        p.yaw = Math.atan2(x - p.x, p.z - z) * 180 / Math.PI;
        p.update(1 / 60, { f: 1, r: 0, jump: false, run, up: 0 }, ground, null);
      }
      assert.ok(Math.hypot(x - p.x, z - p.z) < 0.24, 'path blocked near ' + [t, n]);
    }
  };
  for (const run of [false, true]) {
    const west = [[-1, 72], [-7.7, 76.06], [-10.92, 77.56], [-10.92, 81.68]];
    const round = [[-10.92, 85.43], [-9.46, 90], [-4.1, 97.3], [1.87, 96.84], [6.82, 98.52]];
    pos(1.7, 64);
    walk(west, run);
    assert.ok(p.y > y + 1.07);
    assert.equal(garden.surface(p.x, p.z, p.y), 'wood');
    walk(round, run);
    walk([...west, ...round].reverse(), run);
    walk([[1.48, 75], [2.26, 80.13], [4.44, 81.9], [7.1, 85.7], [7.23, 89.9]], run);
  }
  pos(-3.17, 78.72, 0.44);
  engine.camera.position.set(p.x, p.y + 1.6, p.z);
  const feed = garden.interactables.find(o => o.id === 'koi');
  feed.onClick();
  assert.ok(feed.hidden() && particles.length);
  for (let i = 0; i < 300; i++) garden.update(1 / 60, i / 60);
  assert.ok(!feed.hidden());
  const gathered = garden.fish.fish.filter(f => Math.hypot(f.x + 2.33, f.z - 1.26) < 1.31);
  assert.ok(gathered.length >= 5);
  garden.interactables.find(o => o.id === 'moon').onClick();
  const [[x, h, z], yaw] = seats[0];
  p.place(x, h, z, yaw);
  for (let i = 0; i < 180; i++) p.update(1 / 60, { f: 1, r: 0, jump: false, run: false, up: 0 }, ground, null);
  assert.ok(Math.hypot(x - p.x, z - p.z) > 6);
  garden.pond.dispose();
});

test('A walk, a dive and the motion of the car can prepare the other side. Turning away cannot.', async () => {
  const { span: crossing } = await world('engine/ropeway');
  const p = new Player();
  for (const [site, upper, sign] of [[PASS_LINE, true, -1], [BAY_LINE, false, 1]]) {
    const link = crossing(site, upper);
    const { dx, dz } = link.line;
    const distance = (v) => link.approach(p, dx * sign * v, dz * sign * v);
    p.place(...link.line.point(0.5, 0, -72 * sign), 0);
    assert.ok(Number.isFinite(distance(6)));
    assert.ok(Number.isFinite(distance(10.5)));
    assert.equal(distance(-22), Infinity);
    assert.equal(distance(0), Infinity);
    p.place(...link.line.point(5.2, 31, -157 * sign), 0);
    assert.ok(Number.isFinite(distance(45)));
    assert.equal(distance(6), Infinity);
    assert.equal(link.approach(p, dz * 40, -dx * 40), Infinity);
  }
});

test('The next world stays out of the picture until arrival, including on an early crossing', async () => {
  const { Approach, assemble, build } = await world('engine/approach');
  const { Group, Scene } = await import('three');
  for (const prepare of [false, true]) {
    const scene = new Scene(), mirrors = new Set(), calls = [];
    const engine = {
      get scene() { return this.preparing?.scene ?? scene; },
      get mirrors() { return this.preparing?.mirrors ?? mirrors; },
    };
    class Shore {
      constructor(e, parts) {
        calls.push('shore');
        e.scene.add(this.root = new Group());
        e.mirrors.add(this);
        parts.applyLight = () => calls.push('light');
        assemble(parts, this.prepare());
      }
      *prepare() {
        calls.push('water');
        yield;
        this.hut = yield* build(parts => {
          assemble(parts, (function* () { calls.push('walls'); yield; calls.push('roof'); })());
          return new Group();
        });
        this.root.add(this.hut);
      }
    }
    const mod = { default: Shore };
    const pending = new Approach({ load: async () => mod });
    await Promise.resolve();
    if (prepare) for (let i = 0; i < 10; i++) pending.tick(engine);
    assert.equal(scene.children.length, 0);
    assert.equal(mirrors.size, 0);
    assert.equal(engine.preparing, undefined);
    assert.ok(!calls.includes('light'));
    if (prepare) assert.equal(pending.scene.children.length, 1);
    const shore = pending.enter(engine, mod);
    assert.equal(scene.children[0], shore.root);
    assert.equal(shore.hut.parent, shore.root);
    assert.equal(mirrors.has(shore), true);
    assert.deepEqual(calls, ['shore', 'water', 'walls', 'roof', 'light']);
    assert.equal(engine.preparing, undefined);
  }
});

test('Either face of a lit doorway carries the pilot out over the next hill, even in one long frame', async () => {
  const { Group } = await import('three');
  const { Skyline } = await world('engine/skyline');
  const arch = { x: 70, y: -43, z: -600, width: 21, height: 44, yaw: -0.11614 };
  const old = new Skyline(new Group(), arch, 'switchback', [-26, 52, 84, 7]);
  const next = new Skyline(new Group(), arch, 'relay', [-20, 48, 18, 22]);
  const l = old.line, a = next.exit;
  for (const dir of [-1, 1]) for (const mode of ['wing', 'chute']) {
    const p = new Player();
    const before = l.point(0.52 * dir, -3, -dir * 1.91);
    p.place(...l.point(0.52 * dir, -3.2, dir * 2.67), (dir > 0 ? 180 : 0) - arch.yaw * 180 / Math.PI);
    p.vx = 46 * l.dx * dir; p.vz = 46 * l.dz * dir; p.vy = -9;
    p.motion.recovery = 0.18;
    p.pitch = -12;
    p.flight.mode = mode;
    p.flight.bank = -0.5;
    assert.equal(old.crossed(...before, p), true);
    next.receive(p, old);
    assert.ok(length(delta([p.x, p.y, p.z], a.point(0.52, -3.2, 2.67))) < 1e-6);
    assert.ok(length(delta([p.vx, p.vy, p.vz], [a.dx * 46, -9, a.dz * 46])) < 1e-6);
    assert.ok(Math.abs((p.yaw - 22) % 360) < 1e-6);
    assert.equal(p.pitch, -12);
    assert.equal(p.motion.recovery, 0.18);
    assert.equal(p.flight.mode, mode);
    assert.equal(p.flight.bank, -0.5);
  }
  const p = new Player();
  p.place(...l.point(0, -21.92, 0.29), 0);
  assert.equal(old.crossed(...l.point(0, -21.92, -0.61), p), false);
  p.place(...l.point(14, -2, 0.3), 0);
  p.flight.mode = 'wing';
  assert.equal(old.crossed(...l.point(14, -2, -2), p), false);
});

test('Snow, waves and cloud continue across the long way round without a hole in the footing', async () => {
  const { Mesh } = await import('three');
  const { Solid } = await world('engine/solid');
  const { buildTerrain } = await world('levels/switchback/terrain');
  const { buildSea, heightAt, SEA } = await world('levels/overlook/terrain');
  const { cloudGeometry } = await world('levels/relay/land');
  const snow = new Solid().add(new Mesh(buildTerrain()));
  const sea = new Solid().add(new Mesh(buildSea()));
  const mist = cloudGeometry();
  const cloud = new Solid().add(new Mesh(mist));
  for (const sign of [-1, 1]) for (let k = -10000; k <= 10000; k += 125) {
    for (const [x, z] of [[k, sign * 10000], [sign * 10000, k]]) {
      assert.ok(Math.abs(snow.floor(x, z) - 48) < 0.0001);
      assert.ok(Math.abs(sea.floor(x, z) - SEA) < 0.0001);
      assert.equal(cloud.floor(x, z), 0);
    }
  }
  for (let i = 0; i < 80; i++) {
    assert.ok(heightAt(5280 * Math.cos(i), 5280 * Math.sin(i)) < SEA);
  }
  // All rings must face up, even at their widest spacing.
  const a = mist.attributes.position, t = mist.index;
  for (let i = 0; i < t.count; i += 3) {
    const [u, v, w] = [t.getX(i), t.getX(i + 1), t.getX(i + 2)];
    const ny = (a.getZ(v) - a.getZ(u)) * (a.getX(w) - a.getX(u))
      - (a.getX(v) - a.getX(u)) * (a.getZ(w) - a.getZ(u));
    assert.ok(ny > 0);
  }
});

test('A long flight keeps the last fraction of a metre and the moor keeps going below the weather', async () => {
  const { Horizon } = await world('engine/horizon');
  const rim = new Horizon();
  assert.ok(!rim.step(0.02, -10000, 13, 9999.9));
  assert.ok(rim.step(0.02, -10000.25, 13, 10001.6));
  assert.deepEqual([rim.dx, rim.dy, rim.dz], [20000, 0, -20000]);
  assert.ok(!rim.step(0.02, 10521, -117, -10555, -52));
  assert.equal(rim.haze, 0);
  assert.ok(rim.step(0.02, 31100, 29, -9987, -52));
  assert.equal(rim.dx, -40000);
  assert.ok(rim.step(0.02, 3, -266, 10));
  assert.equal(rim.cloud, 1);
  assert.equal(-266 + rim.dy, 834);
  for (let i = 0; i < 90; i++) assert.ok(!rim.step(0.02, 3, 834 - 2 * i, 10));
  assert.equal(rim.cloud, 0);
});
