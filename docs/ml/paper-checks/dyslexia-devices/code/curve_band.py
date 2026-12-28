from x import *
fast=lambda C:make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),StandardScaler(),LogisticRegression(class_weight='balanced',max_iter=1000,C=C))
cs=sets['games+age']; rows=[]
for which,a,b in(('tablet',~T,T),('computer',T,~T)):
  Fa,Fb=X[cs][a].to_numpy(float),X[cs][b].to_numpy(float); t=y[b]; ag=X.age[b].to_numpy(); s=lr().fit(Fa,y[a]).predict_proba(Fb)[:,1]
  B={'7-8':ag<9,'9-17':ag>=9}
  for k,m in B.items(): rows.append((which,k,0,0,auc(t[m],s[m])))
  for draw in range(20):
    rg=np.random.default_rng(draw); sk=StratifiedKFold(5,shuffle=True,random_state=draw)
    for n in(50,100,200,400,800):
      q=np.zeros(len(t)); o=[]
      for tr,te in sk.split(Fb,t):
        P,N=tr[t[tr]==1],tr[t[tr]==0]; k=round(n*len(P)/len(tr)); i=np.r_[rg.choice(P,k,False),rg.choice(N,n-k,False)]
        r=fast(.003 if n<=200 else .01).fit(Fb[i],t[i]).decision_function(Fb[te]); o.append([auc(t[te][m[te]],r[m[te]]) for m in B.values()])
      for k,v in zip(B,np.mean(o,0)): rows.append((which,k,n,draw,v))
r=pd.DataFrame(rows,columns=['device','band','n','draw','auroc']); r.to_csv(R/'curve_band.csv',index=False)
print(r.groupby(['device','band','n']).auroc.agg(['mean',lambda x:x.quantile(.025),lambda x:x.quantile(.975)]).round(3).to_string())
