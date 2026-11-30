import { mkdir, writeFile } from 'node:fs/promises';
import { fromUrl } from 'geotiff';

const directory='release/real-data';await mkdir(directory,{recursive:true});
const headers={'User-Agent':'TERRA/1.0 (https://github.com/Asirakun/TERRA)'};
async function json(url){const response=await fetch(url,{headers,signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error(`Source HTTP ${response.status}: ${new URL(url).hostname}`);return response.json();}
async function save(name,data){await writeFile(`${directory}/${name}.json`,JSON.stringify(data));}
const osmUrl='https://api.openstreetmap.org/api/0.6/map.json?bbox=108.075,-6.332,108.09,-6.318';
const bmkgUrl='https://maritim.bmkg.go.id/marine2026-data/pelabuhan/XJ021.json';
const bpbdUrl='https://simpb.indramayukab.go.id/home/get_data_rambu';
const [osm,bmkg,bpbd]=await Promise.all([json(osmUrl),json(bmkgUrl),json(bpbdUrl)]);
if(!Array.isArray(osm.elements)||bmkg.code!=='XJ021'||!Array.isArray(bpbd))throw Error('Unexpected source schema.');
await Promise.all([save('osm-map',osm),save('tide',bmkg),save('bpbd',bpbd)]);
const url='https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_S07_00_E108_00_DEM/Copernicus_DSM_COG_10_S07_00_E108_00_DEM.tif';
const tiff=await fromUrl(url,{headers}),image=await tiff.getImage(),bounds=image.getBoundingBox(),res=image.getResolution();
const window=[Math.floor((108.075-bounds[0])/res[0]),Math.floor((-6.318-bounds[3])/res[1]),Math.ceil((108.09-bounds[0])/res[0]),Math.ceil((-6.332-bounds[3])/res[1])];
const array=await image.readRasters({window,interleave:true});
await save('copernicus-sample',{url,bounds,res,window,width:window[2]-window[0],height:window[3]-window[1],samples:Array.from(array)});
console.log(`Downloaded source snapshots: OSM ${osm.elements.length} elements, Copernicus ${array.length} samples, BMKG ${bmkg.code}, BPBD public locations. Raw responses stay in ignored release/real-data.`);
