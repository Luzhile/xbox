from pathlib import Path
exec((Path.cwd()/'work/build.py').read_text(encoding='utf8'))
# small studio rendering tools, independent from export
def studio_setup():
    sc.render.engine='CYCLES'
    sc.cycles.samples=8
    sc.cycles.use_denoising=True
    sc.cycles.max_bounces=4
    sc.cycles.use_adaptive_sampling=True
    sc.render.resolution_percentage=100
    sc.render.image_settings.file_format='PNG'
    sc.render.film_transparent=False
    sc.view_settings.view_transform='AgX'
    sc.view_settings.look='AgX - Medium High Contrast'
    sc.world=bpy.data.worlds.new('Studio')
    sc.world.use_nodes=True
    tree=sc.world.node_tree
    node=tree.nodes.get('Background')
    node.inputs[0].default_value=(.14,.16,.19,1)
    node.inputs[1].default_value=.55
    mix=tree.nodes.new('ShaderNodeMixShader')
    bg=tree.nodes.new('ShaderNodeBackground')
    bg.inputs[0].default_value=(.006,.009,.008,1)
    lp=tree.nodes.new('ShaderNodeLightPath')
    for pin,inp in [(lp.outputs['Is Camera Ray'],mix.inputs[0]),(node.outputs[0],mix.inputs[1]),(bg.outputs[0],mix.inputs[2]),(mix.outputs[0],tree.nodes.get('World Output').inputs[0])]:
        tree.links.new(pin,inp)
    cam=bpy.data.cameras.new('Product')
    cam.type='ORTHO';cam.clip_start=.001;cam.clip_end=10
    sc.camera=bpy.data.objects.new('Product',cam);studio.objects.link(sc.camera)
    def light(name,xyz,power,size,sz,color):
        src=bpy.data.lights.new(name,'AREA');src.energy=power;src.shape='RECTANGLE'
        src.size=size*.001;src.size_y=sz*.001;src.color=color
        o=bpy.data.objects.new(name,src);studio.objects.link(o)
        o.location=V(xyz)*.001
        o.rotation_euler=(V((0,0,-.012))-o.location).to_track_quat('-Z','Y').to_euler()
    light('Softbox',(-90,86,145),0.57,145,92,(.92,.96,1))
    light('Silver',(120,-30,72),.29,32,108,(.8,.9,1))
    light('Rim',(-52,115,-80),1.22,127,19,(.29,1,.1))
    light('Edge',(-130,-52,-36),.48,48,80,(.66,.8,.94))
    light('Bottom',(40,-86,-156),.6,100,74,(.8,.88,1))
def view(xyz,width,center=(0,0,-16)):
    o=sc.camera
    o.data.ortho_scale=width*.001
    o.location=V(xyz)*.001
    up=V((0,1,0))
    n=(V(xyz)-V(center)).normalized()
    if n.z<-.2:up=V((0,1,0))
    if abs(n.y)>.85:up=V((0,0,1))
    x=up.cross(n).normalized();y=n.cross(x).normalized()
    o.rotation_euler=Matrix([x,y,n]).transposed().to_euler()
def shot(name,xyz,width,px=950,py=640,s=6,center=(0,0,-16)):
    view(xyz,width,center)
    sc.render.resolution_x=px;sc.render.resolution_y=py
    sc.cycles.samples=s
    sc.render.filepath=str(root/(name+'.png'))
    bpy.ops.render.render(write_still=True)

for o in list(sc.objects):
    if not o.parent:o.scale*=.001;o.location*=.001
studio_setup()
shot('work/second',(119,-143,380),201,1050,740,7)
def cutaway():
    for o in list(sc.objects):
        if o.type!='MESH' or o.parent:continue
        name=o.name[3:]
        if name=='Faceplate':o.location+=V((0,0,.060))
        elif name.startswith(('Stick_', 'Dpad','Guide','Button_','View','Menu','Share')) and name not in ['Dpad_Retainer','Dpad_Switches']:o.location.z+=.037
        elif name.startswith(('Socket','GimbalFrame','Dpad_Retainer','InputSeats','KeyMembrane')):o.location.z+=.018
        elif name=='RearShell' or name.startswith(('Battery','Latch','Back_Type')):o.location.z-=.026
    bpy.context.view_layer.update()
cutaway()
shot('work/cut',(-160,-334,174),246,904,846,6,center=(0,0,3))
