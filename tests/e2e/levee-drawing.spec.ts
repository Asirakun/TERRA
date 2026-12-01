import { test, expect } from '@playwright/test';
import { clickTopPoint,PICK_ASSET } from './scene-helpers';

test('2D uses the same Blender scene; two map clicks build an animated levee without moving the camera',async({page})=>{
  // This complete drawing/cancellation/analysis round trip also captures three
  // WebGL views; allow the same software-renderer budget as the A/B workflow.
  test.setTimeout(240000);
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/');const canvas=page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await canvas.evaluate(element=>element.setAttribute('data-scene-identity','retained'));
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-view','top');await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await expect(canvas).toHaveAttribute('data-scene-identity','retained');await expect(canvas).toHaveAttribute('data-scene-ready','true');
  await page.screenshot({path:'test-results/top-down-3d.png'});
  await page.getByRole('button',{name:'Atur layer peta',exact:true}).click();
  await page.getByRole('checkbox',{name:'Intervensi virtual',exact:true}).uncheck();
  await page.getByRole('button',{name:'Tutup pengaturan layer',exact:true}).click();
  const metrics=await page.locator('.metric-value').first().innerText(),bounds=await canvas.boundingBox();
  await page.getByRole('button',{name:'Gambar di peta Tanggul',exact:true}).click();
  await expect(page.getByRole('region',{name:'Gambar tanggul',exact:true})).toBeVisible();
  await clickTopPoint(page,450,60);await expect(page.locator('.draw-live-status')).toHaveText('Pilih titik akhir tanggul.');
  await page.keyboard.press('Escape');await expect(page.getByRole('region',{name:'Gambar tanggul',exact:true})).toHaveCount(0);
  await expect(canvas).toHaveAttribute('data-levee-count','0');
  await page.getByRole('button',{name:'Gambar di peta Tanggul',exact:true}).click();
  // Known visible points on the map in the deterministic 1440 x 1000 top view.
  await clickTopPoint(page,PICK_ASSET.x,PICK_ASSET.y);await expect(page.locator('.quick-levee-panel .field-error')).toContainText('terlalu dekat');
  await expect(canvas).toHaveAttribute('data-levee-count','0');
  await clickTopPoint(page,450,60);await expect(page.locator('.draw-live-status')).toHaveText('Pilih titik akhir tanggul.');
  // Observe the entire short animation, including frames before Playwright's next action.
  await canvas.evaluate(element=>{
    const samples:number[]=[];element.setAttribute('data-rise-samples','[]');
    const observer=new MutationObserver(()=>{
      const value=Number(element.getAttribute('data-levee-rise-progress'));
      if(value<1&&samples.length<100){samples.push(value);element.setAttribute('data-rise-samples',JSON.stringify(samples));}
      if(value===1&&samples.length)observer.disconnect();
    });
    observer.observe(element,{attributes:true,attributeFilter:['data-levee-rise-progress']});
  });
  await clickTopPoint(page,700,60);
  await expect(canvas).toHaveAttribute('data-levee-count','1');
  await expect(canvas).toHaveAttribute('data-marine-levee-count','1');
  await expect.poll(async()=>JSON.parse(await canvas.getAttribute('data-rise-samples')??'[]').some((value:number)=>value>=0&&value<1)).toBe(true);
  await expect(canvas).toHaveAttribute('data-levee-rise-progress','1.000');
  await page.getByRole('button',{name:'Atur layer peta',exact:true}).click();
  await expect(page.getByRole('checkbox',{name:'Intervensi virtual',exact:true})).toBeChecked();
  await page.getByRole('button',{name:'Tutup pengaturan layer',exact:true}).click();
  expect(await canvas.boundingBox()).toEqual(bounds);await expect(canvas).toHaveAttribute('data-scene-identity','retained');
  await expect(page.locator('.metric-value').first()).toHaveText(metrics);
  await expect(page.locator('.flood-marker-legend')).toContainText('analisis belum diperbarui');
  await expect(page.getByRole('button',{name:'Perbarui analisis',exact:false})).toBeVisible();
  await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('0,80');
  await expect(canvas).toHaveAttribute('data-rendered-water-level-mm','800');await expect(canvas).toHaveAttribute('data-levee-rise-progress','1.000');
  await page.getByRole('button',{name:'Perbarui analisis',exact:false}).click();
  await expect(page.locator('.flood-marker-legend')).not.toContainText('analisis belum diperbarui');
  await page.getByRole('button',{name:'3D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-view','perspective');await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await expect(canvas).toHaveAttribute('data-scene-identity','retained');
  await page.screenshot({path:'test-results/levee-built.png'});expect(errors).toEqual([]);
});

test('source coastline suggestion relocates an overlapping legacy levee without moving houses',async({page})=>{
  await page.goto('/');const canvas=page.locator('canvas');await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await page.locator('#active-scenario').selectOption({label:'Perlindungan Pesisir'});
  await expect(page.getByRole('button',{name:'Geser tanggul ke sisi laut',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Geser tanggul ke sisi laut',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-marine-levee-count','1');
  await expect(page.getByRole('button',{name:'Geser tanggul ke sisi laut',exact:true})).toHaveCount(0);
  await expect(page.locator('.flood-marker-legend')).toContainText('analisis belum diperbarui');
  await page.getByRole('button',{name:'Perbarui analisis',exact:false}).click();
  await expect(page.locator('.metric-value').first()).toContainText('23,67');
  await page.getByRole('button',{name:'Simpan',exact:true}).click();
  await expect(page.getByRole('status').filter({hasText:'Skenario disimpan'})).toBeVisible();
  await page.reload();await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await expect(canvas).toHaveAttribute('data-marine-levee-count','1');
});

test('protected scenario has water up to the levee face and maintains its saved numerical result',async({page})=>{
  await page.goto('/');const canvas=page.locator('canvas');await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await page.locator('#active-scenario').selectOption({label:'Perlindungan Pesisir'});
  await expect(canvas).toHaveAttribute('data-levee-count','1');await expect(canvas).toHaveAttribute('data-levee-rise-progress','1.000');
  await expect.poll(async()=>Number(await canvas.getAttribute('data-water-contact-patches'))).toBeGreaterThan(0);
  await expect(page.locator('.metric-value').first()).toContainText('3,15');await expect(canvas).toHaveAttribute('data-alert-count','14');
  await page.getByRole('button',{name:'Perbesar peta',exact:true}).click();
  await page.getByRole('button',{name:'Perbesar peta',exact:true}).click();
  await page.screenshot({path:'test-results/levee-water-contact.png'});
  await page.getByRole('button',{name:'2D',exact:true}).click();await expect(canvas).toHaveAttribute('data-view','top');await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await page.getByRole('button',{name:'Kembalikan kamera peta',exact:true}).click();await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await page.screenshot({path:'test-results/levee-top-down.png'});
});
