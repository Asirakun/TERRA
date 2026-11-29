import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';

test('missing elevations have a labelled hatch rather than an unexplained dry concrete pad',async({page})=>{
  await page.goto('/');const canvas=page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-models-loaded','18',{timeout:45000});
  await expect(canvas).toHaveAttribute('data-unknown-cells','2');
  await expect(canvas).toHaveAttribute('data-unknown-style','hatched');
  await page.getByRole('button',{name:'Jeda animasi',exact:true}).click();
  await page.getByRole('textbox',{name:'Muka air skenario (m)',exact:true}).fill('5,00');
  await expect(canvas).toHaveAttribute('data-retention-status','submerged');
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  const label=page.getByRole('button',{name:'Penjelasan area tanpa data elevasi',exact:true});
  await expect(label).toBeVisible();await label.click();
  await expect(page.getByRole('note')).toContainText('Data elevasi belum tersedia');
  await expect(page.getByRole('note')).toContainText('200 m²');
  await page.screenshot({path:'test-results/unknown-area-labelled.png'});
  await page.getByRole('button',{name:'Tutup penjelasan area tanpa data',exact:true}).click();
  await page.getByRole('button',{name:'3D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await expect(label).toBeVisible();
});

test('a cached pre-deployment layout is revalidated before placing the retention basin',async({page,baseURL})=>{
  const layout=JSON.parse(await readFile('public/models/terra/placement.json','utf8'));
  const previous=structuredClone(layout);previous.infrastructure.find((item:{asset:string})=>item.asset==='retention').x=300;
  let stale=true,layoutRequests=0;
  // An isolated origin reproduces the previous one-hour HTTP cache policy.
  // No request interception is used: Playwright routing disables HTTP caching.
  const server=createServer(async(request,response)=>{
    try{
      const path=request.url??'/';
      if(path==='/models/terra/placement.json'){
        layoutRequests++;response.writeHead(200,{'Content-Type':'application/json','Cache-Control':'public,max-age=3600','ETag':stale?'"old-layout"':'"current-layout"'});
        response.end(JSON.stringify(stale?previous:layout));return;
      }
      const upstream=await fetch(new URL(path,baseURL));
      response.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type')??'application/octet-stream','Cache-Control':'no-cache'});
      response.end(Buffer.from(await upstream.arrayBuffer()));
    }catch{response.writeHead(502);response.end();}
  });
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin=`http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try{
    await page.goto(`${origin}/models/terra/placement.json`);
    stale=false;
    const cached=await page.evaluate(async()=>{
      const response=await fetch('/models/terra/placement.json',{cache:'force-cache'});return response.json();
    });
    expect(cached.infrastructure.find((item:{asset:string})=>item.asset==='retention').x).toBe(300);
    expect(layoutRequests).toBe(1);
    const fresh=page.waitForResponse(`${origin}/models/terra/placement.json`);
    await page.goto(origin);
    const loaded=await(await fresh).json();
    expect(loaded.infrastructure.find((item:{asset:string})=>item.asset==='retention').x).toBe(280);
    expect(layoutRequests).toBeGreaterThanOrEqual(2);
    await expect(page.locator('canvas')).toHaveAttribute('data-models-loaded','18',{timeout:45000});
  }finally{server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
