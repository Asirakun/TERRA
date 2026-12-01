import {test,expect} from '@playwright/test';
test('flood arrives from the sea, completes the exact wet mask and pauses at the final state',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));await page.goto('/');const canvas=page.locator('canvas');
 await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
 await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
 const baselineBoundary=await canvas.getAttribute('data-water-boundary-patches');
 await canvas.evaluate(element=>{
  const samples:{progress:number;wet:number;alerts:number}[]=[];Object.assign(window,{floodSamples:samples});
  new MutationObserver(()=>samples.push({progress:Number(element.dataset.floodProgress),wet:Number(element.dataset.visibleWetCells),alerts:Number(element.dataset.alertCount)})).observe(element,{attributes:true,attributeFilter:['data-flood-progress']});
 });
 await page.getByRole('button',{name:'Putar animasi',exact:true}).click();
 await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('3,00');
 await expect(canvas).toHaveAttribute('data-flood-direction','sea-to-land');await expect(canvas).toHaveAttribute('data-full-wet-cells','263');await expect(canvas).toHaveAttribute('data-flood-progress','1.000');
 await expect(canvas).toHaveAttribute('data-alert-count','228');
 await expect(canvas).toHaveAttribute('data-water-boundary-patches',/^[1-9]\d*$/);
 const samples=await page.evaluate(()=>(window as unknown as{floodSamples:{progress:number;wet:number;alerts:number}[]}).floodSamples);
 expect(samples.some(s=>s.progress<1&&s.wet<263)).toBe(true);
 for(let i=1;i<samples.length;i++)expect(samples[i].wet).toBeGreaterThanOrEqual(samples[i-1].wet);
 await canvas.evaluate(()=>{(window as unknown as{floodSamples:unknown[]}).floodSamples.length=0;});
 await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('0,00');
 await expect(canvas).toHaveAttribute('data-flood-direction','land-to-sea');await expect(canvas).toHaveAttribute('data-visible-wet-cells','0');await expect(canvas).toHaveAttribute('data-alert-count','0');
 const retreat=await page.evaluate(()=>(window as unknown as{floodSamples:{progress:number;wet:number;alerts:number}[]}).floodSamples);
 expect(retreat.some(s=>s.progress<1&&s.wet>0&&s.alerts>0)).toBe(true);
 await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('5,00');
 await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();await expect(canvas).toHaveAttribute('data-flood-progress','1.000');await expect(canvas).toHaveAttribute('data-alert-count','1124');
 await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('0,00');await expect(canvas).toHaveAttribute('data-visible-wet-cells','0');await expect(canvas).toHaveAttribute('data-water-boundary-patches',baselineBoundary!);expect(errors).toEqual([]);
});
