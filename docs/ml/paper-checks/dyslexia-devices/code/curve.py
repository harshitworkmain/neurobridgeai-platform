from x import *
fast=lambda C=.01:make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),StandardScaler(),LogisticRegression(class_weight='balanced',max_iter=1000,C=C))
which=sys.argv[1]; a,b=(~T,T) if which=='tablet' else (T,~T)
cs=sets['games+age']; Fa,Fb=X[cs][a].to_numpy(float),X[cs][b].to_numpy(float); ya,t=y[a],y[b]; rows=[]
src=lr().fit(Fa,ya); C=src.best_params_['logisticregression__C']; lg=lambda q:np.log(q/(1-q)); sb=lg(np.clip(src.predict_proba(Fb)[:,1],1e-6,1-1e-6))
cva=cross_val_predict(fast(C),Fa,ya,cv=S5,method='predict_proba')[:,1]; c0=lg(cut(ya,cva))
from sklearn.linear_model import LogisticRegression as LR
for draw in range(20):
  rg=np.random.default_rng(draw); sk=StratifiedKFold(5,shuffle=True,random_state=draw)
  for n in(0,25,50,100,200,400,800,1600):
    if n>.8*len(t): continue
    out={k:[np.zeros(len(t)),np.zeros(len(t))] for k in(['source model as is'] if n==0 else ['new cut-off only','target children only','both, equal weight','source score + target answers'])}
    for tr,te in sk.split(Fb,t):
      if n==0: out['source model as is'][0][te]=sb[te]; out['source model as is'][1][te]=sb[te]>=c0; continue
      P,N=tr[t[tr]==1],tr[t[tr]==0]; k=max(3,round(n*len(P)/len(tr))); i=np.r_[rg.choice(P,k,False),rg.choice(N,n-k,False)]
      f=min(5,k); ss=StratifiedKFold(f,shuffle=True,random_state=draw)
      def put(nm,q,c): out[nm][0][te]=q; out[nm][1][te]=q>=c
      # one straight line maps old score to the new device's chance; ranking unchanged
      put('new cut-off only',sb[te],cut(t[i],sb[i]))
      def fitp(Z,Zt,w=False):
        cv=np.zeros(len(i))
        def fp(j,Q):
          if w:
            A=np.r_[Fa,Z[j]]; yy=np.r_[ya,t[i][j]]; W=np.r_[np.ones(len(ya)),np.full(len(j),len(ya)/len(j))]
            m=fast(C); m.fit(A,yy,logisticregression__sample_weight=W)
          else: m=fast(.003 if n<=200 else .01); m.fit(Z[j],t[i][j])
          return m.decision_function(Q)
        for u,v in ss.split(i,t[i]): cv[v]=fp(u,Z[v])
        return fp(np.arange(len(i)),Zt),cut(t[i],cv)
      put('target children only',*fitp(Fb[i],Fb[te])); put('both, equal weight',*fitp(Fb[i],Fb[te],True))
      # source score kept, small correction learnt from target answers: score z + ridge on answers (score barely penalised)
      G=np.c_[Fb,np.repeat(((sb-sb[i].mean())/sb[i].std())[:,None],1,1)*1.0]
      def stk(j,Q):
        im=SimpleImputer(strategy='median',keep_empty_features=True).fit(G[i][j]); sc=StandardScaler().fit(im.transform(G[i][j])); tf=lambda A:(lambda B:np.c_[B[:,:-1],B[:,-1:]*10])(np.clip(sc.transform(im.transform(A)),-6,6))
        return LR(class_weight='balanced',C=.003 if n<=200 else .01,max_iter=1000).fit(tf(G[i][j]),t[i][j]).decision_function(tf(Q))
      cv=np.zeros(len(i))
      for u,v in ss.split(i,t[i]): cv[v]=stk(u,G[i][v])
      put('source score + target answers',stk(np.arange(len(i)),G[te]),cut(t[i],cv))
    for k,(q,h) in out.items(): 
      A=np.mean([auc(t[te],q[te]) for _,te in sk.split(Fb,t)])
      rows.append(dict(tested_on=which,way=k,n=n,draw=draw,auroc=A,macro=bac(t,h)))
  pd.DataFrame(rows).to_csv(R/f'curve_{which}.csv',index=False)
