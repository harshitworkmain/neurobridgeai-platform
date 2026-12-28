from x import *
rows=[]
def run(tag,sub):
  for mn,mk in(('logistic',lr),('trees',gb)):
    for sn,cs in sets.items():
      if sn=='background only' and tag!='all': continue
      F0=X[cs]
      for src,a,b in(('computer to tablet',~T&sub,T&sub),('tablet to computer',T&sub,~T&sub)):
        own=cross_val_predict(mk(),F0[b],y[b],cv=S5,method='predict_proba')[:,1]; t=y[b]
        co=np.zeros(len(t))
        # ceiling at cut-off taken from the other folds
        hit=np.zeros(len(t),int)
        for tr,te in S5.split(own,t): hit[te]=own[te]>=cut(t[tr],own[tr])
        oa,ob=auc(t,own),bac(t,hit)
        for al in('as is','standardised per device'):
          F=F0 if al=='as is' else z(F0[a|b],T[a|b]).reindex(X.index)
          cv=cross_val_predict(mk(),F[a],y[a],cv=S5,method='predict_proba')[:,1]; c=cut(y[a],cv)
          q=mk().fit(F[a],y[a]).predict_proba(F[b])[:,1]; c2=cut(t,q)
          L=ci(t,lambda i:auc(t[i],q[i]),lambda i:bac(t[i],q[i]>=c),lambda i:bac(t[i],q[i]>=c2),lambda i:auc(t[i],own[i]),lambda i:auc(t[i],own[i])-auc(t[i],q[i]))
          w=pd.crosstab(np.digitize(X.age[a],[9,12]),y[a],normalize=True).stack(); w2=pd.crosstab(np.digitize(X.age[b],[9,12]),t,normalize=True).stack()
          k=list(zip(np.digitize(X.age[b],[9,12]),t)); W=np.array([w[i]/w2[i] for i in k])
          rows.append(dict(children=tag,model=mn,inputs=sn,direction=src,align=al,n_source=a.sum(),n_target=b.sum(),dys_target=t.sum(),cv_source_auroc=auc(y[a],cv),cv_source_macro=bac(y[a],cv>=c),
            auroc=auc(t,q),auroc_lo=L[0,0],auroc_hi=L[1,0],macro=bac(t,q>=c),macro_lo=L[0,1],macro_hi=L[1,1],macro_best=bac(t,q>=c2),best_lo=L[0,2],best_hi=L[1,2],sens=(q>=c)[t==1].mean(),spec=(q<c)[t==0].mean(),
            own_auroc=oa,own_lo=L[0,3],own_hi=L[1,3],own_macro=ob,gap_auroc=oa-auc(t,q),gap_lo=L[0,4],gap_hi=L[1,4],auroc_age_dx_weighted=auc(t,q,sample_weight=W)))
          pd.DataFrame(rows).to_csv(R/'transfer.csv',index=False)
run('all',np.ones(len(X),bool)); run('Spanish-only',(X.spanish_first==1).values)
