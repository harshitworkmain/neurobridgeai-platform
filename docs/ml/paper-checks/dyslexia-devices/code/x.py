"""Shared settings: data, models, input sets, bootstrap. Put the two files from Kaggle in ../data (see README.md)."""
import os,sys,warnings,json; warnings.filterwarnings('ignore')
from pathlib import Path; import numpy as np,pandas as pd
from prepare import load
from sklearn.pipeline import make_pipeline; from sklearn.impute import SimpleImputer; from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression; from sklearn.ensemble import HistGradientBoostingClassifier as H
from sklearn.model_selection import GridSearchCV,StratifiedKFold,cross_val_predict
from sklearn.metrics import roc_auc_score as auc,balanced_accuracy_score as bac,roc_curve
HERE=Path(__file__).resolve().parents[1]; ML=HERE.parents[1]; R=Path(os.environ.get('OUT',HERE/'results')); R.mkdir(exist_ok=True); X,y,p=load(Path(os.environ.get('DATA',HERE/'data'))); X=X.copy(); y=np.asarray(y); T=(p=='tablet').values
S5=StratifiedKFold(5,shuffle=True,random_state=2026)
def lr(): return GridSearchCV(make_pipeline(SimpleImputer(strategy='median',keep_empty_features=True),StandardScaler(),LogisticRegression(class_weight='balanced',max_iter=2000)),{'logisticregression__C':[.001,.003,.01,.03,.1]},scoring='roc_auc',cv=StratifiedKFold(3,shuffle=True,random_state=2026))
def gb(): return H(max_iter=150,learning_rate=.05,max_leaf_nodes=8,min_samples_leaf=30,l2_regularization=5,class_weight='balanced',random_state=2026)
bg=['boy','spanish_first','other_language']; g=[c for c in X if c[0]=='q' and c[1].isdigit()]
ns=[c for c in g if not c.endswith('_score')]
both=lambda cs:[c for c in cs if X.loc[T,c].notna().any()]
sets={'all as filed':both(bg+['age']+g),'without Score':both(bg+['age']+ns),'games+age':both(['age']+ns),'games only':both(ns),'background only':bg+['age']}
def cut(t,q): f,s,h=roc_curve(t,q); return h[np.argmax(s-f)]
def ci(t,*fs,n=1000):
  r=np.random.default_rng(2026); o=[]
  for _ in range(n):
    i=r.integers(0,len(t),len(t))
    if 0<t[i].sum()<len(i): o.append([f(i) for f in fs])
  return np.quantile(o,[.025,.975],axis=0)
def z(F,m): 
  F=F.copy()
  for k in(m,~m): F[k]=((F[k]-F[k].mean())/F[k].std().replace(0,1)).values
  return F
