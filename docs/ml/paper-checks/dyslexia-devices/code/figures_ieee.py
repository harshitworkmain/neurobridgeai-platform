import numpy as np,pandas as pd,matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
import os; from pathlib import Path
H=Path(__file__).resolve().parents[1]; R=str(H/'results')+'/'; O=os.environ.get('OUT',str(H/'figures'))+'/'; os.makedirs(O,exist_ok=True)
plt.rcParams.update({'font.family':'Liberation Sans','font.size':8,'axes.edgecolor':'#c2c2c2','axes.linewidth':.8,'xtick.color':'#666666','ytick.color':'#191919','text.color':'#191919','axes.labelcolor':'#444444','pdf.fonttype':42,'axes.spines.top':False,'axes.spines.right':False,'xtick.major.size':0,'ytick.major.size':0})
B,Or,A,V,G='#257de0','#f47230','#00b894','#8a6fd1','#8a8a8a'
def save(f,n): f.savefig(O+n+'.pdf',bbox_inches='tight',pad_inches=.03,metadata={'Creator':None,'Producer':None}); f.savefig(O+n+'.png',dpi=300,bbox_inches='tight',pad_inches=.03,metadata={'Software':None}); plt.close(f)
t=pd.read_csv(R+'transfer.csv'); t=t[(t.children=='all')&(t.model=='logistic')&(t['align']=='as is')]
S=['all as filed','without Score','games+age','games only','background only']; L=['All inputs','Without Score column','Games and age','Games only','Background only']
f,ax=plt.subplots(1,2,figsize=(7.1,2.35),sharey=True)
for a,d,ti in zip(ax,('computer to tablet','tablet to computer'),('Tested on 1,395 tablet children','Tested on 3,644 computer children')):
    for i,s in enumerate(S):
        r=t[(t.direction==d)&(t.inputs==s)].iloc[0]; y=4-i; a.axhline(y,color='#efefef',lw=.8,zorder=0)
        for v,lo,hi,c,m,dy,l in ((r.own_auroc,r.own_lo,r.own_hi,B,'o',.14,'Model trained on this device (cross-validation)'),(r.auroc,r.auroc_lo,r.auroc_hi,Or,'^',-.14,'Model trained on the other device')):
            a.plot([lo,hi],[y+dy]*2,color=c,lw=1.6,alpha=.55); a.plot(v,y+dy,m,color=c,ms=6.5,mec='white',mew=.7,label=l if i==0 else None)
    a.axvline(.5,color=G,lw=1,ls=(0,(1.5,1.2)),zorder=0); a.text(.503,4.42,'chance',fontsize=7,color='#666666'); a.set_xlim(.4,.92); a.set_ylim(-.5,4.7); a.set_title(ti,fontsize=8.5,loc='left'); a.set_xlabel('AUROC'); a.grid(axis='x',color='#e7e7e7',lw=.6); a.set_axisbelow(True); a.spines['left'].set_visible(False)
ax[0].set_yticks(range(5),L[::-1]); h,l=ax[0].get_legend_handles_labels(); f.legend(h,l,loc='upper center',ncol=2,frameon=False,bbox_to_anchor=(.55,1.08)); f.tight_layout(w_pad=1.5); save(f,'transfer')
p=pd.read_csv(R+'post.csv'); f,ax=plt.subplots(1,2,figsize=(3.5,2.2),sharey=True)
for a,d,ti in zip(ax,('computer to tablet','tablet to computer'),('On tablet children','On computer children')):
    for i,k in enumerate(('7-8','9-11','12-17')):
        r=p[(p.inputs=='games+age')&(p.direction==d)&(p.mix=='age '+k)].iloc[0]
        for v,lo,hi,c,m,dx in ((r.own,r.olo,r.ohi,B,'o',-.12),(r.transferred,r.tlo,r.thi,Or,'^',.12)): a.plot([i+dx]*2,[lo,hi],color=c,lw=1.6,alpha=.55); a.plot(i+dx,v,m,color=c,ms=6,mec='white',mew=.7,label=('Trained on this device','Trained on the other device')[c==Or] if i==0 else None)
    a.axhline(.5,color=G,lw=1,ls=(0,(1.5,1.2)),zorder=0); a.set_xticks(range(3),['7–8','9–11','12–17']); a.set_xlim(-.5,2.5); a.set_ylim(.4,.92); a.set_title(ti,fontsize=8,loc='left'); a.set_xlabel('Age (years)'); a.grid(axis='y',color='#e7e7e7',lw=.6); a.set_axisbelow(True)
ax[0].set_ylabel('AUROC'); h,l=ax[0].get_legend_handles_labels(); f.legend(h,l,loc='upper center',ncol=2,frameon=False,bbox_to_anchor=(.54,1.09),fontsize=7.5,columnspacing=1); f.tight_layout(w_pad=.8); save(f,'age')
q=pd.read_csv(R+'items.csv'); f,a=plt.subplots(figsize=(3.5,3.0))
a.axhline(0,color='#d0d0d0',lw=.8,zorder=0); a.axvline(0,color='#d0d0d0',lw=.8,zorder=0); a.plot([-.8,.8],[-.8,.8],color=G,lw=1,ls=(0,(1.5,1.2)),zorder=0); a.text(.36,.44,'same link',fontsize=7,color='#666666',rotation=38,ha='center')
n=q[~q.link_changed]; c=q[q.link_changed]; a.plot(n.dys_computer,n.dys_tablet,'o',color=B,ms=6,mec='white',alpha=.75,label=f'No clear change ({len(n)} questions)'); a.plot(c.dys_computer,c.dys_tablet,'^',color=Or,ms=7,mec='white',label=f'Link changed ({len(c)} questions)')
off={1:(5,-9),2:(-5,-10),4:(6,2),23:(6,-3),27:(5,5),31:(-7,-10),32:(-7,6)}
for _,r in c.iterrows(): a.annotate(f'Q{int(r.question)}',(r.dys_computer,r.dys_tablet),xytext=off.get(int(r.question),(5,3)),textcoords='offset points',fontsize=7)
a.set_xlim(-.6,.8); a.set_ylim(-.8,.6); a.set_xlabel('Dyslexia effect on computers (SD)'); a.set_ylabel('Dyslexia effect on tablets (SD)'); a.legend(loc='lower center',bbox_to_anchor=(.46,1.0),ncol=2,frameon=False,fontsize=7.3,handletextpad=.2,columnspacing=.8); save(f,'questions')
f,ax=plt.subplots(1,2,figsize=(7.1,2.6),sharey=True)
W=[('target children only','Trained on new children only',B,'o','-'),('source score + target answers','Old score and new answers',A,'s','-'),('both, equal weight','Old and new children, equal weight',V,'D','-'),('old score updated by age','Old score updated by age',Or,'^','-'),('new cut-off only','New cut-off only',G,'v','--')]
for a,w,ti in zip(ax,('tablet','computer'),('Moving to tablets','Moving to computers')):
    d=pd.concat([pd.read_csv(R+f'curve_{w}.csv'),pd.read_csv(R+f'curve_age_{w}.csv')]); 
    for k,l,c,m,ls in W:
        e=d[d.way==k].groupby('n').auroc; x=e.mean(); a.fill_between(x.index,e.quantile(.025),e.quantile(.975),color=c,alpha=.10,lw=0); a.plot(x.index,x,ls=ls,marker=m,color=c,lw=1.6,ms=5,mec='white',mew=.6,label=l)
    own=t[(t.inputs=='games+age')&(t.direction==('computer to tablet' if w=='tablet' else 'tablet to computer'))].own_auroc.iloc[0]; a.axhline(own,color='#555555',lw=1,ls=(0,(1.5,1.2)),zorder=0); a.text(24,own+.005,'all children of the new device',fontsize=7,color='#555555')
    a.set_xscale('log'); a.set_xticks([25,50,100,200,400,800]+([1600] if w=='computer' else []),['25','50','100','200','400','800']+(['1,600'] if w=='computer' else [])); a.minorticks_off(); a.set_ylim(.55,.87); a.set_title(ti,fontsize=8.5,loc='left'); a.set_xlabel('Labelled children from the new device'); a.grid(axis='y',color='#e7e7e7',lw=.6); a.set_axisbelow(True)
ax[0].set_ylabel('AUROC on other children'); h,l=ax[0].get_legend_handles_labels(); f.legend(h,l,loc='upper center',ncol=3,frameon=False,bbox_to_anchor=(.53,1.14)); f.tight_layout(w_pad=1.2); save(f,'curves')
