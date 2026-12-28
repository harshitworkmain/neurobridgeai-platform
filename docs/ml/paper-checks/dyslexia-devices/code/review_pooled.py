from x import *
from sklearn.linear_model import LogisticRegression as LR
from sklearn.ensemble import RandomForestClassifier as RF
from joblib import Parallel,delayed
import statsmodels.api as sm
fast=lambda C:make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),StandardScaler(),LogisticRegression(class_weight='balanced',max_iter=1000,C=C))
cs=sets['games+age']; dec=lambda m,Z:m.decision_function(Z)
def draw(which,n,d):
  a,b=(~T,T) if which=='tablet' else (T,~T); Fa,Fb,ya,t=X[cs][a].to_numpy(float),X[cs][b].to_numpy(float),y[a],y[b]
  C=OLD[which][1]; rg=np.random.default_rng(d); f=np.zeros(len(t),int); o={}
  for k,(tr,te) in enumerate(StratifiedKFold(5,shuffle=True,random_state=d).split(Fb,t)):
    f[te]=k; P,N=tr[t[tr]==1],tr[t[tr]==0]; m=round(n*len(P)/len(tr)); i=np.r_[rg.choice(P,m,False),rg.choice(N,n-m,False)]
    def put(nm,q): o.setdefault(nm,np.zeros(len(t)))[te]=q
    put('new only, logistic',fast(.003).fit(Fb[i],t[i]).decision_function(Fb[te]))
    for w in(.25,1,4):
      M=fast(.003 if n<=200 else .01); M.fit(np.r_[Fa,Fb[i]],np.r_[ya,t[i]],logisticregression__sample_weight=np.r_[np.full(len(ya),w*n/len(ya)),np.ones(n)]); put(f'pooled fairly, old weight {w}',M.decision_function(Fb[te]))
  return f,o
OLD={}; 
for wh in('tablet','computer'):
  a,b=(~T,T) if wh=='tablet' else (T,~T); F=X[cs]; m=lr().fit(F[a],y[a]); OLD[wh]=(m.decision_function(F[b]),m.best_params_['logisticregression__C'],m.decision_function(F[b]))
def bauc(t,q,W):  # AUROC of one score for many bootstrap weightings at once (rows of W)
  o=np.argsort(q,kind='stable'); w=W[:,o]; p=t[o]==1; n=np.cumsum(w*~p,axis=1); return (w*p*n).sum(1)/((w*p).sum(1)*(w*~p).sum(1))
def run(wh,n):
  b=T if wh=='tablet' else ~T; t=y[b]; r=np.random.default_rng(1); N=1000
  W=np.array([np.bincount(r.integers(0,len(t),len(t)),minlength=len(t)) for _ in range(N)],np.float32); W=np.r_[np.ones((1,len(t)),np.float32),W]; pick=r.integers(20,size=N); A={}
  for d in range(20):
    f,o=draw(wh,n,d); o=dict(o,old_logistic=OLD[wh][0],old_forest=OLD[wh][2])
    for nm,q in o.items(): A.setdefault(nm,[]).append(np.mean([bauc(t[f==k],q[f==k],W[:,f==k]) for k in range(5)],axis=0))
  A={k:np.array(v) for k,v in A.items()}; out=[]
  for nm in A:
    if nm.startswith('old'): continue
    x=A[nm]-A['old_forest' if 'forest' in nm else 'old_logistic']; z=A[nm]-A['new only, logistic']; g=lambda m:np.quantile(m[pick,np.arange(1,N+1)],[.025,.975])
    out.append(dict(to=wh,n=n,way=nm,auroc=A[nm][:,0].mean(),minus_old=x[:,0].mean(),lo=g(x)[0],hi=g(x)[1],minus_new_only=z[:,0].mean(),nlo=g(z)[0],nhi=g(z)[1],wins=(x[:,0]>0).mean()))
  return out
if __name__=='__main__':
  R_=pd.DataFrame(run(sys.argv[1],int(sys.argv[2]))); R_.to_csv(R/f'review_pooled_{sys.argv[1]}_{sys.argv[2]}.csv',index=False); print(R_.round(3).to_string())
