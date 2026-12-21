"""Bake the same Three.js meshes with broad studio reflections and bounced light."""
import bpy, json, sys
from mathutils import Vector
from pathlib import Path

folder,*items=sys.argv[sys.argv.index('--')+1:]
folder=Path(folder)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.render.resolution_x=scene.render.resolution_y=768
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
scene.world=bpy.data.worlds.new("Sky")
scene.world.color=(.19,.215,.30)
cam=bpy.data.objects.new('Camera',bpy.data.cameras.new('Ortho'))
scene.collection.objects.link(cam)
cam.data.type='ORTHO'
scene.camera=cam
def aim(obj,at):
    obj.location=at
    obj.rotation_euler=(-Vector(at)).to_track_quat('-Z','Y').to_euler()
aim(cam,(3.45,-9,3.34))
def softbox(at,power,width,height,tint):
    data=bpy.data.lights.new('Softbox','AREA')
    data.shape='RECTANGLE'
    data.size=width
    data.size_y=height
    data.energy=power
    data.color=tint
    obj=bpy.data.objects.new('Softbox',data)
    scene.collection.objects.link(obj)
    aim(obj,at)
softbox((-3.1,-4,5),420,2.4,3.2,(1,.89,.77))
softbox((3,-2,1.8),83,3,3,(.77,.86,1))
softbox((1.8,2.8,4.4),510,2.6,1.2,(1,.84,.62))
softbox((-.5,-3,.45),22,1.6,.24,(1,.79,.52))
materials={}
def material(kind,color):
    key=kind,tuple(color)
    if key in materials:return materials[key]
    m=bpy.data.materials.new(kind)
    materials[key]=m
    m.use_nodes=True
    tree=m.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*color,1)
    bs.inputs['Roughness'].default_value={'brass':.24,'enamel':.28,'snow':.72}.get(kind,.53)
    if kind=='brass':
        bs.inputs['Metallic'].default_value=.74
    if kind=='light':
        bs.inputs['Emission Color'].default_value=(1,.39,.05,1)
        bs.inputs['Emission Strength'].default_value=.88
    if kind in ('biscuit','icing'):
        bs.inputs['Roughness'].default_value=.87 if kind=='biscuit' else .61
        grain=tree.nodes.new('ShaderNodeTexNoise')
        grain.inputs['Scale'].default_value=96 if kind=='biscuit' else 135
        grain.inputs['Detail'].default_value=3.6
        tone=tree.nodes.new('ShaderNodeValToRGB')
        levels=(.23,1.18) if kind=='biscuit' else (.74,1.1)
        for e,v,t in zip(tone.color_ramp.elements,[.36,.61],levels):
            e.position=v
            e.color=(*(x*t for x in color),1)
        tree.links.new(grain.outputs[0],tone.inputs[0])
        tree.links.new(tone.outputs[0],bs.inputs['Base Color'])
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.47
        bump.inputs['Distance'].default_value=.024
        tree.links.new(grain.outputs[0],bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    if kind not in ('biscuit','icing','light'):
        metal=kind in ('brass','bronze')
        wood=kind=='wood'
        wool=kind=='wool'
        bs.inputs['Roughness'].default_value={'brass':.34,'bronze':.44,'snow':.9,'wool':.95,'wood':.72,'enamel':.42}.get(kind,.78)
        bs.inputs['Metallic'].default_value=.84 if metal else 0
        bs.inputs['Specular IOR Level'].default_value=.45 if metal else .19
        bs.inputs['Sheen Weight'].default_value=.29 if wool else 0
        tex=tree.nodes.new('ShaderNodeTexCoord')
        stretch=tree.nodes.new('ShaderNodeVectorMath')
        stretch.operation='MULTIPLY'
        stretch.inputs[1].default_value=(1,8,13) if wood else (2,2,11) if metal else (1,1,1)
        tree.links.new(tex.outputs['Object'],stretch.inputs[0])
        noise=tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=4 if wood else 15 if metal else 57
        noise.inputs['Detail'].default_value=3
        noise.inputs['Distortion'].default_value=1.65 if wood else .24
        tree.links.new(stretch.outputs[0],noise.inputs[0])
        grain=noise.outputs[0]
        if wool:
            # Alternating diagonal yarn stitches, aligned across cuff and foot.
            def mathnode(op,a,b=0):
                node=tree.nodes.new('ShaderNodeMath')
                node.operation=op
                tree.links.new(a,node.inputs[0])
                if isinstance(b,(int,float)):node.inputs[1].default_value=b
                else:tree.links.new(b,node.inputs[1])
                return node.outputs[0]
            xyz=tree.nodes.new('ShaderNodeSeparateXYZ')
            tree.links.new(tex.outputs['Object'],xyz.inputs[0])
            ridges=mathnode('COSINE',mathnode('MULTIPLY',xyz.outputs[0],153))
            loop=mathnode('ADD',mathnode('MULTIPLY',xyz.outputs[2],174),mathnode('MULTIPLY',ridges,2.1))
            grain=mathnode('ADD',grain,mathnode('MULTIPLY',mathnode('SINE',loop),.125))
        ramp=tree.nodes.new('ShaderNodeValToRGB')
        levels=(.19,1.42) if wood else (.29,1.24) if wool else (.38,1.24) if metal else (.49,1.13)
        for e,v,t in zip(ramp.color_ramp.elements,[.32,.67],levels):
            e.position=v
            e.color=(*(x*t for x in color),1)
        tree.links.new(grain,ramp.inputs[0])
        tree.links.new(ramp.outputs[0],bs.inputs['Base Color'])
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.55 if wool else .39 if wood else .28
        bump.inputs['Distance'].default_value=.018 if wool else .012 if wood else .003
        tree.links.new(grain,bump.inputs['Height'])
        tree.links.new(bump.outputs[0],bs.inputs['Normal'])
    return m

def coords(a):
    return [(x,-z,y) for x,y,z in zip(*[iter(a)]*3)]

bpy.context.view_layer.update()
frame=cam.matrix_world.inverted().to_3x3()
for item in items:
    vertices,faces,normals,slots=[],[],[],[]
    for part in json.loads((folder/(item+'.json')).read_text()):
        offset=len(vertices)
        points=coords(part['vertices'])
        vertices.extend(points)
        normals.extend(coords(part['normals']))
        idx=part['indices'] or range(len(points))
        faces.extend((a+offset,b+offset,c+offset) for a,b,c in zip(*[iter(idx)]*3))
        mat=material(part['surface'],part['color'])
        slots.append((len(faces),mat))
    mesh=bpy.data.meshes.new(item)
    mesh.from_pydata(vertices,[],faces)
    mesh.normals_split_custom_set_from_vertices(normals)
    prev=0
    indices=[]
    for end,mat in slots:
        if mat.name not in mesh.materials:mesh.materials.append(mat)
        indices.extend([mesh.materials.find(mat.name)]*(end-prev))
        prev=end
    mesh.polygons.foreach_set('material_index',indices)
    obj=bpy.data.objects.new(item,mesh)
    scene.collection.objects.link(obj)
    xs,ys,zs=zip(*(frame@Vector(p) for p in vertices))
    scale=2/max(max(xs)-min(xs),max(ys)-min(ys))
    obj.scale=(scale,)*3
    obj.location=frame.transposed()@Vector([-(min(axis)+max(axis))*scale/2 for axis in (xs,ys,zs)])
    cam.data.ortho_scale=2.156
    scene.render.filepath=str(folder/(item+'.png'))
    bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.meshes.remove(mesh)
