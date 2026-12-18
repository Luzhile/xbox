"""Series-style controller for the interactive design study. Coordinates in mm until export."""
import bpy, bmesh, math, os, sys
from pathlib import Path
from math import sin, cos, pi, exp, hypot, radians, sqrt, atan2
from mathutils import Vector, Matrix
from mathutils.geometry import delaunay_2d_cdt
from collections import Counter
root=Path(__file__).resolve().parent.parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.unit_settings.system='METRIC'
T=2*pi
V=Vector
def collection(name):
    coll=bpy.data.collections.new('COL_'+name)
    sc.collection.children.link(coll)
    return coll
shell=collection('01_Casing')
controls=collection('02_Inputs')
trim=collection('03_Details')
inside=collection('04_Cutaway_Diagram')
studio=collection('05_Studio')
def mat(name,rgb,rough=.42,metal=0,emit=0,coat=0):
    if type(rgb) is int: rgb=(rgb,)*3
    col=tuple((v/255)**2.2 for v in rgb)+(1,)
    m=bpy.data.materials.new('MAT_'+name)
    m.use_nodes=True
    m.diffuse_color=col
    bs=m.node_tree.nodes.get("Principled BSDF")
    for key,val in [('Base Color',col),('Roughness',rough),('Metallic',metal),('Coat Weight',coat),('Coat Roughness',.17)]:
        bs.inputs[key].default_value=val
    if emit:
        bs.inputs['Emission Color'].default_value=col
        bs.inputs['Emission Strength'].default_value=emit
    return m
housing=mat('Carbon',(44,45,47),.46)
back=mat('Back',(36,37,40),.52)
grip=mat('Grip',(30,32,34),.54)
rubber=mat('Elastomer',(31,32,34),.56)
gloss=mat('Polished',(14,15,18),.22,0,0,.42)
dark=mat('Recess',11,.6)
ring=mat('Satin',(41,43,45),.32,.13)
graphite=mat('Graphite',(50,52,54),.36,.32)
white=mat('Backlit',(240,255,245),.3,0,1.3)
grey=mat('Screenprint',194,.5)
steel=mat('Alloy',(128,133,142),.29,.85)
pcb=mat('Board',(18,70,50),.32,.25)
gold=mat('Contacts',(205,151,66),.29,.74)
lime=mat('Diagram_Green',(121,240,68),.35,.1,.18)
colors=[mat('Legend_'+k,c,.28,.09,.35) for k,c in zip('ABXY',[(125,212,51),(255,61,41),(24,159,255),(254,207,29)])]
def mesh(name,verts,faces,material,coll=trim,smooth=True,origin=(0,0,0),recalc=True):
    data=bpy.data.meshes.new('Geo_'+name)
    data.from_pydata(verts,[],faces)
    data.update()
    if recalc:
        bm=bmesh.new()
        bm.from_mesh(data)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(data)
        bm.free()
    data.materials.append(material)
    if smooth: data.polygons.foreach_set('use_smooth',[True]*len(data.polygons))
    ob=bpy.data.objects.new('SM_'+name,data)
    coll.objects.link(ob)
    ob.location=origin
    return ob
def edgefinish(o,r,n=3):
    if r>0:
        b=o.modifiers.new('Edge radius','BEVEL')
        b.width=r
        b.segments=n if r>.12 else 1
        b.limit_method='ANGLE'
        b.angle_limit=radians(24)
        b.harden_normals=True
        w=o.modifiers.new('Preserve panels','WEIGHTED_NORMAL')
        w.keep_sharp=True
    return o
def bridge(faces,prev,nxt):
    for i in range(len(prev)):
        faces.append((prev[i-1],prev[i],nxt[i],nxt[i-1]))
def loft(name,loops,m,coll=trim,cap=True,smooth=True,origin=(0,0,0),bevel=0):
    vv=[];ff=[];prev=[]
    for row in loops:
        row=list(row)
        nxt=list(range(len(vv),len(vv)+len(row)))
        vv.extend(row)
        if prev:bridge(ff,prev,nxt)
        elif cap:ff.append(nxt[::-1])
        prev=nxt
    if cap:ff.append(prev)
    return edgefinish(mesh(name,vv,ff,m,coll,smooth,origin),bevel)
def arc(n):
    return [i*T/n for i in range(n)]
def wheel(name,profile,m,loc=(0,0,0),n=64,coll=trim,variation=None):
    # Shape of revolution, each (radius,z) defines one circular loop.
    loops=[]
    for j,(r,z) in enumerate(profile):
        pts=[]
        for a in arc(n):
            rr=r+(variation(j,a) if variation else 0)
            pts.append((rr*cos(a),rr*sin(a),z))
        loops.append(pts)
    return loft(name,loops,m,coll,origin=loc)
def path(w,h,r,n=6):
    pts=[]
    for k in range(4):
        for i in range(n+1):
            a=(k+i/n)*pi*.5
            pts.append(((1 if k in [0,3] else -1)*(w/2-r)+r*cos(a),(1 if k in [0,1] else -1)*(h/2-r)+r*sin(a)))
    return pts
def box(name,loc,dims,m,r=.1,b=.04,coll=trim):
    w,h,d=dims;r=min(w*.499,h*.499,r)
    xy=path(w,h,r,5 if r>.12 else 2)
    return loft(name,[[(x,y,z) for x,y in xy] for z in (-d/2,d/2)],m,coll,origin=loc,bevel=b)
def attach(obj,parent,loc=None):
    obj.parent=parent
    if loc is not None:obj.location=loc
    return obj
def curve(keys,steps):
    keys=[V(k) for k in keys]
    res=[keys[0]]
    for i in range(len(keys)-1):
        a=keys[max(0,i-1)];b=keys[i];c=keys[i+1];d=keys[min(len(keys)-1,i+2)]
        for j in range(1,steps+1):
            t=j/steps
            res.append(b+(c-a)*(.5*t)+(a*2-b*5+c*4-d)*(.5*t*t)+(-a+b*3-c*3+d)*(.5*t**3))
    return res
def cubic(a,b,c,d,t):
    return a*((1-t)**3)+b*(3*(1-t)**2*t)+c*(3*(1-t)*t*t)+d*t**3
def clamp(x):return min(1,max(0,x))
def soft(a,b,x):
    t=clamp((x-a)/(b-a))
    return t*t*(3-2*t)
def face(x,y):
    return -.00385*max(0,abs(x)-22)**2-.00076*(y-13)**2-.0066*max(0,4-y)**2-.0036*max(0,y-31)**2
def rear(x,y):
    return -26.6-12.2*soft(26,54,abs(x))-6.8*soft(-8,-50,y)+7*soft(26,49,y)-3*soft(16,-20,y)
def tangent(x,y):
    v=V((face(x-.5,y)-face(x+.5,y),face(x,y-.5)-face(x,y+.5),1)).normalized()
    return V((0,0,1)).rotation_difference(v)
def orient(o,x,y,z=0):
    o.location=(x,y,face(x,y)+z)
    o.rotation_mode='QUATERNION'
    o.rotation_quaternion=tangent(x,y)
    return o
# The three profiles are independent splines for the front shoulder, seam and palm curve.
# y increases towards USB. The origin lies at the front fascia, near the right stick.
profiles=[
((0,44.9),(0,48),(0,42.9)),
((22,44.6),(22,47.7),(22,42.5)),
((32,43.9),(33,46.8),(31.8,41)),
((41.5,42.3),(43,45.1),(41,39)),
((48,39.5),(50.5,42.2),(46.6,36.1)),
((51.4,36.6),(54.8,38.2),(49,32.2)),
((54.9,30.4),(58.4,31),(50.8,26)),
((58.9,20),(63.1,20),(53,17)),
((61.4,8),(67.7,7.6),(55.8,7)),
((63.1,-5),(71.9,-5.2),(58.5,-5.4)),
((64.6,-17.4),(75,-18.8),(60.6,-16)),
((64.7,-28.3),(76,-30),(61.7,-26)),
((63.2,-37.3),(74.2,-41.5),(61.6,-35)),
((61.4,-43.6),(69.5,-49.3),(60.3,-40.9)),
((60.6,-45.9),(61,-53.3),(58.6,-43.3)),
((58,-44.7),(56.2,-49.2),(56.4,-42.6)),
((53.4,-39.7),(49.5,-42.2),(52.7,-38.9)),
((46.5,-31.3),(42.7,-34.5),(47.9,-33)),
((40.4,-24.8),(36.5,-28.2),(43,-26.2)),
((34.1,-20.8),(30.3,-24),(38,-21)),
((27,-19.7),(23.7,-23),(29,-17.9)),
((16,-19.5),(15,-22.7),(16,-17.5)),
((0,-19.5),(0,-22.7),(0,-17.5))]
def outline(i):
    p=curve([row[i] for row in profiles],4)
    return p+[V((-x,y)) for x,y in p[-2:0:-1]]
frontline,midline,backline=[outline(i) for i in range(3)]
sticks=[(-38.9,22.3),(20,-.6)]
buttons=[(39.2,12.3),(49.5,22.1),(28.8,22.8),(39.2,32.5)]
dpad=(-20,-2.6)
func=[(-11.15,22.8),(11.15,22.8)]
holes=[(x,y,9.8) for x,y in sticks]+[(x,y,5.46) for x,y in buttons]+[(*dpad,12.12), (0,38,6.02)]+[(x,y,3.63) for x,y in func]+[(0,14.2,3)]
def skin(front):
    line=frontline if front else backline
    height=face if front else rear
    points=[V(xy) for xy in line]
    loops=[list(range(len(points)))]
    disks=[]
    if front:
        for i,(x,y,r) in enumerate(holes):
            n=64 if r>=9 else 40
            def shape(a,r):
                if i==10:return V((x+r*cos(a)+1.65*(1 if cos(a)>0 else -1),y+.94*r*sin(a)))
                return V((x+r*cos(a),y+r*sin(a)))
            rim=1.2 if i<2 else .58
            rings=[]
            for delta in ([0,1.15,2.35,3.55] if i<2 else [0,rim]):
                rings.append(list(range(len(points),len(points)+n)))
                points.extend([shape(a+pi/n,r+delta) for a in arc(n)])
            loops.append(rings[0][::-1])
            disks.append(rings)
    for u in range(-33,34):
        for v in range(-22,23):
            x=2.22*(u+.5*(v%2));y=v*2.07
            if front and any(hypot(x-cx,y-cy)<r+(4.3 if k<2 else 2.73 if k==10 else 1.22) for k,(cx,cy,r) in enumerate(holes)):continue
            if min((x-p.x)**2+(y-p.y)**2 for p in line)<.85:continue
            points.append(V((x,y)))
    vv,edges,tri,ids,_,origins=delaunay_2d_cdt(points,[],loops,1,.00001)
    assert len(tri)>1500
    ff=[]
    for f in tri:
        center=sum((vv[i] for i in f),V((0,0)))/len(f)
        if front:
            def in_hole(k,cx,cy,r):
                dx,dy=center.x-cx,center.y-cy
                if k==10:
                    dx=max(abs(dx)-1.65,0)
                    dy=dy/.94
                return hypot(dx,dy)<r-.008
            if any(in_hole(j,*item) for j,item in enumerate(holes)):continue
        ff.append(f)
    index={i:j for j,orig in enumerate(ids) for i in orig}
    verts=[V((x,y,height(x,y))) for x,y in vv]
    for k,rings in enumerate(disks):
        # Recessed entries around keys, rising shoulder around the two analog sticks.
        for row, dz in zip(rings,([.76,.51,.14,0] if k<2 else [-.11,0])):
            for idx in row:
                verts[index[idx]].z+=dz
        prev=[index[idx] for idx in rings[0]]
        cx,cy,_=holes[k]
        for shrink,dz in ([(.21,.63),(.46,.26),(.47,-2.6)] if k<2 else [(.13,-.32),(.16,-2.05)]):
            nxt=[]
            for i in rings[0]:
                x,y=points[i];p=V((x-cx,y-cy)).normalized()*shrink
                nxt.append(len(verts));verts.append(V((x-p.x,y-p.y,height(x,y)+dz)))
            bridge(ff,prev,nxt);prev=nxt
    ids0=[index[i] for i in range(len(line))]
    prev=ids0
    for j in range(1,9):
        nxt=[]
        for i,idx in enumerate(ids0):
            start=verts[idx];x,y=midline[i]
            depth=.5*(face(x,y)+rear(x,y))+2.6-1.4*soft(11,45,y)
            end=V((x,y,depth+(.085 if front else -.085)))
            off=V((end.x-start.x,end.y-start.y,0))
            delta=height(x,y)-start.z
            cp1=start+off*.48+V((0,0,delta*.48))
            cp2=end+V((0,0,(start.z-end.z)*.40))
            p=cubic(start,cp1,cp2,end,j/8)
            if j==8:p-=off.normalized()*.1
            nxt.append(len(verts));verts.append(p)
        bridge(ff,prev,nxt);prev=nxt
    # Short folded rim at the shell joint.
    inner=[]
    for i,idx in enumerate(prev):
        a=verts[idx];dx,dy=midline[i]-line[i]
        inset=V((dx,dy,0)).normalized()
        inner.append(len(verts));verts.append(a-inset*1.12+V((0,0,-.16 if front else .16)))
    bridge(ff,prev,inner)
    # Remove unused CDT sample points and orient the continuous open surface.
    ob=mesh('Faceplate' if front else 'RearShell',verts,ff,housing if front else back,shell)
    bm=bmesh.new();bm.from_mesh(ob.data)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bm.normal_update()
    if (sum(f.normal.z*f.calc_area() for f in bm.faces)>0)!=front:
        bmesh.ops.reverse_faces(bm,faces=list(bm.faces))
    bm.to_mesh(ob.data);bm.free();ob.data.update()
    return ob
fascia=skin(True);underside=skin(False)
print('Shell pieces',len(fascia.data.polygons),len(underside.data.polygons))


def join_parts(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        if len(o.modifiers):
            bpy.context.view_layer.objects.active=o
            for mod in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
        o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.object.join()
    return objs[0]
def stripe(name,pts,w,m,z,depth=.05):
    # Unified mitered strip for the engraved and printed pictograms.
    q=[V(p) for p in pts];left=[];right=[]
    for i,p in enumerate(q):
        d=(q[i]-q[i-1]).normalized() if i else (q[1]-q[0]).normalized()
        e=(q[i+1]-p).normalized() if i<len(q)-1 else d
        t=(d+e).normalized()
        off=V((-t.y,t.x))*w*.5/max(.4,d.dot(t))
        left.append(p+off);right.append(p-off)
    return loft(name,[[(x,y,h) for x,y in left+right[::-1]] for h in [z-depth,z]],m,smooth=False)
def graphics(parent,lines,width,m,z):
    parts=[stripe('Ink',p,width,m,z) for p in lines]
    mark=join_parts(parts) if len(parts)>1 else parts[0]
    mark.name=parent.name+'_Print'
    attach(mark,parent)
def cavity(x,y,r,z=-2.12):
    o=wheel('Seat',[(r+.4,z-1.6),(r+.4,z),(r-.5,z+.12)],dark,n=48)
    return orient(o,x,y)
seats=[]
for i,(x,y,r) in enumerate(holes):
    if i not in [0,1,6]:seats.append(cavity(x,y,r))
seats[0].name='SM_InputSeats'
join_parts(seats)
# Double-curve thumb rests, with fine radial knurling on the lip.
for side,(x,y) in zip('LR',sticks):
    seat=wheel('Socket_'+side,[(9.55,-2.75),(9.55,-.6),(9.35,.1),(9.08,.18),(8.97,-.2),(8.95,-2.5)],ring,n=72)
    orient(seat,x,y)
    # open both socket caps for the analog dome
    bm=bmesh.new();bm.from_mesh(seat.data)
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if len(f.verts)>5],context='FACES_ONLY')
    bm.verts.ensure_lookup_table()
    opened=[e for e in bm.edges if e.is_boundary]
    bmesh.ops.bridge_loops(bm,edges=opened)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(seat.data);bm.free()
    j=wheel('Stick_'+side,[(9.4,2.8),(9.2,5.15),(8.55,6.65),(7.1,8.13),(5.75,9.1),(4.58,9.52),(4.42,10),(4.35,13.7),(4.8,14),(6.5,14.5),(6.55,15.1)],gloss,coll=controls)
    orient(j,x,y,-7.15)
    cap=wheel('Thumbpad_'+side,[(5.6,14.02),(7.65,14.75),(8.28,15.23),(8.46,15.7),(8.48,17.26),(8.27,17.65),(7.9,17.96),(7.28,18.1),(6.47,18.05),(6.17,17.87),(5.85,17.38),(5.24,16.97),(4.15,16.61),(2.8,16.39),(1.3,16.23)],rubber,n=128,variation=lambda k,a:.1*cos(64*a) if 2<=k<=5 else 0)
    attach(cap,j)
    j['control']='tilt XY'
    j['limit_degrees']=16
# The four face symbols are geometry, preserving their colors at high zoom.
letters=[
[[(-1.94,-2.84),(0,2.8),(1.94,-2.84)],[(-1.26,-1.03),(1.26,-1.03)]],
[[(-1.44,-2.79),(-1.44,2.72),(.1,2.72),(.8,2.59),(1.25,2.18),(1.43,1.63),(1.35,1),(.91,.5),(.32,.14),(-1.39,.14)],[(.19,.14),(.87,-.03),(1.47,-.55),(1.66,-1.29),(1.52,-1.97),(1.03,-2.47),(.31,-2.73),(-1.85,-2.73)]],
[[(-1.98,2.78),(1.98,-2.78)],[(1.98,2.78),(-1.98,-2.78)]],
[[(-1.97,2.75),(0,-.42),(1.97,2.75)],[(0,-.28),(0,-2.91)]]]
for i,(x,y) in enumerate(buttons):
    k=wheel('Button_'+('ABXY'[i]),[(4.96,-3.38),(5.07,-1.3),(5.03,.94),(4.93,1.61),(4.54,2.05),(4,2.32),(3.5,2.41),(3.2,2.44)],gloss,coll=controls)
    orient(k,x,y)
    graphics(k,letters[i],.88,colors[i],2.506)
    k['control']='press';k['travel_mm']=1.55
# Menu / view / share
for i,(x,y) in enumerate(func):
    k=wheel(['View','Menu'][i],[(3.24,-2.9),(3.26,.4),(3.12,1.02),(2.91,1.35),(2.57,1.48)],ring,n=48,coll=controls)
    orient(k,x,y)
    menu=[[(-1.64,a),(1.64,a)] for a in [-1.16,0,1.16]]
    view=[[(-.31,-1.29),(1.55,-1.29),(1.55,.4),(-.31,.4),(-.31,-1.4)],[(-.1,1.26),(-1.5,1.26),(-1.5,-.2),(-.98,-.2)]]
    graphics(k,menu if i else view,.3,grey,1.505)
    k['travel_mm']=.9
share=box('Share',(0,0,0),(8.41,5.02,3.68),ring,2.32,.46,controls)
orient(share,0,14.2,-.61)
graphics(share,[[(-1.94,.14),(-1.94,-.94),(1.94,-.94),(1.94,.14)],[(0,-.28),(0,1.05)],[(-.7,.44),(0,1.14),(.7,.44)]],.31,grey,1.875)
share['travel_mm']=.86
# Backlit insignia. Four individual recessed light windows follow the dome.
xkey=wheel('Guide',[(5.61,-3.35),(5.72,-.08),(5.68,.33),(5.54,.61),(5.21,.8),(4.7,.86)],gloss,n=72,coll=controls)
orient(xkey,0,38)
xkey['travel_mm']=.6
arcs=[]
for sign in [1,-1]:
    p=[(5.41*cos(radians(a)),5.41*sin(radians(a))) for a in range(-40,62,4)]
    p+=list(cubic(V((2.49,4.82)),V((2.23,4.96)),V((1.48,4.22)),V((.97,3.55)),j/10) for j in range(11))
    p+=list(cubic(V((.97,3.55)),V((3.12,1.2)),V((4.08,-2.21)),V((4.18,-3.22)),j/14) for j in range(1,15))
    arcs.append([(sign*x,y) for x,y in p])
arcs.append([(5.41*cos(radians(a)),5.41*sin(radians(a))) for a in range(222,319,4)]+[tuple(cubic(V((3.95,-3.69)),V((3,-1.85)),V((.9,1.17)),V((0,1.72)),j/15)) for j in range(1,16)]+[tuple(cubic(V((0,1.72)),V((-.9,1.17)),V((-3,-1.85)),V((-3.95,-3.69)),j/15)) for j in range(1,15)])
arcs.append([(5.41*cos(radians(a)),5.41*sin(radians(a))) for a in range(67,114,2)]+[(-1.35,4.95),(-.52,4.66),(0,4.38),(.47,4.66),(1.35,4.95)])
mark=join_parts([loft('GuideLight',[[(x,y,z) for x,y in pts] for z in [.76,.9]],white,smooth=False) for pts in arcs])
attach(mark,xkey)
# Concave hybrid D-pad: a low centre, four scooped paddles and four diagonal facets.
pad=wheel('Dpad',[(11.66,-3.5),(11.68,-.85),(11.54,.03),(11.34,.33),(10.92,.34)],gloss,coll=controls,n=80)
orient(pad,*dpad,-.45)
pad['control']='tilt XY, eight directions'
pad['limit_degrees']=4
facets=[box('Hub',(0,0,.57),(7.62,7.62,.83),graphite,.26,.13)]
for n in range(4):
    for corner in [0,1]:
        if corner:
            coords=[(3.96,3.96),(10.33,3.96)]+[(11.1*cos(radians(a)),11.1*sin(radians(a))) for a in range(22,69,4)]+[(3.96,10.33)]
        else:
            coords=[(-3.8,3.91),(3.8,3.91)]+[(11.18*cos(radians(a)),11.18*sin(radians(a))) for a in range(70,111,4)]
        def h(x,y):return .60+.095*(x+y-7.9) if corner else .98+.255*(y-3.91)
        o=loft('Facet',[[(x,y,z if z else h(x,y)) for x,y in coords] for z in [.11,0]],grip if corner else graphite,bevel=.12 if corner else .23)
        o.rotation_euler.z=n*pi/2
        facets.append(o)
facets=join_parts(facets)
facets.name='SM_Dpad_Facets'
attach(facets,pad)


# Shoulder rail and two independent, hinged bumpers. Coordinates are world mm.
def rail(name,rows,m,coll,anchor):
    bands=[]
    for x,y,z,h,d,r in rows:
        bands.append([(x-anchor[0],y+u-anchor[1],z+v-anchor[2]) for u,v in path(d,h,min(r,h*.49,d*.49),5)])
    return loft(name,bands,m,coll,origin=anchor)
rail('USB_Bridge',[
    (-23.3,45,-11.56,15.3,8.8,2.45),
    (-22.9,45.23,-11.49,15.6,8.9,2.45),
    (-14,45.38,-11.17,16.2,9.1,2.5),
    (0,45.5,-11,16.45,9.35,2.6),
    (14,45.38,-11.17,16.2,9.1,2.5),
    (22.9,45.23,-11.49,15.6,8.9,2.45),
    (23.3,45,-11.56,15.3,8.8,2.45)],ring,shell,(0,46,-11))
for side,f in [('L',-1),('R',1)]:
    shoulder=rail(side+'B',[(x*f,y,z,h,d,r) for x,y,z,h,d,r in [
        (23.48,45,-11.52,15.3,8.7,2.35),(23.8,45.1,-11.49,15.6,9,2.3),
        (26.7,45.56,-11.05,15.9,9.85,2.35),(29.85,46.37,-10.5,16.1,10.8,2.6),
        (33.5,46.46,-10.7,16.8,11.12,2.7),(39,45.75,-11,16.4,11.8,3),
        (45,44.37,-11.43,14.8,11.57,3),(50,42.52,-12.8,12.3,11.25,3),
        (54,40,-14.47,9.6,10.0,3),(56.3,37.2,-15.28,7,8,2.4),(57.1,36.6,-16.3,4.7,6,2.2)]],ring,controls,(f*25,43,-12))
    shoulder['travel_mm']=.9
    # LT and RT wrap around the back of the rail. Pivot along X at the rail.
    anchor=V((f*44.3,43,-18.8))
    bands=[]
    for z,x,y,w,d in [(-16.4,44.1,42.45,21,8.7),(-17.25,44.3,43.73,22.4,10.35),
        (-18.6,44.7,44,22.65,10.95),(-21,44.9,43.79,22.3,11.29),
        (-26,45.6,42.28,21.94,12.28),(-30.3,46.31,41.44,21.3,12.9),
        (-35,47.23,41.19,20.65,13.94),(-38.4,47.73,41.23,18.49,14.41),
        (-40.5,48,41.32,15,13.65),(-42.2,48.03,41.29,10.3,11.29),(-42.96,48.15,41.2,6,7.59)]:
        pts=[]
        for a in arc(40):
            s=math.copysign(abs(cos(a))**.65,cos(a))
            t=math.copysign(abs(sin(a))**.71,sin(a))
            pts.append(V((f*(x+s*w*.5),y+t*d*.5-1.51*s,z-.35*s))-anchor)
        bands.append(pts)
    trigger=loft(side+'T',bands,grip,controls,origin=anchor)
    trigger['axis']='local X';trigger['limit_degrees']=12
# USB-C lip, plug tongue, pairing key and radio symbol.
def onedge(o,a=-90):o.rotation_euler.x=radians(a);return o
usb=onedge(box('USBBezel',(0,50.21,-13.83),(10.79,4.17,.59),dark,1.72,.16))
attach(onedge(box('USB_Lining',(0,50.49,-13.84),(8.95,3.28,.2),steel,1.53,.059)),None)
onedge(box('USB_C',(0,50.57,-13.84),(8.56,2.8,.2),dark,1.36,.03))
onedge(box('USB_Tongue',(0,50.69,-13.74),(6.34,.61,.18),ring,.27,.05))
onedge(wheel('Pair',[(2.84,-.6),(2.88,.07),(2.76,.28),(2.45,.41)],dark,(11.91,49.96,-8.56),40))
onedge(wheel('Pair_Button',[(2.47,-.31),(2.43,.31),(2.11,.53)],graphite,(11.91,50.17,-8.56),40,controls))
parts=[]
for dx in (0,1.08,2.16):
    wave=stripe('Wireless',[(8.12-dx-.37*cos(a*.12),1.32*sin(a*.12)) for a in range(-12,13,2)],.39,gloss,.18,.32)
    wave.location=(0,50.08,-8.56)
    parts.append(onedge(wave))
join_parts(parts)
# Battery door with a shaped surface which follows the back of the shell.
def door(name,w,h,r,dz,material):
    # slices through the vertical axis give the cover a continuous highlight
    bands=[]
    for i in range(31):
        y=7+(h-2)/2-(h-2)*i/30
        dy=max(0,abs(y-7)-h*.5+r)
        width=w*.5-r+sqrt(max(.01,r*r-dy*dy))
        bands.append([(x,y,rear(x,y)+dz+d) for x,d in path(width*2,.86,.32,2)])
    return loft(name,bands,material,shell)
edge=door('Battery_Gap',55.4,49.6,3,-.12,dark)
lid=door('BatteryCover',54.82,48.9,3,-.34,back)
# Back identification and opening tab
def text_shape(msg,name,loc,size,m):
    c=bpy.data.curves.new(name,'FONT');c.body=msg;c.align_x='CENTER';c.align_y='CENTER';c.size=size
    c.extrude=.04;c.bevel_depth=0;c.bevel_resolution=1;c.resolution_u=5
    ob=bpy.data.objects.new(name,c);trim.objects.link(ob)
    ob.location=loc;c.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True)
    bpy.context.view_layer.objects.active=ob
    bpy.ops.object.convert(target='MESH')
    ob=bpy.context.object;ob.name='SM_'+name;return ob
logo=text_shape('XBOX','Back_Type',(0,21,rear(0,21)-.84),5.73,ring)
logo.rotation_euler.y=pi
bm=bmesh.new();bm.from_mesh(logo.data)
bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00005)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bm.to_mesh(logo.data);bm.free()
tab=box('Latch',(0,-13.42,rear(0,-13.42)-.91),(6,.68,.38),grip,.27,.08)
jack=wheel('Headset',[(2.6,-.66),(2.5,0),(2.26,.13)],ring,(-11,-22.59,-11.6),40)
onedge(jack,90)
onedge(wheel('HeadsetIn',[(1.89,-.4),(1.89,.11)],dark,(-11,-22.78,-11.6),40),90)
onedge(box('Expansion',(1.2,-22.65,-11.7),(14.8,5.6,.5),dark,1,.18),90)
onedge(box('Expansion_Rail',(1.2,-22.99,-11.7),(12.7,1.56,.45),grip,.45,.09),90)
join_parts([onedge(box('Pin',(i*.785+1.2,-23.22,-11.68),(.33,.75,.14),gold,.061,0),90) for i in range(-6,7)])


# Simplified educational cutaway, deliberately independent of shell and controls.
# Details of the electronics are representative, not a repair drawing.
def disc(name,pos,r,length,material,n=32):
    z=length/2
    return wheel(name,[(r*.955,-z),(r,-z*.87),(r,z*.87),(r*.955,z)],material,pos,n,inside)
def ibox(name,p,d,m,r=.12,b=.045):
    return box(name,p,d,m,min(r,.12),0 if name in ['Slot','Bracket','Bridge','AxisX','AxisY','Gimbal_L','Gimbal_R'] else b,inside)
def annulus(name,pos,ri,ro,h,m,n=56):
    vv=[]; ff=[]
    for rad,z in [(ri,-h/2),(ro,-h/2),(ro,h/2),(ri,h/2)]:
        vv.extend([(rad*cos(a),rad*sin(a),z) for a in arc(n)])
    for i in range(4):
        bridge(ff,[i*n+j for j in range(n)],[((i+1)%4)*n+j for j in range(n)])
    return edgefinish(mesh(name,vv,ff,m,inside,True,pos),.055,1)
board_outline=[(-47,33),(-38,38),(-20,38),(-20,41),(20,41),(20,38),(39,38),(47,33),(51,25),(53,4),(49,-8),(37,-10),(33,-15),(-32,-15),(-39,-9),(-49,-8),(-52,9),(-51,26)]
board=loft('MainBoard',[[(x,y,z) for x,y in board_outline] for z in [-1.04,.05]],pcb,inside,origin=(0,0,-17.2),bevel=.19)
board['purpose']='schematic: simplified PCB silhouette and contact groups'
pads=[]
for i,(x,y,r) in enumerate(holes):
    pads.append(disc('Contact',(x,y,-16.94),min(3.5,r*.74),.28,gold,16))
for x,y in [(-26,33),(-39,1),(-4,-6),(39,0),(24,34)]:
    pads.append(disc('Standoff',(x,y,-13.2),2.21,7.81,ring,24))
    pads.append(disc('Screw',(x,y,-9.2),1.6,.37,steel,12))
    pads.append(ibox('Slot',(x,y,-8.99),(2.3,.37,.16),dark,.1,.02))
pads=join_parts(pads);pads.name='SM_BoardContacts'
for side,(x,y) in zip('LR',sticks):
    plate=ibox('Gimbal_'+side,(x,y,-15.96),(13.3,13.3,1.91),dark,.8,.21)
    group=[plate,ibox('AxisX',(x+6.4,y,-12.7),(3.2,10.6,6.7),pcb),
        ibox('AxisY',(x,y+6.4,-12.7),(10.6,3.2,6.7),pcb),
        annulus('BallSeat',(x,y,-9),3,4.91,1,steel),
        disc('Pin',(x,y,-7.59),1.91,6.9,ring)]
    for f in [-1,1]:
        group.append(ibox('Bracket',(x+f*5.51,y,-12.2),(1.08,11.63,6.3),steel))
        group.append(ibox('Bridge',(x,y+f*5.32,-9.31),(11.4,1.34,1.27),steel))
    join_parts(group)
    outer=annulus('GimbalFrame_'+side,(x,y,face(x,y)-4.2),10.02,11.1,3.41,ring)
    outer.rotation_mode='QUATERNION';outer.rotation_quaternion=tangent(x,y)
ret=annulus('Dpad_Retainer',(*dpad,-4.8),12,14,.52,steel,72)
base=disc('Dpad_Switches',(*dpad,-10.28),13.3,4.8,dark)
join_parts([base]+[disc('Contact',(dpad[0]+8*cos(a),dpad[1]+8*sin(a),-7.62),2.6,.79,gold,24) for a in arc(4)])
rubbers=[]
for i,(x,y) in enumerate(buttons):
    z=face(x,y)
    rubbers.append(wheel('KeyMembrane',[(5.73,-12.83-z),(5.65,-11.7-z),(3.6,-7.38),(3.06,-5.99),(3.3,-4.04)],grip,(x,y,z),32,inside))
rubbers=join_parts(rubbers);rubbers.name='SM_KeyMembrane'
for f,side in [(-1,'L'),(1,'R')]:
    # Eccentric weights on a motor shaft; axes follow the two grips.
    drive=wheel('Motor_'+side,[(7.9,-8.46),(8.6,-7.9),(8.63,6.4),(8.32,7.17),(7.75,7.4)],steel,(f*54,-9,-23.35),36,inside)
    drive.rotation_mode='QUATERNION'
    drive.rotation_quaternion=V((0,0,1)).rotation_difference(V((f*.25,-1,-.41)).normalized())
    attach(disc('Spindle_'+side,(0,0,10.92),1.14,10.22,steel,20),drive)
    weight_n=6 if f==-1 else 3
    weight=[]
    for i in range(weight_n):
        coord=[(6.1*cos(a*pi/20),6.1*sin(a*pi/20)) for a in range(-1,22,2)]
        weight.append(loft('Weight',[[(x,y,z) for x,y in coord] for z in [8.58+1.07*i,9.55+1.07*i]],graphite,inside,bevel=.055))
    weight=join_parts(weight);weight.name='SM_Eccentric_'+side
    attach(weight,drive);weight['axis']='local Z'
    attach(annulus('MotorBand_'+side,(0,0,-2.52),8.23,9,6.18,rubber,36),drive)
# Texture tile for the raised microdots. Bake as a small reusable GLB normal map.
import numpy as np
def relief():
    res=128
    y,x=np.mgrid[0:res,0:res].astype(np.float32)/res
    z=np.zeros_like(x)
    for i in [0,.5]:
        a=((x-i+.5)%1)-.5; b=((y-i+.5)%1)-.5
        z+=np.maximum(0,1-(a*a+b*b)/.058)**1.65
    pixels=np.ones((res,res,4),np.float32)
    pixels[:,:,0]=(np.roll(z,1,1)-np.roll(z,-1,1))*4.65
    pixels[:,:,1]=(np.roll(z,1,0)-np.roll(z,-1,0))*4.65
    pixels[:,:,:3]=.5+.5*pixels[:,:,:3]/np.linalg.norm(pixels[:,:,:3],axis=2,keepdims=True)
    im=bpy.data.images.new('T_GripNormal',width=res,height=res,alpha=False)
    im.colorspace_settings.name='Non-Color';im.pixels.foreach_set(pixels.ravel())
    im.pack()
    texture=mat('Raised_Dots',(34,35,37),.53)
    tree=texture.node_tree
    tx=tree.nodes.new('ShaderNodeTexImage');tx.image=im;tx.location=(-580,30)
    nm=tree.nodes.new('ShaderNodeNormalMap');nm.inputs['Strength'].default_value=.65;nm.location=(-295,30)
    tree.links.new(tx.outputs['Color'],nm.inputs['Color'])
    tree.links.new(nm.outputs['Normal'],tree.nodes.get('Principled BSDF').inputs['Normal'])
    for o in [underside,bpy.data.objects['SM_LT'],bpy.data.objects['SM_RT']]:
        data=o.data;data.materials.append(texture)
        uv=data.uv_layers.new(name='Micrograin')
        for poly in data.polygons:
            x,y,z=poly.center
            if o==underside:
                if abs(x)>43.5-y*.32 and y<29 and z<-21 and poly.normal.z<-.05:poly.material_index=1
            elif abs(x)<5.2 and y>1 and z<-2:
                poly.material_index=1
            for idx in poly.loop_indices:
                q=data.vertices[data.loops[idx].vertex_index].co
                uv.data[idx].uv=((q.x+(.44*q.z if q.x>0 else -.44*q.z))/1.45,q.y/1.45) if o==underside else (q.x/1.38,q.z/1.38)
relief()

for o in [bpy.data.objects['SM_LT'],bpy.data.objects['SM_RT']]:
    tr=o.modifiers.new('Tangent space','TRIANGULATE')
    tr.min_vertices=5
for o in [fascia,underside]:
    mod=o.modifiers.new('Moulded wall','SOLIDIFY')
    mod.thickness=.54
    mod.offset=-1
    mod.use_rim=True
    mod.use_even_offset=False
def audit():
    bpy.context.view_layer.update()
    dg=bpy.context.evaluated_depsgraph_get()
    tris=0
    issues=[]
    for ob in list(sc.objects):
        if ob.type!='MESH':continue
        ev=ob.evaluated_get(dg)
        geo=ev.to_mesh()
        bm=bmesh.new()
        bm.from_mesh(geo)
        non=sum(not e.is_manifold for e in bm.edges)
        loose=sum(not v.link_faces for v in bm.verts)
        bad=sum(f.calc_area()<1e-9 for f in bm.faces)
        assert all(math.isfinite(d) for v in bm.verts for d in v.co)
        assert ob.name.startswith('SM_') and all(m.name.startswith('MAT_') for m in geo.materials)
        count=sum(len(f.verts)-2 for f in bm.faces)
        if count>=2800:print(ob.name,count)
        if non or loose or bad:
            issues.append((ob.name,non,loose,bad))
        tris+=count
        bm.free();ev.to_mesh_clear()
    print('AUDIT',tris,'triangles; issues by object (non-manifold,loose,zero-area):',issues)
    return tris,issues
tri_count,issues=audit()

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

assert not issues and tri_count<95000
# Apply dimensions to the vertices, keep each functional origin and its rest rotation.
for ob in list(sc.objects):
    assert ob.type=='MESH' and (ob.scale-V((1,1,1))).length<1e-5
    ob.data.transform(Matrix.Scale(.001,4))
    ob.location*=.001
    for mod in ob.modifiers:
        if mod.type=='BEVEL':mod.width*=.001
        elif mod.type=='SOLIDIFY':mod.thickness*=.001
    ob.data.name='Geo_'+ob.name[3:]
    ob['section']=ob.users_collection[0].name[7:]
    if ob.get('axis')=='local Z':ob['axis']='GLB local Y'
bpy.context.view_layer.update()
# Keep an independently addressable control underneath the animation group.
groups={}
def group_for(o):
    n=o.name[3:]
    if n=='Faceplate':return 'Faceplate'
    if n.startswith(('Stick_','Button_','View','Menu','Share','Guide')) or n=='Dpad':return 'Controls'
    if n.startswith(('Socket','GimbalFrame','Dpad_Retainer','InputSeats','KeyMembrane')):return 'Carrier'
    if n=='RearShell' or n.startswith(('Battery','Back_Type','Latch')):return 'Rear'
    if n in ['LT','RT','LB','RB'] or n.startswith(('Pair','Wireless','USB')):return 'Shoulders'
    return 'Core'
for o in list(sc.objects):
    if o.parent:continue
    g=group_for(o)
    if g not in groups:
        groups[g]=bpy.data.objects.new('Layer_'+g,None)
        groups[g].empty_display_size=.006
        shell.objects.link(groups[g])
    o.parent=groups[g]
sc.render.fps=30
sc.frame_start=1;sc.frame_end=91
for nm,d in {'Faceplate':(0,0,72),'Controls':(0,0,106),'Carrier':(0,0,28),'Rear':(0,0,-46),'Shoulders':(0,12,0)}.items():
    o=groups[nm]
    for frame,factor in [(1,0),(91,1)]:
        o.location=V(d)*(.001*factor)
        o.keyframe_insert('location',frame=frame)
sc.frame_set(1)
sc.timeline_markers.new('Assembled',frame=1)
sc.timeline_markers.new('Exploded',frame=91)
for ob in sc.objects:
    ob.select_set(False)
bpy.context.view_layer.objects.active=None
def write_glb():
    options=dict(filepath=str(root/'Controller.glb'),export_format='GLB',
        export_yup=True,export_apply=True,export_animations=True,
        export_animation_mode='ACTIVE_ACTIONS',export_nla_strips_merged_animation_name='Explode',
        export_force_sampling=True,export_extras=True,export_cameras=False,
        export_lights=False,export_materials='EXPORT',export_texcoords=True,export_normals=True,
        export_tangents=True,export_def_bones=False)
    bpy.ops.export_scene.gltf(**options)
    import struct,json
    with (root/'Controller.glb').open('rb') as stream:
        header=stream.read(20)
        desc=json.loads(stream.read(struct.unpack_from('<I',header,12)[0]))
    print('Exported:',len(desc['meshes']),[a['name'] for a in desc['animations']])
    assert len(desc['animations'])==1 and len(desc['animations'][0]['channels'])>=5
    assert len(desc.get('images',[]))==1
    print('GLB triangles',sum(desc['accessors'][p['indices']]['count']//3 for m in desc['meshes'] for p in m['primitives']))
write_glb()
studio_setup()
studio.hide_viewport=True
def save():
    sc.frame_set(1)
    view((103,-149,390),201)
    sc.render.resolution_x=1680;sc.render.resolution_y=1180
    sc.cycles.samples=32
    sc.render.filepath='//Controller-Front.png'
    sc.unit_settings.length_unit='MILLIMETERS'
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type=='VIEW_3D':
                space=a.spaces.active
                space.overlay.show_overlays=False
                space.shading.type='SOLID'
                space.shading.color_type='MATERIAL'
                space.shading.light='STUDIO'
                space.shading.show_cavity=True
                space.shading.cavity_type='WORLD'
                space.clip_start=.0005
                space.region_3d.view_distance=.265
                space.region_3d.view_location=(0,0,-.012)
                space.region_3d.view_rotation=sc.camera.rotation_euler.to_quaternion()
                space.region_3d.view_perspective='ORTHO'
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'Controller.blend'),compress=True)
save()
if '--images' in sys.argv:
    sc.frame_set(91)
    shot('work/explode',(156,-365,187),303,850,760,6,center=(0,0,24))
    sc.frame_set(1)
    shot('work/check',(97,-148,398),205,940,660,6)

