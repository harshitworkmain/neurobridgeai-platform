from x import *
import statsmodels.formula.api as smf
rows=[]
for q in range(1,33):
  if X.loc[T,f'q{q}_hit_share'].notna().sum()==0: continue
  d=pd.DataFrame(dict(v=X[f'q{q}_hit_share'],T=T.astype(int),age=(X.age-10.5)/2.5,boy=X.boy,sp=X.spanish_first,D=y)).dropna()
  if q: # same ages on both devices only
    lo=d[d['T']==1].age.min(); hi=d[d['T']==1].age.max(); d=d[d.age.between(lo,hi)]
  sd=d.v.std(); d.v=d.v/sd
  m=smf.ols('v~T+age+I(age**2)+boy+D',d).fit(cov_type='HC3'); n=smf.ols('v~T*D+age+I(age**2)+boy',d).fit(cov_type='HC3')
  s=smf.ols('v~T+age+I(age**2)+boy+D',d[d.sp==1]).fit(cov_type='HC3')
  e=[smf.ols('v~D+age+I(age**2)+boy',d[d['T']==k]).fit(cov_type='HC3') for k in(0,1)]
  rows.append(dict(question=q,n=len(d),shift=m.params['T'],lo=m.conf_int().loc['T',0],hi=m.conf_int().loc['T',1],p=m.pvalues['T'],shift_spanish_only=s.params['T'],
   dys_computer=e[0].params['D'],dys_tablet=e[1].params['D'],p_dys_computer=e[0].pvalues['D'],p_dys_tablet=e[1].pvalues['D'],interaction=n.params['T:D'],p_int=n.pvalues['T:D']))
r=pd.DataFrame(rows)
from statsmodels.stats.multitest import multipletests as mt
r['shifted']=mt(r.p,.05,'fdr_bh')[0]; r['link_changed']=mt(r.p_int,.05,'fdr_bh')[0]
r.to_csv(R/'items.csv',index=False); print(r.round(3).to_string()); print(r.shifted.sum(),r.link_changed.sum(),len(r), r[['dys_computer','dys_tablet']].corr(method='spearman').iloc[0,1])
