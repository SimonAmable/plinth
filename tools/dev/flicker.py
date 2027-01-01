# python flicker.py clip.mp4 — temporal noise: |f[t] - mean(f[t-1], f[t+1])|, plus an amplified map of the last triple
import sys, subprocess, numpy as np
from PIL import Image
for f in sys.argv[1:]:
    w,h=map(int,subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','stream=width,height','-of','csv=p=0',f]).decode().split(',')[:2]); k=1280/w; W,H=1280,int(round(h*k/2)*2)
    a=np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',f,'-frames:v','28','-vf',f'scale={W}:{H}','-f','rawvideo','-pix_fmt','gray','-']),np.uint8).reshape(-1,H,W).astype(np.float32)
    r=np.abs(a[1:-1]-(a[:-2]+a[2:])/2); g=a.reshape(len(a),-1).mean(1); m=r.mean(0)
    print(f, 'frames',len(a),'mean %.3f  p99 %.2f  max of block means %.2f  global brightness jitter %.3f'%(r.mean(),np.percentile(r,99),m[:H//16*16,:W//16*16].reshape(H//16,16,W//16,16).mean((1,3)).max(),np.abs(g[1:-1]-(g[:-2]+g[2:])/2).max()))
    Image.fromarray(np.clip(m*30,0,255).astype(np.uint8)).save(f.rsplit('.',1)[0]+'-flicker.png')
