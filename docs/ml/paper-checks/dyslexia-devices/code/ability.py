from x import *
import statsmodels.formula.api as smf; from statsmodels.stats.multitest import multipletests as mt
sh=[q for q in range(1,33) if X.loc[T,f'q{q}_clicks'].notna().mean()>.99 and X.loc[~T,f'q{q}_clicks'].notna().mean()>.99]
Z=pd.DataFrame({q:(X[f'q{q}_hit_share']-X[f'q{q}_hit_share'].mean())/X[f'q{q}_hit_share'].std() for q in sh}); rows=[]
for q in range(1,33):
  if X.loc[T,f'q{q}_hit_share'].notna().sum()==0: continue
  ab=Z[[k for k in sh if k!=q]].mean(axis=1)
  d=pd.DataFrame(dict(v=X[f'q{q}_hit_share'],T=T.astype(int),age=(X.age-10.5)/2.5,boy=X.boy,D=y,ab=ab)).dropna(); d=d[d.age.between(d[d['T']==1].age.min(),d[d['T']==1].age.max())]; d.v/=d.v.std()
  m=smf.ols('v~T+age+I(age**2)+boy+D+ab',d).fit(cov_type='HC3'); n=smf.ols('v~T*D+T*ab+age+I(age**2)+boy',d).fit(cov_type='HC3')
  rows.append(dict(question=q,shift=m.params['T'],p=m.pvalues['T'],change=n.params['T:D'],p_int=n.pvalues['T:D']))
r=pd.DataFrame(rows); r['shifted']=mt(r.p,.05,'fdr_bh')[0]; r['link']=mt(r.p_int,.05,'fdr_bh')[0]; r.to_csv(R/'items_ability.csv',index=False); print(len(sh),r.shifted.sum(),r.link.sum(),r[r.link].round(3).to_string()); print(r[r.question.isin([1,2,4,23,27,31,32])].round(3).to_string())
