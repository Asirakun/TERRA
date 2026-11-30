"""Source-aligned low-poly settlement. Run in an isolated background Blender.
Footprints come from OSM; roof/facade design is illustrative, not surveyed.
Exports two batched GLB meshes with deformation/picking attributes, plus .blend.
"""
import bpy, json, math, argparse, sys
from pathlib import Path
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

ROOT=Path(__file__).resolve().parents[2]
DATA=json.loads((ROOT/'public/data/eretan/dataset.json').read_text('utf8'))
MANIFEST=json.loads((ROOT/'public/data/manifest.json').read_text('utf8'))
STYLE=json.loads((ROOT/'assets/blender/eretan-style.json').read_text('utf8'))
OUT=ROOT/'public/models/eretan'; OUT.mkdir(parents=True,exist_ok=True)
NATIVE=ROOT/'assets/blender'; RENDERS=ROOT/'assets/renders'; RENDERS.mkdir(parents=True,exist_ok=True)
W=DATA['width']*DATA['cellSizeM']; H=DATA['height']*DATA['cellSizeM']; S=DATA['cellSizeM']

def linear(hex):
    values=[int(hex.lstrip('#')[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in values)
COLORS={k:linear(v) for k,v in STYLE.items() if isinstance(v,str) and v.startswith('#')}
def cell(p): return min(DATA['height']-1,max(0,int(p[1]//S)))*DATA['width']+min(DATA['width']-1,max(0,int(p[0]//S)))
def ground(p): return DATA['elevations'][cell(p)]/1000
def frame(points):
    candidates=[]
    for i,p in enumerate(points):
        q=points[(i+1)%len(points)]; angle=math.atan2(q[1]-p[1],q[0]-p[0]); c=math.cos(angle);s=math.sin(angle)
        u=[x*c+y*s for x,y in points];v=[-x*s+y*c for x,y in points]
        candidates.append(((max(u)-min(u))*(max(v)-min(v)),angle,max(u)-min(u),max(v)-min(v)))
    _,angle,du,dv=min(candidates)
    if du<dv: angle+=math.pi/2
    c=math.cos(angle);s=math.sin(angle);v=[-x*s+y*c for x,y in points]
    return c,s,(min(v)+max(v))/2,max(.1,(max(v)-min(v))/2)
def clip(points,c,s,mid,positive):
    result=[]
    for i,a in enumerate(points):
        b=points[(i+1)%len(points)];av=-a[0]*s+a[1]*c-mid;bv=-b[0]*s+b[1]*c-mid
        ai=av>=-1e-9 if positive else av<=1e-9;bi=bv>=-1e-9 if positive else bv<=1e-9
        if ai: result.append(a)
        if ai!=bi and abs(av-bv)>1e-10:
            t=av/(av-bv);result.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
    return result

class Batch:
    def __init__(self): self.vertices=[];self.faces=[];self.colors=[];self.assets=[];self.cells=[]
    def triangle(self,a,b,c,color,asset,ground_cells=(-1,-1,-1),up=False,out=None):
        # Website (x,elevation,south) -> Blender (east,north,elevation).
        verts=[Vector((p[0]-W/2,-p[1]+H/2,p[2])) for p in (a,b,c)]
        normal=(verts[1]-verts[0]).cross(verts[2]-verts[0])
        if normal.length<1e-9: return
        if (up and normal.z<0) or (out is not None and normal.dot(Vector((out[0],-out[1],0)))<0):
            verts[1],verts[2]=verts[2],verts[1];ground_cells=(ground_cells[0],ground_cells[2],ground_cells[1])
        start=len(self.vertices);self.vertices.extend(tuple(v) for v in verts);self.faces.append((start,start+1,start+2))
        self.colors.extend([color]*3);self.assets.extend([asset]*3);self.cells.extend(ground_cells)
    def quad(self,a,b,c,d,color,asset,ground_cells=(-1,-1,-1,-1),up=False,out=None):
        self.triangle(a,b,c,color,asset,ground_cells[:3],up,out)
        self.triangle(a,c,d,color,asset,(ground_cells[0],ground_cells[2],ground_cells[3]),up,out)

def add_house(batch,asset,index):
    points=[]
    for p in asset['footprint']:
        if not points or math.dist(points[-1],p)>.001: points.append(tuple(p))
    if math.dist(points[0],points[-1])<.001: points.pop()
    if len(points)<3: raise ValueError('Invalid footprint '+asset['source']['featureId'])
    base=max(ground((asset['x'],asset['y'])),*(ground(p) for p in points))
    height=asset['heightM'] or asset.get('visualHeightM',3)
    eaves=base+height*STYLE['eavesFraction'];ridge=base+height
    c,s,mid,half=frame(points)
    roof_y=lambda p:eaves+(ridge-eaves)*max(0,1-abs(-p[0]*s+p[1]*c-mid)/half)
    area=sum(points[i][0]*points[(i+1)%len(points)][1]-points[(i+1)%len(points)][0]*points[i][1] for i in range(len(points)))
    for i,a in enumerate(points):
        b=points[(i+1)%len(points)];av=-a[0]*s+a[1]*c-mid;bv=-b[0]*s+b[1]*c-mid
        edge=[a,b]
        if av*bv<0:
            t=av/(av-bv);edge.insert(1,(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t))
        for a,b in zip(edge,edge[1:]):
            dx=b[0]-a[0];dy=b[1]-a[1];sign=1 if area>0 else -1;out=(dy*sign,-dx*sign)
            band=base+min(.17,height*.08)
            batch.quad((*a,ground(a)),(*b,ground(b)),(*b,band),(*a,band),COLORS['foundation'],index,(cell(a),cell(b),-1,-1),out=out)
            batch.quad((*a,band),(*b,band),(*b,roof_y(b)),(*a,roof_y(a)),COLORS['wall'],index,out=out)
    vectors=[Vector((x,y,0)) for x,y in points]
    variation=.96+(index%7)*.015
    for triangle in tessellate_polygon([vectors]):
        source=[(vectors[p].x,vectors[p].y) if isinstance(p,int) else (p.x,p.y) for p in triangle]
        for positive,key in [(True,'roof'),(False,'roofShade')]:
            polygon=clip(source,c,s,mid,positive)
            for i in range(1,len(polygon)-1):
                a,b,d=polygon[0],polygon[i],polygon[i+1]
                batch.triangle((*a,roof_y(a)),(*b,roof_y(b)),(*d,roof_y(d)),tuple(min(1,v*variation) for v in COLORS[key]),index,up=True)
    # Three flat facade features, no textures, glass transparency or interior.
    a,b=max([(p,points[(i+1)%len(points)]) for i,p in enumerate(points)],key=lambda e:math.dist(*e))
    length=math.dist(a,b)
    if length<3 or height<2: return
    dx=(b[0]-a[0])/length;dy=(b[1]-a[1])/length;sign=1 if area>0 else -1;normal=(dy*sign,-dx*sign)
    def panel(center,w,z0,z1,key,offset):
        x=a[0]+dx*length*center+normal[0]*offset;y=a[1]+dy*length*center+normal[1]*offset
        p=(x-dx*w/2,y-dy*w/2);q=(x+dx*w/2,y+dy*w/2)
        batch.quad((*p,base+z0),(*q,base+z0),(*q,base+z1),(*p,base+z1),COLORS[key],index,out=normal)
    unit=min(1,height/3);door_width=min(.85,length*.17)
    panel(.5,door_width+.16,.16,1.86*unit,'frame',.015);panel(.5,door_width,.17,1.77*unit,'publicAccent' if asset['isPublicFacility'] else 'door',.025)
    if length>4:
        window_width=min(.92,length*.16)
        for t in [.20,.80]:
            panel(t,window_width,1.01*unit,1.83*unit,'frame',.015)
            panel(t,window_width-.16,1.10*unit,1.75*unit,'glass',.026)

def object_from_batch(name,batch,scene):
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(batch.vertices,[],batch.faces);mesh.update()
    attribute=mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    attribute.data.foreach_set('color',[x for rgb in batch.colors for x in (*rgb,1)])
    for name_attr,values in [('_ASSET_INDEX',batch.assets),('_GROUND_CELL',batch.cells)]:
        mesh.attributes.new(name=name_attr,type='FLOAT',domain='POINT').data.foreach_set('value',values)
    obj=bpy.data.objects.new(name,mesh);scene.collection.objects.link(obj)
    material=bpy.data.materials.get('TERRA_Vertex_Color')
    if not material:
        material=bpy.data.materials.new('TERRA_Vertex_Color');material.use_nodes=True;material.diffuse_color=(1,1,1,1)
        bsdf=material.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=.87
        vertex=material.node_tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Color'
        material.node_tree.links.new(vertex.outputs['Color'],bsdf.inputs['Base Color'])
    mesh.materials.append(material);return obj

scene=bpy.context.scene;scene.name='TERRA_Eretan_Source_Aligned'
for obj in list(scene.objects): bpy.data.objects.remove(obj,do_unlink=True)
scene.unit_settings.system='METRIC'
scene['datasetId']=DATA['id'];scene['datasetChecksum']=MANIFEST['checksum'];scene['assetCount']=len(DATA['assets']);scene['styleVersion']=STYLE['version']
scene['attribution']='© OpenStreetMap contributors, ODbL-1.0. produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved'
house_objects=[];summary=[]
for facility in [False,True]:
    batch=Batch()
    for index,asset in enumerate(DATA['assets']):
        if asset['isPublicFacility']==facility: add_house(batch,asset,index)
    obj=object_from_batch('Eretan_Facilities' if facility else 'Eretan_Houses',batch,scene);obj['facility']=facility
    house_objects.append(obj);summary.append({'name':obj.name,'triangles':len(batch.faces),'vertices':len(batch.vertices)})
bpy.ops.object.select_all(action='DESELECT')
for obj in house_objects: obj.select_set(True)
bpy.context.view_layer.objects.active=house_objects[0]
bpy.ops.export_scene.gltf(filepath=str(OUT/'settlement-v1.glb'),export_format='GLB',use_selection=True,export_extras=True,export_attributes=True,export_yup=True,export_normals=True,export_vertex_color='MATERIAL')

# The native scene includes the exact runtime road geometry for review in Blender.
road_path=ROOT/'release/blender-input/eretan-roads.json'
if road_path.exists():
    road=json.loads(road_path.read_text('utf8'));batch=Batch()
    for i in range(0,len(road['positions']),9):
        vertices=[road['positions'][i+j:i+j+3] for j in [0,3,6]]
        points=[(p[0]+W/2,p[2]+H/2,p[1]) for p in vertices]
        batch.triangle(*points,tuple(road['colors'][i:i+3]),-1,up=True)
    road_obj=object_from_batch('Eretan_Continuous_Roads',batch,scene)

terrain=Batch()
for row in range(DATA['height']):
    for col in range(DATA['width']):
        i=row*DATA['width']+col;x=col*S;y=row*S;z=DATA['elevations'][i]/1000
        color=linear('#b8c9aa') if DATA['domain'][i]==1 else linear('#5caac5')
        terrain.quad((x,y,z),(x+S,y,z),(x+S,y+S,z),(x,y+S,z),color,-1,up=True)
object_from_batch('Eretan_Reference_Terrain',terrain,scene)

def camera(name,center,extent):
    data=bpy.data.cameras.new(name);obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj)
    target=Vector(center);obj.location=target+Vector((extent*.65,-extent*.9,extent*.85));obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler();data.type='ORTHO';data.ortho_scale=extent;scene.camera=obj
camera('Eretan_Overview',(0,0,0),1100)
scene.world.color=(.8,.8,.8)
world=scene.world;world.use_nodes=True;world.node_tree.nodes['Background'].inputs['Color'].default_value=(.8,.88,1,1);world.node_tree.nodes['Background'].inputs['Strength'].default_value=.8
sun_data=bpy.data.lights.new('Eretan_Daylight','SUN');sun=bpy.data.objects.new('Eretan_Daylight',sun_data);scene.collection.objects.link(sun);sun.rotation_euler=(.4,-.5,-.3);sun_data.energy=2.4;sun_data.angle=.25
scene.render.engine='CYCLES';scene.cycles.samples=16;scene.cycles.use_denoising=True
scene.render.resolution_x=1200;scene.render.resolution_y=850;scene.render.resolution_percentage=100
scene.view_settings.view_transform='Standard';scene.render.image_settings.file_format='PNG'
bpy.ops.wm.save_as_mainfile(filepath=str(NATIVE/'terra_eretan_lowpoly.blend'),compress=True)
if '--render' in sys.argv:
    # A source-aligned neighbourhood detail makes the roof/facade budget visible.
    sample=min(DATA['assets'],key=lambda a:(a['x']-320)**2+(a['y']-600)**2)
    camera('Eretan_House_Detail',(sample['x']-W/2,H/2-sample['y'],ground((sample['x'],sample['y']))+1.5),65)
    scene.render.filepath=str(RENDERS/'eretan-lowpoly-detail.png');bpy.ops.render.render(write_still=True)
result={'blender':bpy.app.version_string,'datasetId':DATA['id'],'datasetChecksum':MANIFEST['checksum'],'style':STYLE['version'],'buildings':len(DATA['assets']),'meshes':summary,'bytes':(OUT/'settlement-v1.glb').stat().st_size}
(OUT/'settlement-manifest.json').write_text(json.dumps(result,indent=2),'utf8')
print('TERRA_ERETAN_RESULT '+json.dumps(result))
