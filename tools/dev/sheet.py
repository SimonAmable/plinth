# python tools/dev/sheet.py out.png cols cellw file...  contact sheet with file names
import sys; from PIL import Image, ImageDraw
o,c,w=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=sys.argv[4:]; ims=[Image.open(f).convert('RGBA') for f in fs]
def fit(i): b=Image.new('RGBA',i.size,(90,140,110,255)); b.alpha_composite(i); return b.convert('RGB').resize((w,max(1,i.height*w//i.width)),3)
ims=[fit(i) for i in ims]; rows=[ims[i:i+c] for i in range(0,len(ims),c)]; H=sum(max(i.height for i in r)+16 for r in rows); S=Image.new('RGB',(c*(w+6),H),'white'); d=ImageDraw.Draw(S); y=0; k=0
for r in rows:
  for x,i in enumerate(r): S.paste(i,(x*(w+6),y+14)); d.text((x*(w+6)+2,y+1),fs[k].replace('\\','/').split('/')[-1],fill='black'); k+=1
  y+=max(i.height for i in r)+16
S.save(o)
