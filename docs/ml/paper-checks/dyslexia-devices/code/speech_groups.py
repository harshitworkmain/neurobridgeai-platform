import pandas as pd,numpy as np,json
from sklearn.metrics import roc_auc_score as auc
import os; from pathlib import Path
R=str(Path(__file__).resolve().parents[3])+'/'  # docs/ml; the rows of L2-ARCTIC are not in the repository (licence), give their file in L2_ROWS
d=pd.read_csv(R+'round-2/speech-in-context/tables/predictions.csv',usecols=['part','speaker','age','sex','wrong','Sequence network (GRU)']).rename(columns={'Sequence network (GRU)':'q'}); print(d.part.unique())
r=json.load(open(R+'round-2/speech-in-context/tables/results.json')); c=r['cut']['Sequence network (GRU)'] if 'cut' in r else None; print('cut',c)
if isinstance(c,(list,dict)): c=np.mean(list(c.values()) if isinstance(c,dict) else c)
e=pd.read_csv(os.environ['L2_ROWS']); e=e[e.run.str.startswith('first 60')].rename(columns={'chance_wrong':'q'}); e['sex']=e.gender.str.lower(); print(e.speaker.nunique(),len(e))
def tab(x,name,groups):
  sp=x.speaker.unique(); g=np.random.default_rng(2026); agg={}
  x=x.assign(h=x.q>=c); 
  A=x.groupby(['speaker','wrong']).h.agg(['sum','size']).unstack(fill_value=0); info=x.drop_duplicates('speaker').set_index('speaker')
  def m(ix): B=A.loc[ix].sum(); f=B['sum'][1]/B['size'][1]; k=1-B['sum'][0]/B['size'][0]; return np.array([f,k,(f+k)/2])
  res={}
  for n,fn in groups.items():
    ids=info.index[fn(info)].to_numpy(); v=m(ids); bs=np.array([m(g.choice(ids,len(ids))) for _ in range(1000)]); res[n]=(v,bs); k=x.speaker.isin(ids)
    lo,hi=np.quantile(bs,[.025,.975],0); print(name,n,len(ids),'speakers | found %.1f cleared %.1f macro %.1f (%.1f-%.1f)'%(*(100*v),100*lo[2],100*hi[2]),'auroc %.3f'%auc(x.wrong[k],x.q[k]))
  a,b=[k for k in groups if k in('female','male')]; w=res[a][1]-res[b][1]; print('  diff F-M macro %.1f (%.1f to %.1f)'%(100*(res[a][0]-res[b][0])[2],*(100*np.quantile(w[:,2],[.025,.975]))))
S={'all':lambda i:i.index==i.index,'female':lambda i:i.sex=='f','male':lambda i:i.sex=='m'}
L=d[d.part!='train']; L=L[~L.part.str.contains('dev|train')]
tab(L,'new',dict(S,**{'6-9':lambda i:i.age<10,'10-15':lambda i:(i.age>=10)&(i.age<16),'16+':lambda i:i.age>=16}))
tab(e,'L2',S)
