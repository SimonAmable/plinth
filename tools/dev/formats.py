import zipfile,io,os
from PIL import Image
os.chdir('out/t'); z=zipfile.ZipFile('x-png-seq-realtime.zip'); print(z.namelist()); Image.open(io.BytesIO(z.read(z.namelist()[3]))).save('f-seq.png')
r=Image.open('f-seq.png').convert('RGB')
for n in ['mp4','hevc','av1']:
    q=Image.open(f'f-{n}.png').convert('RGB'); print(n,[(r.getpixel(p),q.getpixel(p)) for p in [(100,100),(470,200),(480,330)]])
def over(n,c):
    a=Image.open(n).convert('RGBA'); b=Image.new('RGBA',a.size,c); b.alpha_composite(a); return b
for n in ['f-wa.png','f-pr.png','x-png-studiot.png']: over(n,'#ff00cc').save(n.replace('.png','-o.png')); print(n, Image.open(n).getextrema())
