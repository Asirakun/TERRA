"""TERRA reproducible asset kit. Run with Blender 5.3 --background --factory-startup.
Only TERRA-owned scenes/collections/files are created. No external models/textures.
Blender Z-up metres exports to glTF Y-up metres; local website y maps to world +Z.
"""
import bpy, math, json, random, argparse, sys
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'models' / 'terra'
NATIVE = ROOT / 'assets' / 'blender'
RENDERS = ROOT / 'assets' / 'renders'
for folder in (OUT, NATIVE, RENDERS): folder.mkdir(parents=True, exist_ok=True)
DATA = json.loads((ROOT / 'public/data/synthetic-1.0.0.json').read_text('utf8'))
SCENE_INPUT = json.loads((NATIVE / 'scene-input.json').read_text('utf8'))
SEED = 9041
RNG = random.Random(SEED)
PALETTE = {'white':'F7FAFD','roof':'BFDBFE','blue':'2563EB','glass':'42657E',
           'concrete':'D7E2EB','sage':'91B49A','leaf':'AEC887','leaf_dark':'6D9B75',
           'water':'9EDCF2','sand':'E9D9BC','soil':'C8B699','road':'929EAE',
           'wood':'A18B75','metal':'91A6B9','red':'EB6A6A','navy':'173768'}
MATS = {}
def material(key):
    if key in MATS: return MATS[key]
    c = PALETTE[key]
    rgb = [int(c[i:i+2],16)/255 for i in (0,2,4)]
    # Hex is sRGB; Principled inputs are scene linear.
    rgb = [(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in rgb]
    m=bpy.data.materials.new('TERRA_'+key); m.use_nodes=True
    bsdf=next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value=(*rgb,1)
    bsdf.inputs['Roughness'].default_value=.72 if key!='water' else .28
    bsdf.inputs['Metallic'].default_value=.15 if key=='metal' else 0
    m.diffuse_color=(*rgb,1); MATS[key]=m
    return m

def new_scene(name):
    if bpy.data.scenes.get(name): bpy.data.scenes.remove(bpy.data.scenes[name])
    s=bpy.data.scenes.new(name); bpy.context.window.scene=s
    s.unit_settings.system='METRIC'; s.unit_settings.scale_length=1
    s.world=bpy.data.worlds.new(name+'_World'); s.world.use_nodes=True
    bg=next(n for n in s.world.node_tree.nodes if n.type=='BACKGROUND')
    bg.inputs['Color'].default_value=(1,1,1,1); bg.inputs['Strength'].default_value=.8
    s.render.resolution_percentage=100
    try: s.render.engine='CYCLES'; s.cycles.samples=20; s.cycles.use_denoising=True
    except TypeError: s.render.engine='BLENDER_EEVEE'
    try: s.view_settings.view_transform='Standard'
    except TypeError: pass
    s.render.image_settings.file_format='PNG'; s.render.film_transparent=False
    return s

CURRENT=None
def link(obj):
    for c in list(obj.users_collection): c.objects.unlink(obj)
    CURRENT.objects.link(obj)
    return obj
def finish(obj,name,key,bevel=0):
    obj.name=name; link(obj); obj.data.materials.append(material(key))
    if bevel:
        modifier=obj.modifiers.new('Soft edges','BEVEL'); modifier.width=bevel; modifier.segments=1
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj
def box(name,loc,size,key,bevel=.035):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object
    o.scale=size; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,key,bevel)
def cyl(name,loc,radius,depth,key,vertices=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc)
    return finish(bpy.context.object,name,key)
def rod(name,a,b,radius,key,vertices=8):
    a,b=Vector(a),Vector(b); o=cyl(name,(a+b)/2,radius,(b-a).length,key,vertices)
    o.rotation_euler=(b-a).to_track_quat('Z','Y').to_euler(); return o
def leaf(name,loc,scale,key='leaf',sub=1):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=loc)
    o=bpy.context.object; o.scale=scale; return finish(o,name,key)
def mesh(name,verts,faces,key):
    m=bpy.data.meshes.new(name); m.from_pydata(verts,[],faces); m.update()
    o=bpy.data.objects.new(name,m); CURRENT.objects.link(o); m.materials.append(material(key)); return o
def roof(width,depth,z,height,hip=False):
    x,y=width/2,depth/2
    if hip:
        vs=[(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z),(-x*.35,0,z+height),(x*.35,0,z+height)]
        faces=[(0,1,5,4),(1,2,5),(2,3,4,5),(3,0,4),(3,2,1,0)]
    else:
        vs=[(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z),(-x,0,z+height),(x,0,z+height)]
        faces=[(0,1,5,4),(4,5,2,3),(0,4,3),(1,2,5),(0,3,2,1)]
    mesh('Roof',vs,faces,'roof')
    # Thin roof seams follow the actual roof plane.
    for ix in range(1,7):
        xx=-x+width*ix/7
        peak=height*min(1,(x-abs(xx))/(x*.65)) if hip else height
        shoulder=y*(1-peak/height) if hip else 0
        rod('Roof seam',(xx,-y,z+.025),(xx,-shoulder,z+peak+.025),.014,'roof',6)
        if shoulder>.001:rod('Roof seam',(xx,-shoulder,z+peak+.025),(xx,shoulder,z+peak+.025),.014,'roof',6)
        rod('Roof seam',(xx,shoulder,z+peak+.025),(xx,y,z+.025),.014,'roof',6)
    ridge=x*.35 if hip else x
    rod('Ridge',(-ridge,0,z+height),(ridge,0,z+height),.055,'roof')
def window(x,y,z,width=1.25,height=1.55,side=False):
    if not side:
        box('Window frame',(x,y,z),(width+.18,.13,height+.18),'white',.015)
        box('Window glass',(x,y-.08,z),(width,.06,height),'glass',0)
        box('Mullion',(x,y-.12,z),(.055,.04,height),'concrete',0)
        box('Mullion',(x,y-.12,z),(width,.04,.055),'concrete',0)
    else:
        box('Window frame',(x,y,z),(.13,width+.18,height+.18),'white',.015)
        box('Window glass',(x+.08,y,z),(.06,width,height),'glass',0)
        box('Mullion',(x+.12,y,z),(.04,.055,height),'concrete',0)
def steps(x,y,z,count=3,width=2.2,depth=.5,rise=.23):
    for i in range(count): box('Step',(x,y+i*depth,z+rise*(i+1)/2),(width,depth+.03,rise*(i+1)),'concrete')
def planter(x,y,z=0):
    box('Planter',(x,y,z+.22),(1.5,.65,.45),'concrete')
    for j in range(3): leaf('Shrub',(x-.45+j*.45,y,z+.7),(.32,.28,.55),'sage')
def house(variant=0,stilt=False):
    w=7.8 if variant!=2 else 8.8; d=6.2; floor=2.5 if stilt else .65
    if stilt:
        for x in (-3,0,3):
            for y in (-2.4,2.4):
                box('Footing',(x,y,.2),(.85,.85,.4),'concrete')
                box('Pier',(x,y,1.4),(.42,.42,2.7),'wood')
        box('Raised floor',(0,-.45,floor),(w+.5,d+1.2,.35),'concrete')
    else: box('Foundation',(0,0,.25),(w+.7,d+.7,.5),'concrete')
    box('House shell',(0,0,floor+1.9),(w,d,3.8),'white')
    roof(w+.8,d+1.0,floor+3.9,1.8+variant*.2,hip=variant==0)
    for x in (-2.3,2.3): window(x,-d/2-.03,floor+2.1)
    for y in (-1.5,1.1): window(w/2+.02,y,floor+2.1,side=True)
    box('Door',(0,-d/2-.09,floor+1.35),(1.35,.14,2.65),'glass')
    cyl('Door handle',(.42,-d/2-.2,floor+1.4),.06,.12,'metal',8).rotation_euler.x=math.pi/2
    canopy=box('Porch canopy',(0,-d/2-1.05,floor+2.9),(3.6,2.4,.2),'roof')
    canopy.rotation_euler.x=.08
    for x in (-1.55,1.55): box('Porch post',(x,-d/2-1.9,floor+1.35),(.15,.15,2.7),'concrete')
    if stilt:
        steps(3.4,-6.3,0,10,1.45,.32,.25)
        rod('Stair rail',(2.6,-6.3,1.1),(2.6,-3.2,3.6),.045,'white')
        for i in range(11): box('Balustrade',(-3.5+i*.53,-4.05,floor+.65),(.09,.09,1.2),'white',0)
        box('Handrail',(-.85,-4.05,floor+1.25),(5.6,.14,.13),'white')
    else:
        steps(0,-4.75,0); planter(-3.8,-2.9); planter(3.8,2.9)
def clinic():
    box('Foundation',(0,0,.25),(12,8.6,.5),'concrete')
    box('Clinic shell',(0,0,2.55),(10.8,7.4,4.6),'white')
    box('Roof trim',(0,0,4.95),(11.3,7.9,.26),'blue')
    box('Roof slab',(0,0,5.15),(10.8,7.4,.18),'concrete')
    for x in (-5.2,5.2): box('Parapet',(x,0,5.45),(.18,7.4,.6),'white')
    box('Parapet',(0,3.6,5.45),(10.5,.18,.6),'white')
    box('Entrance tower',(0,-3.4,4.25),(4.4,1,4.2),'white')
    box('Sign trim',(0,-4,6.4),(4.8,.18,.2),'blue')
    box('Health cross horizontal',(0,-3.98,5.3),(1.8,.18,.55),'blue')
    box('Health cross vertical',(0,-3.98,5.3),(.55,.18,1.8),'blue')
    box('Entry canopy',(0,-4.6,3.15),(4.6,2.6,.26),'blue')
    for x in (-1.95,1.95): box('Entry post',(x,-5.55,1.75),(.25,.25,2.8),'white')
    for x in (-.65,.65): window(x,-4.0,1.65,1.15,2.45)
    for x in (-3.7,3.7): window(x,-3.75,2.45,1.75,2)
    for y in (-1.8,1.2): window(5.45,y,2.45,1.6,2,True)
    steps(-.6,-6.7,0,3,3.0,.45,.18)
    ramp=box('Accessible ramp',(3.7,-5.3,.34),(2.0,3.4,.24),'concrete'); ramp.rotation_euler.x=.16
    for x in (2.65,4.75):
        rod('Ramp handrail',(x,-6.9,1.1),(x,-3.65,1.65),.045,'metal')
        for y in (-6.7,-5.2,-3.8): box('Ramp post',(x,y,.85),(.07,.07,1.3),'metal',0)
    planter(-5,-4.7); planter(5,3)
def school():
    box('School foundation',(0,0,.24),(16,8.3,.48),'concrete')
    box('School shell',(0,0,2.3),(15,6.5,4.2),'white')
    roof(16,7.4,4.6,2.05)
    for x in (-5.8,-3.3,3.3,5.8): window(x,-3.3,2.4,1.7,1.6)
    box('Entry door',(0,-3.35,1.6),(2.2,.15,2.8),'glass')
    box('Entry canopy',(0,-4.1,3.8),(3.9,2.4,.22),'roof')
    steps(0,-5.8,0,2,3.2,.6,.24)
    rod('Flag pole',(-6,-5,.3),(-6,-5,7.1),.055,'metal')
    mesh('Indonesian flag red',[(-5.95,-5,6.9),(-4.3,-5.1,6.65),(-4.3,-5.1,6.25),(-5.95,-5,6.5)],[(0,1,2,3)],'red')
    mesh('Indonesian flag white',[(-5.95,-5,6.5),(-4.3,-5.1,6.25),(-4.3,-5.1,5.85),(-5.95,-5,6.1)],[(0,1,2,3)],'white')
    planter(5.3,-4); planter(-4.6,3.4)
def tree(variant=0,mangrove=False):
    h=5.6+variant*.9
    rod('Trunk',(0,0,.5 if mangrove else 0),(0,0,h*.8),.28,'wood')
    for j,ang in enumerate((.2,2.4,4.4)):
        dx,dy=math.cos(ang),math.sin(ang)
        rod('Branch',(0,0,h*.42),(dx*1.5,dy*1.5,h*.85),.16,'wood')
        leaf('Crown',(dx*1.5,dy*1.5,h*.9),(2.0,1.9,1.7),'leaf' if j%2 else 'sage',2 if variant==1 else 1)
    leaf('Crown',(0,0,h+1),(2.3,2.1,2),'leaf',2 if variant==1 else 1)
    if mangrove:
        for j in range(7):
            a=j*math.tau/7
            rod('Stilt root',(0,0,2.0),(math.cos(a)*1.65,math.sin(a)*1.65,0),.1,'wood')
    else:
        for j in range(3): leaf('Understory',(math.cos(j*2.1),math.sin(j*2.1),.35),(.45,.28,.6),'sage')
def levee(corner=False):
    def segment(x,y,angle=0):
        vs=[(-5,-1.9,0),(5,-1.9,0),(5,1.9,0),(-5,1.9,0),(-5,-.8,2.1),(5,-.8,2.1),(5,.8,2.1),(-5,.8,2.1)]
        vs=[(vx*math.cos(angle)-vy*math.sin(angle)+x,vx*math.sin(angle)+vy*math.cos(angle)+y,vz) for vx,vy,vz in vs]
        mesh('Sloped seawall',vs,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7),(3,2,1,0)],'concrete')
        for xx in (-4,0,4):
            px,py=xx*math.cos(angle)+x,xx*math.sin(angle)+y
            box('Guard post',(px,py,2.7),(.18,.18,1.2),'white')
        rod('Blue rail',(-5*math.cos(angle)+x,-5*math.sin(angle)+y,3.2),(5*math.cos(angle)+x,5*math.sin(angle)+y,3.2),.08,'blue')
    segment(0,0)
    if corner: segment(5,5,math.pi/2)
def sluice():
    for x in (-2.9,2.9): box('Gate abutment',(x,0,1.4),(1.3,3.8,2.8),'concrete')
    for x in (-2.2,2.2): box('Gate frame',(x,0,3.2),(.28,.4,5.4),'blue')
    box('Head beam',(0,0,5.9),(5.1,.65,.55),'blue')
    panel=box('gate_panel',(0,0,1.45),(4.1,.22,2.7),'blue'); panel['animated_part']='gate_lift'
    for z in (.6,1.3,2.0,2.6): box('Gate stiffener',(0,-.2,z),(4,.12,.1),'roof')
    rod('Spindle',(0,0,2.5),(0,0,6.8),.09,'metal')
    bpy.ops.mesh.primitive_torus_add(major_segments=16,minor_segments=6,location=(0,0,6.8),major_radius=.62,minor_radius=.07)
    finish(bpy.context.object,'gate_wheel','blue')
    rod('Wheel spoke',(-.6,0,6.8),(.6,0,6.8),.045,'blue')
    rod('Wheel spoke',(0,-.6,6.8),(0,.6,6.8),.045,'blue')
def pump():
    box('Pump plinth',(0,0,.25),(7.8,5.2,.5),'concrete')
    for x in (-3.1,3.1): box('Shelter post',(x,1.4,2.5),(.18,.18,4.5),'white')
    box('Shelter roof',(0,0,5.0),(8.5,5.7,.22),'blue')
    body=cyl('Motor',(0,0,1.5),.95,2.7,'blue',16); body.rotation_euler.x=math.pi/2
    for y in (-1.25,-.8,-.35,.1,.55):
        ring=cyl('Motor fins',(0,y,1.5),1.02,.08,'roof',16); ring.rotation_euler.x=math.pi/2
    rod('Intake pipe',(0,-1.5,1.5),(0,-3.5,1.5),.38,'metal',12)
    rod('Intake down',(0,-3.5,1.5),(0,-3.5,0),.38,'metal',12)
    rod('Outlet pipe',(1,0,1.2),(3.5,0,1.2),.32,'metal',12)
    box('Electrical cabinet',(-2,1.3,1.5),(1.3,.8,2.2),'white')
    mesh('Power mark',[(-2.1,.85,2.25),(-2.45,.85,1.6),(-2.1,.85,1.6),(-2.25,.85,1.1),(-1.7,.85,1.8),(-2,.85,1.8)],[(0,1,2,3,4,5)],'blue')
def retention():
    box('Basin floor',(0,0,.15),(13,9,.3),'sand')
    for y in (-4,4): box('Grass embankment',(0,y,.7),(13,1.6,1.4),'sage',.35)
    for x in (-6,6): box('Grass embankment',(x,0,.7),(1.6,7,1.4),'sage',.35)
    box('retention_water',(0,0,.55),(10.4,6.4,.06),'water',0)
    for x,y in ((-5,-4),(5,4)):
        box('Culvert',(x,y,.55),(2.0,1.8,1.1),'concrete')
        box('Culvert opening',(x,y-.92,.55),(1.1,.035,.65),'glass',0)
    for x in (-3,0,3): planter(x,4.5,.9)
def road(junction=False):
    box('Road foundation',(0,0,.1),(12,9,.2),'concrete')
    box('Asphalt',(0,0,.25),(12,6,.18),'road',0)
    for y in (-3.75,3.75): box('Sidewalk',(0,y,.35),(12,1.5,.3),'concrete',0)
    for x in (-4.5,0,4.5): box('Lane marking',(x,0,.36),(2.6,.12,.03),'white',0)
    if junction:
        box('Cross road',(0,0,.37),(5.8,9,.12),'road',0)
        for i in range(5): box('Crosswalk',(-1.9+i*.95,-2.8,.45),(.45,1.25,.025),'white',0)
    rod('Lamp pole',(-4.3,3.8,.45),(-4.3,3.8,6),.08,'metal')
    rod('Lamp arm',(-4.3,3.8,6),(-4.3,2,6.3),.08,'metal')
    box('Lamp head',(-4.3,1.9,6.25),(.45,.95,.2),'white')
    box('Tree pit',(3.5,3.7,.5),(2.2,1.7,.3),'white')
    rod('Roadside trunk',(3.5,3.7,.6),(3.5,3.7,3.1),.14,'wood')
    leaf('Roadside crown',(3.5,3.7,3.7),(1.6,1.45,1.8),'sage')
def bridge():
    box('Bridge deck',(0,0,2.2),(13,6.5,.5),'concrete')
    box('Bridge road',(0,0,2.49),(13,4.6,.08),'road',0)
    for x in (-4.5,4.5):
        for y in (-2.6,2.6): box('Bridge pier',(x,y,1),(.8,.8,2),'concrete')
    for y in (-3,3):
        for x in (-6,-3,0,3,6): box('Railing post',(x,y,3.15),(.18,.18,1.4),'white')
        for z in (2.95,3.7): box('Blue railing',(0,y,z),(13,.13,.14),'blue',0)
    for x in (-4,0,4): box('Bridge lane marking',(x,0,2.55),(2.2,.12,.025),'white',0)

ASSETS=[('house_01','Rumah pesisir',lambda:house(0)),('house_02','Rumah beranda',lambda:house(1)),('house_03','Rumah atap lebar',lambda:house(2)),
 ('stilt_house','Rumah panggung',lambda:house(0,True)),('clinic','Puskesmas',clinic),('school','Sekolah',school),
 ('tree_01','Pohon tropis',lambda:tree(0)),('tree_02','Pohon rimbun',lambda:tree(1)),('tree_03','Pohon tinggi',lambda:tree(2)),
 ('mangrove','Mangrove',lambda:tree(0,True)),('levee_straight','Tanggul',levee),('levee_corner','Sudut tanggul',lambda:levee(True)),
 ('sluice','Pintu air',sluice),('pump','Pompa air',pump),('retention','Kolam retensi',retention),
 ('road_straight','Jalan pesisir',road),('road_junction','Persimpangan',lambda:road(True)),('bridge','Jembatan',bridge)]
TEMPLATES={}

def compact(collection):
    """One static mesh per material, retaining gate/water parts as separate nodes."""
    groups={}
    for o in list(collection.objects):
        if o.type!='MESH' or o.name.startswith(('gate_panel','gate_wheel','retention_water')): continue
        # Apply transforms before merging, but keep animated components separate.
        key=o.data.materials[0].name if o.data.materials else 'none'
        groups.setdefault(key,[]).append(o)
    for name,objects in groups.items():
        bpy.ops.object.select_all(action='DESELECT')
        for o in objects:o.select_set(True)
        bpy.context.view_layer.objects.active=objects[0]
        if len(objects)>1:bpy.ops.object.join()
        objects[0].name=collection.name+'_'+name

def export(collection,path):
    bpy.ops.object.select_all(action='DESELECT')
    for o in collection.all_objects:o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',use_selection=True,export_extras=True,export_yup=True,export_apply=True)
def camera(scene,location,target,scale,name='TERRA_Camera'):
    data=bpy.data.cameras.new(name); o=bpy.data.objects.new(name,data); scene.collection.objects.link(o)
    o.location=location; o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
    data.type='ORTHO'; data.ortho_scale=scale; scene.camera=o; return o
def lighting(scene):
    light=bpy.data.lights.new('TERRA_Softbox','AREA'); light.energy=1800; light.shape='DISK'; light.size=24
    o=bpy.data.objects.new(light.name,light); scene.collection.objects.link(o); o.location=(-18,-25,38); o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
    light=bpy.data.lights.new('TERRA_Sun','SUN'); light.energy=1.5; light.angle=.22
    o=bpy.data.objects.new(light.name,light); scene.collection.objects.link(o); o.rotation_euler=(.35,-.5,-.4)
def render(scene,path,width=1600,height=1100):
    scene.render.resolution_x=width; scene.render.resolution_y=height; scene.render.filepath=str(path)
    bpy.context.window.scene=scene; bpy.ops.render.render(write_still=True)
def place(collection,scene,name,loc,scale=1,rotation=0,asset_id=None):
    root=bpy.data.objects.new(name,None); scene.collection.objects.link(root); root.location=loc; root.scale=(scale,)*3; root.rotation_euler.z=rotation
    if asset_id:root['assetId']=asset_id
    root['synthetic']=True
    for source in collection.objects:
        obj=source.copy(); obj.data=source.data; scene.collection.objects.link(obj); obj.parent=root
        if asset_id:obj['assetId']=asset_id
    return root

def main():
    global CURRENT
    args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    parser=argparse.ArgumentParser(); parser.add_argument('--skip-renders',action='store_true'); opt=parser.parse_args(args)
    asset_scene=new_scene('TERRA_ASSETS')
    manifest={'version':'2.0.0','generator':'Blender '+bpy.app.version_string,'seed':SEED,'units':'metres','upAxis':'Y','license':'MIT','assets':[]}
    for key,label,builder in ASSETS:
        CURRENT=bpy.data.collections.new('TERRA_'+key); asset_scene.collection.children.link(CURRENT)
        builder(); compact(CURRENT); TEMPLATES[key]=CURRENT
        export(CURRENT,OUT/(key+'.glb'))
        bounds=[o.matrix_world@Vector(c) for o in CURRENT.objects for c in o.bound_box]
        low=[min(v[i] for v in bounds) for i in range(3)]; high=[max(v[i] for v in bounds) for i in range(3)]
        triangles=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in CURRENT.objects if o.type=='MESH')
        manifest['assets'].append({'id':key,'label':label,'url':'/models/terra/'+key+'.glb','bytes':(OUT/(key+'.glb')).stat().st_size,'triangles':triangles,'meshes':len(CURRENT.objects),'boundsBlender':{'min':low,'max':high},'dimensions':[high[i]-low[i] for i in range(3)]})
        CURRENT.hide_render=True
    # Native library keeps modules at origin in individually named collections.
    bpy.ops.wm.save_as_mainfile(filepath=str(NATIVE/'terra_assets.blend'))
    catalog=new_scene('TERRA_CATALOG'); lighting(catalog)
    for i,(key,label,_) in enumerate(ASSETS):
        x=(i%6-2.5)*19; y=(i//6-1)*20
        place(TEMPLATES[key],catalog,'Catalog_'+key,(x,y,0),.8)
        CURRENT=bpy.data.collections.new('TERRA_Catalog_label_'+key); catalog.collection.children.link(CURRENT)
        box('Display tile',(x,y,-.25),(17.8,17.5,.4),'white',.18)
        font=bpy.data.curves.new('TERRA_Label','FONT'); font.body=label; font.size=1; font.align_x='CENTER'; font.extrude=0
        obj=bpy.data.objects.new('Label_'+key,font); CURRENT.objects.link(obj); obj.location=(x,y-7.6,.02); font.materials.append(material('navy'))
    camera(catalog,(68,-108,155),(0,0,0),156)
    if not opt.skip_renders:render(catalog,RENDERS/'terra_asset_sheet.png',2400,1550)
    # Open the editable library on the readable catalog, with original modules intact.
    bpy.context.window.scene=catalog
    bpy.ops.wm.save_as_mainfile(filepath=str(NATIVE/'terra_assets.blend'))

    scene=new_scene('TERRA_COASTAL_SCENE'); lighting(scene)
    CURRENT=bpy.data.collections.new('TERRA_Terrain'); scene.collection.children.link(CURRENT)
    verts=[]; faces=[]; keys=[]
    for i,d in enumerate(DATA['domain']):
        if d==2:continue
        x=(i%32)*10-160; y=120-(i//32)*10; z=SCENE_INPUT['effectiveElevation'][i]/1000*3.5
        at=len(verts);verts.extend([(x,y,z),(x+10,y,z),(x+10,y-10,z),(x,y-10,z)]);faces.append((at,at+3,at+2,at+1));keys.append('sand' if DATA['elevations'][i]<300 else 'sage')
        for a,b in (((x,y,z),(x+10,y,z)),((x+10,y,z),(x+10,y-10,z)),((x+10,y-10,z),(x,y-10,z)),((x,y-10,z),(x,y,z))):
            start=len(verts);verts.extend([a,b,(b[0],b[1],-.3),(a[0],a[1],-.3)]);faces.append((start,start+3,start+2,start+1));keys.append('sand' if DATA['elevations'][i]<300 else 'sage')
    ground=mesh('Terrain',verts,faces,'sage');ground.data.materials.append(material('sand'))
    for p,k in zip(ground.data.polygons,keys):p.material_index=1 if k=='sand' else 0
    box('Soil cross section',(0,0,-3),(320,240,5.5),'sand',1.2)
    for asset in DATA['assets']:
        i=int(asset['y']//10)*32+int(asset['x']//10)
        index=int(asset['id'][-4:]);key='clinic' if asset['category']=='health' else 'school' if asset['category']=='school' else 'house_0'+str(index%3+1) if asset['category']=='residential' else 'stilt_house'
        root=place(TEMPLATES[key],scene,'Building_'+asset['id'],(asset['x']-160,120-asset['y'],DATA['elevations'][i]/1000*3.5),.9 if key=='school' else 1.05,0,asset['id'])
    vegetation=[]
    for i in range(68):
        x=18+RNG.random()*283; y=116+RNG.random()*105
        if min(math.hypot(x-a['x'],y-a['y']) for a in DATA['assets'])<10:continue
        cell=int(y//10)*32+int(x//10)
        key='tree_0'+str(i%3+1);scale=.65+RNG.random()*.3
        place(TEMPLATES[key],scene,'Tree_'+str(i),(x-160,120-y,DATA['elevations'][cell]/1000*3.5),scale)
        vegetation.append({'asset':key,'x':x,'y':y,'scale':scale,'rotation':0})
    for i in range(14):
        x=16+i*21.4;col=int(x//10);row=next(r for r in range(24) if DATA['domain'][r*32+col]==1);y=(row+.6)*10
        place(TEMPLATES['mangrove'],scene,'Mangrove_'+str(i),(x-160,120-y,max(0,DATA['elevations'][row*32+col]/1000*3.5)),.65)
        vegetation.append({'asset':'mangrove','x':x,'y':y,'scale':.65,'rotation':0})
    roads=[]
    for y in (87,117,147,177,207):
        for j in range(24):
            x=19+j*12;cell=int(y//10)*32+int(x//10)
            CURRENT=scene.collection.children.get('TERRA_Terrain')
            box('Road',(x-160,120-y,DATA['elevations'][cell]/1000*3.5+.14),(12,5.5,.2),'road',0)
        roads.append({'from':[13,y],'to':[307,y]})
    # Keep the entire basin off the NoData cells at column 29, rows 22/23.
    infrastructure=[{'asset':'sluice','x':307,'y':64,'scale':1,'rotation':0}, {'asset':'pump','x':307,'y':132,'scale':1,'rotation':0},{'asset':'retention','x':280,'y':220,'scale':1,'rotation':0},{'asset':'bridge','x':185,'y':87,'scale':1,'rotation':0}]
    for i,item in enumerate(infrastructure):
        cell=int(item['y']//10)*32+int(item['x']//10)
        place(TEMPLATES[item['asset']],scene,'Illustrative_'+item['asset'],(item['x']-160,120-item['y'],DATA['elevations'][cell]/1000*3.5),item['scale'])
    # This scene illustrates the alternative levee preset; the web only adds it for an active intervention.
    for i in range(32):place(TEMPLATES['levee_straight'],scene,'Example_levee_'+str(i),(-155+i*10,20,0),1)
    CURRENT=bpy.data.collections.new('TERRA_Water');scene.collection.children.link(CURRENT)
    verts=[];faces=[]
    for i,d in enumerate(DATA['domain']):
        if d!=2 and SCENE_INPUT['mask'][i]!=2:continue
        x=i%32*10-160;y=120-i//32*10;start=len(verts)
        verts.extend([(x,y,2.625),(x+10,y,2.625),(x+10,y-10,2.625),(x,y-10,2.625)]);faces.append((start,start+3,start+2,start+1))
    ocean=mesh('Ocean and connected inundation',verts,faces,'water');ocean['visual_only']=True
    box('Open sea',(0,205,2.6),(450,170,.05),'water',0)
    camera(scene,(350,-440,420),(0,0,0),480,'TERRA_Overview_Camera')
    # Export scene before adding camera lights to the selection.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in scene.objects:
        if obj.type in ('MESH','EMPTY'):obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT/'coastal_scene.glb'),export_format='GLB',use_selection=True,export_extras=True,export_yup=True)
    placement={'datasetVersion':DATA['version'],'mode':'synthetic','terrainVerticalExaggeration':3.5,'localToWorld':'x -> x-160; y -> z=y-120; elevation m -> y*3.5','vegetation':vegetation,'roads':roads,'infrastructure':infrastructure,'infrastructureAffectsSimulation':False,'buildings':[{'assetId':a['id'],'x':a['x'],'y':a['y'],'category':a['category']} for a in DATA['assets']]}
    (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2,ensure_ascii=False),encoding='utf8')
    (OUT/'placement.json').write_text(json.dumps(placement,indent=2),encoding='utf8')
    bpy.context.window.scene=scene;bpy.ops.wm.save_as_mainfile(filepath=str(NATIVE/'terra_coastal_scene.blend'))
    if not opt.skip_renders:
        render(scene,RENDERS/'terra_coastal_overview.png',1800,1200)
        camera(scene,(160,-20,70),(88,45,7),74,'TERRA_Clinic_Camera');render(scene,RENDERS/'terra_clinic_closeup.png',1400,1000)
        camera(scene,(220,-200,60),(140,-35,5),88,'TERRA_Infrastructure_Camera');render(scene,RENDERS/'terra_infrastructure_closeup.png',1400,1000)
    scene.camera=bpy.data.objects.get('TERRA_Overview_Camera')
    bpy.context.window.scene=scene
    bpy.ops.wm.save_as_mainfile(filepath=str(NATIVE/'terra_coastal_scene.blend'))
    # Reopen native files as part of the actual QA, not merely a file existence check.
    for filename in ('terra_assets.blend','terra_coastal_scene.blend'):
        bpy.ops.wm.open_mainfile(filepath=str(NATIVE/filename))
        owned=[s for s in bpy.data.scenes if s.name.startswith('TERRA_')]
        assert owned and bpy.data.materials.get('TERRA_white')
        print('REOPEN_OK',filename,'scenes',len(owned),'meshes',len(bpy.data.meshes))
    print('TERRA_COMPLETE',json.dumps({'blender':bpy.app.version_string,'assets':len(manifest['assets']),'triangles':sum(a['triangles'] for a in manifest['assets']),'moduleBytes':sum(a['bytes'] for a in manifest['assets'])}))

if __name__=='__main__':main()
