import {test,expect} from '@playwright/test';import {clickTopPoint,PICK_ASSET} from './scene-helpers';
test('Blender terrain, trees and utility poles share one stable interactive world',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('/');const canvas=page.locator('canvas');
 await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
 await expect(canvas).toHaveAttribute('data-terrain-style','blender-coastal-world');await expect(canvas).toHaveAttribute('data-tree-count','230');await expect(canvas).toHaveAttribute('data-pole-count','81');await expect(canvas).toHaveAttribute('data-wire-spans','49');
 await canvas.evaluate(e=>{e.dataset.testIdentity='same-world';});
 await page.getByRole('button',{name:'Atur layer peta',exact:true}).click();
 await page.getByRole('checkbox',{name:'Vegetasi',exact:true}).uncheck();await page.getByRole('checkbox',{name:'Tiang dan kabel listrik',exact:true}).uncheck();
 await expect(canvas).toHaveAttribute('data-vegetation-visible','false');await expect(canvas).toHaveAttribute('data-utilities-visible','false');
 await page.getByRole('checkbox',{name:'Vegetasi',exact:true}).check();await page.getByRole('checkbox',{name:'Tiang dan kabel listrik',exact:true}).check();
 await page.getByRole('button',{name:'Tutup pengaturan layer',exact:true}).click();
 await page.getByRole('button',{name:'2D',exact:true}).click();await expect(canvas).toHaveAttribute('data-view','top');await expect(canvas).toHaveAttribute('data-camera-transition','idle');
 await clickTopPoint(page,PICK_ASSET.x,PICK_ASSET.y);await expect(page.getByRole('region',{name:'Detail bangunan terpilih',exact:true})).toContainText(PICK_ASSET.name);
 await page.getByRole('button',{name:'Tutup detail bangunan',exact:true}).click();
 await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('3,00');await expect(canvas).toHaveAttribute('data-rendered-water-level-mm','3000');await expect(canvas).toHaveAttribute('data-alert-count','228');
 await expect(canvas).toHaveAttribute('data-test-identity','same-world');expect(errors).toEqual([]);
});
