'use client';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DEMO, BASELINE_INPUT } from '@/lib/dataset';
import { simulate, interventionCells } from '@/lib/simulation/engine';
import { disposeOwned, loadAssetLibrary, type AssetLibrary } from '@/lib/scene-assets';
import { floodVolume, alertElevation } from '@/lib/flood-volume';
import { leveeWaterContacts, leveeBaseElevation } from '@/lib/levee-contact';
import { SceneBatches, pickedAssetId } from '@/lib/scene-batches';
import { fitDistrict } from '@/lib/scene-framing';
import { ResolutionBudget, QUALITY_LABELS, type RenderQuality } from '@/lib/render-quality';
import { unknownRegions, unknownMaskHeight, type UnknownRegion } from '@/lib/unknown-area';
import type { Intervention, Layers, Point, ScenarioInput, SimulationRun, SimulationOutput } from '@/lib/types';

const EXAGGERATION = 1;
const UNKNOWN_AREA_M2=DEMO.domain.filter(value=>value===3).length*DEMO.cellSizeM**2;
type Props = { run: SimulationRun | null; previewInput?: ScenarioInput; layers: Layers; interventions: Intervention[]; zoom: number; cameraReset: number; selectedAsset: string | null; onSelect: (id: string) => void; onUnavailable: () => void; motionEnabled?: boolean; immersive?: boolean; zoneBounds?: [number, number, number, number]; viewMode?: 'top' | 'perspective'; drawPoints?: Point[]; drawKind?: string | null; onPoint?: (point: Point) => void; quality?: RenderQuality };
type Handle = { dirty: boolean; controls: OrbitControls; camera: THREE.OrthographicCamera; update: () => void; select: () => void; setView: (reset?: boolean) => void; draw: () => void };
function surfaceHeight(elevations: number[], x: number, z: number) {
  const c=Math.min(31,Math.max(0,Math.floor(x/10))),r=Math.min(23,Math.max(0,Math.floor(z/10))),i=r*32+c;
  return (DEMO.domain[i]===3?DEMO.elevations[i]:elevations[i])/1000*EXAGGERATION;
}
function terrainGeometry(elevations: number[], elevationLayer: boolean) {
  const points:number[]=[],colors:number[]=[],color=new THREE.Color();
  for(let r=0;r<24;r++)for(let c=0;c<32;c++){
    const i=r*32+c;
    if(DEMO.domain[i]===3)continue;
    const x=c*10-160,z=r*10-120,h=surfaceHeight(elevations,c*10+5,r*10+5);
    points.push(x,h,z,x,h,z+10,x+10,h,z,x+10,h,z,x,h,z+10,x+10,h,z+10);
    if(DEMO.domain[i]===2)color.set('#ded7bf');else if(DEMO.domain[i]===3)color.set('#c9d4dc');else if(elevationLayer)color.setHSL(.4-DEMO.elevations[i]/20000,.28,.72);else color.set(DEMO.elevations[i]<300?'#e5d9bb':(r+c)%5?'#aec9a3':'#b8d2ad');
    for(let j=0;j<6;j++)colors.push(color.r,color.g,color.b);
    const edge=(x0:number,z0:number,x1:number,z1:number,neighbour:number)=>{
      const low=neighbour<0?-2:surfaceHeight(elevations,(neighbour%32+.5)*10,(Math.floor(neighbour/32)+.5)*10);
      if(Math.abs(low-h)<.001)return;
      points.push(x0,h,z0,x1,h,z1,x0,low,z0,x1,h,z1,x1,low,z1,x0,low,z0);
      const side=color.clone().multiplyScalar(.93);for(let j=0;j<6;j++)colors.push(side.r,side.g,side.b);
    };
    edge(x+10,z,x+10,z+10,c===31?-1:i+1);edge(x+10,z+10,x,z+10,r===23?-1:i+32);
    if(c===0)edge(x,z+10,x,z,-1);if(r===0||DEMO.domain[i-32]===2)edge(x,z,x+10,z,-1);
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));geometry.computeVertexNormals();return geometry;
}
function waterGeometry(mask:number[],elevations:number[],landWater:boolean,interventions:Intervention[],waterLevelMm:number){
  const contacts=landWater?leveeWaterContacts(DEMO,mask,elevations,interventions,waterLevelMm):[];
  const data=floodVolume(DEMO,mask,elevations,landWater,contacts),geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(data.positions,3));geometry.setAttribute('aGround',new THREE.Float32BufferAttribute(data.ground,1));geometry.setAttribute('aTop',new THREE.Float32BufferAttribute(data.top,1));geometry.setAttribute('aFace',new THREE.Float32BufferAttribute(data.face,1));geometry.userData.contactPatches=data.contactPatches;return geometry;
}
function waterMaterial(){return new THREE.ShaderMaterial({transparent:false,depthWrite:true,depthTest:true,side:THREE.DoubleSide,
  uniforms:{uTime:{value:0},uLevel:{value:.75},uWave:{value:1}},
  vertexShader:`uniform float uTime;uniform float uLevel;uniform float uWave;attribute float aGround;attribute float aTop;attribute float aFace;varying vec2 vXZ;varying float vDepth;varying float vFace;
  void main(){vec3 p=position;vXZ=p.xz;vFace=aFace;vDepth=uLevel-aGround;float wave=uWave*min(.018,max(0.0,vDepth)*.03)*(sin(p.x*.12+uTime*.8)+cos(p.z*.17-uTime*.6));p.y=mix(aGround,uLevel+wave,aTop);gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
  fragmentShader:`uniform float uTime;varying vec2 vXZ;varying float vDepth;varying float vFace;
  void main(){if(vDepth<=.0001)discard;float ripple=sin(vXZ.x*.23+vXZ.y*.19+uTime*.65)+sin(vXZ.y*.32-uTime*.45);float foam=smoothstep(1.75,1.98,ripple)*.24;
  vec3 color=mix(vec3(.40,.76,.88),vec3(.17,.53,.73),clamp(vDepth/4.0,0.0,1.0));if(vFace<.5)color=mix(color,vec3(.94,.99,1.0),foam);else color*=.82;gl_FragColor=vec4(color,1.0);}`});}

function unknownGeometry(regions:UnknownRegion[]){
  const positions:number[]=[];
  for(const region of regions)for(const i of region.cells){const x=i%32*10-160,z=Math.floor(i/32)*10-120,h=region.referenceM;
    positions.push(x,h,z,x,h,z+10,x+10,h,z,x+10,h,z,x,h,z+10,x+10,h,z+10);}
  return new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
}
function unknownMaterial(){return new THREE.ShaderMaterial({side:THREE.DoubleSide,depthWrite:true,
  uniforms:{uLevel:{value:.75}},
  vertexShader:`uniform float uLevel;varying vec2 vXZ;void main(){vec3 p=position;vXZ=p.xz;p.y=max(p.y,uLevel)+.06;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
  fragmentShader:`varying vec2 vXZ;void main(){float stripe=step(.72,fract((vXZ.x+vXZ.y)*.3));gl_FragColor=vec4(mix(vec3(.90,.94,.98),vec3(.47,.59,.72),stripe),1.0);}`});}

function exposureMarkerTexture(){
  const canvas=document.createElement('canvas');canvas.width=96;canvas.height=120;const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#e43e49';ctx.strokeStyle='#ffffff';ctx.lineWidth=5;
  ctx.beginPath();ctx.moveTo(33,78);ctx.lineTo(48,108);ctx.lineTo(63,78);ctx.closePath();ctx.fill();
  ctx.beginPath();ctx.arc(48,45,35,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#ffffff';ctx.font='bold 48px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('!',48,46);
  const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;return texture;
}

export default function TerrainScene(props:Props){
  const hostRef=useRef<HTMLDivElement>(null),api=useRef<Handle|null>(null),latest=useRef(props);latest.current=props;
  const unknownAnchor=useRef<HTMLDivElement>(null),[unknownOpen,setUnknownOpen]=useState(false);
  const[status,setStatus]=useState<'loading'|'ready'|'error'>('loading'),[attempt,setAttempt]=useState(0),[fps,setFps]=useState<number|null>(null);
  useEffect(()=>{
    const host=hostRef.current;if(!host)return;
    let renderer:THREE.WebGLRenderer;
    try{renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});}catch{latest.current.onUnavailable();return;}
    let budget=new ResolutionBudget(devicePixelRatio,latest.current.quality??'auto');
    renderer.setPixelRatio(budget.ratio);renderer.setClearColor('#eaf5fc');renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false;host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute('aria-label','Kawasan pesisir dengan aset Blender; mode 2D menampilkan model yang sama dari atas.');
    renderer.domElement.dataset.targetFps='60';
    const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-250,250,180,-180,.1,2000);
    let currentView=latest.current.viewMode??'perspective';
    camera.position.copy(currentView==='top'?new THREE.Vector3(0,579,.001):new THREE.Vector3(310,320,370));
    const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(0,0,0);controls.enableDamping=true;controls.dampingFactor=.09;controls.minPolarAngle=0;controls.maxPolarAngle=1.25;controls.minZoom=.55;controls.maxZoom=4;controls.zoomSpeed=.7;controls.enableRotate=currentView!=='top';controls.update();
    renderer.domElement.dataset.view=currentView;
    scene.add(new THREE.HemisphereLight('#f4faff','#aabaaa',1.2));
    const sun=new THREE.DirectionalLight('#fff7ea',2.3);sun.position.set(-120,250,120);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-230,right:230,top:230,bottom:-230});sun.shadow.normalBias=.35;scene.add(sun);
    const world=new THREE.Group();scene.add(world);
    const initialInput=latest.current.previewInput??latest.current.run?.input??BASELINE_INPUT,initial=simulate(DEMO,initialInput);
    let currentElevation=initial.effectiveElevation;
    let missingRegions=unknownRegions(DEMO,currentElevation),lastUnknownPosition='',lastUnknownAnchor:HTMLDivElement|null=null;
    const unknownProjection=new THREE.Vector3();
    const unknown=new THREE.Mesh(unknownGeometry(missingRegions),unknownMaterial());unknown.renderOrder=3;unknown.frustumCulled=false;world.add(unknown);
    renderer.domElement.dataset.unknownCells=String(missingRegions.reduce((sum,region)=>sum+region.cells.length,0));
    renderer.domElement.dataset.unknownStyle='hatched';
    const ground=new THREE.Mesh(terrainGeometry(currentElevation,latest.current.layers.elevation),new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,side:THREE.DoubleSide}));ground.receiveShadow=true;world.add(ground);
    const base=new THREE.Mesh(new THREE.BoxGeometry(320,5.5,240),new THREE.MeshStandardMaterial({color:'#e7d6b5',roughness:1}));base.position.y=-4.8;base.receiveShadow=true;world.add(base);
    const strata=new THREE.Mesh(new THREE.BoxGeometry(320.3,.55,240.3),new THREE.MeshStandardMaterial({color:'#f7ebd2',roughness:1}));strata.position.y=-6.8;world.add(strata);
    const water=new THREE.Mesh(waterGeometry(initial.mask,currentElevation,true,initialInput.interventions,initialInput.waterLevelMm),waterMaterial());water.renderOrder=2;world.add(water);
    const buildings=new THREE.Group(),vegetation=new THREE.Group(),infrastructure=new THREE.Group(),interventionGroup=new THREE.Group(),roads=new THREE.Group();
    const buildingBatch=new SceneBatches(buildings),vegetationBatch=new SceneBatches(vegetation),infrastructureBatch=new SceneBatches(infrastructure),interventionBatch=new SceneBatches(interventionGroup);
    world.add(buildingBatch.group,vegetationBatch.group,infrastructureBatch.group,interventionBatch.group,roads);
    const ring=new THREE.Mesh(new THREE.RingGeometry(6,7,48),new THREE.MeshBasicMaterial({color:'#2563eb',transparent:true,opacity:.8,side:THREE.DoubleSide,depthTest:false}));ring.rotation.x=-Math.PI/2;ring.renderOrder=8;ring.visible=false;world.add(ring);
    const zoneGroup=new THREE.Group();world.add(zoneGroup);
    const gridGroup=new THREE.Group();world.add(gridGroup);
    const drawingGroup=new THREE.Group();world.add(drawingGroup);
    const hoverLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineDashedMaterial({color:'#2563eb',dashSize:2,gapSize:1.2,depthTest:false}));hoverLine.renderOrder=15;hoverLine.visible=false;world.add(hoverLine);
    const alertTexture=exposureMarkerTexture(),alertMaterial=new THREE.MeshBasicMaterial({map:alertTexture,depthTest:false,depthWrite:false,transparent:true,side:THREE.DoubleSide});
    const alerts=new THREE.InstancedMesh(new THREE.PlaneGeometry(6,7.5).translate(0,3.75,0),alertMaterial,DEMO.assets.length);alerts.count=0;alerts.renderOrder=10;alerts.frustumCulled=false;alerts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);world.add(alerts);
    const markerPositions:THREE.Vector3[]=[],markerMatrix=new THREE.Matrix4(),markerScale=new THREE.Vector3(1,1,1);
    let markersDirty=true,placementsMoving=false;
    let lib:AssetLibrary|null=null,disposed=false,frame=0,level=initialInput.waterLevelMm/1000*EXAGGERATION,targetLevel=level,waterFrom=level,transitionStart=performance.now();
    let sampleStart=performance.now(),lastRenderedAt=0,nextFrameAt=0,renderedFrames=0,frameIntervals:number[]=[];
    let cameraTransition:{from:THREE.Vector3;to:THREE.Vector3;fromTarget:THREE.Vector3;target:THREE.Vector3;start:number}|null=null;
    const handle:Handle={dirty:true,controls,camera,update:()=>{},select:()=>{},setView:()=>{},draw:()=>{}};api.current=handle;
    const pointHeight=(x:number,y:number)=>surfaceHeight(currentElevation,x,y);
    let liveInput=initialInput,lastBuiltLevel=initialInput.waterLevelMm,lastHydrologyFrame=0;
    let terrainSignature=currentElevation.join(','),terrainColor=latest.current.layers.elevation,gridVisible=false,shadowSignature='';
    const syncAlerts=(result:SimulationOutput,waterM:number)=>{
      const ids:string[]=[];let submerged=0;markerPositions.length=0;
      for(const asset of DEMO.assets){
        const exposure=result.exposure.find(item=>item.assetId===asset.id);
        if(exposure?.status!=='exposed'||!(asset.isPublicFacility?latest.current.layers.facilities:latest.current.layers.buildings))continue;
        ids.push(asset.id);markerPositions.push(new THREE.Vector3(asset.x-160,alertElevation(pointHeight(asset.x,asset.y),asset.heightM,waterM),asset.y-120));
        if((exposure.depthMm??0)>=asset.heightM*1000)submerged++;
      }
      alerts.count=ids.length;alerts.userData.assetIds=ids;markersDirty=true;
      renderer.domElement.dataset.alertCount=String(ids.length);renderer.domElement.dataset.submergedCount=String(submerged);
      const pond=lib?.placement.infrastructure.find(item=>item.asset==='retention');
      if(pond){const i=Math.floor(pond.y/10)*32+Math.floor(pond.x/10),ground=pointHeight(pond.x,pond.y);renderer.domElement.dataset.retentionStatus=DEMO.domain[i]===3?'unknown':result.mask[i]===2?(waterM>ground+1.4*pond.scale?'submerged':'inundated'):'dry';}
    };
    const refreshWater=(input:ScenarioInput)=>{
      const result=simulate(DEMO,input);water.geometry.dispose();water.geometry=waterGeometry(result.mask,result.effectiveElevation,latest.current.layers.inundation,input.interventions,input.waterLevelMm);
      lastBuiltLevel=input.waterLevelMm;syncAlerts(result,input.waterLevelMm/1000);renderer.domElement.dataset.waterVolume='closed';
      renderer.domElement.dataset.waterContactPatches=String(water.geometry.userData.contactPatches);
    };
    const addAsset=(key:string,x:number,y:number,scale:number,parent:THREE.Group,id?:string,rotation=0)=>{
      const source=lib?.models.get(key);if(!source)return;
      const group=source.clone(true);group.name=id??key;group.position.set(x-160,pointHeight(x,y),y-120);group.scale.setScalar(scale);group.rotation.y=rotation;group.userData={assetId:id,localX:x,localY:y};
      // Broaden the illustrative footprint, preserving the roof height in metres
      // so changing readability cannot change the visible submersion threshold.
      if(id){group.scale.x*=1.28;group.scale.z*=1.28;}
      if(id){const asset=DEMO.assets.find(item=>item.id===id),size=new THREE.Box3().setFromObject(source).getSize(new THREE.Vector3());if(asset&&size.y>0)group.scale.y=asset.heightM/size.y;}
      group.traverse(obj=>{if(id)obj.userData.assetId=id;});parent.add(group);return group;
    };
    const rebuildRoads=()=>{
      disposeOwned(roads);roads.clear();
      const materials=[new THREE.MeshStandardMaterial({color:'#a6b2c0',roughness:1}),new THREE.MeshStandardMaterial({color:'#e0e8ed',roughness:1}),new THREE.MeshStandardMaterial({color:'#f8fbff'})];
      const geometry=new THREE.BoxGeometry(1,1,1),matrix=new THREE.Matrix4(),quaternion=new THREE.Quaternion(),pieces:{x:number;y:number;w:number;d:number;kind:number}[]=[];
      for(const y of[87,117,147,177,207])for(let c=1;c<31;c++)pieces.push({x:c*10+5,y,w:10.03,d:5.3,kind:0},{x:c*10+5,y:y+3.2,w:10.03,d:1.2,kind:1},{x:c*10+5,y:y-3.2,w:10.03,d:1.2,kind:1});
      for(const x of[18,307])for(let r=7;r<23;r++)pieces.push({x,y:r*10+5,w:4.8,d:10.03,kind:0});
      for(const asset of DEMO.assets)pieces.push({x:asset.x,y:asset.y+8,w:1.5,d:7,kind:1});
      for(const y of[87,117,147,177,207])for(let c=2;c<30;c+=2)pieces.push({x:c*10,y,w:3,d:.22,kind:2});
      materials.forEach((material,index)=>{const items=pieces.filter(p=>p.kind===index),mesh=new THREE.InstancedMesh(geometry,material,items.length);items.forEach((p,i)=>{matrix.compose(new THREE.Vector3(p.x-160,pointHeight(p.x,p.y)+.13+(index===2?.11:0),p.y-120),quaternion,new THREE.Vector3(p.w,.16,p.d));mesh.setMatrixAt(i,matrix);});mesh.receiveShadow=true;roads.add(mesh);});
    };
    const builtInterventions=new Map<string,{signature:string;terrain:string;group:THREE.Group;kind:Intervention['kind'];start:number;fromY:number;progress:number}>();
    let interventionsInitialized=false;
    const updateInterventions=()=>{
      if(!lib)return;
      interventionBatch.group.visible=latest.current.layers.interventions;
      const items=latest.current.interventions.filter(i=>i.enabled),ids=new Set(items.map(i=>i.id)),terrain=currentElevation.join(',');
      let changed=false;
      for(const[id,entry]of builtInterventions)if(!ids.has(id)){disposeOwned(entry.group);interventionGroup.remove(entry.group);builtInterventions.delete(id);changed=true;}
      for(const item of items){
        const signature=JSON.stringify([item.kind,item.heightMm,item.coordinates]),previous=builtInterventions.get(item.id);
        if(previous?.signature===signature&&previous.terrain===terrain)continue;
        changed=true;
        if(previous){disposeOwned(previous.group);interventionGroup.remove(previous.group);}
        const container=new THREE.Group();container.name=item.id;interventionGroup.add(container);let riseDistance=4;
        if(item.kind==='levee'){
          for(let i=1;i<item.coordinates.length;i++){
            const[a,b]=[item.coordinates[i-1],item.coordinates[i]],dx=b[0]-a[0],dy=b[1]-a[1],distance=Math.hypot(dx,dy),count=Math.ceil(distance/10);
            for(let j=0;j<count;j++){
              const p:Point=[a[0]+dx*j/count,a[1]+dy*j/count],q:Point=[a[0]+dx*(j+1)/count,a[1]+dy*(j+1)/count],x=(p[0]+q[0])/2,y=(p[1]+q[1])/2;
              const baseY=leveeBaseElevation(DEMO,currentElevation,p,q),wall=Math.max(.2,item.heightMm/1000-baseY),group=addAsset('levee_straight',x,y,1,container);
              if(group){group.position.y=baseY;group.rotation.y=-Math.atan2(dy,dx);group.scale.set(distance/count/10,wall/2.1,.85);riseDistance=Math.max(riseDistance,wall/2.1*3.3+1);}
            }
          }
        }else{
          const cells=interventionCells(DEMO,item),geometry=new THREE.BoxGeometry(9.8,.12,9.8),material=new THREE.MeshBasicMaterial({color:'#4d98ff',transparent:true,opacity:.25});
          for(const i of cells){const block=new THREE.Mesh(geometry,material);block.position.set(i%32*10-155,pointHeight(i%32*10+5,Math.floor(i/32)*10+5)+.14,Math.floor(i/32)*10-115);container.add(block);}
        }
        const animateRise=item.kind==='levee'&&interventionsInitialized&&previous?.signature!==signature&&latest.current.motionEnabled!==false;
        container.position.y=animateRise?-riseDistance:0;
        builtInterventions.set(item.id,{signature,terrain,group:container,kind:item.kind,start:performance.now(),fromY:container.position.y,progress:animateRise?0:1});
      }
      interventionsInitialized=true;
      if(changed)interventionBatch.rebuild();
      renderer.domElement.dataset.leveeCount=String(items.filter(i=>i.kind==='levee').length);
    };
    handle.setView=(reset=false)=>{
      const next=latest.current.viewMode??'perspective';
      controls.enableRotate=next!=='top'&&!latest.current.onPoint;controls.enablePan=!latest.current.onPoint;
      renderer.domElement.style.cursor=latest.current.onPoint?'crosshair':next==='top'?'grab':'';
      if(currentView===next&&!reset){controls.enabled=!latest.current.onPoint&&!cameraTransition;return;}
      const target=reset?new THREE.Vector3():controls.target.clone(),radius=reset?579:camera.position.distanceTo(controls.target);
      const offset=next==='top'?new THREE.Vector3(0,radius,.001):new THREE.Vector3(310,320,370).normalize().multiplyScalar(radius);
      currentView=next;renderer.domElement.dataset.view=next;
      cameraTransition={from:camera.position.clone(),to:target.clone().add(offset),fromTarget:controls.target.clone(),target,start:performance.now()};
      renderer.domElement.dataset.cameraTransition='moving';
      controls.enabled=false;handle.dirty=true;
    };
    handle.draw=()=>{
      disposeOwned(drawingGroup);drawingGroup.clear();hoverLine.visible=false;
      const points=latest.current.drawPoints??[];
      const vectors=points.map(([x,y])=>new THREE.Vector3(x-160,pointHeight(x,y)+.6,y-120));
      if(vectors.length){const material=new THREE.MeshBasicMaterial({color:'#2563eb',depthTest:false});
      for(const position of vectors){const dot=new THREE.Mesh(new THREE.SphereGeometry(1.5,12,8),material);dot.position.copy(position);dot.renderOrder=15;drawingGroup.add(dot);}}
      if(vectors.length>1){const path=latest.current.drawKind==='raise_area'&&vectors.length>2?[...vectors,vectors[0]]:vectors;const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(path),new THREE.LineBasicMaterial({color:'#2563eb',depthTest:false}));line.renderOrder=15;drawingGroup.add(line);}
      handle.setView();handle.dirty=true;
    };
    handle.select=()=>{
      const selected=DEMO.assets.find(a=>a.id===latest.current.selectedAsset);ring.visible=!!selected;if(selected)ring.position.set(selected.x-160,pointHeight(selected.x,selected.y)+.15,selected.y-120);
      disposeOwned(zoneGroup);zoneGroup.clear();const bounds=latest.current.zoneBounds;
      if(bounds){const[x0,y0,x1,y1]=bounds,points=[[x0,y0],[x1,y0],[x1,y1],[x0,y1],[x0,y0]].map(([x,y])=>new THREE.Vector3(x-160,13,y-120));const line=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:'#2563eb',depthTest:false,transparent:true,opacity:.85}));line.renderOrder=7;zoneGroup.add(line);}handle.dirty=true;
    };
    handle.update=()=>{
      const input=latest.current.previewInput??latest.current.run?.input??BASELINE_INPUT;let result;try{result=simulate(DEMO,input);}catch{return;}
      const nextTerrain=result.effectiveElevation.join(','),terrainChanged=nextTerrain!==terrainSignature;
      currentElevation=result.effectiveElevation;
      if(terrainChanged||terrainColor!==latest.current.layers.elevation){ground.geometry.dispose();ground.geometry=terrainGeometry(currentElevation,latest.current.layers.elevation);terrainColor=latest.current.layers.elevation;}
      if(terrainChanged){missingRegions=unknownRegions(DEMO,currentElevation);unknown.geometry.dispose();unknown.geometry=unknownGeometry(missingRegions);}
      vegetationBatch.group.visible=latest.current.layers.vegetation;
      liveInput=input;waterFrom=level;targetLevel=input.waterLevelMm/1000*EXAGGERATION;transitionStart=performance.now();
      if(latest.current.motionEnabled===false)level=targetLevel;
      refreshWater({...input,waterLevelMm:Math.round(level*1000/10)*10});
      renderer.domElement.dataset.waterLevelMm=String(input.waterLevelMm);water.material.uniforms.uWave.value=latest.current.motionEnabled===false?0:1;
      renderer.domElement.dataset.animation=latest.current.motionEnabled===false?'off':'on';
      if(terrainChanged||gridVisible!==latest.current.layers.grid){disposeOwned(gridGroup);gridGroup.clear();
      if(latest.current.layers.grid){
        const points:number[]=[];
        for(let i=0;i<768;i++){if(DEMO.domain[i]===2||DEMO.domain[i]===3)continue;const x=i%32*10-160,z=Math.floor(i/32)*10-120,h=pointHeight(x+165,z+125)+.05;points.push(x,h,z,x+10,h,z,x+10,h,z,x+10,h,z+10,x+10,h,z+10,x,h,z+10,x,h,z+10,x,h,z);}
        gridGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position',new THREE.Float32BufferAttribute(points,3)),new THREE.LineBasicMaterial({color:'#7396af',transparent:true,opacity:.35})));
      }gridVisible=latest.current.layers.grid;}
      if(terrainChanged){for(const parent of[buildings,vegetation,infrastructure])for(const obj of parent.children){obj.userData.fromY=obj.position.y;obj.userData.targetY=pointHeight(obj.userData.localX,obj.userData.localY);}placementsMoving=true;}
      for(const obj of buildings.children){const asset=DEMO.assets.find(a=>a.id===obj.userData.assetId);obj.visible=!!asset&&(asset.isPublicFacility?latest.current.layers.facilities:latest.current.layers.buildings);}
      if(terrainChanged||!roads.children.length)rebuildRoads();
      terrainSignature=nextTerrain;buildingBatch.update();updateInterventions();handle.select();handle.draw();
      const nextShadow=[nextTerrain,latest.current.layers.buildings,latest.current.layers.facilities,latest.current.layers.vegetation,latest.current.layers.interventions,JSON.stringify(input.interventions)].join('|');
      if(nextShadow!==shadowSignature){renderer.shadowMap.needsUpdate=true;shadowSignature=nextShadow;}handle.dirty=true;
    };
    const resize=()=>{
      const width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;
      fitDistrict(camera,controls.target,width,height,!!latest.current.immersive,innerWidth>800);renderer.setSize(width,height);handle.dirty=true;
    };
    const observer=new ResizeObserver(resize);observer.observe(host);resize();
    const animate=(time:number)=>{
      // A phase accumulator targets 60 FPS without the old 32 ms / 30 FPS cap.
      // Retain fractional time so 60/120/144 Hz displays do not halve the rate.
      frame=requestAnimationFrame(animate);if(document.hidden){lastRenderedAt=0;nextFrameAt=0;sampleStart=time;renderedFrames=0;frameIntervals=[];return;}
      const frameBudget=1000/60;if(time+.5<nextFrameAt)return;
      nextFrameAt=time-nextFrameAt>frameBudget?time+frameBudget:nextFrameAt+frameBudget;
      const motion=latest.current.motionEnabled!==false;
      if(budget.quality!==(latest.current.quality??'auto')){budget=new ResolutionBudget(devicePixelRatio,latest.current.quality??'auto');renderer.setPixelRatio(budget.ratio);handle.dirty=true;}
      const shadows=budget.quality!=='light'&&(budget.quality==='detail'||budget.ratio>=1);
      if(renderer.shadowMap.enabled!==shadows){renderer.shadowMap.enabled=shadows;renderer.shadowMap.needsUpdate=true;scene.traverse(object=>{if(object instanceof THREE.Mesh)for(const material of Array.isArray(object.material)?object.material:[object.material])material.needsUpdate=true;});handle.dirty=true;}
      let cameraMoving=false;
      if(cameraTransition){
        const progress=motion?Math.min(1,(time-cameraTransition.start)/650):1,ease=progress*progress*(3-2*progress);
        camera.position.lerpVectors(cameraTransition.from,cameraTransition.to,ease);controls.target.lerpVectors(cameraTransition.fromTarget,cameraTransition.target,ease);camera.lookAt(controls.target);cameraMoving=true;
        fitDistrict(camera,controls.target,host.clientWidth,host.clientHeight,!!latest.current.immersive,innerWidth>800);
        if(progress===1){cameraTransition=null;controls.enabled=!latest.current.onPoint;controls.update();}
      }
      const cameraState=cameraTransition?'moving':'idle';if(renderer.domElement.dataset.cameraTransition!==cameraState)renderer.domElement.dataset.cameraTransition=cameraState;
      const changed=cameraTransition?false:controls.update(),t=motion?Math.min(1,(time-transitionStart)/800):1,eased=t*t*(3-2*t);level=THREE.MathUtils.lerp(waterFrom,targetLevel,eased);water.material.uniforms.uLevel.value=level;
      unknown.material.uniforms.uLevel.value=latest.current.layers.inundation?level:-1000000;
      const renderedLevel=Math.round(level*1000/10)*10;
      if(renderedLevel!==lastBuiltLevel&&(time-lastHydrologyFrame>75||t===1)){refreshWater({...liveInput,waterLevelMm:renderedLevel});lastHydrologyFrame=time;}
      if(renderer.domElement.dataset.renderedWaterLevelMm!==String(renderedLevel))renderer.domElement.dataset.renderedWaterLevelMm=String(renderedLevel);
      if(placementsMoving){for(const parent of[buildings,vegetation,infrastructure])for(const obj of parent.children)if(obj.userData.targetY!==undefined)obj.position.y=THREE.MathUtils.lerp(obj.userData.fromY,obj.userData.targetY,eased);buildingBatch.update();vegetationBatch.update();infrastructureBatch.update();renderer.shadowMap.needsUpdate=true;if(t===1)placementsMoving=false;}
      let rising=false,riseProgress=1;
      for(const entry of builtInterventions.values())if(entry.kind==='levee'){
        if(entry.progress<1){entry.progress=motion?Math.min(1,(time-entry.start)/1400):1;entry.group.position.y=entry.fromY*Math.pow(1-entry.progress,3);rising=true;renderer.shadowMap.needsUpdate=true;}
        riseProgress=Math.min(riseProgress,entry.progress);
      }
      const riseValue=riseProgress.toFixed(3);if(renderer.domElement.dataset.leveeRiseProgress!==riseValue)renderer.domElement.dataset.leveeRiseProgress=riseValue;
      if(rising)interventionBatch.update();
      if(markersDirty||changed||cameraMoving||handle.dirty){for(let i=0;i<markerPositions.length;i++){markerMatrix.compose(markerPositions[i],camera.quaternion,markerScale);alerts.setMatrixAt(i,markerMatrix);}alerts.instanceMatrix.needsUpdate=true;alerts.computeBoundingSphere();markersDirty=false;}
      if(motion)water.material.uniforms.uTime.value=time*.001;
      const rendering=handle.dirty||changed||motion||t<1||rising||cameraMoving;
      if(rendering){
        if(lastRenderedAt&&motion)frameIntervals.push(time-lastRenderedAt);lastRenderedAt=time;
        renderer.render(scene,camera);renderedFrames++;handle.dirty=false;
      }else lastRenderedAt=0;
      const anchor=unknownAnchor.current,region=missingRegions[0];
      if(anchor&&region&&(rendering||anchor!==lastUnknownAnchor)){
        const p=unknownProjection.set(region.x-160,unknownMaskHeight(region.referenceM,latest.current.layers.inundation?level:-1000000),region.y-120).project(camera);
        const hidden=p.z< -1||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1;if(anchor.hidden!==hidden)anchor.hidden=hidden;
        const x=Math.round(Math.max(64,Math.min(host.clientWidth-64,(p.x+1)*host.clientWidth/2))),y=Math.round((1-p.y)*host.clientHeight/2);
        const position=`translate3d(${x}px,${y-10}px,0)`;
        if(position!==lastUnknownPosition||anchor!==lastUnknownAnchor){anchor.style.transform=position;lastUnknownPosition=position;lastUnknownAnchor=anchor;}
      }
      if(time-sampleStart>=1000){
        const continuous=motion&&renderedFrames>1,fpsValue=continuous?Math.round(renderedFrames*1000/(time-sampleStart)):null;
        setFps(fpsValue);renderer.domElement.dataset.fps=fpsValue===null?'paused':String(fpsValue);
        renderer.domElement.dataset.drawCalls=String(renderer.info.render.calls);renderer.domElement.dataset.triangles=String(renderer.info.render.triangles);
        renderer.domElement.dataset.pixelRatio=budget.ratio.toFixed(2);renderer.domElement.dataset.quality=budget.quality;
        renderer.domElement.dataset.frameSample=String(Math.round(time));
        if(frameIntervals.length&&budget.sample(frameIntervals.reduce((a,b)=>a+b,0)/frameIntervals.length,continuous&&!cameraMoving&&t===1&&!rising)){renderer.setPixelRatio(budget.ratio);handle.dirty=true;}
        sampleStart=time;renderedFrames=0;frameIntervals=[];
      }
    };frame=requestAnimationFrame(animate);
    const raycaster=new THREE.Raycaster();let down={x:0,y:0};const pointerDown=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
    const pointerRay=(e:MouseEvent)=>{const bounds=renderer.domElement.getBoundingClientRect();raycaster.setFromCamera(new THREE.Vector2((e.clientX-bounds.left)/bounds.width*2-1,-(e.clientY-bounds.top)/bounds.height*2+1),camera);};
    const click=(e:MouseEvent)=>{
      if(Math.hypot(e.clientX-down.x,e.clientY-down.y)>5||cameraTransition)return;pointerRay(e);
      if(latest.current.onPoint){const hit=raycaster.intersectObject(ground)[0];if(hit)latest.current.onPoint([Math.round(Math.min(320,Math.max(0,hit.point.x+160))*100)/100,Math.round(Math.min(240,Math.max(0,hit.point.z+120))*100)/100]);return;}
      const hits=raycaster.intersectObjects([...buildingBatch.group.children.filter(object=>object.visible),alerts]);
      const id=hits.map(pickedAssetId).find(Boolean);if(id)latest.current.onSelect(id);
    };
    const pointerMove=(e:PointerEvent)=>{
      const points=latest.current.drawPoints;if(!latest.current.onPoint||!points?.length)return;
      pointerRay(e);const hit=raycaster.intersectObject(ground)[0];hoverLine.visible=!!hit;
      if(hit){const[x,y]=points[points.length-1];hoverLine.geometry.dispose();hoverLine.geometry=new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x-160,pointHeight(x,y)+.65,y-120),hit.point.clone().add(new THREE.Vector3(0,.65,0))]);hoverLine.computeLineDistances();}handle.dirty=true;
    };
    const pointerLeave=()=>{hoverLine.visible=false;handle.dirty=true;};
    const lost=(event:Event)=>{event.preventDefault();latest.current.onUnavailable();};renderer.domElement.addEventListener('pointerdown',pointerDown);renderer.domElement.addEventListener('click',click);renderer.domElement.addEventListener('pointermove',pointerMove);renderer.domElement.addEventListener('pointerleave',pointerLeave);renderer.domElement.addEventListener('webglcontextlost',lost);
    handle.setView();handle.draw();
    setStatus('loading');void loadAssetLibrary().then(library=>{
      if(disposed)return;lib=library;
      DEMO.assets.forEach((asset,i)=>addAsset(asset.category==='health'?'clinic':asset.category==='school'?'school':asset.category==='residential'?i%7===0?'stilt_house':`house_0${i%3+1}`:'stilt_house',asset.x,asset.y,asset.category==='school'?.95:1.05,buildings,asset.id));
      library.placement.vegetation.forEach(item=>addAsset(item.asset,item.x,item.y,item.scale,vegetation,undefined,item.rotation));library.placement.infrastructure.forEach(item=>addAsset(item.asset,item.x,item.asset==='bridge'?87:item.y,item.scale,infrastructure,undefined,item.rotation));
      addAsset('road_straight',18,177,1,infrastructure);addAsset('road_junction',307,207,1,infrastructure);
      buildingBatch.rebuild();vegetationBatch.rebuild();infrastructureBatch.rebuild();
      renderer.shadowMap.needsUpdate=true;renderer.domElement.dataset.modelsLoaded=String(library.models.size);handle.update();setStatus('ready');
    }).catch(()=>{if(!disposed)setStatus('error');});
    return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();controls.dispose();renderer.domElement.removeEventListener('pointerdown',pointerDown);renderer.domElement.removeEventListener('click',click);renderer.domElement.removeEventListener('pointermove',pointerMove);renderer.domElement.removeEventListener('pointerleave',pointerLeave);renderer.domElement.removeEventListener('webglcontextlost',lost);disposeOwned(world);alertTexture.dispose();sun.shadow.dispose();renderer.dispose();renderer.forceContextLoss();renderer.domElement.remove();api.current=null;};
  },[attempt]);
  useEffect(()=>{const timer=setTimeout(()=>api.current?.update(),65);return()=>clearTimeout(timer);},[props.previewInput,props.run,props.layers,props.interventions,props.motionEnabled]);
  useEffect(()=>{api.current?.select();},[props.selectedAsset,props.zoneBounds]);
  useEffect(()=>{api.current?.setView();api.current?.draw();},[props.viewMode,props.onPoint,props.drawPoints,props.drawKind]);
  useEffect(()=>{const handle=api.current;if(handle){handle.camera.zoom=props.zoom;handle.camera.updateProjectionMatrix();handle.dirty=true;}},[props.zoom]);
  useEffect(()=>{api.current?.setView(true);},[props.cameraReset]);
  return <div className="terrain-scene" ref={hostRef} data-model-status={status}>
    {status==='ready'&&props.immersive&&!props.onPoint&&<div className="unknown-area-anchor" ref={unknownAnchor}>
      <button className="unknown-area-label" aria-label="Penjelasan area tanpa data elevasi" aria-expanded={unknownOpen} onClick={()=>setUnknownOpen(value=>!value)}><i aria-hidden="true"/>Elevasi kosong</button>
      {unknownOpen&&<div className="unknown-area-note" role="note"><button aria-label="Tutup penjelasan area tanpa data" onClick={()=>setUnknownOpen(false)}>×</button><strong>Data elevasi belum tersedia</strong><p>Status genangan pada area berarsir ({UNKNOWN_AREA_M2.toLocaleString('id-ID')} m²) belum dapat ditentukan.</p></div>}
    </div>}
    {status==='ready'&&<output className="scene-fps" aria-label="Performa peta" aria-live="off" title={`Kualitas ${QUALITY_LABELS[props.quality??'auto'].toLowerCase()} · FPS terukur saat animasi berjalan`}>{props.motionEnabled===false?'Animasi dijeda':fps===null?'Mengukur…':`${fps} FPS`}</output>}{status==='loading'&&<div className="model-loading" role="status"><span className="loading-bar"/><strong>Menata kawasan pesisir…</strong><span>Memuat aset Blender</span></div>}{status==='error'&&<div className="model-loading model-load-error" role="alert"><strong>Aset 3D belum dapat dimuat.</strong><span>Periksa koneksi atau gunakan peta 2D.</span><button className="button button-primary" onClick={()=>setAttempt(value=>value+1)}>Coba muat ulang model</button><button className="text-link" onClick={props.onUnavailable}>Gunakan mode 2D</button></div>}</div>;
}
