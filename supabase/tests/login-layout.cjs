// Responsive presentation checks; external services are intercepted, never called.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { startStaticServer } = require('./static-server.cjs');

(async () => {
  const { server, baseURL } = await startStaticServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  let checks = 0;
  const screenshots = process.env.SCREENSHOT_DIR;
  if (screenshots) fs.mkdirSync(screenshots, { recursive: true });
  try {
    for (const [name, width, height] of [
      ['desktop', 1920, 1080], ['laptop', 1366, 768], ['ultrawide', 2560, 1080],
      ['tablet-landscape', 1024, 768], ['tablet-portrait', 768, 1024],
      ['mobile', 390, 844], ['small-mobile', 320, 568], ['mobile-landscape', 844, 390]
    ]) {
      const page = await browser.newPage({ viewport: { width, height } });
      const failures = [];
      let requests = 0;
      page.on('pageerror', error => failures.push(error.message));
      page.on('response', response => { if (response.status() >= 400) failures.push(response.url()); });
      await page.route('https://stzxapveaocuzbidpfng.supabase.co/**', route => {
        requests++;
        return route.abort();
      });
      await page.goto(baseURL);
      await page.locator('.auth-backdrop img').evaluate(image => image.decode());
      const layout = await page.evaluate(() => {
        const image = document.querySelector('.auth-backdrop img'), card = document.querySelector('#portal-entry');
        const backdrop = image.getBoundingClientRect(), rect = card.getBoundingClientRect();
        const style = getComputedStyle(image);
        return { width: innerWidth, height: innerHeight, scrollWidth: document.documentElement.scrollWidth,
          card: { x: rect.x, y: rect.y, width: rect.width, right: rect.right },
          background: { x: backdrop.x, y: backdrop.y, width: backdrop.width, height: backdrop.height },
          fit: style.objectFit, position: style.objectPosition, source: image.currentSrc };
      });
      assert.equal(layout.scrollWidth, width, name + ': horizontal overflow'); checks++;
      assert.equal(layout.fit, 'cover'); checks++;
      assert.equal(layout.background.x, 0); assert.equal(layout.background.y, 0); checks++;
      assert.equal(layout.background.width, width); assert.ok(layout.background.height >= height); checks++;
      assert.ok(layout.card.x >= 16 && layout.card.right <= width - 16); checks++;
      assert.ok(layout.source.endsWith('.avif')); checks++;
      if (width > 700 && !(width <= 950 && height <= 500)) { assert.ok(layout.card.x + layout.card.width / 2 > width * .6); checks++; }
      else { assert.ok(Math.abs(layout.card.x + layout.card.width / 2 - width / 2) < 1); checks++; }
      assert.equal(await page.locator('input').count(), await page.locator('#workspace input').count()); checks++;
      assert.equal(await page.locator('#workspace').isVisible(), false); checks++;
      assert.equal(requests, 0); checks++;
      if (screenshots) await page.screenshot({ path: screenshots + '/' + name + '.png', fullPage: true });
      assert.deepEqual(failures, []); checks++;
      await page.close();
    }
    // Image-format fallback: browsers without AVIF still receive the original art as WebP.
    const page = await browser.newPage();
    await page.goto(baseURL);
    await page.locator('.auth-backdrop source').evaluate(source => source.remove());
    await page.locator('.auth-backdrop img').evaluate(image => image.decode());
    assert.match(await page.locator('.auth-backdrop img').evaluate(image => image.currentSrc), /\.webp$/); checks++;
    await page.close();
    console.log(`${checks} responsive Portal-entry checks passed across 8 viewports and WebP fallback.`);
  } finally { await browser.close(); await new Promise(resolve => server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
