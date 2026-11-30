import { mkdir,writeFile } from 'node:fs/promises';
import { ACTIVE_DATASET } from '../../src/lib/dataset';
import { createRealRoadGeometry } from '../../src/lib/real-roads';
async function main(){
  const {geometry}=createRealRoadGeometry(ACTIVE_DATASET,ACTIVE_DATASET.elevations);
  await mkdir('release/blender-input',{recursive:true});
  await writeFile('release/blender-input/eretan-roads.json',JSON.stringify({positions:Array.from(geometry.getAttribute('position').array),colors:Array.from(geometry.getAttribute('color').array)}));
  console.log(`Prepared ${geometry.getAttribute('position').count/3} road triangles for the native Blender scene.`);
  geometry.dispose();
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
