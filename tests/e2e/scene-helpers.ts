import * as THREE from 'three';
import type { Page } from '@playwright/test';
import { ACTIVE_DATASET as data } from '../../src/lib/dataset';
import { fitDistrict } from '../../src/lib/scene-framing';
import { pointInPolygon } from '../../src/lib/simulation/engine';

export const PICK_ASSET=data.assets.find(a=>a.x>300&&a.x<600&&a.y>380&&a.y<550&&pointInPolygon([a.x,a.y],a.footprint!))!;

export async function clickTopPoint(page:Page,x:number,y:number,elevation=0){
  const bounds=(await page.locator('canvas').boundingBox())!;
  const camera=new THREE.OrthographicCamera(-250,250,180,-180,.1,6000);
  camera.position.set(0,1737,.001);const target=new THREE.Vector3();
  fitDistrict(camera,target,bounds.width,bounds.height,true,true,960,720);
  camera.zoom=Number(await page.locator('canvas').getAttribute('data-camera-zoom')??1.25);camera.updateProjectionMatrix();
  const projected=new THREE.Vector3(x-480,elevation,y-360).project(camera);
  await page.mouse.click(bounds.x+(projected.x+1)*bounds.width/2,bounds.y+(1-projected.y)*bounds.height/2);
}
