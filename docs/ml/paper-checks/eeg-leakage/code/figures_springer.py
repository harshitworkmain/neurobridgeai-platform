import json,glob,numpy as np,pandas as pd,matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch
import os; from pathlib import Path
H=Path(__file__).resolve().parents[1]; R=str(H.parents[1])+'/'; O=os.environ.get('OUT',str(H/'figures'))+'/'; os.makedirs(O,exist_ok=True)
plt.rcParams.update({'font.family':'Liberation Sans','font.size':8,'axes.edgecolor':'#c2c2c2','axes.linewidth':.8,'xtick.color':'#666666','ytick.color':'#191919','text.color':'#191919','axes.labelcolor':'#666666','pdf.fonttype':42,'axes.spines.top':False,'axes.spines.right':False,'axes.spines.left':False,'ytick.left':False,'xtick.major.size':0})
B,Or,A,G,INK,MUT='#257de0','#f47230','#00b894','#8a8a8a','#191919','#666666'
def save(f,n): f.savefig(O+n+'.pdf',bbox_inches='tight',pad_inches=.03,metadata={'Creator':None,'Producer':None}); f.savefig(O+n+'.png',dpi=300,bbox_inches='tight',pad_inches=.03,metadata={'Software':None}); plt.close(f)
# 2: levels of evidence
d=pd.read_csv(R+'round-5/tables/four_levels.csv').set_index('label'); e=pd.read_csv(R+'external-validation/tables/three_levels.csv').set_index('label')
rows=[('Speech sounds','Speech sounds (before 27 Dec)',.5),('Movement, 11 moves','Movement (in the app)',1/11),('Touch, tablet','Touch, taps and drags (tablet)',.5),('Touch, phone','Touch, taps and drags (phone)',.5),('Story parts','Story parts (in the app)',.5),('Dyslexia games, computer','Dyslexia games (computer)',.5),('Dyslexia games, tablet','Dyslexia games (tablet)',.5),('Gaze, 9 zones','Eye tracking (webcam)',1/9),('Attention, game','Attention (game)',.5),('Attention, EEG','Attention (EEG; paper only)',.5)]
f,ax=plt.subplots(figsize=(6.3,3.9)); out=[]
for i,(n,k,ch) in enumerate(rows):
    y=len(rows)-1-i; r=d.loc[k] if k in d.index else e.loc[k]; s=e.loc[{'Speech sounds':'Speech sounds (as it was)','Dyslexia games, computer':'Dyslexia games (computer)','Dyslexia games, tablet':'Dyslexia games (tablet)','Gaze, 9 zones':'Eye tracking (webcam)','Attention, game':'Attention (game)'}.get(n,list(e.index)[0])]
    ax.axhline(y,color='#efefef',lw=.8,zorder=0); ax.plot([ch*100]*2,[y-.33,y+.33],color=G,lw=1.4,ls=(0,(1.5,1.2)),label='Chance' if i==0 else None)
    tr=r.get('training',np.nan)
    if tr==tr: ax.plot(tr*100,y,marker='D',ms=5,mfc='white',mec=G,mew=1.2,ls='none',label='People it learned from' if i==0 else None)
    for key,c,mk,dy,lab in (('cross_validation',B,'o',.2,'Cross-validation by person'),('new_people',A,'s',0,'New people, same source'),('outside',Or,'^',-.2,'Another dataset')):
        v=r[key]; lo,hi=r[key+'_low'],r[key+'_high']
        if n.startswith('Movement') and key=='outside': v,lo,hi=.352,.274,.435
        if lo!=lo and n in('Speech sounds','Dyslexia games, computer','Dyslexia games, tablet','Gaze, 9 zones','Attention, game'): lo,hi=s[key+'_low'],s[key+'_high']
        if v!=v: continue
        out.append((n,key,round(v*100,1),round(lo*100,1),round(hi*100,1))); hol=(n.startswith('Movement') and key=='outside')
        if lo==lo: ax.plot([lo*100,hi*100],[y+dy]*2,color=c,lw=1.6,alpha=.55,solid_capstyle='round')
        ax.plot(v*100,y+dy,marker=mk,ms=6.5,mfc='white' if hol else c,mec=c if hol else 'white',mew=1.2 if hol else .7,ls='none',label=lab if (i==0) else None)
ax.set_yticks(range(len(rows)),[r[0] for r in rows][::-1]); ax.set_xlim(5,102); ax.set_ylim(-.6,len(rows)-.4); ax.set_xlabel('Macro accuracy (%)'); ax.grid(axis='x',color='#e7e7e7',lw=.6); ax.set_axisbelow(True)
h,l=ax.get_legend_handles_labels(); ax.legend(h,l,loc='lower center',bbox_to_anchor=(.42,1.0),ncol=3,frameon=False,handletextpad=.4,columnspacing=1.4,fontsize=8)
save(f,'evidence'); pd.DataFrame(out,columns=['skill','level','value','low','high']).to_csv(O+'evidence.csv',index=False); print(pd.DataFrame(out).to_string())
# 3: same person in training and test
J=lambda p:json.load(open(p)); ck=J(R+'round-2/movement-named-moves/tables/results.json')
res=lambda m,s,l:[J(x)['macro_accuracy'] for x in sorted(glob.glob(f'{H}/results/{m}_{s}_{l}_*.json'))]
pairs=[('Movement, 11 moves\nlogistic regression',ck['development']['Logistic regression']['macro_accuracy'],ck['checks']['Clips split at random, so the same children are in training and test (inflated on purpose)']['macro_accuracy'],None)]
for m,t in (('RF','random forest'),('EEGNet','EEGNet')):
    for l,u in (('real','ADHD from EEG'),('permuted','Labels swapped between children')):
        a,b=res(m,'child',l),res(m,'window',l)
        if a and b: pairs.append((f'{u}\n{t}',np.mean(a),np.mean(b),(a,b))); print(m,l,len(a),len(b),np.round(a,3),np.round(b,3))
f,ax=plt.subplots(figsize=(6.3,.52*len(pairs)+.75))
for i,(n,a,b,z) in enumerate(pairs):
    y=len(pairs)-1-i; ax.plot([a*100,b*100],[y,y],color='#c2c2c2',lw=2,zorder=1)
    for v,c,mk,lab in ((a,B,'o','Children kept apart'),(b,Or,'^','Same children in training and test')):
        ax.plot(v*100,y,marker=mk,ms=8,color=c,mec='white',ls='none',label=lab if i==0 else None,zorder=3); ax.text(v*100+(-1.6 if v==a else 1.6),y,f'{v*100:.0f}%',ha='right' if v==a else 'left',va='center',fontsize=8)
ax.axvline(50,color=G,lw=1,ls=(0,(1.5,1.2)),zorder=0); ax.text(50.4,len(pairs)-.52,'guessing between two classes',fontsize=7,color=MUT,va='bottom')
ax.set_yticks(range(len(pairs)),[p[0] for p in pairs][::-1]); ax.set_xlim(40,104); ax.set_ylim(-.5,len(pairs)-.2); ax.grid(axis='x',color='#e7e7e7',lw=.6); ax.set_axisbelow(True); ax.set_xlabel('Macro accuracy in cross-validation (%)')
ax.legend(loc='lower center',bbox_to_anchor=(.42,1.0),ncol=2,frameon=False); save(f,'same-person')
# 4: families
T=[('Speech sounds','round-2/speech-in-context',lambda t:t[t.group=='all'],'Sound name only'),('Movement','round-2/movement-named-moves',lambda t:t,'Clip length and number of people only'),('Touch','round-2/touch-child-or-adult',lambda t:t,'Trials finished only'),('Dyslexia, computer','round-2/dyslexia-games',lambda t:t,'Age, sex and languages only'),('Dyslexia, tablet','round-3/dyslexia-tablet',lambda t:t,'Age, sex and languages only'),('Gaze, 9 zones','round-3/gaze-webcam',lambda t:t[t.dataset=='webgazer'],'Head and face position only'),('Attention, EEG','round-2/attention-eeg',lambda t:t,'Recording length only')]
f,axs=plt.subplots(1,2,figsize=(6.3,2.9),sharey=True)
for ax,part,ti in zip(axs,('development','locked_test'),('Cross-validation by person','New people, same source')):
    for i,(n,p,q,base) in enumerate(T):
        t=q(pd.read_csv(R+p+'/tables/all_metrics.csv')); t=t[t.part==part]; y=len(T)-1-i; o=t[(~t.winner)&(t.model!=base)]; w=t[t.winner]; b=t[t.model==base]; assert len(w)==1 and len(b)==1,(n,t.model.tolist())
        ax.axhline(y,color='#efefef',lw=.8,zorder=0); ax.plot(b.macro_accuracy*100,[y],marker='D',ms=5.5,mfc='white',mec=G,mew=1.2,ls='none',label='Simple baseline' if i==0 else None)
        ax.plot(o.macro_accuracy*100,[y]*len(o),marker='o',ms=6,mfc=B,mec='white',alpha=.55,ls='none',label='Other models' if i==0 else None); ax.plot(w.macro_accuracy*100,[y],marker='^',ms=8,mfc=Or,mec='white',ls='none',label='Chosen model' if i==0 else None,zorder=4)
    ax.set_title(ti,fontsize=8.5,color=INK,loc='left'); ax.set_xlim(5,103); ax.grid(axis='x',color='#e7e7e7',lw=.6); ax.set_axisbelow(True); ax.set_xlabel('Macro accuracy (%)')
axs[0].set_yticks(range(len(T)),[t[0] for t in T][::-1]); h,l=axs[0].get_legend_handles_labels(); f.legend(h,l,loc='upper center',ncol=3,frameon=False,bbox_to_anchor=(.55,1.06)); f.tight_layout(w_pad=1.5); save(f,'families')

# overview
f,ax=plt.subplots(figsize=(6.3,3.5)); ax.set_xlim(0,100); ax.set_ylim(0,56); ax.axis('off')
def box(x,y,w,h,t,s_,c='#ffffff',e='#9a9a9a'):
    ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle='round,pad=0,rounding_size=.9',fc=c,ec=e,lw=.9)); ax.text(x+w/2,y+h-2.6,t,ha='center',va='center',fontsize=6.9,weight='bold'); ax.text(x+w/2,y+(h-4.4)/2,s_,ha='center',va='center',fontsize=6.3,color='#333333',linespacing=1.25)
def arr(a,b): ax.annotate('',b,a,arrowprops=dict(arrowstyle='-|>',lw=1,color='#555555',shrinkA=0,shrinkB=0,mutation_scale=7))
ax.text(0,54,'How a model is tested',fontsize=8,weight='bold',color=B); ax.text(0,23.4,'How its answers are used',fontsize=8,weight='bold',color=B)
X=[0,20.5,41,61.5,82]; W=18; L='#eaf2fc'; Oq='#fdeee5'
for x,t,z in zip(X,('Public datasets','Model comparison','Locked test','Outside test','Evidence rule'),('one or more\nfor each skill','5 to 8 model types,\nfolds by person,\nties: simplest wins','people set aside\nbefore training','another dataset,\nwhere one exists','weakest level 75%\nor more: counts;\nelse advice only')): box(x,33,W,18,t,z,L)
for a,b in zip(X,X[1:]): arr((a+W+.2,42),(b-.2,42))
Y=[0,27.3,54.6,82]
for x,t,z in zip(Y,("Family's device",'Server','Model note','Professional'),('games, body points,\npoints looked at,\nno video kept','consent checked,\nrow-level access,\nspeech service','answer with limits,\nor the reason\nfor no answer','reads the note;\ndecides alone')): box(x,1,W,18,t,z,Oq if x==82 else '#ffffff')
for a,b in zip(Y,Y[1:]): arr((a+W+.2,10),(b-.2,10))
ax.plot([91,91,63.6],[32.7,26,26],color='#555555',lw=1); arr((63.6,26),(63.6,19.3)); save(f,'overview')
# rule
M=[('Touch, tablet',91.9,100,None),('Touch, phone',89.9,97.8,None),('Movement, 11 moves',84.2,90.8,35.2),('Speech sounds',91.4,90.9,53.4),('Dyslexia games, computer',75.6,75.8,51.3),('Gaze, 9 zones',87.4,75.9,37.4),('Attention, EEG',78.4,70.0,None),('Story parts',74.7,73.7,None),('Dyslexia games, tablet',68.0,74.5,58.3),('Attention, game',64.3,None,46.5)]
f,ax=plt.subplots(figsize=(6.3,3.1)); n=len(M)
for i,(nm,*v) in enumerate(M):
    y=n-1-i; lo=[]
    for j in range(3):
        x=v[j]
        if x is not None: lo.append(x)
        ok=all(k>=75 for k in lo); 
        ax.add_patch(FancyBboxPatch((j+.04,y+.08),.92,.84,boxstyle='round,pad=0,rounding_size=.05',mutation_aspect=2,fc='#cfe2fb' if ok else '#fbd9c5',ec='none'))
        ax.text(j+.5,y+.5,(('counts' if ok else 'advice only')+(f'  ({x:.1f}%)' if x is not None else '  (no test)')),ha='center',va='center',fontsize=7.5,color=INK)
ax.set_xlim(0,3); ax.set_ylim(0,n); ax.set_yticks([n-.5-i for i in range(n)],[m[0] for m in M]); ax.set_xticks([.5,1.5,2.5],['Cross-validation\nonly','and new people,\nsame source','and another\ndataset']); ax.xaxis.tick_top(); ax.tick_params(length=0); [s_.set_visible(False) for s_ in ax.spines.values()]; ax.tick_params(axis='x',colors=INK)
save(f,'rule')
