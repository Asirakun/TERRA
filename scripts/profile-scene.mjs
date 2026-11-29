import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

// Run against a production preview. Hardware rendering is deliberate: the CI
// software renderer verifies correctness and cannot establish a GPU FPS target.
const software = process.argv.includes('--software');
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : undefined),
  headless: true,
  args: software ? ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] : [],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.env.TERRA_TEST_URL ?? 'http://127.0.0.1:3010/');
  const canvas = page.locator('canvas');
  await page.waitForSelector('canvas[data-models-loaded="18"]', { timeout: 45000 });
  const renderer = await canvas.evaluate(element => {
    const gl = element.getContext('webgl2'), extension = gl.getExtension('WEBGL_debug_renderer_info');
    return extension ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  });
  const results = [];
  for (const quality of ['auto', 'detail', 'light']) {
    await page.getByRole('combobox', { name: 'Kualitas tampilan peta', exact: true }).selectOption(quality);
    await page.waitForFunction(value => document.querySelector('canvas')?.dataset.quality === value, quality);
    // Discard the first quality-change sample, including shader compilation.
    let previous = await canvas.getAttribute('data-frame-sample');
    await page.waitForFunction(value => document.querySelector('canvas')?.dataset.frameSample !== value, previous);
    const samples = [];
    for (let sample = 0; sample < 5; sample++) {
      previous = await canvas.getAttribute('data-frame-sample');
      await page.waitForFunction(value => document.querySelector('canvas')?.dataset.frameSample !== value, previous);
      samples.push(await canvas.evaluate(element => ({
        fps: Number(element.dataset.fps), drawCalls: Number(element.dataset.drawCalls),
        triangles: Number(element.dataset.triangles), pixelRatio: Number(element.dataset.pixelRatio),
      })));
    }
    const rates = samples.map(item => item.fps).sort((a, b) => a - b);
    results.push({ quality, minFps: rates[0], medianFps: rates[2], maxFps: rates[4], samples });
  }
  await mkdir('release/performance', { recursive: true });
  const output = { measuredAt: new Date().toISOString(), browser: browser.version(), renderer, software,
    viewport: { width: 1440, height: 1000 }, targetFps: 60, results, errors };
  await writeFile(`release/performance/${software ? 'software' : 'hardware'}.json`, JSON.stringify(output, null, 2));
  await page.screenshot({ path: `release/performance/${software ? 'software' : 'hardware'}.png` });
  console.log(JSON.stringify(output, null, 2));
  if (errors.length) process.exitCode = 1;
} finally { await browser.close(); }
