import { test, expect } from '@playwright/test';

test('batched rendering retains quality, layers, picking, and a floodable retention basin', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/'); const canvas = page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-models-loaded', '18', { timeout: 45000 });
  await expect(canvas).toHaveAttribute('data-target-fps', '60');
  await expect.poll(async () => Number(await canvas.getAttribute('data-draw-calls'))).toBeGreaterThan(0);
  await expect.poll(async () => Number(await canvas.getAttribute('data-draw-calls'))).toBeLessThan(120);
  // CI uses SwiftShader: assert actual measurements, never a hardware FPS claim.
  expect(Number(await canvas.getAttribute('data-fps'))).toBeGreaterThan(0);
  await page.getByRole('combobox', { name: 'Kualitas tampilan peta', exact: true }).selectOption('light');
  await expect(canvas).toHaveAttribute('data-quality', 'light');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Kualitas tampilan peta', exact: true })).toHaveValue('light');
  await expect(canvas).toHaveAttribute('data-models-loaded', '18', { timeout: 45000 });
  await page.getByRole('button', { name: 'Jeda animasi', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-fps', 'paused');
  await expect(page.getByLabel('Performa peta', { exact: true })).toHaveText('Animasi dijeda');
  await expect(canvas).toHaveAttribute('data-retention-status', 'dry');
  await page.getByRole('button', { name: 'Atur layer peta', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Bangunan', exact: true }).uncheck();
  await page.getByRole('checkbox', { name: 'Fasilitas publik', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Tutup pengaturan layer', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-alert-count', '0');
  await page.mouse.click(851, 544);
  await expect(page.getByRole('region', { name: 'Detail bangunan terpilih', exact: true })).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Muka air skenario (m)', exact: true }).fill('5,00');
  await expect(canvas).toHaveAttribute('data-rendered-water-level-mm', '5000');
  await expect(canvas).toHaveAttribute('data-retention-status', 'submerged');
  await page.getByRole('button', { name: '2D', exact: true }).click();
  await expect(canvas).toHaveAttribute('data-camera-transition', 'idle');
  await expect(canvas).toHaveAttribute('data-retention-status', 'submerged');
  await page.screenshot({ path: 'test-results/retention-submerged.png' });
  await page.getByRole('textbox', { name: 'Muka air skenario (m)', exact: true }).fill('0,75');
  await expect(canvas).toHaveAttribute('data-retention-status', 'dry');
  expect(errors).toEqual([]);
});
