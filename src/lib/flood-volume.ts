import type { Dataset } from './types';
import type { WaterContactPatch } from './levee-contact';
import type {FloodFrame} from './flood-front';

export interface FloodVolumeData {
  positions: number[];
  ground: number[];
  top: number[];
  face: number[];
  wetCells: number;
  contactPatches: number;
  surface:number[];
  contactVertexStart:number;
}

/** Closed water boundary: surface, bed, shoreline sides, and submerged bed steps.
 * Geometry is in true metres. Top vertices are moved to the current water level
 * by the shader; bed vertices remain anchored to the effective DEM.
 */
export function floodVolume(dataset: Dataset, mask: number[], elevations: number[], showLandWater = true, contacts: WaterContactPatch[] = [],includeSea=true,frame?:FloodFrame,contactLevelMm=0): FloodVolumeData {
  const { width, height, cellSizeM: size } = dataset;
  const output: FloodVolumeData = { positions: [], ground: [], top: [], face: [], surface:[],wetCells: 0, contactPatches: showLandWater?contacts.length:0,contactVertexStart:0 };
  const wet = (i: number) => i >= 0 && i < width * height && ((includeSea&&dataset.domain[i] === 2) || (showLandWater && dataset.domain[i] === 1 && (frame?frame.fractions[i]>0:mask[i] === 2)));
  // Copernicus ocean pixels are flattened to zero, not measured bathymetry.
  // A shallow graphical sea base closes the 3D water volume without inventing
  // a bathymetric value in the dataset or in any land-depth calculation.
  const bed = (i: number) => dataset.domain[i]===2&&dataset.bathymetryAvailable===false?-2:(dataset.domain[i] === 2 ? dataset.elevations[i] : elevations[i]) / 1000;
  type Vertex = [number, number, number, number]; // x, z, bed elevation, follows surface
  let currentSurface=0;
  const quad = (vertices: Vertex[], face: number) => {
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [x, z, ground, top] = vertices[index];
      output.positions.push(x, ground, z); output.ground.push(ground); output.top.push(top); output.face.push(face);output.surface.push(currentSurface);
    }
  };
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    const i = row * width + column; if (!wet(i)) continue; output.wetCells++;
    let x = column * size - width * size / 2, z = row * size - height * size / 2,x1=x+size,z1=z+size;const y = bed(i),fraction=frame?.fractions[i]??1;
    currentSurface=(frame?.levels[i]??0)/1000;
    if(fraction<1){const parent=frame!.parents[i];if(parent===i-1)x1=x+size*fraction;else if(parent===i+1)x=x1-size*fraction;else if(parent===i+width)z=z1-size*fraction;else z1=z+size*fraction;}
    quad([[x,z,y,1],[x,z1,y,1],[x1,z1,y,1],[x1,z,y,1]], 0);
    quad([[x,z,y,0],[x1,z,y,0],[x1,z1,y,0],[x,z1,y,0]], 2);
    const edges: [number,number,number,number,number][] = [
      [x,z,x1,z,row ? i-width : -1],
      [x1,z,x1,z1,column < width-1 ? i+1 : -1],
      [x1,z1,x,z1,row < height-1 ? i+width : -1],
      [x,z1,x,z,column ? i-1 : -1],
    ];
    for (const [x0,z0,x1,z1,next] of edges) {
      if (!wet(next)||fraction<1||(frame&&(frame.fractions[next]<1||frame.levels[next]!==frame.levels[i]))) quad([[x0,z0,y,0],[x1,z1,y,0],[x1,z1,y,1],[x0,z0,y,1]],1);
      else if (bed(next) > y) quad([[x0,z0,y,0],[x1,z1,y,0],[x1,z1,bed(next),0],[x0,z0,bed(next),0]],1);
    }
  }
  output.contactVertexStart=output.ground.length;currentSurface=contactLevelMm/1000;
  if(showLandWater)for(const patch of contacts){
    const polygon=patch.polygon.map(([x,z])=>[x-width*size/2,z-height*size/2,patch.groundM] as const);
    const triangle=(indexes:number[],top:number,face:number)=>{for(const i of indexes){const[x,z,bed]=polygon[i];output.positions.push(x,bed,z);output.ground.push(bed);output.top.push(top);output.face.push(face);output.surface.push(currentSurface);}};
    for(let i=1;i<polygon.length-1;i++){triangle([0,i+1,i],1,0);triangle([0,i,i+1],0,2);}
    for(let i=0;i<polygon.length;i++){const a=polygon[i],b=polygon[(i+1)%polygon.length];quad([[a[0],a[1],a[2],0],[b[0],b[1],b[2],0],[b[0],b[1],b[2],1],[a[0],a[1],a[2],1]],1);}
  }
  return output;
}

export function alertElevation(groundM: number, heightM: number, waterM: number) {
  return Math.max(groundM + heightM, waterM) + 1.2;
}
