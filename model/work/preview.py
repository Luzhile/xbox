import bpy
from pathlib import Path
from mathutils import Vector as V, Matrix
root=Path.cwd()
sc=bpy.context.scene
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

assert len([o for o in sc.objects if o.type=='MESH'])==65
sc.frame_set(1)
shot('Controller-Front',(106,-143,378),202,1570,1100,18)
sc.frame_set(91)
assert abs(bpy.data.objects['Layer_Controls'].location.z-.106)<.0001
shot('Controller-Exploded',(157,-396,181),268,1300,1440,18,center=(0,0,14))
sc.frame_set(1)
shot('Controller-Back',(-95,121,-375),197,1300,910,15)

