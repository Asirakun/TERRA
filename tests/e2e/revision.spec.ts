import { test, expect } from '@playwright/test';

test('full viewport Blender map, live water preview, animation and real audio graph', async ({ page }) => {
  await page.addInitScript(() => {
    const counters = { contexts: 0, starts: 0 };
    Object.assign(window, { terraAudioQA: counters });
    const Native = window.AudioContext;
    window.AudioContext = class extends Native {
      constructor(options?: AudioContextOptions) { super(options); counters.contexts++; }
      createBufferSource() { const node = super.createBufferSource(), original = node.start.bind(node); node.start = (...args) => { counters.starts++; original(...args); }; return node; }
      createOscillator() { const node = super.createOscillator(), original = node.start.bind(node); node.start = (...args) => { counters.starts++; original(...args); }; return node; }
    };
  });
  const errors: string[] = [], failed: string[] = [];
  page.on('pageerror', error => errors.push(error.message)); page.on('response', response => { if (response.status() >= 400) failed.push(response.url()); });
  await page.goto('/');
  const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene-ready', 'true', { timeout: 45000 });
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  const viewport = page.viewportSize()!, bounds = (await canvas.boundingBox())!;
  expect(bounds.width).toBeGreaterThan(viewport.width * .9); expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height + 1);
  await expect(page.getByRole('button', { name: 'Aktifkan suara interaksi', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Aktifkan suara interaksi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Matikan suara interaksi', exact: true })).toHaveAttribute('aria-pressed', 'true');
  const wave = await canvas.screenshot();
  await expect.poll(async () => (await canvas.screenshot()).equals(wave)).toBe(false);
  await page.getByRole('button', { name: 'Jeda animasi', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-animation', 'off');
  const baseline = await page.locator('.metric-value').first().innerText();
  await page.getByRole('textbox', { name: 'Muka air skenario (m)', exact: true }).fill('1,50');
  await expect(canvas).toHaveAttribute('data-water-level-mm', '1500');
  await expect(page.locator('.metric-value').first()).toHaveText(baseline);
  await expect(page.locator('.flood-marker-legend')).toContainText('analisis belum diperbarui');
  expect(await page.evaluate(() => (window as unknown as { terraAudioQA: { starts: number } }).terraAudioQA.starts)).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Matikan suara interaksi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Aktifkan suara interaksi', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Perbarui analisis', exact: false }).click();
  await expect(page.locator('.metric-value').first()).not.toHaveText(baseline);
  await page.getByRole('button', { name: 'Putar animasi', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-animation', 'on');
  await page.screenshot({ path: 'test-results/revision-desktop.png' });
  expect(errors).toEqual([]); expect(failed).toEqual([]);
});

test('protection priorities highlight sectors; preparedness checklist persists', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('tab', { name: 'Prioritas', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fokus perlindungan', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sorot Pesisir Tengah', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sorot Pesisir Tengah', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Prioritas & Siaga', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lindungi tempat. Siapkan warganya.', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Sorot / })).toHaveCount(6);
  await page.getByRole('button', { name: 'Sorot Pesisir Tengah', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Sorot Pesisir Tengah', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('checkbox', { name: 'Siapkan tas siaga', exact: true }).check();
  await expect(page.locator('.checklist-progress')).toHaveText('1/6');
  await page.reload(); await expect(page.getByRole('checkbox', { name: 'Siapkan tas siaga', exact: true })).toBeChecked();
  await page.screenshot({ path: 'test-results/preparedness-desktop.png', fullPage: true });
});

test('mobile opens with complete map and collapsed configuration, reduced motion is respected', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('canvas')).toHaveAttribute('data-scene-ready', 'true', { timeout: 45000 });
  await expect(page.locator('canvas')).toHaveAttribute('data-animation', 'off');
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('button', { name: 'Buka konfigurasi skenario', exact: true })).toBeVisible();
  await page.screenshot({ path: 'test-results/revision-mobile.png' });
  await page.getByRole('button', { name: 'Buka konfigurasi skenario', exact: true }).click();
  await page.getByRole('textbox', { name: 'Muka air skenario (m)', exact: true }).fill('1,20');
  await expect(page.locator('canvas')).toHaveAttribute('data-water-level-mm', '1200');
  await page.getByRole('button', { name: 'Tutup konfigurasi skenario', exact: true }).click();
  await page.getByRole('button', { name: 'Buka navigasi', exact: true }).click();
  await page.getByRole('link', { name: 'Prioritas & Siaga', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lindungi tempat. Siapkan warganya.', exact: true })).toBeVisible();
});
