from x import *; import statsmodels.formula.api as smf; from statsmodels.stats.multitest import multipletests as mt
for nm,ex,sub in(('native language adjusted','+sp+sp:T+sp:D',None),('Spanish-only children','',1)):
  r=[]
  for q in range(1,33):
    if q==29: continue
    d=pd.DataFrame(dict(v=X[f'q{q}_hit_share'],T=T.astype(int),age=(X.age-10.5)/2.5,boy=X.boy,sp=X.spanish_first,D=y)).dropna()
    if sub: d=d[d.sp==1]
    d.v/=d.v.std(); m=smf.ols('v~T*D+age+I(age**2)+boy'+ex,d).fit(cov_type='HC3'); u=smf.ols('v~T+D+age+I(age**2)+boy'+(ex.replace('+sp:D','')),d).fit(cov_type='HC3')
    r.append((q,m.params['T:D'],m.pvalues['T:D'],u.pvalues['T']))
  r=pd.DataFrame(r,columns=['q','int','p','ps']); r['s']=mt(r.p,.05,'fdr_bh')[0]; print(nm,'link changed:',r[r.s].q.tolist(),'shifted',mt(r.ps,.05,'fdr_bh')[0].sum())
