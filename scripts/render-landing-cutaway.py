#!/usr/bin/env python3
"""Original CargoFit studio render. No customer orders, external texture downloads, or image model.
blender --background -t 4 --python scripts/render-landing-cutaway.py -- model.json public/landing-studio/maps ../../render/ compact-grid
"""
import bpy, sys, math, json
from mathutils import Vector
from pathlib import Path
from functools import lru_cache
i=sys.argv.index("--")
model=json.loads(Path(sys.argv[i+1]).read_text()); maps=Path(sys.argv[i+2]).resolve();out=Path(sys.argv[i+3]).resolve()
names=sys.argv[i+4:] or ["compact-grid","shed-kit","pallet-crate","mixed-loose"]
out.mkdir(parents=True,exist_ok=True)

def srgb(k): return k/12.92 if k<=.04045 else ((k+.055)/1.055)**2.4
def col(hexcode):
 h=hexcode.lstrip("#");return tuple(srgb(int(h[v:v+2],16)/255) for v in [0,2,4])+(1,)
def p(v):return (v[0],-v[2],v[1])
def make_mat(name,hexcode,rough,metal=0):
 m=bpy.data.materials.new(name);m.use_nodes=True
 bs=m.node_tree.nodes.get("Principled BSDF");bs.inputs["Base Color"].default_value=col(hexcode)
 bs.inputs["Roughness"].default_value=rough;bs.inputs["Metallic"].default_value=metal
 return m,bs
def texture(m,bs,key,uvrepeat,base_tint=None,normal_scale=.24):
 node=m.node_tree.nodes;link=m.node_tree.links
 tc=node.new("ShaderNodeTexCoord");uv=node.new("ShaderNodeVectorMath");uv.operation='MULTIPLY'
 link.new(tc.outputs['UV'],uv.inputs[0]);uv.inputs[1].default_value=(*uvrepeat,1)
 def load(suffix,color_space):
  t=node.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(maps/f'{key}-{suffix}.webp'),check_existing=True)
  t.image.colorspace_settings.name=color_space
  link.new(uv.outputs[0],t.inputs['Vector'])
  return t
 base=load('basecolor','sRGB')
 if base_tint:
  blend=node.new('ShaderNodeMixRGB');blend.blend_type='MULTIPLY';blend.inputs[0].default_value=1
  link.new(base.outputs['Color'],blend.inputs[1]);blend.inputs[2].default_value=col(base_tint)
  link.new(blend.outputs[0],bs.inputs['Base Color'])
 else:link.new(base.outputs['Color'],bs.inputs['Base Color'])
 nm=load('normal-gl','Non-Color');nor=node.new('ShaderNodeNormalMap');nor.inputs['Strength'].default_value=normal_scale
 link.new(nm.outputs['Color'],nor.inputs['Color']);link.new(nor.outputs['Normal'],bs.inputs['Normal'])
 orm=load('orm','Non-Color');sep=node.new('ShaderNodeSeparateColor');link.new(orm.outputs['Color'],sep.inputs['Color'])
 link.new(sep.outputs['Green'],bs.inputs['Roughness']);link.new(sep.outputs['Blue'],bs.inputs['Metallic'])
 return m

def area(name,loc,target,energy,size,color,size_y=None):
 bpy.ops.object.light_add(type="AREA",location=loc);o=bpy.context.object;o.name=name
 o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
 o.data.energy=energy;o.data.color=color;o.data.shape='RECTANGLE' if size_y else 'DISK';o.data.size=size
 if size_y:o.data.size_y=size_y

FAST_PACKED_BATCH=False
SHAPES={}
def add_box(name,location,size,mat,parent=None,bevel=.002,edge=None):
 if FAST_PACKED_BATCH:
  # Reuse topology in the 420-box case, avoiding thousands of scene-wide
  # dependency updates from invoking primitive and transform operators in a loop.
  hx,hy,hz=(abs(v)/2 for v in p(size))
  tag=(hx,hy,hz,mat.name,edge.name if edge else "")
  mesh=SHAPES.get(tag)
  if mesh is None:
   vv=[(-hx,-hy,-hz),(hx,-hy,-hz),(hx,hy,-hz),(-hx,hy,-hz),(-hx,-hy,hz),(hx,-hy,hz),(hx,hy,hz),(-hx,hy,hz)]
   faces=[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
   mesh=bpy.data.meshes.new("Reusable exact-size carton or hardware primitive")
   mesh.from_pydata(vv,[],faces);mesh.update();mesh.materials.append(mat)
   if edge:mesh.materials.append(edge)
   uv=mesh.uv_layers.new(name='Original PBR UV').data
   for f in mesh.polygons:
    for j,i in enumerate(f.loop_indices):uv[i].uv=[(0,0),(1,0),(1,1),(0,1)][j]
   SHAPES[tag]=mesh
  o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o)
 else:
  bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.name=name
  o.scale=p(size);o.scale=(abs(o.scale.x),abs(o.scale.y),abs(o.scale.z));bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
  o.data.materials.append(mat)
  if edge:o.data.materials.append(edge)
 o.parent=parent;o.location=p(location)
 if bevel:
  b=o.modifiers.new('Small formed edges','BEVEL');b.width=min(bevel,min(size)/5);b.segments=3
  if edge:b.material=1
  b=o.modifiers.new('Stabilize flat sides','WEIGHTED_NORMAL');b.keep_sharp=True
 return o

def add_rib(name,part,mat,parent=None):
 v=[p(x) for x in part["verts"]];t=part["triangles"]
 faces=[tuple(t[i:i+3]) for i in range(0,len(t),3)]
 mesh=bpy.data.meshes.new(name);mesh.from_pydata(v,[],faces);mesh.update()
 o=bpy.data.objects.new(name,mesh);bpy.context.collection.objects.link(o);o.parent=parent;o.data.materials.append(mat)
 uv=mesh.uv_layers.new(name="Rolled Panel UV").data
 for f in mesh.polygons:
  for n in f.loop_indices:
   j=mesh.loops[n].vertex_index;q=part['verts'][j]
   uv[n].uv=((q[0] if part['direction']=='x' else q[2])*.72,q[1]*.65)
 so=o.modifiers.new('Rolled steel skin thickness','SOLIDIFY');so.thickness=.0038
 be=o.modifiers.new('Soft brake-formed edges','BEVEL');be.width=.0016;be.segments=2
 return o

def add_part(name,part,materials,parent=None):
 mat=materials[part['mat']]
 if part['kind']=='rib':return add_rib(name,part,mat,parent)
 if part['kind']=='box':return add_box(name,part['pos'],part['size'],mat,parent,bevel=.003)
 bpy.ops.mesh.primitive_cylinder_add(vertices=18,radius=part['size'][0],depth=part['size'][1])
 o=bpy.context.object;o.name=name;o.parent=parent;o.location=p(part['pos']);o.data.materials.append(mat)
 if part.get('axis')=='x':o.rotation_euler.y=math.pi/2
 if part.get('axis')=='z':o.rotation_euler.x=math.pi/2
 for f in o.data.polygons:f.use_smooth=len(f.vertices)==4
 return o

def make_text(note,mid,size,mat):
 curve=bpy.data.curves.new('Simple ink',type='FONT');curve.body=note;curve.align_x='CENTER';curve.align_y='CENTER';curve.size=size
 o=bpy.data.objects.new('Unbranded sample ID',curve);bpy.context.collection.objects.link(o)
 o.location=p(mid);o.data.materials.append(mat)
 return o

for shot in names:
 night=shot.startswith("night-")
 name="compact-grid" if night else shot
 FAST_PACKED_BATCH=name in ['mixed-loose','pallet-crate','shed-kit'];SHAPES.clear()
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
 for data in (bpy.data.meshes,bpy.data.materials,bpy.data.cameras,bpy.data.lights,bpy.data.curves):
  for d in list(data):
   if d.users==0:data.remove(d)
 scene=bpy.context.scene;c=model['packages'][name]
 scene.render.engine='CYCLES';scene.cycles.samples=48 if name=='compact-grid' else 28
 scene.cycles.use_denoising=False;scene.cycles.max_bounces=5;scene.cycles.diffuse_bounces=3;scene.cycles.glossy_bounces=3;scene.cycles.transparent_max_bounces=4
 scene.render.threads_mode='FIXED';scene.render.threads=4
 scene.render.resolution_x=1280 if night else (1440 if name=='compact-grid' else 1080)
 scene.render.resolution_y=660 if night else round(scene.render.resolution_x/model['aspect'])
 scene.render.resolution_percentage=100
 scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
 scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast';scene.view_settings.exposure=-.03
 world=bpy.data.worlds.new('Neutral studio') if not scene.world else scene.world;scene.world=world;world.use_nodes=True
 bg=world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.66,.73,.76,1);bg.inputs['Strength'].default_value=.36
 mats={}
 mats['steel']=texture(*make_mat('Smooth coated container steel','#637c78',.46,.21),'painted-steel',(2.6,2.6),None,.29)
 mats['frame']=texture(*make_mat('Painted structural strip','#526e6c',.40,.31),'painted-steel',(3.5,2.8),'#b9c9c7',.24)
 mats['trim']=texture(*make_mat('Lighter painted fittings','#849995',.43,.22),'painted-steel',(1,1),'#dcebe9',.20)
 mats['bare']=texture(*make_mat('Galvanized locking bars','#869691',.38,.7),'galvanized-steel',(2.6,2.6),None,.16)
 mats['rubber']=make_mat('EPDM door seals','#252f2d',.82)[0]
 mats['timber']=texture(*make_mat('Exposed laminated timber','#76543a',.60),'marine-plywood',(4,2.4),'#a98b72',.38)
 mats['deck']=texture(*make_mat('Marine plywood floor','#9b6947',.64),'marine-plywood',(c['l']/.60,c['w']/.40),None,.35)
 kraft,kraft_bs=make_mat('Kraft box fibres','#ad7543',.75)
 texture(kraft,kraft_bs,'kraft',(2.4,1.8),'#d5b78e',.35)
 # A carton may look slightly darker by fibre batch. The tiny variation is material only.
 k_nodes=kraft.node_tree.nodes;k_links=kraft.node_tree.links
 albedo=kraft_bs.inputs['Base Color'].links[0].from_socket
 info=k_nodes.new('ShaderNodeObjectInfo');ramp=k_nodes.new('ShaderNodeMapRange')
 ramp.inputs['To Min'].default_value=.86;ramp.inputs['To Max'].default_value=1.035
 k_links.new(info.outputs['Random'],ramp.inputs['Value'])
 mix=k_nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY';mix.inputs[0].default_value=1
 k_links.new(albedo,mix.inputs[1]);k_links.new(ramp.outputs['Result'],mix.inputs[2]);k_links.new(mix.outputs[0],kraft_bs.inputs['Base Color'])
 fibre_edge=make_mat('Exposed folded kraft edge','#765032',.86)[0]
 kraft_variant={}
 tape,tbs=make_mat("Satin packing tape","#ac8252",.47)
 tbs.inputs['Coat Weight'].default_value=.15;tbs.inputs['Coat Roughness'].default_value=.27
 crate=texture(*make_mat("Sanded plywood crate panels","#a58156",.57),'marine-plywood',(1.7,1.4),'#ded2b4',.55)
 crate_edge=texture(*make_mat("Flush wooden crate edging","#705741",.66),'marine-plywood',(1.4,1.1),'#ad9977',.42)
 paper=make_mat('Sample address patch','#d9d1b7',.77)[0]
 ink=make_mat('Graphite sample print','#3b3830',.79)[0]
 ground=make_mat('Studio sweep','#172d32' if night else '#cfd8d5',.72)[0]
 deck=add_box('Studio sweep',[0,-.202,0],[200,.03,200],ground,bevel=0)
 # Lights arranged as a soft commercial product shoot, no coloured branding/watermarks.
 area('Large softbox',(-4.5,-5.5,8),(0,0,.9),1960,7.5,(1,.92,.79),5.5)
 area('Cool broad fill',(6.1,-1,5.3),(0,0,.8),1120,6.6,(.81,.91,1),4)
 area('Top edge strip',(-1.5,5.2,5.6),(0,0,.8),1940,8.4,(.95,1,1),2.4)
 area('Front catchlight',(1,-7.9,2.7),(0,0,.8),420,7.6,(1,.98,.9),1.1)
 if night:
  bg.inputs['Strength'].default_value=.19
  area('Low cyan background fill',(-3,4.8,3.9),(0,2.2,0),390,3.7,(.38,.82,.86),2.1)
 for ix,m in enumerate(c['shell']):add_part(f"Chassis/cutaway {ix}",m,mats)
 for door in c['doors']:
  bpy.ops.object.empty_add(type='PLAIN_AXES')
  hanger=bpy.context.object;hanger.location=p(door['hinge']);hanger.rotation_euler.z=door['angle'];hanger.name=f'Door hinge {door["side"]}'
  for ix,m in enumerate(door['parts']):add_part(f"Door equipment {ix}",m,mats,hanger)
 boxes_sorted=sorted(c['cartons'],key=lambda b: (-b['z'],b['y'],b['x']))
 label_ids=set()
 for ix,b in enumerate(boxes_sorted):
  x,h,z=b['size'];px,py,pz=b['center']
  use=crate if name=='pallet-crate' else kraft
  if name in ['shed-kit','mixed-loose']:
   if b['sku'] not in kraft_variant:
    tint=({'SHED-A':'#f1deb5','SHED-B':'#a9b9ad'}[b['sku']] if name=='shed-kit' else ['#e8d0a4','#cebc9b','#a9c0b0','#e9be9a','#bbc9af','#ddd0b0'][len(kraft_variant)%6])
    kraft_variant[b['sku']]=texture(*make_mat('Recycled kraft variant','#bb9160',.79),'kraft',(2.1,1.7),tint,.42)
   use=kraft_variant[b['sku']]
  details=b.get('cladding')
  add_box(f'Solved coordinates: {b["sku"]}/{ix}',b['center'],details['core'] if details else b['size'],use,bevel=.0039 if name=='compact-grid' else .0032 if name!='pallet-crate' else .005,edge=fibre_edge if name!='pallet-crate' else None)
  if details:
   for j,item in enumerate(details['edging']):
    add_box(f'Flush within envelope {ix} · edge {j}',item['pos'],item['size'],crate_edge,bevel=.004)
  # Tape and 0.2 mm edge graphics are render details, never extra cargo placements.
  if name!='pallet-crate':
   k=pz+(.018 if ix%3==1 else -.012 if ix%3==0 else .003)
   for xx in [-1,1]: add_box(f'Tape end {ix}',[px+xx*(x/2+.00018),py+h/2-.025,k],[.00036,.05,min(.037,z*.10)],tape,bevel=0)
   add_box(f'Kraft seam {ix}',[px,py+h/2+.00020,k],[x*.925,.0004,min(.037,z*.10)],tape,bevel=0)
  if (details or b['sku'] not in label_ids) and z>.13:
   label_ids.add(b['sku'])
   qx=px-0.16*x; qz=pz+z*.26; qw=min(x*.38,.264); qd=min(z*.28,.137); qy=py+h/2+.0007
   add_box('Small synthetic SKU paper',[qx,qy,qz],[qw,.0009,qd],paper,bevel=0)
   label=f'{b["sku"]} / {b["serializedPiece"]:02}' if details else b["sku"]
   make_text(label,[qx,qy+.001,qz],min(qw*(.095 if details else .13),.034),ink)
  if name=='shed-kit' and b['y']+b['dy']>=1700 and b['serializedPiece']%3!=0:
   # Actual sample SKU, not fictitious loads. Thin marks on exposed long edges.
   qx=px-x*.25; qy=py-.001; qz=pz+z/2+.00085; qw=.188; qh=min(.050,h*.48)
   add_box('Individual flatpack SKU strip',[qx,qy,qz],[qw,qh,.00045],paper,bevel=0)
   decal=make_text(b['sku'],[qx,qy,qz+.00055],.022,ink)
   decal.rotation_euler.x=math.pi/2
 camera_data=bpy.data.cameras.new('Studio camera');cam=bpy.data.objects.new('Studio camera',camera_data);bpy.context.collection.objects.link(cam)
 cam.location=p(c['frame']['camera']);look=Vector(p(c['frame']['target']));cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
 camera_data.type='ORTHO';camera_data.ortho_scale=max(c['frame']['width'],c['frame']['height']*model['aspect'])
 if shot=="night-door":
  look=Vector(p([1.15,1.15,.32]));cam.location=look+Vector(p([.81,.36,1])).normalized()*25
  cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
  camera_data.ortho_scale=c['frame']['width']*.82
 elif shot=="night-layer":
  look=Vector(p([0,1.11,.22]));cam.location=look+Vector(p([.10,.23,1])).normalized()*25
  cam.rotation_euler=(look-cam.location).to_track_quat('-Z','Y').to_euler()
  camera_data.ortho_scale=c['frame']['width']*.72
 camera_data.clip_end=250;scene.camera=cam
 scene.render.filepath=str(out/f'{shot}.png')
 print("CARGOFIT_SNAPSHOT",shot,len(boxes_sorted),scene.render.resolution_x,scene.render.resolution_y,flush=True)
 bpy.ops.render.render(write_still=True)
