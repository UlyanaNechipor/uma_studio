import sys, os, glob
import numpy as np
from PIL import Image
a,b=int(sys.argv[1]),int(sys.argv[2])
os.makedirs('out',exist_ok=True)
for i in range(a,b):
    fs=sorted(glob.glob(f'sub/{i:04d}_*.jpg'))
    if not fs: continue
    acc=None
    for f in fs:
        x=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
        acc = x if acc is None else acc+x
    Image.fromarray((acc/len(fs)).round().astype('uint8')).save(f'out/{i:04d}.jpg',quality=94)
    for f in fs: os.remove(f)
print('усреднено',a,b)
