from x import *
rows=[]; ages=lambda m:np.digitize(X.age[m],[9,12]); names=['7-8','9-11','12-17']
sh=[q for q in range(1,33) if X.loc[T,f'q{q}_clicks'].notna().mean()>.99 and X.loc[~T,f'q{q}_clicks'].notna().mean()>.99]; print('shared',len(sh),sh)
S={'games+age':sets['games+age'],'shared questions + age':['age']+[c for c in ns if int(c[1:].split('_')[0]) in sh],'without Score':sets['without Score']}
def wt(a,b,lang=True):
  f=lambda m:[tuple(r) for r in np.c_[ages(m),y[m]]+0] if not lang else [tuple(r) for r in np.c_[ages(m),y[m],X.spanish_first[m]]]
  A,B=f(a),f(b); ca,cb=pd.Series(A).value_counts(normalize=True),pd.Series(B).value_counts(normalize=True); return np.array([cb.get(k,0)/ca[k] for k in A])
for sn,cs in S.items():
  for d,a,b in(('computer to tablet',~T,T),('tablet to computer',T,~T)):
    F=X[cs]; cv=cross_val_predict(lr(),F[a],y[a],cv=S5,method='predict_proba')[:,1]; own=cross_val_predict(lr(),F[b],y[b],cv=S5,method='predict_proba')[:,1]
    q=lr().fit(F[a],y[a]).predict_proba(F[b])[:,1]; t=y[b]; s=y[a]
    for lang in(False,True):
      w=wt(a,b,lang); r=np.random.default_rng(2026); bo=[]
      for _ in range(1000):
        i=r.integers(0,len(s),len(s)); j=r.integers(0,len(t),len(t)); u=auc(s[i],cv[i],sample_weight=w[i]); v=auc(t[j],q[j]); z0=auc(s[i],cv[i]); bo.append((z0-u,u-v,u))
      L=np.quantile(bo,[.025,.975],axis=0); u=auc(s,cv,sample_weight=w)
      rows.append(dict(inputs=sn,direction=d,mix='age,dx'+(',language' if lang else ''),source_cv=auc(s,cv),expected_with_target_mix=u,ulo=L[0,2],uhi=L[1,2],transferred=auc(t,q),own=auc(t,own),mix_part=auc(s,cv)-u,mlo=L[0,0],mhi=L[1,0],validity_part=u-auc(t,q),vlo=L[0,1],vhi=L[1,1],ess=w.sum()**2/(w**2).sum()))
    if sn!='without Score':
      for k,nm in enumerate(names):
        m=ages(b)==k; Lq=ci(t[m],lambda i:auc(t[m][i],q[m][i]),lambda i:auc(t[m][i],own[m][i])); rows.append(dict(inputs=sn,direction=d,mix='age '+nm,transferred=auc(t[m],q[m]),tlo=Lq[0,0],thi=Lq[1,0],own=auc(t[m],own[m]),olo=Lq[0,1],ohi=Lq[1,1],n=m.sum(),dys=t[m].sum(),own_source_cv=auc(s[ages(a)==k],cv[ages(a)==k])))
p=pd.DataFrame(rows); p.to_csv(R/'post.csv',index=False); print(p.round(3).to_string())
for w in('tablet','computer'):
  d=pd.read_csv(R/f'curve_{w}.csv').pivot_table(index=['n','draw'],columns='way',values=['auroc','macro'])
  z0=pd.read_csv(R/f'curve_{w}.csv'); z0=z0[z0.n==0].set_index('draw')
  for m in('auroc','macro'):
    x=d[m]['source score + target answers']-d[m]['target children only']; e=d[m]['target children only'].dropna(); e=e-e.index.get_level_values('draw').map(z0[m])
    g=pd.DataFrame(dict(stack_minus_target=x.dropna().groupby('n').mean(),lo=x.dropna().groupby('n').quantile(.025),hi=x.dropna().groupby('n').quantile(.975),target_minus_old=e.groupby('n').mean(),elo=e.groupby('n').quantile(.025),ehi=e.groupby('n').quantile(.975),wins=(e>0).groupby('n').mean())); g.to_csv(R/f'paired_{w}_{m}.csv'); print(w,m); print(g.round(3).to_string())
