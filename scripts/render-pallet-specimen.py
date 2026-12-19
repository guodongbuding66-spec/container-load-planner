"""Blender Cycles from the actual renderer parts and authored material footage only."""
from pathlib import Path
import math, json, sys
import bpy
from mathutils import Vector
root=Path(sys.argv[sys.argv.index("--")+1]).resolve()
model=json.loads((root/"specimen.json").read_text())
L,W,H=(x*.001 for x in model["dimensions"])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.render.threads_mode='FIXED'
scene.render.threads=3
scene.cycles.samples=52
scene.cycles.use_denoising=False
scene.cycles.max_bounces=5
scene.render.resolution_x=920
scene.render.resolution_y=540
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGB'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs['Color'].default_value=(.67,.73,.80,1)
scene.world.node_tree.nodes.get('Background').inputs['Strength'].default_value=.31
def area(name,loc,target,watt,size,col):
 bpy.ops.object.light_add(type='AREA',location=loc)
 o=bpy.context.object;o.name=name;o.data.energy=watt;o.data.size=size;o.data.color=col
 o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
def mat(name,c,rough=.82,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 b=m.node_tree.nodes.get('Principled BSDF')
 b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
 return m,b
base=(.658,.447,.255)
mats={}
for role,tone in [('board',1),('block',.76)]:
 for side in ['face','end']:
  for shade in range(4):
   m,b=mat(role+' · '+side+' · '+str(shade),base)
   nodes=m.node_tree.nodes; links=m.node_tree.links
   def tex(asset,col):
    node=nodes.new('ShaderNodeTexImage')
    node.image=bpy.data.images.load(str(root/(side+'-'+asset+'.png')),check_existing=True)
    node.image.colorspace_settings.name=col
    return node
   albedo=tex('map','sRGB')
   mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
   mix.inputs[2].default_value=(*(v*tone*(.87+.22*shade/3) for v in base),1)
   links.new(albedo.outputs['Color'],mix.inputs[1]);links.new(mix.outputs['Color'],b.inputs['Base Color'])
   texR=tex('roughnessMap','Non-Color')
   links.new(texR.outputs['Color'],b.inputs['Roughness'])
   texN=tex('normalMap','Non-Color')
   bump=nodes.new('ShaderNodeNormalMap');bump.inputs['Strength'].default_value=.64
   links.new(texN.outputs['Color'],bump.inputs['Color']);links.new(bump.outputs['Normal'],b.inputs['Normal'])
   mats[role,side,shade]=m
for idx,p in enumerate(model['parts']):
 x=p['x']+p['dx']/2;y=p['y']+p['dy']/2;z=p['z']+p['dz']/2
 bpy.ops.mesh.primitive_cube_add(size=1,location=((x-model['dimensions'][0]/2)*.001,(y-model['dimensions'][1]/2)*.001,z*.001))
 o=bpy.context.object;o.name=f'{p["kind"]} {idx:02d}'
 o.scale=(p['dx']*.001,p['dy']*.001,p['dz']*.001)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 role=p["kind"]; shade=min(3,int(p['phase'][0]*4))
 for side in ['face','end']:o.data.materials.append(mats[role,side,shade])
 uv=o.data.uv_layers.active.data
 for f in o.data.polygons:
  axes=[f.normal.x,f.normal.z,f.normal.y]
  spec=p['uv'][max(range(3),key=lambda n:abs(axes[n]))]
  f.material_index=int(spec['surface']=='end')
  for li in f.loop_indices:
   v=o.data.vertices[o.data.loops[li].vertex_index].co
   a=[v.x*1000,v.z*1000,v.y*1000]
   uv[li].uv=(a[spec['u']]/spec['tileU']+p['phase'][0],a[spec['v']]/spec['tileV']+p['phase'][1])
 bevel=o.modifiers.new('Small worked edge','BEVEL');bevel.width=.0017;bevel.segments=2
 norm=o.modifiers.new('Flat milled faces','WEIGHTED_NORMAL');norm.keep_sharp=True
ground=mat('Neutral product table',(.43,.48,.50),.84)[0]
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.0008))
sweep=bpy.context.object;sweep.name='Contact shadow plane';sweep.data.materials.append(ground)
area('Soft upper window',(-1.1,-1.0,2.3),(0,0,0),118,1.65,(1,.91,.80))
area('Neutral side',(.8,1.2,1.4),(0,0,.05),70,1.3,(.82,.91,1))
area('Raised edge',(-1,1,1.7),(0,0,.06),70,1.25,(1,.96,.86))
area('Underside inspection light',(1,.4,-1.3),(0,0,.05),74,1.5,(.92,.96,1))
bpy.ops.object.camera_add()
cam=bpy.context.object
cam.data.type='ORTHO';cam.data.ortho_scale=1.69
scene.camera=cam
for name,pos in [('deck',(1.15,-1.95,1.14)),('underside',(1.20,-1.90,-.84))]:
 cam.location=pos
 cam.rotation_euler=(Vector((0,0,H*.47))-cam.location).to_track_quat('-Z','Y').to_euler()
 sweep.hide_render=name=='underside'
 scene.render.filepath=str(root/(name+'.png'))
 bpy.ops.render.render(write_still=True)
