import { test, expect } from '@playwright/test';
import manifest from '../../public/data/manifest.json';

test('real sources show forecast fallback, datum separation and dated BPBD records',async({page})=>{
  await page.route('https://maritim.bmkg.go.id/**',route=>route.abort('internetdisconnected'));
  await page.goto('/sources/');
  await expect(page.getByRole('heading',{name:'Pesisir Eretan, Indramayu',exact:true})).toBeVisible();
  await expect(page.locator('.dataset-detail')).toContainText('1.527 bangunan');
  await expect(page.locator('.dataset-detail')).toContainText('EPSG:32749');
  await expect(page.locator('.dataset-detail')).toContainText('0 tersedia');
  await expect(page.locator('.checksum-box code')).toHaveText(manifest.checksum);
  await expect(page.getByRole('region',{name:'Prakiraan resmi BMKG Eretan',exact:true})).toContainText('BMKG');
  await expect(page.getByRole('region',{name:'Prakiraan resmi BMKG Eretan',exact:true})).toContainText(/snapshot/i);
  await expect(page.getByText('Halaman Balai Desa Eretan Kulon',{exact:true})).toBeVisible();
  await expect(page.getByRole('region',{name:'Titik kumpul tercatat BPBD',exact:true})).toContainText('2022');
  await page.screenshot({path:'test-results/eretan-sources.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.goto('/methodology/');
  await expect(page.getByRole('heading',{name:'Mengapa pasut BMKG tidak langsung menaikkan air di peta?',exact:true})).toBeVisible();
  await expect(page.getByText('Data geografis nyata dipakai untuk menguji skenario muka air, bukan untuk menyatakan kondisi banjir saat ini.',{exact:true})).toBeVisible();
});
