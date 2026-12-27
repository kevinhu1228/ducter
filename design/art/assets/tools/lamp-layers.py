import sys, numpy as np
from PIL import Image, ImageFilter
import colorsys
S=sys.argv[1]
src=Image.open(S+'/raw/auto_on.png').convert('RGB'); a=Image.open(S+'/alpha/auto_on.png').convert('RGBA')
rgb=np.asarray(src).astype(float); al=np.asarray(a)[...,3].astype(float)/255
bg=rgb[5:40,5:40].reshape(-1,3).mean(0)
# the carrying loop's hole is the ground: take it out
d=np.sqrt(((rgb-bg)**2).sum(-1)); H=rgb.shape[0]
im=Image.fromarray((al*255).astype('uint8')).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.6)); al=np.asarray(im).astype(float)/255
hole=(d<26); top=np.zeros_like(hole); top[:int(H*.34)]=True
hm=np.asarray(Image.fromarray(((hole&top)*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(1.4))).astype(float)/255; al=al*(1-hm)
hsv=np.asarray(src.convert('HSV')).astype(float); hue=hsv[...,0]*360/255; sat=hsv[...,1]/255
win=(hue>40)&(hue<62)&(sat>.45)&(al>.5)
ys,xs=np.where(win); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max(); print('window',x0,x1,y0,y1)
cx,cy=(x0+x1)/2,(y0+y1)/2
yy,xx=np.mgrid[:H,:H]
inner=(abs(xx-cx)<(x1-x0)*.30)&(yy>y0+(y1-y0)*.045)&(yy<y1-(y1-y0)*.12)
flame=inner&(~((hue>43)&(hue<62)))&(al>.5)
from PIL import ImageDraw
fi=Image.fromarray((flame*255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)); ImageDraw.floodfill(fi,(0,0),128); flame=(np.asarray(fi)!=128)
def soft(m,r): return np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.GaussianBlur(r))).astype(float)/255
def grow(m,n): return np.asarray(Image.fromarray((m*255).astype('uint8')).filter(ImageFilter.MaxFilter(2*n+1)))>0
# fill the flame's place with the window's own smooth yellow (a cubic fit)
near=win&~grow(flame,14)&(abs(xx-cx)<(x1-x0)*.42)&(abs(yy-cy)<(y1-y0)*.45)
X=(xx-cx)/(x1-x0);Y=(yy-cy)/(y1-y0)
T=[np.ones_like(X),X,Y,X*X,X*Y,Y*Y,X**3,Y**3,X*X*Y,X*Y*Y]
A=np.stack([t[near][::7] for t in T],1); fill=np.zeros_like(rgb)
for c in range(3):
    k,*_=np.linalg.lstsq(A,rgb[...,c][near][::7],rcond=None); fill[...,c]=sum(t*q for t,q in zip(T,k))
m=soft(grow(flame,9),3)[...,None]; clean=rgb*(1-m)+fill.clip(0,255)*m
yel=(hue>30)&(hue<62)&(sat>.6)&(rgb[...,1]>150)&(al>.5)&(xx>x0-6)&(xx<x1+6)&(yy>y0-14)&(yy<y1+14)
mir=np.zeros_like(yel); c2=int(round(2*cx)); xi=np.arange(H); ok=(c2-xi>=0)&(c2-xi<H); mir[:,xi[ok]]=yel[:,(c2-xi)[ok]]; winall=(win|grow(flame,9)|yel|(mir&(hue<48)&(al>.9)))
wm=soft(winall,1.6)
# unlit window: the same clay, cool cream, its shading kept
Lf=fill@np.array([.299,.587,.114]); k=(Lf/np.median(Lf[win])).clip(.86,1.07)[...,None]
grain=((clean@np.array([.299,.587,.114]))/Lf.clip(1)).clip(.97,1.03)[...,None]; grain=grain*(1-soft(grow(flame,16),6)[...,None])+soft(grow(flame,16),6)[...,None]
cool=(np.array([214,200,176])*(1+(k-1)*1.4)*grain).clip(0,255)
off=clean*(1-wm[...,None])+cool*wm[...,None]
def out(n,c,alpha): Image.fromarray(np.dstack([c.clip(0,255),alpha*255]).round().astype('uint8'),'RGBA').save(f'{S}/layer_{n}.png')
out('off',off,al); out('glow',clean,wm*al); fm=soft(grow(flame,1),1.4)
out('flame',rgb,fm*al)
f=np.where(flame); print('flame',f[1].min(),f[1].max(),f[0].min(),f[0].max())
