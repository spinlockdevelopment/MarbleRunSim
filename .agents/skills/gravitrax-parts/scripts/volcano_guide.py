"""Run after volcano.py. Uses ReportLab and Pillow to illustrate the actual geometry."""

from zipfile import ZipFile, ZIP_DEFLATED
from PIL import Image
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.lib.colors import HexColor
from volcano import OUT, EXITS, M, turn, hexagon, plate, housing, carrier, trigger, np

ink, muted, teal, red = '#142F40', '#405464', '#00685F', '#AB391A'
base, shell, lift, key = plate(), housing(), carrier(), trigger()
foot = hexagon(29.5,-2.8,.6)-hexagon(25,-3,1)
parts = [(shell,'#B4CED8'),(base,'#526F86'),(lift,'#F48238'),(key,'#1BA997'),(foot,'#617E8B')]
balls = [(turn(M.sphere(6.5,48).translate([15.57,0,27.48]),a),'#647586') for a in EXITS]


def render():
    # Orthographic depth buffer with input facing the viewer.
    n = 900
    rgb = np.full((n,n,3),255,dtype=np.uint8)
    depth = np.full((n,n),-1e3)
    view = np.array([.75,-.30,.78])
    view /= np.linalg.norm(view)
    right = np.cross([0,0,1],view)
    right /= np.linalg.norm(right)
    proj = np.array([right,np.cross(view,right),view])
    for part,colour in parts+balls:
        mesh = part.to_mesh()
        points = (mesh.vert_properties[:,:3]-[0,0,17])@proj.T*11.2 + [450,450,0]
        tint = np.array(HexColor(colour).rgb())*255
        for tri in mesh.tri_verts:
            p,q,r = points[tri]
            normal = np.cross(q-p,r-p)
            if normal[2] <= 1e-7:
                continue
            normal /= np.linalg.norm(normal)
            a,b = np.maximum(0,np.floor(points[tri,:2].min(axis=0)).astype(int))
            c,d = np.minimum(n,np.ceil(points[tri,:2].max(axis=0)).astype(int))
            y,x = np.ogrid[b:d,a:c]
            def edge(u,v):
                return (v[0]-u[0])*(y-u[1])-(v[1]-u[1])*(x-u[0]) >= -1e-6
            z = p[2] - ((x-p[0])*normal[0]+(y-p[1])*normal[1])/normal[2]
            mask = edge(p,q)&edge(q,r)&edge(r,p)&(z>depth[b:d,a:c])
            depth[b:d,a:c][mask] = z[mask]
            light = normal@[-.43,.62,.65]
            rgb[b:d,a:c][mask] = np.clip(tint*(.64+.39*light)+60*max(0,normal@[-.2,.32,.926])**24,0,255)
    return Image.fromarray(rgb[::-1]).resize((640,640),Image.Resampling.LANCZOS)


def text(x,y,s,size=10,bold=False,col=ink):
    pdf.setFillColor(HexColor(col))
    pdf.setFont('Helvetica-Bold' if bold else 'Helvetica',size)
    pdf.drawString(x,y,s)


def block(x,y,title,body,width=248):
    text(x,y,title,11,True,teal)
    for i,line in enumerate(simpleSplit(body,'Helvetica',10,width)):
        text(x,y-16-i*13,line,10,False,muted)


def page(number,title,sub):
    text(38,800,'MARBLERUNSIM    /    VOLCANO     +     FIT TRIAL  01',10,True,teal)
    text(504,800,f'{number}   /   2',10,True,muted)
    text(38,751,title,26,True)
    text(38,728,sub,11,False,muted)
    text(38,24,'UNTESTED PROTOTYPE     /     ADULT BENCH TEST     /     MILLIMETRES',9,True,red)


def section():
    pdf.saveState()
    pdf.translate(295,499)
    pdf.scale(5.10,5.10)
    for part,colour in parts+balls:
        path = pdf.beginPath()
        for poly in part.rotate([-90,0,0]).slice(0).to_polygons():
            path.moveTo(*poly[0])
            for p in poly[1:]:
                path.lineTo(*p)
            path.close()
        pdf.setFillColor(HexColor(colour))
        pdf.setStrokeColor(HexColor(ink))
        pdf.setLineWidth(.1)
        pdf.drawPath(path,fill=1,stroke=1,fillMode=0)
    pdf.setStrokeColor(HexColor(red))
    pdf.setLineWidth(.42)
    for i in range(8):
        pdf.line(-3.8,3.2+1.18*i,3.8,4.35+1.18*i)
    pdf.restoreState()


if __name__ == '__main__':
    guide = OUT/'Volcano-guide.pdf'
    pdf = Canvas(str(guide),pagesize=(595,842))
    pdf.setTitle('Volcano V1 | Print and assembly')
    page(1,'Volcano   /   Print & hardware','One incoming marble releases three. This test version has a manual sliding latch.')
    image = render()
    image.save(OUT/'Preview.png')
    pdf.drawImage(ImageReader(image),18,463,262,262)
    text(295,682,'PRINT ONE OF EACH',10,True,teal)
    for i,(name,desc) in enumerate([('01   Base','Notched rim, three stop posts'),('02   Housing','Four track mouths'),('03   Lift','Three ramps and central stem'),('04   Trigger','Sliding key with pull hole'),('05   Foot','Glue-on hex locating ring')]):
        text(295,657-i*32,name,11,True)
        text(295,644-i*32,desc,10,False,muted)
    text(295,486,'Print at 100% scale, in the supplied orientations.',10,True)
    block(38,450,'01   /   Lift spring','One light compression spring. Target 8 mm outside diameter, 18 mm unloaded length, 0.16 N/mm rate. Use flat ends. It must fit an 8.9 mm bore and allow compression to 9.35 mm without coil bind or exceeding its rated travel.')
    block(309,450,'02   /   Screws and tools','Four M3 x 10 mm flat-head screws, 90 degree countersink. Use a matching driver and an M3 tap for the 2.6 mm printed pilot holes. Also have a small amount of plastic-compatible adhesive and a 1.5 mm blunt pin to reset the trigger.')
    block(38,334,'03   /   Spring check','With the spring guided upright between flat plates, tare a scale for the plates. Aim for about 49 g at 15 mm spring length and 130 g at 10 mm. These are design targets. Verify rated travel before compressing. The spring is preloaded.')
    block(309,334,'04   /   Track setup','Use four 13 mm marbles, an incoming rail and three catch paths. The track bed sits 20 mm above a normal tile. Add two full stackers under each adjacent level tile, or recess the unit by two levels. Add a gentle feed slope for testing.')
    block(38,218,'FDM starting point','Try PLA, 0.4 mm nozzle, 0.16-0.20 mm layers, three walls and 15% infill. Preview the latch tunnel and internal roofs for bridging. Keep supports out of the enclosed slot. Clear all stringing and elephant foot. Test the slider before fitting the spring.')
    block(309,218,'Check before loading','Guide clearance is 0.35 mm per side on the stem and 0.40 mm per side on the slider. The 29.5 mm foot is a trial fit. Check it loose against a spare tile first. Never force it into the board.')
    text(38,92,'Wear eye protection. Test behind a clear shield over a tray. Keep faces and children away.',10,True,red)
    text(38,73,'Stop if parts crack, stick or release unexpectedly. Unload and disarm before loosening screws.',10,False,muted)
    pdf.showPage()
    page(2,'Assembly   /   Reset & test','Section through one output and the input. The other two outputs are out of view.')
    section()
    text(38,676,'OUTPUT',9,True,teal)
    text(500,676,'INPUT',9,True,teal)
    text(38,460,'ORANGE   Lift',10,True,red)
    text(163,460,'GREEN   Trigger',10,True,teal)
    text(300,460,'RED   Spring',10,True,red)
    text(415,460,'DARK BLUE   Base',10,True,ink)
    block(38,427,'1   /   Insert the key','Find the input by its small rectangular tunnel. Slide the key in from this side with the large slot first. Leave the small pull hole visible. Centre the large slot under the square guide by looking down through the housing.')
    block(309,427,'2   /   Fit the lift dry','From underneath, push the long stem up through the key. The notch faces away from the input. The sloping ramps face up and fall towards the outlets. Check for 5 mm of smooth travel. The key must slide inward to release the lift.')
    block(38,317,'3   /   Close the housing','First try the base without the spring. Align the base notch with the input. Each post must sit under one ramp. Reopen, seat the spring inside the base cup and compress gently against the lift. Hold closed and tighten screws diagonally by hand.')
    block(309,317,'4   /   Arm and release','Push the stem fully down. Use the blunt pin in the small hole to draw the key outward to its stop. Remove the pin and slowly let go of the stem. Check it holds. Restrain the stem gently for the first empty test and press the key inward to release.')
    block(38,207,'5   /   Run one ball first','Once the dry fit passes, glue the foot in the underside recess and let it cure. Arm the lift. Place one marble on a lowered ramp and test by hand. Repeat for each outlet. Then load all three and roll the fourth down the feed rail. Remove it before resetting.')
    block(309,207,'6   /   Tune one variable at a time','If it sticks, clear rough edges first. If it fires too easily, check full engagement of the rear lip. If it stalls, check spring force and alignment. Do not increase force to overcome a jam. Record printer, material, spring, feed drop and which exits worked.')
    text(38,84,'Mechanism references',10,True,teal)
    for i,(title,url) in enumerate([('coogelbahn.de  /  Volcano test','https://www.coogelbahn.de/kugelbahnen/gravitrax/gravitrax-vulkan/'),('Fix your GraviTrax Volcano  /  trigger sensitivity','https://www.youtube.com/watch?v=Wvzl3i_O4e0')]):
        x=38+244*i
        text(x,66,title,9,False,muted)
        pdf.linkURL(url,(x,62,x+235,78),relative=0)
    pdf.save()
    with ZipFile(OUT/'Volcano-v1.zip','w',ZIP_DEFLATED) as pack:
        for f in sorted(OUT.glob('0[1-5]-*.stl'))+[guide,OUT/'Preview.png']:
            pack.write(f,f.name)
