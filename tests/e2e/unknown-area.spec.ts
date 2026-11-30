import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';

test('Eretan has complete elevation coverage and does not reuse synthetic infrastructure',async({page})=>{
  await page.goto('/');const canvas=page.locator('canvas');
  await expect(canvas).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  await expect(canvas).toHaveAttribute('data-dataset-mode','real');
  await expect(canvas).toHaveAttribute('data-unknown-cells','0');
  await expect(canvas).toHaveAttribute('data-building-count','1527');
  expect(await canvas.getAttribute('data-retention-status')).toBeNull();
  await expect(page.getByRole('button',{name:'Penjelasan area tanpa data elevasi',exact:true})).toHaveCount(0);
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(canvas).toHaveAttribute('data-camera-transition','idle');
  await expect(page.getByRole('link',{name:'© OpenStreetMap contributors',exact:true})).toBeVisible();
});

test('the intervention asset kit revalidates a cached layout after deployment',async({page,baseURL})=>{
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
    await expect(page.locator('canvas')).toHaveAttribute('data-scene-ready','true',{timeout:45000});
  }finally{server.closeAllConnections();await new Promise<void>((resolve,reject)=>server.close(error=>error?reject(error):resolve()));}
});
