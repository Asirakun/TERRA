"""Editable coastal world: smooth source-aligned terrain, organic trees,
palms, local power poles and cables. Scenery details are illustrative.
Run in isolated Blender; do not replace the user's open scene.
"""
import bpy, json, math, sys, hashlib
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[2]
D=json.loads((ROOT/'release/blender-input/eretan-world.json').read_text('utf8'))
OUT=ROOT/'public/models/eretan-world';OUT.mkdir(parents=True,exist_ok=True)
SCENE=bpy.context.scene
for obj in list(SCENE.objects):bpy.data.objects.remove(obj,do_unlink=True)
SCENE.name='TERRA_Eretan_Coastal_World';SCENE.unit_settings.system='METRIC'
for key in ['datasetId','datasetChecksum','version']:SCENE[key]=D[key]
SCENE['environmentDetails']='Trees, palms, utility poles and cables are illustrative, not surveyed.'
SCENE['surface']='OSM coastline + display-interpolated Copernicus DSM, metre scale 1:1.'

def collection(name):
    c=bpy.data.collections.new(name);SCENE.collection.children.link(c);return c
GROUND=collection('01_TERRAIN');HOUSES=collection('02_SOURCE_BUILDINGS');ROADS=collection('03_SOURCE_ROADS')
PLANTS=collection('04_ILLUSTRATIVE_TREES');POWER=collection('05_ILLUSTRATIVE_UTILITIES');LIB=collection('ASSET_LIBRARY')
def move(obj,c):
    for old in list(obj.users_collection):old.objects.unlink(obj)
    c.objects.link(obj);return obj
def linear(hex):
    a=[int(hex.lstrip('#')[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in a)
MAT=bpy.data.materials.new('TERRA_Natural_Vertex_Color');MAT.use_nodes=True;MAT.diffuse_color=(1,1,1,1)
bsdf=MAT.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Roughness'].default_value=.9
vertex=MAT.node_tree.nodes.new('ShaderNodeVertexColor');vertex.layer_name='Color';MAT.node_tree.links.new(vertex.outputs['Color'],bsdf.inputs['Base Color'])
MAT.use_backface_culling=False

def colored(obj,hex,smooth=False):
    rgb=linear(hex);obj.data.materials.clear();obj.data.materials.append(MAT)
    attr=obj.data.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',[v for _ in obj.data.vertices for v in (*rgb,1)])
    for p in obj.data.polygons:p.use_smooth=smooth
    return obj
def mesh(name,data,c,smooth=False):
    positions=data['positions'];verts=[(positions[i],-positions[i+2],positions[i+1]) for i in range(0,len(positions),3)]
    idx=data['indices'];faces=[tuple(idx[i:i+3]) for i in range(0,len(idx),3)]
    m=bpy.data.meshes.new(name);m.from_pydata(verts,[],faces);m.update()
    colors=data['colors'];attr=m.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',[v for i in range(0,len(colors),3) for v in (*colors[i:i+3],1)])
    if data.get('shores') is not None:m.attributes.new(name='_SHORE',type='FLOAT',domain='POINT').data.foreach_set('value',data['shores'])
    for p in m.polygons:p.use_smooth=smooth
    m.materials.append(MAT);o=bpy.data.objects.new(name,m);c.objects.link(o);return o
def cylinder(name,a,b,r1,r2,hex,vertices=8,smooth=False):
    delta=Vector(b)-Vector(a);bpy.ops.mesh.primitive_cone_add(vertices=vertices,radius1=r1,radius2=r2,depth=delta.length,location=(Vector(a)+Vector(b))/2)
    o=bpy.context.object;o.name=name;o.rotation_euler=delta.to_track_quat('Z','Y').to_euler();return colored(o,hex,smooth)
def cube(name,location,scale,hex):
    bpy.ops.mesh.primitive_cube_add(size=1,location=location);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return colored(o,hex)
def crown(name,location,scale,hex):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=8,ring_count=4,radius=1,location=location);o=bpy.context.object;o.name=name;o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);return colored(o,hex,True)
def join(parts,name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:o.select_set(True)
    bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();o=bpy.context.object;o.name=name
    # Keep every kit origin on ground level for instancing in both Blender/web.
    SCENE.cursor.location=(0,0,0);bpy.ops.object.origin_set(type='ORIGIN_CURSOR');move(o,LIB);return o

terrain=mesh('Eretan_Smooth_Coastal_Terrain',D['terrain'],GROUND,True);terrain['kind']='terrain'
tree=join([cylinder('Trunk',(0,0,0),(0,0,3.8),.28,.19,'#8a7657',7,True),cylinder('Branch',(0,0,2.5),(1.1,.1,4.5),.14,.07,'#8a7657',6,True),crown('Crown',(0,0,4.7),(2.65,2.35,2.45),'#608a58'),crown('Crown_Side',(1.15,.1,4.4),(1.9,1.9,1.85),'#749b62')],'Tropical_Tree')
palm_parts=[]
for i in range(5):
    a=(.65*(i/5)**1.5,0,i*1.7);b=(.65*((i+1)/5)**1.5,0,(i+1)*1.7)
    palm_parts.append(cylinder('Palm_Trunk',a,b,.23-i*.018,.23-(i+1)*.018,'#a58b65',7,True))
for i in range(8):
    angle=i*math.tau/8;dx,dy=math.cos(angle),math.sin(angle);nx,ny=-dy,dx
    verts=[(.65,0,8.5),(.65+dx*1.8+nx*.43,dy*1.8+ny*.43,9.0),(.65+dx*1.8-nx*.43,dy*1.8-ny*.43,9.0),(.65+dx*3.6,dy*3.6,7.8)]
    m=bpy.data.meshes.new('Palm_Frond');m.from_pydata(verts,[],[(0,1,2),(1,3,2)]);m.update();o=bpy.data.objects.new('Palm_Frond',m);LIB.objects.link(o)
    palm_parts.append(colored(o,'#5f8a65' if i%2 else '#769b6a',True))
palm=join(palm_parts,'Coastal_Palm')
pole_parts=[cylinder('Concrete_Pole',(0,0,0),(0,0,8.7),.125,.085,'#c3c9c7',8,True),cylinder('Pole_Base',(0,0,0),(0,0,.32),.22,.18,'#a6b5b4',8),cube('Crossarm',(0,0,8.2),(2.2,.17,.17),'#829391')]
for x in [-.86,0,.86]:pole_parts.append(cylinder('Insulator',(x,0,8.28),(x,0,8.56),.115,.105,'#61828e',6))
pole_parts.extend([cylinder('Brace',(0,0,7.65),(.8,0,8.15),.035,.035,'#8e9c99',6),cylinder('Brace',(0,0,7.65),(-.8,0,8.15),.035,.035,'#8e9c99',6)])
pole=join(pole_parts,'Coastal_Utility_Pole')

modules={'terrain':terrain,'tree':tree,'palm':palm,'pole':pole};manifest=[]
for key,obj in modules.items():
    bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
    path=OUT/(key+'.glb');bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_extras=True,export_attributes=True,export_normals=True,export_yup=True,export_vertex_color='MATERIAL')
    obj.data.calc_loop_triangles();content=path.read_bytes();manifest.append({'id':key,'url':'/models/eretan-world/'+key+'.glb','triangles':len(obj.data.loop_triangles),'bytes':len(content),'sha256':hashlib.sha256(content).hexdigest()})
LIB.hide_render=True;LIB.hide_viewport=True
# Terrain is visible in the world, so move it out of the hidden kit collection.
terrain.hide_render=False
for i,p in enumerate(D['layout']['placements']):
    original=modules[p['kind']];o=bpy.data.objects.new(f"{p['kind']}_{i:03d}_ILLUSTRATIVE",original.data);(POWER if p['kind']=='pole' else PLANTS).objects.link(o)
    o.location=(p['x']-480,360-p['y'],D['placementHeights'][i]);o.scale=(p['scale'],)*3;o.rotation_euler=original.rotation_euler.copy();o.rotation_euler.z-=p['rotation'];o['provenance']='illustrative'
for item in D['buildings']:mesh(item['name'],item,HOUSES)
mesh('OSM_Continuous_Roads',D['roads'],ROADS)
for i,(a,b) in enumerate(D['layout']['wires']):
    dx,dy=b[0]-a[0],b[1]-a[1];length=math.hypot(dx,dy);za,zb=D['wireHeights'][i]
    for side in [-.86,.86]:
        curve=bpy.data.curves.new('Overhead_Cable','CURVE');curve.dimensions='3D';curve.resolution_u=1;curve.bevel_depth=.035;curve.bevel_resolution=0
        path=curve.splines.new('POLY');path.points.add(8)
        for j,p in enumerate(path.points):
            t=j/8;x=a[0]+dx*t-dy/length*side;y=a[1]+dy*t+dx/length*side;z=za*(1-t)+zb*t+8.56-.55*math.sin(t*math.pi)
            p.co=(x-480,360-y,z,1)
        o=bpy.data.objects.new('Illustrative_Overhead_Cable',curve);POWER.objects.link(o)
        material=bpy.data.materials.get('Cable_Charcoal')
        if not material:
            material=bpy.data.materials.new('Cable_Charcoal');material.use_nodes=True;material.diffuse_color=(*linear('#43575a'),1);material.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=material.diffuse_color
        curve.materials.append(material)

# A clipped preview ocean reaches the mapped coastline rather than hovering.
raw=D['terrain'];verts=[];faces=[];idx=raw['indices'];pos=raw['positions'];shores=raw['shores']
for i in range(0,len(idx),3):
    ids=idx[i:i+3];poly=[(pos[j*3],-pos[j*3+2],shores[j]) for j in ids];out=[]
    for j,a in enumerate(poly):
        b=poly[(j+1)%3];inside=a[2]<=0;other=b[2]<=0
        if inside:out.append((a[0],a[1],0))
        if inside!=other:
            t=a[2]/(a[2]-b[2]);out.append((a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,0))
    if len(out)>2:
        start=len(verts);verts.extend(out)
        for j in range(1,len(out)-1):faces.append((start,start+j,start+j+1))
m=bpy.data.meshes.new('Coastal_Ocean_Preview');m.from_pydata(verts,[],faces);m.update();o=bpy.data.objects.new('Coastal_Ocean_Preview',m);GROUND.objects.link(o)
water=bpy.data.materials.new('TERRA_Blue_Water');water.use_nodes=True;water.diffuse_color=(*linear('#62afcb'),1)
bsdf=water.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=water.diffuse_color;bsdf.inputs['Roughness'].default_value=.3;bsdf.inputs['Metallic'].default_value=.1;m.materials.append(water)
SCENE.world.use_nodes=True;SCENE.world.node_tree.nodes['Background'].inputs['Color'].default_value=(.8,.9,1,1);SCENE.world.node_tree.nodes['Background'].inputs['Strength'].default_value=.85
sun_data=bpy.data.lights.new('Coastal_Daylight','SUN');sun=bpy.data.objects.new('Coastal_Daylight',sun_data);SCENE.collection.objects.link(sun);sun.rotation_euler=(.4,-.5,-.3);sun_data.energy=2.2;sun_data.angle=.2
cam_data=bpy.data.cameras.new('Eretan_World_Overview');cam=bpy.data.objects.new('Eretan_World_Overview',cam_data);SCENE.collection.objects.link(cam);cam.location=(760,-1000,1050);cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();cam_data.type='ORTHO';cam_data.ortho_scale=1400;cam_data.clip_end=20000;SCENE.camera=cam
SCENE.render.engine='CYCLES';SCENE.cycles.samples=16;SCENE.cycles.use_denoising=True;SCENE.render.threads_mode='FIXED';SCENE.render.threads=6
SCENE.render.resolution_x=1400;SCENE.render.resolution_y=1000;SCENE.render.resolution_percentage=100;SCENE.view_settings.view_transform='Standard';SCENE.render.image_settings.file_format='PNG'
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'assets/blender/terra_eretan_world.blend'),compress=True)
if '--render' in sys.argv:
    SCENE.render.filepath=str(ROOT/'assets/renders/eretan-world-overview.png');bpy.ops.render.render(write_still=True)
    candidates=[p for p in D['layout']['placements'] if p['kind']=='pole' and 150<p['x']<750 and 300<p['y']<650]
    trees=[p for p in D['layout']['placements'] if p['kind']!='pole']
    p=min(candidates,key=lambda p:min(math.hypot(p['x']-t['x'],p['y']-t['y']) for t in trees))
    target=Vector((p['x']-480,360-p['y'],3));cam.location=target+Vector((35,-48,44));cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();cam_data.ortho_scale=65
    SCENE.render.filepath=str(ROOT/'assets/renders/eretan-world-detail.png');bpy.ops.render.render(write_still=True)
result={'version':D['version'],'datasetId':D['datasetId'],'datasetChecksum':D['datasetChecksum'],'blender':bpy.app.version_string,'models':manifest,'trees':sum(p['kind']!='pole' for p in D['layout']['placements']),'poles':sum(p['kind']=='pole' for p in D['layout']['placements']),'wireSpans':len(D['layout']['wires']),'detailsProvenance':'illustrative'}
(OUT/'manifest.json').write_text(json.dumps(result,indent=2),'utf8');print('TERRA_WORLD_RESULT '+json.dumps(result))
