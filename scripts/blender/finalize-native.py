"""Organize already-rendered native files without repeating model exports/renders."""
import bpy
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[2]/'assets/blender'
bpy.ops.wm.open_mainfile(filepath=str(root/'terra_coastal_scene.blend'))
scene=bpy.data.scenes['TERRA_COASTAL_SCENE']
for name,location,target,scale in [('TERRA_Clinic_Camera',(160,-20,70),(88,45,7),74),('TERRA_Infrastructure_Camera',(220,-200,60),(140,-35,5),88)]:
    if bpy.data.objects.get(name):continue
    data=bpy.data.cameras.new(name);obj=bpy.data.objects.new(name,data);scene.collection.objects.link(obj)
    obj.location=location;obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler();data.type='ORTHO';data.ortho_scale=scale
scene.camera=bpy.data.objects['TERRA_Overview_Camera'];bpy.context.window.scene=scene
bpy.ops.wm.save_as_mainfile(filepath=str(root/'terra_coastal_scene.blend'))
bpy.data.scenes.remove(scene)
bpy.context.window.scene=bpy.data.scenes['TERRA_CATALOG']
bpy.ops.wm.save_as_mainfile(filepath=str(root/'terra_assets.blend'))
for filename in ['terra_assets.blend','terra_coastal_scene.blend']:
    bpy.ops.wm.open_mainfile(filepath=str(root/filename))
    assert bpy.data.scenes.get('TERRA_CATALOG')
    if filename=='terra_coastal_scene.blend':assert bpy.data.objects.get('TERRA_Clinic_Camera')
    print('NATIVE_QA',filename,'active_scene',bpy.context.scene.name,'scenes',len(bpy.data.scenes))
