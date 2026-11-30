import { test, expect } from '@playwright/test';
import { PICK_ASSET, clickTopPoint } from './scene-helpers';
import { ACTIVE_DATASET } from '../../src/lib/dataset';

test('navbar detail/icon preference persists; one simulation menu and the new logo',async({page})=>{
  await page.goto('/');
  await expect(page.getByRole('link',{name:'Simulasi Iklim',exact:true})).toHaveCount(1);
  await expect(page.getByRole('link',{name:'Digital Twin',exact:true})).toHaveCount(0);
  await expect(page.locator('.brand img')).toHaveAttribute('src','/brand/terra-logo.svg');
  const canvas=page.locator('canvas'),dock=page.locator('.coastal-scenario-dock');
  await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  // Isolate layout transitions from software WebGL rasterization in CI.
  // The animation and rendering tests exercise the moving scene separately.
  if(await page.getByRole('button',{name:'Jeda animasi',exact:true}).count())await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-animation','off');
  const beforeCanvas=await canvas.boundingBox(),beforeDock=await dock.boundingBox();
  await page.getByRole('button',{name:'Tampilkan navbar detail',exact:true}).click();
  await expect(page.locator('.app-shell')).toHaveClass(/nav-detail/);
  await expect(page.locator('.sidebar')).toHaveCSS('width','233px');
  expect(await canvas.boundingBox()).toEqual(beforeCanvas);expect(await dock.boundingBox()).toEqual(beforeDock);
  await page.reload();
  await expect(page.locator('.app-shell')).toHaveClass(/nav-detail/);
  await expect(page.locator('.sidebar')).toHaveCSS('width','233px');
  await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  if(await page.getByRole('button',{name:'Jeda animasi',exact:true}).count())await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-animation','off');
  await page.getByRole('button',{name:'Tampilkan navbar ikon saja',exact:true}).click();
  await expect(page.locator('.app-shell')).toHaveClass(/nav-icons/);
  try { await expect(page.locator('.sidebar')).toHaveCSS('width','82px'); }
  catch(error){
    console.info('Navigation transition diagnostics',await page.locator('.sidebar').evaluate(element=>({mode:element.parentElement?.className,viewport:innerWidth,visibility:document.visibilityState,width:getComputedStyle(element).width,target:getComputedStyle(element).getPropertyValue('--navigation-width'),animations:element.getAnimations().map(animation=>({state:animation.playState,time:animation.currentTime,timing:animation.effect?.getComputedTiming()}))})));
    throw error;
  }
  await page.goto('/twin/');await expect(page).toHaveURL(/\/$/);await expect(page).not.toHaveURL(/\/twin\//);
  await expect(page.locator('.coastal-workspace')).toBeVisible();
});

test('closed flood volume submerges buildings and every exposed house has a red marker',async({page})=>{
  await page.goto('/');
  const canvas=page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-water-volume','closed');
  await expect(canvas).toHaveAttribute('data-alert-count','0');
  await expect(canvas).toHaveAttribute('data-building-count','1527');
  await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('-1,00');
  await expect(canvas).toHaveAttribute('data-rendered-water-level-mm','-1000');
  await expect(canvas).toHaveAttribute('data-alert-count','0');
  await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('5,00');
  await expect(canvas).toHaveAttribute('data-rendered-water-level-mm','5000');
  await expect(canvas).toHaveAttribute('data-alert-count','1124');
  expect(Number(await canvas.getAttribute('data-submerged-count'))).toBeGreaterThan(0);
  await page.screenshot({path:'test-results/submerged-buildings.png'});
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-view','top');
  await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await expect(canvas).toHaveAttribute('data-scene-ready','true');
  await expect(canvas).toHaveAttribute('data-alert-count','1124');
  await expect(page.locator('.map-surface>.map-svg')).toHaveCount(0);
});

test('clicking a real 3D building opens a single right-hand building panel',async({page})=>{
  await page.goto('/');await expect(page.locator('canvas')).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await expect(page.locator('canvas')).toHaveAttribute('data-animation','off');
  await expect(page.locator('canvas')).toHaveAttribute('data-camera-transition','idle');
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(page.locator('canvas')).toHaveAttribute('data-camera-transition','idle');
  const i=Math.floor(PICK_ASSET.y/30)*ACTIVE_DATASET.width+Math.floor(PICK_ASSET.x/30);
  await clickTopPoint(page,PICK_ASSET.x,PICK_ASSET.y,ACTIVE_DATASET.elevations[i]/1000+3);
  await expect(page.getByRole('region',{name:'Detail bangunan terpilih',exact:true})).toBeVisible();
  await expect(page.locator('.asset-details h2')).toHaveText(PICK_ASSET.name);
  await expect(page.locator('.asset-details')).toContainText('Belum tersedia');
  await expect(page.getByRole('link',{name:'Lihat objek di OpenStreetMap',exact:true})).toHaveAttribute('href',PICK_ASSET.source!.url);
  await page.getByRole('button',{name:'Fokus bangunan terpilih',exact:true}).click();
  await expect(page.locator('canvas')).toHaveAttribute('data-camera-zoom','6.00');
  await expect(page.getByRole('tab',{name:'Bangunan',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.locator('.asset-popover')).toHaveCount(0);
  await expect(page.locator('.coastal-status,.coastal-heading,.coastal-priority-cta')).toHaveCount(0);
  const detail=(await page.locator('.asset-details').boundingBox())!,dock=(await page.locator('.coastal-scenario-dock').boundingBox())!;
  expect(detail.x).toBeGreaterThanOrEqual(dock.x);
  await page.screenshot({path:'test-results/building-detail-right.png'});
  await page.getByRole('button',{name:'Tutup detail bangunan',exact:true}).click();
  await expect(page.getByRole('tab',{name:'Skenario',exact:true})).toHaveAttribute('aria-selected','true');
  await expect(page.getByRole('heading',{name:'Konfigurasi skenario',exact:true})).toBeVisible();
});
