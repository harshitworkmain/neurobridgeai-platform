"""Added leakage check: folds by child against folds by window, with real labels and with labels permuted between children."""
import sys, json, time
from pathlib import Path
import numpy as np, pandas as pd, torch
from scipy.signal import welch
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import StratifiedKFold, train_test_split
from torch import nn
H=Path(__file__).resolve().parents[1]; D=H/'data'; O=H/'results'; SEED=2026; model,split,labels,perm=sys.argv[1:5]; perm=int(perm); torch.set_num_threads(1)
d=pd.read_pickle(D/'children.pkl'); y=d.adhd.to_numpy()
_,locked=train_test_split(np.arange(len(d)),test_size=30,stratify=y,random_state=SEED)
want=pd.read_csv(H.parents[1]/'round-2/attention-eeg/tables/predictions.csv')
assert set(want.person[want.part=='locked_test'])==set(d.child.iloc[locked]), 'locked children differ'
dev=np.setdiff1d(np.arange(len(d)),locked); owner=np.load(D/'owner.npy'); keep=np.isin(owner,dev); own=owner[keep]
lab=y.copy()
if labels=='permuted': lab[dev]=np.random.default_rng(100+perm).permutation(y[dev])
t=lab[own]
w=np.load(D/'windows.npy',mmap_mode='r')[keep].astype(np.float32)
alt=np.concatenate([np.flatnonzero(own==c)[::2] for c in dev]); alt.sort(); own=own[alt]; t=t[alt]; w=w[alt]; folds=np.zeros(len(own),int)
if split=='child':
    for k,(_,te) in enumerate(StratifiedKFold(5,shuffle=True,random_state=SEED).split(dev,lab[dev])): folds[np.isin(own,dev[te])]=k
else:
    for k,(_,te) in enumerate(StratifiedKFold(5,shuffle=True,random_state=SEED).split(own,t)): folds[te]=k
def net():
    if model=='EEGNet': return nn.Sequential(nn.Unflatten(1,(1,19)),nn.Conv2d(1,8,(1,64),padding=(0,32),bias=False),nn.BatchNorm2d(8),nn.Conv2d(8,16,(19,1),groups=8,bias=False),nn.BatchNorm2d(16),nn.ELU(),nn.AvgPool2d((1,4)),nn.Dropout(.4),nn.Conv2d(16,16,(1,16),padding=(0,8),groups=16,bias=False),nn.Conv2d(16,16,1,bias=False),nn.BatchNorm2d(16),nn.ELU(),nn.AvgPool2d((1,8)),nn.Dropout(.4),nn.Flatten(),nn.LazyLinear(1))
    class G(nn.Module):
        def __init__(s):
            super().__init__(); L=lambda a,b:[nn.Conv1d(a,b,7,padding=3),nn.BatchNorm1d(b),nn.ELU(),nn.MaxPool1d(4),nn.Dropout(.3)]
            s.c=nn.Sequential(*L(19,32),*L(32,48)); s.g=nn.GRU(48,32,batch_first=True,bidirectional=True); s.o=nn.Sequential(nn.Dropout(.4),nn.Linear(64,1))
        def forward(s,x): return s.o(s.g(s.c(x).transpose(1,2))[0].mean(1))
    return G()
if model=='RF':
    f,p=welch(w,128,nperseg=256,axis=2); tot=p[:,:,(f>=1)&(f<=45)].sum(2)
    F=np.concatenate([a for lo,hi in ((1,4),(4,8),(8,13),(13,30),(30,45)) for b in [p[:,:,(f>=lo)&(f<hi)].sum(2)] for a in (np.log(b),b/tot)],1)
P=np.zeros(len(own)); t0=time.time(); x=torch.tensor(w); T=torch.tensor(t,dtype=torch.float32)
for k in range(5):
    tr,te=np.flatnonzero(folds!=k),np.flatnonzero(folds==k)
    if model=='RF': P[te]=RandomForestClassifier(300,min_samples_leaf=2,random_state=SEED,n_jobs=1).fit(F[tr],t[tr]).predict_proba(F[te])[:,1]; continue
    torch.manual_seed(SEED*10); n=net(); X,Y=x[tr],T[tr]; n(X[:2]); E=12
    opt=torch.optim.AdamW(n.parameters(),1e-3,weight_decay=.05); plan=torch.optim.lr_scheduler.OneCycleLR(opt,3e-3,total_steps=E*(len(X)//64)+1); n.train()
    for _ in range(E):
        for i in torch.randperm(len(X)).split(64)[:len(X)//64]:
            opt.zero_grad(); nn.functional.binary_cross_entropy_with_logits(n(X[i])[:,0],Y[i]).backward(); opt.step(); plan.step()
        if time.time()-t0>1e9: break
    n.eval()
    with torch.no_grad(): P[te]=np.concatenate([torch.sigmoid(n(x[te][i:i+512])[:,0]).numpy() for i in range(0,len(te),512)])
    print(k,round(time.time()-t0),flush=True)
c=(P>=.5).astype(int)
def mac(m=None):
    W=np.ones(len(t)) if m is None else m[own]
    return .5*((W*(c==1)*(t==1)).sum()/(W*(t==1)).sum()+(W*(c==0)*(t==0)).sum()/(W*(t==0)).sum())
rng=np.random.default_rng(SEED); B=[]
for _ in range(1000):
    m=np.zeros(len(d)); np.add.at(m,rng.choice(dev,len(dev)),1); B.append(mac(m))
r=dict(model=model,split=split,labels=labels,perm=perm,windows=len(own),children=len(dev),macro_accuracy=mac(),low=np.percentile(B,2.5),high=np.percentile(B,97.5),seconds=round(time.time()-t0))
O.mkdir(exist_ok=True); json.dump(r,open(O/f'noverlap_{model}_{split}_{labels}_{perm}.json','w')); print(r)
