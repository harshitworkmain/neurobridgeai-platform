from x import *
import json
out=[]
def rate(t,h,v): 
  k=t==v; return h[k].mean() if k.any() else np.nan
def table(tag,t,q,c,sex,own80=True):
  h=q>=c; f=[]
  for s in(0,1):
    k=sex==s
    f+= [lambda i,s=s:auc(t[i][sex[i]==s],q[i][sex[i]==s]),lambda i,s=s:rate(t[i][sex[i]==s],h[i][sex[i]==s],1),lambda i,s=s:1-rate(t[i][sex[i]==s],h[i][sex[i]==s],0)]
  f=f+[lambda i:f[0](i)-f[3](i),lambda i:f[1](i)-f[4](i),lambda i:f[2](i)-f[5](i),lambda i:h[i][(sex[i]==0)].mean()-h[i][(sex[i]==1)].mean(),
       lambda i:rate(t[i],q[i]>np.quantile(q[i][t[i]==0],.8),1),
       lambda i:(f[1](i)+f[2](i))/2,lambda i:(f[4](i)+f[5](i))/2]
  N=['girls auroc','girls found','girls cleared','boys auroc','boys found','boys cleared','diff auroc','diff found','diff cleared','diff flagged','found at 80% cleared','girls macro','boys macro']
  a=np.arange(len(t)); L=ci(t,*f)
  for n,g_,lo,hi in zip(N,f,*L): out.append(dict(model=tag,measure=n,value=g_(a),lo=lo,hi=hi,girls_yes=((sex==0)&(t==1)).sum(),boys_yes=((sex==1)&(t==1)).sum(),girls=(sex==0).sum()))
cs=sets['games+age']; sx=X.boy.values
for nm,a,b in(('to tablet',~T,T),('to computer',T,~T)):
  cv=cross_val_predict(lr(),X[cs][a],y[a],cv=S5,method='predict_proba')[:,1]; c=cut(y[a],cv); q=lr().fit(X[cs][a],y[a]).predict_proba(X[cs][b])[:,1]
  table('IEEE '+nm+' | transferred',y[b],q,c,sx[b])
  own=cross_val_predict(lr(),X[cs][b],y[b],cv=S5,method='predict_proba')[:,1]; h=np.zeros(len(own))
  for tr,te in S5.split(own,y[b]): h[te]=own[te]-cut(y[b][tr],own[tr])
  table('IEEE '+nm+' | own device',y[b],own,cut(y[b],own),sx[b])
# platform models, locked children and the other device
# the two model files are not in the repository; without them only the IEEE rows are made
P=Path(os.environ.get('MODELS',HERE/'models'))
if not P.exists(): pd.DataFrame(out).to_csv(R/'by_sex_ieee_only.csv',index=False); sys.exit()
from sklearn.model_selection import train_test_split
def score(f):
  m=json.load(open(P/f)); V=X.reindex(columns=m['inputs']).to_numpy(float); V=np.where(np.isnan(V),m['fill'],V); s=(V-m['mean'])/m['scale']@np.array(m['coef'][0])+m['intercept'][0]; return 1/(1+np.exp(-s)),m['cut'],m['scores']
q,c,s=score('desktop-games-and-age.json'); L=(p=='locked_test').values
print('desktop locked',bac(y[L],q[L]>=c),s['locked_test']['macro_accuracy'])
table('Springer computer | new people',y[L],q[L],c,sx[L]); table('Springer computer | other dataset',y[T],q[T],c,sx[T])
pr=pd.read_csv(ML/'round-3/dyslexia-tablet/tables/predictions.csv'); tl=np.flatnonzero(T)
q,c,s=score('tablet-games-and-age.json'); print(pr.part.value_counts().to_dict(),pr.person.min(),pr.person.max(),(pr.answer.values==y[T][pr.person.values]).mean() if pr.person.max()<T.sum() else 'idx')
idx=pr.person.values if pr.person.max()>=T.sum() else tl[pr.person.values]; K=idx[(pr.part!='development').values]
print('tablet locked',bac(y[K],q[K]>=c),s['locked_test']['macro_accuracy'])
table('Springer tablet | new people',y[K],q[K],c,sx[K]); table('Springer tablet | other dataset',y[~T],q[~T],c,sx[~T])
D=pd.DataFrame(out); D.to_csv(R/'by_sex.csv',index=False); print(D.round(3).to_string())
