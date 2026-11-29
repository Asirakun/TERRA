import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 1536, height: 1100 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto('http://127.0.0.1:3000', { waitUntil: 'networkidle', timeout: 60000 });
await page.getByRole('heading', { name: 'Ruang eksplorasi iklim', exact: true }).waitFor({ timeout: 45000 });
await page.locator('canvas').waitFor({ timeout: 30000 }).catch(() => {});
await page.screenshot({ path: 'test-results/overview-desktop.png', fullPage: true });
console.log(JSON.stringify({ title: await page.title(), canvas: await page.locator('canvas').count(), errors, horizontalOverflow: await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), bodyText: (await page.locator('main').innerText()).slice(0, 2200) }, null, 2));
await browser.close();
