import { readFile,writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
// Reindex the flat-shaded Blender triangles and pack normals, colors and feature
// IDs. No lossy position quantization and no runtime decoder/texture dependency.
const path='public/models/eretan/settlement-v1.glb';
const original=await readFile(path),jsonLength=original.readUInt32LE(12);
const doc=JSON.parse(original.subarray(20,20+jsonLength).toString());
const binary=original.subarray(28+jsonLength);
const oldAccessors=doc.accessors,oldViews=doc.bufferViews;
const read=(index,i,component=0)=>{
  const accessor=oldAccessors[index],view=oldViews[accessor.bufferView];
  const count={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[accessor.type];
  const bytes={5126:4,5125:4,5123:2,5122:2,5121:1,5120:1}[accessor.componentType];
  const offset=(view.byteOffset??0)+(accessor.byteOffset??0)+i*(view.byteStride??count*bytes)+component*bytes;
  let value=accessor.componentType===5126?binary.readFloatLE(offset):accessor.componentType===5125?binary.readUInt32LE(offset):accessor.componentType===5123?binary.readUInt16LE(offset):accessor.componentType===5122?binary.readInt16LE(offset):binary.readUInt8(offset);
  if(accessor.normalized)value/=accessor.componentType===5121?255:65535;
  return value;
};
const chunks=[];let offset=0;doc.accessors=[];doc.bufferViews=[];
const append=(buffer,target,stride)=>{
  const padded=Buffer.alloc(Math.ceil(buffer.length/4)*4);buffer.copy(padded);chunks.push(padded);
  const id=doc.bufferViews.length;doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:buffer.length,target,...(stride?{byteStride:stride}:{})});offset+=padded.length;return id;
};
const accessor=(bufferView,byteOffset,componentType,type,count,extra={})=>{
  const id=doc.accessors.length;doc.accessors.push({bufferView,byteOffset,componentType,type,count,...extra});return id;
};
let uniqueTotal=0;
for(const mesh of doc.meshes)for(const primitive of mesh.primitives){
  const attrs=primitive.attributes,count=oldAccessors[attrs.POSITION].count;
  const unique=[],remap=[],seen=new Map(),min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<count;i++){
    const vertex=Buffer.alloc(24);
    for(let k=0;k<3;k++){
      const p=read(attrs.POSITION,i,k);vertex.writeFloatLE(p,k*4);min[k]=Math.min(min[k],p);max[k]=Math.max(max[k],p);
      vertex.writeInt8(Math.max(-127,Math.min(127,Math.round(read(attrs.NORMAL,i,k)*127))),12+k);
      vertex.writeUInt8(Math.max(0,Math.min(255,Math.round(read(attrs.COLOR_0,i,k)*255))),16+k);
    }
    vertex[19]=255;vertex.writeUInt16LE(Math.round(read(attrs._ASSET_INDEX,i)),20);vertex.writeUInt16LE(Math.round(read(attrs._GROUND_CELL,i))+1,22);
    const key=vertex.toString('base64');let id=seen.get(key);
    if(id===undefined){id=unique.length;unique.push(vertex);seen.set(key,id);}remap.push(id);
  }
  const indices=Array.from({length:oldAccessors[primitive.indices].count},(_,i)=>remap[read(primitive.indices,i)]);
  const view=append(Buffer.concat(unique),34962,24),n=unique.length;
  primitive.attributes={POSITION:accessor(view,0,5126,'VEC3',n,{min,max}),NORMAL:accessor(view,12,5120,'VEC3',n,{normalized:true}),COLOR_0:accessor(view,16,5121,'VEC4',n,{normalized:true}),_TERRA_META:accessor(view,20,5123,'VEC2',n)};
  const wide=n>65535,buffer=Buffer.alloc(indices.length*(wide?4:2));indices.forEach((value,i)=>wide?buffer.writeUInt32LE(value,i*4):buffer.writeUInt16LE(value,i*2));
  primitive.indices=accessor(append(buffer,34963),0,wide?5125:5123,'SCALAR',indices.length,{min:[0],max:[n-1]});uniqueTotal+=n;
}
doc.buffers=[{byteLength:offset}];doc.extensionsUsed=[...new Set([...(doc.extensionsUsed??[]),'KHR_mesh_quantization'])];doc.extensionsRequired=[...new Set([...(doc.extensionsRequired??[]),'KHR_mesh_quantization'])];
const json=Buffer.from(JSON.stringify(doc)),paddedJson=Buffer.alloc(Math.ceil(json.length/4)*4,32);json.copy(paddedJson);
const header=Buffer.alloc(20);header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+paddedJson.length+offset,8);header.writeUInt32LE(paddedJson.length,12);header.writeUInt32LE(0x4e4f534a,16);
const binaryHeader=Buffer.alloc(8);binaryHeader.writeUInt32LE(offset,0);binaryHeader.writeUInt32LE(0x004e4942,4);
const output=Buffer.concat([header,paddedJson,binaryHeader,...chunks]);await writeFile(path,output);
const manifestPath='public/models/eretan/settlement-manifest.json',manifest=JSON.parse(await readFile(manifestPath,'utf8'));
Object.assign(manifest,{bytes:output.length,sha256:createHash('sha256').update(output).digest('hex'),vertices:uniqueTotal,positionQuantization:false,packing:'indexed, normalized byte normals/colors, uint16 feature IDs'});
await writeFile(manifestPath,JSON.stringify(manifest,null,2));
console.log(`Blender settlement: ${(original.length/1024/1024).toFixed(2)} → ${(output.length/1024/1024).toFixed(2)} MiB; ${uniqueTotal} unique vertices; two draw meshes.`);
