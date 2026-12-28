from x import *
fast=lambda C=.01:make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),StandardScaler(),LogisticRegression(class_weight='balanced',max_iter=1000,C=C))
which=sys.argv[1]; a,b=(~T,T) if which=='tablet' else (T,~T)
cs=sets['games+age']; Fa,Fb=X[cs][a].to_numpy(float),X[cs][b].to_numpy(float); ya,t=y[a],y[b]; rows=[]
src=lr().fit(Fa,ya); C=src.best_params_['logisticregression__C']; lg=lambda q:np.log(q/(1-q)); sb=lg(np.clip(src.predict_proba(Fb)[:,1],1e-6,1-1e-6))
cva=cross_val_predict(fast(C),Fa,ya,cv=S5,method='predict_proba')[:,1]; c0=lg(cut(ya,cva))
from sklearn.linear_model import LogisticRegression as LR

ag=np.digitize(X.age[b],[9,12]); zs=(sb-sb.mean())/sb.std()
D=np.c_[zs,ag==1,ag==2,zs*(ag==1),zs*(ag==2)].astype(float); D1=np.c_[zs,ag==1,ag==2].astype(float)
for draw in range(20):
  rg=np.random.default_rng(draw); sk=StratifiedKFold(5,shuffle=True,random_state=draw)
  for n in(25,50,100,200,400,800,1600):
    if n>.8*len(t): continue
    q=np.zeros(len(t)); h=np.zeros(len(t))
    for tr,te in sk.split(Fb,t):
      P,N=tr[t[tr]==1],tr[t[tr]==0]; k=max(3,round(n*len(P)/len(tr))); i=np.r_[rg.choice(P,k,False),rg.choice(N,n-k,False)]
      Z=D if n>=200 else D1; f=lambda j:LR(class_weight='balanced',C=1,max_iter=1000).fit(Z[j],t[j]); m=f(i); cv=np.zeros(len(i))
      for u,v in StratifiedKFold(min(5,k),shuffle=True,random_state=draw).split(i,t[i]): cv[v]=f(i[u]).decision_function(Z[i[v]])
      q[te]=m.decision_function(Z[te]); h[te]=q[te]>=cut(t[i],cv)
    rows.append(dict(tested_on=which,way='old score updated by age',n=n,draw=draw,auroc=np.mean([auc(t[te],q[te]) for _,te in sk.split(Fb,t)]),macro=bac(t,h)))
r=pd.DataFrame(rows); r.to_csv(R/f'curve_age_{which}.csv',index=False); print(which); print(r.groupby('n')[['auroc','macro']].agg(['mean','std']).round(3))
