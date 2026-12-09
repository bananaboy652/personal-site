const { chromium } = require('/tmp/hoplite/shots/node_modules/playwright-core');
const fs = require('fs');
const path = require('path');

const FLAGS = [
  '--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist', '--no-sandbox', '--disable-gpu-sandbox',
  '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required',
];

const OUT = '/tmp/hoplite/shots/expansive';
fs.mkdirSync(OUT, { recursive: true });

const JOBS = [
  {
    world: 'overlook', page: '/',
    cams: [
      ['ov_D', [1.5, 2.7, 3.2, 4.0, 11.2, 68]],
    ],
  },
  {
    world: 'relay', page: '/media',
    cams: [
      ['re_D', [0, 2.5, 1.0, -13.5, 11.5, 74]],
    ],
  },
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/local/bin/google-chrome', args: FLAGS });
  try {
    for (const job of JOBS) {
      const ctx = await browser.newContext({ viewport: { width: 2670, height: 1878 }, deviceScaleFactor: 1, reducedMotion: 'no-preference' });
      const page = await ctx.newPage();
      page.on('pageerror', (e) => console.log('pageerror', String(e.message).slice(0, 200)));
      const firstCam = job.cams[0][1].join(',');
      const url = `http://localhost:3123${job.page}?debug&world=${job.world}&intro=none&lines=720&cam=${firstCam}`;
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction(() => !!window.__world, null, { timeout: 180000, polling: 20 });
      await page.evaluate(() => {
        const e = window.__world.engine;
        Object.getPrototypeOf(e).account = function () {};
      });
      await page.waitForFunction(() => window.__world.live, null, { timeout: 180000, polling: 100 });
      await page.evaluate(() => {
        const rt = window.__world;
        rt.frame = () => {};
        rt.engine.setPanels([]);
        rt.engine.setLift(0);
        rt.engine.clearPointer();
      });
      await page.getByRole('button', { name: 'C · Soft cat', exact: true }).click({ timeout: 30000 });
      await page.evaluate(() => window.__world.engine.clearPointer());
      await page.waitForTimeout(12000);

      for (const [name, cam] of job.cams) {
        await page.evaluate(([x, y, z, yaw, pitch, fov]) => {
          const e = window.__world.engine;
          e.free.on = true;
          Object.assign(e.free, { x, y, z, yaw, pitch, fov });
          e.clearPointer();
        }, cam);
        await page.waitForTimeout(1500);
        const info = await page.evaluate(() => {
          const e = window.__world.engine;
          e.hud.scene.visible = false;
          const data = e.snapshot();
          e.hud.scene.visible = true;
          return { data, where: e.where() };
        });
        fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(info.data.split(',')[1], 'base64'));
        console.log(`${name}: cam=${cam.join(',')} frame=${info.where.frame.join('x')} will=${info.where.will}`);
      }
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
