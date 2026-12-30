"""Run from repository root with Python, skia-python, ffmpeg and Noto Sans CJK."""
import base64, json, re, subprocess, sys, tempfile
from pathlib import Path
import skia as sk

clips = json.loads(re.search(r'const clips=(.*);', Path('audio/ipa-uk.js').read_text())[1])
guide = json.loads(Path('ipa-guide.js').read_text().split(' = ')[1].strip(';\n'))
dur = json.loads(Path('audio/ipa-uk-sources.json').read_text())['UK']
font = sk.Font(sk.Typeface.MakeFromFile('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',2), 28)
out = Path('ipa-video')
out.mkdir(exist_ok=True)
W,H,FPS = 800,420,24
surface = sk.Surface(W,H)
c = surface.getCanvas()
def paint(col, width=0):
    p = sk.Paint(AntiAlias=True,Color=0xff000000+int(col,16))
    if width:
        p.setStyle(sk.Paint.kStroke_Style)
        p.setStrokeWidth(width)
        p.setStrokeCap(sk.Paint.kRound_Cap)
    return p
def shape(col,*pts,width=0):
    path=sk.Path()
    path.moveTo(*pts[0])
    for v in pts[1:]:
        {2:path.lineTo,4:path.quadTo,6:path.cubicTo}[len(v)](*v)
    if not width: path.close()
    c.drawPath(path,paint(col,width))
    return path
def oval(col,x,y,rx,ry):
    c.drawOval(sk.Rect.MakeXYWH(x-rx,y-ry,2*rx,2*ry),paint(col))
def ease(v):
    v=max(0,min(1,v))
    return v*v*(3-2*v)
def mix(a,b,k):
    return tuple(x+(y-x)*k for x,y in zip(a,b))

# Lip width, aperture, rounding, tongue tip (x,y), front and back control points,
# tongue protrusion and lower lip lift.
rest=(99,13,0,126,199,159,191,232,178,0,0)
def pose(p):
    v={
        'iː':(140,32,0,140,123),'ɪ':(124,39,0,157,141),'e':(128,54,0,165,163),
        'æ':(131,90,0,169,188),'a':(115,100,0,188,199),'ʌ':(109,69,0,203,183),
        'ə':(105,42,0,202,166),'ɜː':(111,49,0,197,163),'ɑː':(105,100,0,237,195),
        'ɒ':(85,86,.48,239,180),'ɔː':(68,72,.74,240,150),'ʊ':(75,49,.62,230,140),
        'uː':(50,44,1,217,119),'j':(132,30,0,147,114),'w':(48,27,1,233,123),
    }
    if p in v:
        w,h,r,x,y=v[p]
        return (w,h,r,120,199+.37*h,x-27,y+4,x+33,y,0,0)
    if p in ('p','b','m'): return (105,0,0,126,194,159,185,232,170,0,0)
    if p in ('t','d','n','l'):return (107,41,0,124,149,155,143,196,198,0,0)
    if p in ('k','ɡ','ŋ'):return (108,43,0,125,215,189,191,242,79,0,0)
    if p in ('θ','ð'):return (118,53,0,74,190,126,172,221,171,1,0)
    if p in ('f','v'):return (116,26,0,129,199,164,187,231,178,0,1)
    if p in ('s','z'):return (125,34,0,118,201,129,132,200,158,0,0)
    if p in ('ʃ','ʒ'):return (79,43,.53,130,173,152,130,214,149,0,0)
    if p in ('tʃ','dʒ'):return (80,34,.53,135,146,158,118,201,151,0,0)
    if p=='r':return (87,52,.42,160,159,190,194,229,165,0,0)
    if p=='h':return (111,70,0,125,235,160,210,238,186,0,0)
    raise KeyError(p)

def front(state):
    w,h,r,*_,th,f=state
    c.save()
    c.translate(200,182-h*.14)
    u=-h*.36
    d=h*.64
    # Outer lips, cupid's bow, inner opening
    shape('dc6066',(-w-12,0),(-w*.48,-31+u,-w*.31,-35+u,0,-25+u),
          (w*.31,-35+u,w*.48,-31+u,w+12,0),(w*.69,18+d, w*.41,35+d,0,34+d),
          (-w*.41,35+d,-w*.69,18+d,-w-12,0))
    shape('f78380',(-w-10,0),(-w*.45,d*.8,w*.44,d*.8,w+10,0),
          (w*.66,21+d,w*.38,34+d,0,33+d),(-w*.38,34+d,-w*.66,21+d,-w-10,0))
    shape('ffb0a1',(-w*.31,d+18),(-w*.15,d+22,0,d+21),width=5)
    cavity=shape('6e303d',(-w,0),(-w*(.53+.43*r),u*1.5,-w*.24,u,0,u),(w*.24,u,w*(.53+.43*r),u*1.5,w,0),
                 (w*(.6+.38*r),d*1.35,-w*(.6+.38*r),d*1.35,-w,0))
    c.save()
    c.clipPath(cavity,doAntiAlias=True)
    oval('ea727b',0,d+6,w*.74,h*.37)
    for i in range(-3,3):
        x=i*36
        c.drawRoundRect(sk.Rect.MakeXYWH(x,d-10+f*20,36,38),6,6,paint('ffebe2'))
        c.drawRoundRect(sk.Rect.MakeXYWH(x,u-25,36,42+f*5-abs(x+18)*.049),5,5,paint('fffdf4'))
    c.restore()
    if th:
        oval('c54758',0,4,52*th,16*th)
        oval('f78688',0,7,52*th,16*th)
        shape('dd656b',(0,1),(0,10*th),width=3)
    if h<3: shape('ad444e',(-w,0),(0,6,w,0),width=3)
    c.restore()

def side(state,p,phase,active):
    w,h,r,x,y,a,b,d,e,th,f=state
    c.save()
    c.translate(400,0)
    clip=sk.Path()
    clip.addCircle(200,180,167)
    c.clipPath(clip,doAntiAlias=True)
    skin='ffcf9f'
    lip='e3696a'
    q=68-r*18
    low=176+h*.51-f*7
    # Mid-sagittal view facing left. Upper jaw fixed, lower jaw follows aperture.
    shape(skin,(115,38),(111,72,93,90,53,113),(36,126,47,140,75,140),
          (77,159),(q,174),(q,low),(83,low+21),(63,low+62,115,low+61),
          (197,low+61,204,287,205,313),(320,313),(322,101,290,38))
    shape('a85749',(69,129),(80,121,88,129),width=5)
    shape('f3a577',(95,119),(133,75,240,63,266,97),(275,117,297,131,295,183),
          (272,177),(250,113,149,119,121,139),(100,142))
    shape('733440',(q,176),(95,174),(143,127,215,101,264,139),(290,154,299,211,298,313),
          (255,313),(240,261,171,low+34,112,low+21),(q,low))
    shape('fffdf4',(96,158),(114,150),(110,183,106,184),(97,184,96,180))
    shape('fffdf4',(102,low+14),(100,low-3,104,low-4),(116,low-4),(119,low+18))
    shape(lip,(76,150),(q-19,160,q-8,176,q,176),(96,176),(92,158,76,150))
    shape(lip,(q,low),(q-12,low+9,q,low+22,83,low+21),(92,low+17,101,low),(q,low))
    # Tongue ridge and root
    shape('de5261',(x,y),(a,b,d,e,253,190 if p not in ('k','ɡ','ŋ') else 156+34*(1-active)),
          (278,213,264,281,268,313),(232,313),(231,270,188,low+32,145,low+26),
          (135,low+24,133,low+19,x+9,min(y+16,low+21)),(x-3,min(y+10,low+20),x-6,y+4,x,y))
    shape('ff8887',(x,y),(a,b,d,e,253,190 if p not in ('k','ɡ','ŋ') else 156+34*(1-active)),width=8)
    c.restore()
    c.save()
    c.translate(400,0)
    # Short airflow streaks at the nose or lips
    if 0<=phase<=1 and p in ('p','t','k','s','f','ʃ','θ','h','tʃ','m','n','ŋ'):
        nas=p in ('m','n','ŋ')
        dx=57 if nas else q-14
        dy=143 if nas else 176+(low-176)/2
        for i in (-1,0,1):
            shift=((phase*2+.23*i)%1)*16
            shape('06a179',(dx-shift,dy+i*9),(dx-shift-18,dy+i*13),width=5)
    c.restore()

# Times in seconds from the start of each complete British example recording.
clusters = {
    'tr': ('train', [(0,'t'),(.11,'r'),(.21,'e'),(.35,'ɪ'),(.46,'n')], .60),
    'dr': ('draw', [(0,'d'),(.10,'r'),(.19,'ɔː')], .54),
    'ts': ('its', [(0,'ɪ'),(.19,'t'),(.32,'s')], .54),
    'dz': ('goods', [(0,'ɡ'),(.09,'ʊ'),(.23,'d'),(.32,'z')], .56),
}

def cluster_frame(key, t):
    word, sequence, length = clusters[key]
    elapsed = t % 2.5 - .68
    active = ease((elapsed+.40)/.36)*(1-ease((elapsed-length)/.32))
    phone = sequence[0][1]
    state = pose(phone)
    for when, target in sequence[1:]:
        transition = ease((elapsed-when+.055)/.11)
        state = mix(state,pose(target),transition)
        if elapsed >= when:
            phone = target
    state = mix(rest,state,active)
    c.clear(0xffe9f9f1)
    for cx,label in [(200,'正面口型'),(600,'侧面舌位')]:
        oval('ffffff',cx,180,167,167)
        c.drawString(label,cx-56,392,font,paint('146249'))
    front(state)
    side(state,phone,elapsed/length,active)
    return surface.makeImageSnapshot()

def draw(p,t):
    if p in clusters:
        return cluster_frame(p,t)
    length=dur[p]['duration_ms']/1000
    elapsed=(t%2.5)-.68
    active=ease((elapsed+.59)/.47)*(1-ease((elapsed-length+.02)/.35))
    start,end=(p[0],p[1]) if p in ('eɪ','aɪ','ɔɪ','əʊ','aʊ','ɪə','eə','ʊə') else (p,p)
    if start=='ɔ':start='ɔː'
    if p in ('w','j'):end='ə'
    change=ease((elapsed-.10)/(length*.59))
    release={'p':.08,'b':.26,'k':.18,'ɡ':.38,'t':.18,'d':.31,'tʃ':.23,'dʒ':.39}.get(p,0)
    if release:
        end='ʃ' if p in ('tʃ','dʒ') else 'ə'
        change=ease((elapsed-release+.04)/.18)
    state=mix(rest,mix(pose(start),pose(end),change),active)
    c.clear(0xffe9f9f1)
    for cx,label in [(200,'正面口型'),(600,'侧面舌位')]:
        oval('ffffff',cx,180,167,167)
        c.drawString(label,cx-56,392,font,paint('146249'))
    front(state)
    side(state,p,(elapsed-release)/(length-release),active*(1-change))
    return surface.makeImageSnapshot()

def render(p,key):
    with tempfile.TemporaryDirectory() as tmp:
        mp3=Path(tmp)/'sound.mp3'
        if p in clusters:
            # Supply train.mp3, draw.mp3, its.mp3 and goods.mp3 via --examples DIR.
            folder = Path(sys.argv[sys.argv.index('--examples')+1])
            mp3 = folder / (clusters[p][0]+'.mp3')
        else:
            mp3.write_bytes(base64.b64decode(clips[p]))
        args=['ffmpeg','-loglevel','error','-y','-filter_threads','1','-filter_complex_threads','1','-f','rawvideo','-pix_fmt','bgra','-s',f'{W}x{H}',
              '-framerate',str(FPS),'-i','-','-i',str(mp3),'-filter_complex',
              '[1:a]aresample=44100,asplit=2[a][b];[a]adelay=680[a1];[b]adelay=3180[b1];[a1][b1]amix=inputs=2:normalize=0,apad=whole_dur=5',
              '-t','5','-vcodec','libx264','-threads','2','-crf','20','-preset','veryfast','-pix_fmt','yuv420p',
              '-c:a','aac','-b:a','80k','-movflags','+faststart',str(out/(key+'.mp4'))]
        with subprocess.Popen(args,stdin=subprocess.PIPE) as proc:
            for i in range(5*FPS): proc.stdin.write(draw(p,i/FPS).tobytes())
            proc.stdin.close()
            assert proc.wait()==0
    print(p,key,flush=True)

if __name__=='__main__':
    if '--examples' in sys.argv:
        for key in clusters: render(key,key)
    for p,key,*_ in guide:
        if 'preview' in sys.argv:
            if key in sys.argv: draw(p,.8).save('/tmp/'+key+'.png',sk.kPNG)
        elif len(sys.argv)==1 or key in sys.argv: render(p,key)
