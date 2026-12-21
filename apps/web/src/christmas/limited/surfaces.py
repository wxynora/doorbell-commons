"""Offline grayscale detail atlas: biscuit, timber, sugar and brushed finish."""
from io import BytesIO
import sys
import numpy as np
from PIL import Image

rng=np.random.default_rng(25)
n=576
y,x=np.mgrid[:n,:n]
def noise(w,h=None):
    return np.asarray(Image.fromarray(rng.normal(size=(h or w,w)).astype('f')).resize((n,n),Image.Resampling.BICUBIC))
def tile(a):
    return np.uint8(np.clip(a,0,255))
coarse=noise(15)
crumb=noise(165)
pores=np.maximum(0,crumb-1.12)*90
cookie=tile(216+16*coarse+14*noise(51)+18*crumb+19*noise(n)-pores+np.roll(pores,2,axis=0)*.48)
lines=y*.57+3*noise(5,18)+.014*x+6*np.sin(x*.011+y*.003)
sugar=tile(240+12*noise(62)+18*noise(372)+13*noise(n))
paint=tile(235+7*coarse+7*noise(284)+5*noise(n))
# A raised V stitch with a dark valley between rows.
u=x/9+.028*noise(22)
v=y/8+.033*noise(19)
loop=np.sin(2*np.pi*v+2.35*np.cos(2*np.pi*u))
knit=tile(186+46*loop+15*np.sin(4*np.pi*u)+14*noise(n)+10*coarse)
grain=lines+4*np.sin(y*.064+x*.009)
timber=tile(189+30*noise(8,104)+24*np.cos(grain)+14*np.sin(2*grain)+13*noise(n))
brass=tile(213+17*noise(17,427)+16*coarse+8*noise(n))
patina=tile(186+33*noise(28)+23*noise(94)+16*noise(n))
evergreen=tile(209+23*noise(56,180)+18*noise(n))
glow=tile(229+12*noise(12)+7*noise(n))
atlas=Image.fromarray(np.block([[cookie,timber,sugar],[paint,knit,brass],[patina,evergreen,glow]]))
buf=BytesIO()
atlas.save(buf,format='WEBP',quality=85)
sys.stdout.buffer.write(buf.getvalue())
