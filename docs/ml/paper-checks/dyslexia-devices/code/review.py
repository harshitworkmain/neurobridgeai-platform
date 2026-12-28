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
    put('new only, forest',RF(300,min_samples_leaf=3,class_weight='balanced',random_state=d,n_jobs=1).fit(np.nan_to_num(Fb[i],nan=-1),t[i]).predict_proba(np.nan_to_num(Fb[te],nan=-1))[:,1])
    for w in(.1,.25,.5,1):
      M=fast(C); M.fit(np.r_[Fa,Fb[i]],np.r_[ya,t[i]],logisticregression__sample_weight=np.r_[np.full(len(ya),w*n/len(ya)),np.ones(n)]*(len(ya)+n)/(n*(1+w))); put(f'pooled, old weight {w}',M.decision_function(Fb[te]))
  return f,o
OLD={}; 
for wh in('tablet','computer'):
  a,b=(~T,T) if wh=='tablet' else (T,~T); F=X[cs]; m=lr().fit(F[a],y[a]); p=m.predict_proba(F[b])[:,1]; C=m.best_params_['logisticregression__C']
  OLD[wh]=(np.log(p/(1-p)),C,gb().fit(F[a],y[a]).decision_function(F[b]))
  t=y[b]; pi=y[a].mean(); l=OLD[wh][0]+np.log(pi/(1-pi))   # undo balanced weights
  cv=cross_val_predict(lr(),F[a],y[a],cv=S5,method='decision_function')+np.log(pi/(1-pi))
  own=cross_val_predict(lr(),F[b],y[b],cv=S5,method='decision_function')+np.log(t.mean()/(1-t.mean()))
  def cal(t,l): s=sm.Logit(t,sm.add_constant(l)).fit(disp=0); g=sm.GLM(t,np.ones(len(t)),family=sm.families.Binomial(),offset=l).fit(); return dict(slope=s.params[1],slo=s.conf_int()[1][0],shi=s.conf_int()[1][1],citl=g.params[0],mean_pred=(1/(1+np.exp(-l))).mean(),observed=t.mean())
  for nm,(q,v) in dict(own_source=(y[a],cv),transferred=(t,l),own_new=(t,own)).items(): print(wh,nm,{k:round(float(z_),3) for k,z_ in cal(q,v).items()})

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
  R_=pd.DataFrame(run(sys.argv[1],int(sys.argv[2]))); R_.to_csv(R/f'review_updates_{sys.argv[1]}_{sys.argv[2]}.csv',index=False); print(R_.round(3).to_string())
