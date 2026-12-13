"""Registered scalar mean special case of two-step augmented GMM; no model calls."""
import hashlib,json,math,os,sys,time
from pathlib import Path
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
Z95=1.959963984540054
ARMS=['human','proxy','label_dependent','aligned','oracle']
def seed(n,rho,t):return int(hashlib.sha256(f'moment-compass-v1/{n}/{rho}/{t}'.encode()).hexdigest()[:16],16)
def design(n,N,k):
 s=np.zeros(N);s[:n]=1
 D=np.zeros((1+2*k,1+k));D[0,0]=n/N
 for j in range(k):D[1+j,1+j]=n/N;D[1+k+j,1+j]=1
 return s,D
def fit(y,aux,n):
 N=len(y);aux=np.asarray(aux).T;k=aux.shape[1];s,D=design(n,N,k)
 raw=np.column_stack([s*y,s[:,None]*aux,aux]);h=raw.mean(0)
 b1=np.linalg.solve(D.T@D,D.T@h)
 residual=raw.copy();residual[:,0]-=s*b1[0]
 residual[:,1:1+k]-=s[:,None]*b1[1:];residual[:,1+k:]-=b1[1:]
 omega=residual.T@residual/N;condition=float(np.linalg.cond(omega))
 assert np.isfinite(condition) and condition<1e12,condition
 W=np.linalg.inv(omega);V=np.linalg.inv(D.T@W@D);b2=V@D.T@W@h
 se=float(np.sqrt(V[0,0]/N));assert se>0 and np.isfinite(b2).all()
 return {'theta':float(b2[0]),'se':se,'condition':condition,'beta':b2.tolist(),'stage_one':b1.tolist()}
def population(rho,delta,k=2):
 pi=.1;means=[np.array([1.,.5,rho]),np.array([1.,.5,rho+delta])]
 C=np.array([[1,.5,rho],[.5,1,.5*rho],[rho,.5*rho,1.]])
 if k==1:means=[m[:2] for m in means];C=C[:2,:2]
 _,D=design(1,10,k);Hs=[];h=np.zeros(1+2*k)
 for s,p in [(1,pi),(0,1-pi)]:
  H=np.zeros((1+2*k,1+k));H[0,0]=s
  for j in range(k):H[1+j,1+j]=s;H[1+k+j,1+j]=1
  Hs.append((H,p,means[0 if s else 1]));h+=p*(H@means[0 if s else 1])
 b1=np.linalg.solve(D.T@D,D.T@h);omega=np.zeros((1+2*k,1+2*k))
 for H,p,m in Hs:
  residual=H@(m-b1);omega+=p*(H@C@H.T+np.outer(residual,residual))
 W=np.linalg.inv(omega);b2=np.linalg.solve(D.T@W@D,D.T@W@h)
 return {'theta':float(b2[0]),'beta':b2.tolist(),'stage_one':b1.tolist(),'moment_at_stage_two':(h-D@b2).tolist(),'condition':float(np.linalg.cond(omega))}
def estimates(y,b,a,n,rho):
 N=len(y);cov=np.array([[1,.5*rho],[.5*rho,1.]])
 alpha=np.linalg.solve(cov,np.array([.5,rho]));r2=float(np.array([.5,rho])@alpha)
 oracle=float(y[:n].mean()+alpha@np.array([b.mean()-b[:n].mean(),a.mean()-a[:n].mean()]))
 human={'theta':float(y[:n].mean()),'se':float(y[:n].std(ddof=1)/np.sqrt(n))}
 return human,{'theta':oracle,'se':math.sqrt((1-r2)/n+r2/N),'privileged':True}
def run(dest):
 for p,h in json.loads((ROOT/'FREEZE.json').read_text())['sha256'].items():assert hashlib.sha256((ROOT/p).read_bytes()).hexdigest()==h,p
 dest.mkdir(exist_ok=False,parents=True);started=time.time();count=0
 try:
  with (dest/'records.jsonl').open('x') as f:
   for n in [32,128,512]:
    for rho in [0,.8]:
     for trial in range(1000):
      rng=np.random.Generator(np.random.PCG64(seed(n,rho,trial)));N=10*n;noise=rng.standard_normal((N,3));y=1+noise[:,0];b=.5*y+math.sqrt(.75)*noise[:,1];a=rho*y+math.sqrt(1-rho*rho)*noise[:,2]
      human,oracle=estimates(y,b,a,n,rho);proxy=fit(y,[b],n);aligned=fit(y,[b,a],n)
      for delta in [0,.5,1]:
       shifted=a.copy();shifted[n:]+=delta
       dependent=fit(y,[b,shifted],n)
       arms={'human':human,'proxy':proxy,'label_dependent':dependent,'aligned':aligned,'oracle':oracle}
       for value in arms.values():value['covered']=abs(value['theta']-1)<=Z95*value['se']
       row={'scenario':f'n{n}-r{int(rho*10)}-d{int(delta*10)}','trial':trial,'seed':seed(n,rho,trial),'arms':arms}
       f.write(json.dumps(row,separators=(',',':'),allow_nan=False)+'\n');count+=1
      if (trial+1)%250==0:f.flush();os.fsync(f.fileno());print(n,rho,trial+1,'trials;',count,'scenario-trials',flush=True)
  (dest/'population.json').write_text(json.dumps({f'r{int(r*10)}-d{int(d*10)}':population(r,d) for r in [0,.8] for d in [0,.5,1]},indent=2)+'\n')
  (dest/'COMPLETE.json').write_text(json.dumps({'scenario_trials':count,'estimates':count*5,'status':'complete'})+'\n')
 except Exception as e:
  (dest/'STOPPED.json').write_text(json.dumps({'error':repr(e),'saved_scenario_trials':count})+'\n');raise
 finally:(dest/'timing.json').write_text(json.dumps({'wall_seconds':time.time()-started})+'\n')
if __name__=='__main__':run(ROOT/'results'/sys.argv[1])
