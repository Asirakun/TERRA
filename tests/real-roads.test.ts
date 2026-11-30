import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ACTIVE_DATASET } from '../src/lib/dataset';
import type { Dataset } from '../src/lib/types';
import { createRealRoadGeometry } from '../src/lib/real-roads';

test('a road stays visible on both sides of a DEM step, including its former hidden endpoints',()=>{
  const data:Dataset={...ACTIVE_DATASET,width:2,height:1,cellSizeM:10,elevations:[1000,4000],domain:[1,1],roads:[{id:'test',name:null,classification:'residential',widthM:3,points:[[1,5],[19,5]],sourceUrl:''}]};
  const {geometry,cells,heights}=createRealRoadGeometry(data,data.elevations),positions=geometry.getAttribute('position');
  for(let i=0;i<positions.count;i++)assert.ok(Math.abs(positions.getY(i)-(data.elevations[cells[i]]/1000+heights[i]))<.00001);
  const normals=geometry.getAttribute('normal');for(let i=0;i<normals.count;i++)assert.ok(normals.getY(i)>.99);
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));mesh.updateMatrixWorld(true);
  for(const x of [1.1,5,9.99,10.01,15,18.9]){
    const hit=new THREE.Raycaster(new THREE.Vector3(x-10,20,0),new THREE.Vector3(0,-1,0)).intersectObject(mesh)[0];
    assert.ok(hit,`Missing road at ${x} m`);assert.ok(Math.abs(hit.point.y-(x<10?1.08:4.08))<.0001);
  }
  geometry.dispose();(mesh.material as THREE.Material).dispose();
});

test('coastal roads use source DSM rather than the illustrative sea floor',()=>{
  const data:Dataset={...ACTIVE_DATASET,width:2,height:1,cellSizeM:10,elevations:[0,1200],domain:[2,1],roads:[{id:'coastal',name:null,classification:'residential',widthM:3,points:[[1,5],[19,5]],sourceUrl:''}]};
  const {geometry,cells,heights}=createRealRoadGeometry(data,data.elevations),positions=geometry.getAttribute('position');
  for(let i=0;i<positions.count;i++)assert.ok(Math.abs(positions.getY(i)-(data.elevations[cells[i]]/1000+heights[i]))<.00001);
  geometry.dispose();
});

test('the sourced road mesh stays in the study rectangle and uses one render mesh',()=>{
  const {geometry}=createRealRoadGeometry(ACTIVE_DATASET,ACTIVE_DATASET.elevations);geometry.computeBoundingBox();
  assert.equal(geometry.userData.sourceRoads,42);assert.ok(geometry.userData.patches>100);
  const bounds=geometry.boundingBox!;assert.ok(bounds.min.x>=-480&&bounds.max.x<=480);assert.ok(bounds.min.z>=-360&&bounds.max.z<=360);
  assert.ok(geometry.getAttribute('position').count/3<10000);geometry.dispose();
});
