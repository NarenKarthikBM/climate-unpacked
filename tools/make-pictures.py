# Bakes the page's two pictures: map.jpg (relief colours) and parts.jpg (red = land, green = ice, blue = made-up cloud).
# It also writes tools/data/years.txt, the list of yearly temperatures that is pasted into story.js.
#
# Needs numpy and Pillow. Run it from the top folder of the repo: python3 tools/make-pictures.py
# It overwrites map.jpg and parts.jpg. Put these files in tools/data/ first (they are not in this repo):
#   ne_50m_land.geojson, ne_50m_glaciated_areas.geojson, ne_50m_antarctic_ice_shelves_polys.geojson
#       from the geojson folder of github.com/nvkelso/natural-earth-vector
#   annual.csv   from the data folder of github.com/datasets/global-temp
#   relief.jpg   a world relief image, twice as wide as it is high, from 180 W to 180 E, with the sea floor.
#                The one used here was drawn from ETOPO1 (NOAA) by a separate script.
import json,numpy as np
from PIL import Image,ImageDraw
W,H=2048,1024;S=2
DATA='tools/data/'
def mask(fs):
    im=Image.new('L',(W*S,H*S),0);d=ImageDraw.Draw(im)
    for f in fs:
        for ft in json.load(open(f'{DATA}{f}.geojson'))['features']:
            g=ft['geometry'];P=g['coordinates'] if g['type']=='MultiPolygon' else [g['coordinates']]
            for poly in P:
                for i,r in enumerate(poly):d.polygon([((x+180)/360*W*S,(90-y)/180*H*S) for x,y,*_ in r],fill=0 if i else 255)
    return np.asarray(im.resize((W,H),Image.BOX)).astype(np.float32)/255
land=mask(['ne_50m_land']);ice=np.maximum(mask(['ne_50m_glaciated_areas']),mask(['ne_50m_antarctic_ice_shelves_polys']))
lat=np.radians(90-(np.arange(H)+.5)/H*180)[:,None];lon=np.radians((np.arange(W)+.5)/W*360-180)[None]
ice=np.where(np.degrees(lat)<-60,np.maximum(ice,land),ice)
P=np.stack([np.cos(lat)*np.sin(lon),np.broadcast_to(np.sin(lat),(H,W)),np.cos(lat)*np.cos(lon)],-1).astype(np.float32)
rng=np.random.default_rng(4);T=rng.random((64,64,64),dtype=np.float32)
def vn(q):
    i=np.floor(q).astype(int);f=q-i;f=f*f*(3-2*f);i&=63;j=(i+1)&63;o=0
    for a in(0,1):
        for b in(0,1):
            for c in(0,1):o=o+T[(j if a else i)[...,0],(j if b else i)[...,1],(j if c else i)[...,2]]*(f[...,0] if a else 1-f[...,0])*(f[...,1] if b else 1-f[...,1])*(f[...,2] if c else 1-f[...,2])
    return o
def fbm(q,n):
    s=0;a=.5
    for _ in range(n):s=s+a*vn(q);q=q*2.03+7.1;a*=.5
    return s
w=np.stack([fbm(P*2.2+k,3) for k in(3,19,41)],-1);D=np.abs(np.degrees(lat))
band=.10*np.exp(-(np.degrees(lat)-6)**2/60)-.10*np.exp(-(D-24)**2/110)+.09*np.exp(-(D-52)**2/200)
c=fbm(P*np.array([2.6,5.2,2.6],np.float32)+w*2.6,6)+band;cloud=np.clip((c-.52)/.2,0,1)**1.2
print('land',(land*np.cos(lat)).sum()/(np.cos(lat)*np.ones((H,W))).sum(),'ice',(ice*np.cos(lat)).sum()/(np.cos(lat)*np.ones((H,W))).sum(),'cloud',(cloud*np.cos(lat)).sum()/(np.cos(lat)*np.ones((H,W))).sum())
Image.fromarray((np.stack([land,ice,cloud],-1)*255).astype(np.uint8)).save('parts.jpg',quality=84,subsampling=0)
Image.open(DATA+'relief.jpg').convert('RGB').resize((W,H),Image.LANCZOS).save('map.jpg',quality=84)
import csv
r=[float(m) for s,y,m in list(csv.reader(open(DATA+'annual.csv')))[1:] if s=='GCAG' and int(y)<=2025];b=sum(r[:51])/51
print(len(r));open(DATA+'years.txt','w').write(','.join(f'{x-b:.2f}'.replace('-0.00','0.00') for x in r))
