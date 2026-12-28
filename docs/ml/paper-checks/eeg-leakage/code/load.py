from pathlib import Path
import pandas as pd, numpy as np, sys
D=Path(__file__).resolve().parents[1]/'data'; D.mkdir(exist_ok=True)
d=pd.read_csv(sys.argv[1]); print(d.shape, list(d.columns)); 
ch='Fp1 Fp2 F3 F4 C3 C4 P3 P4 O1 O2 F7 F8 T7 T8 P7 P8 Fz Cz Pz'.split()
run=(d.ID!=d.ID.shift()).cumsum(); g=d.groupby(run,sort=False).agg(ID=('ID','first'),cls=('Class','first'),n=('ID','size')).reset_index(drop=True); g['start']=g.n.cumsum()-g.n
print(len(g), g.ID.nunique(), g.cls.value_counts().to_dict(), (g.n/128).describe().to_dict())
np.save(D/'raw.npy', d[ch].to_numpy(np.float32)); g.to_csv(D/'children.csv',index=False)
