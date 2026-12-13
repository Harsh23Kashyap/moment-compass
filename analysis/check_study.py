"""Independent deterministic replay and whitened least-squares verification.
Does not import the study runner or summarizer.
"""
import hashlib,json,math,sys
from pathlib import Path
import numpy as np
from scipy.linalg import solve_triangular
from scipy.stats import norm
R=Path(__file__).resolve().parents[1];Z=float(norm.ppf(.975))
def independent_fit(y,aux,n):
 N=len(y);a=np.column_stack(aux);k=a.shape[1];s=np.arange(N)<n
 raw=np.column_stack([np.where(s,y,0),np.where(s[:,None],a,0),a]);D=np.zeros((1+2*k,1+k));D[0,0]=s.mean()
 for j in range(k):D[1+j,1+j]=s.mean();D[1+k+j,1+j]=1
 h=raw.mean(axis=0);initial=np.linalg.lstsq(D,h,rcond=None)[0]
 residual=np.column_stack([np.where(s,y-initial[0],0),np.where(s[:,None],a-initial[1:],0),a-initial[1:]])
 omega=np.einsum('ni,nj->ij',residual,residual)/N;L=np.linalg.cholesky(omega)
 A=solve_triangular(L,D,lower=True);b=solve_triangular(L,h,lower=True)
 beta=np.linalg.lstsq(A,b,rcond=None)[0];cov=np.linalg.solve(A.T@A,np.eye(1+k))/N
 return beta,float(np.sqrt(cov[0,0])),initial,float(np.linalg.cond(omega))
def check_population(rho,delta,saved):
 C=np.array([[1,.5,rho],[.5,1,.5*rho],[rho,.5*rho,1.]])
 # Six cubature points reproduce Gaussian first/second moments exactly.
 offsets=np.concatenate([math.sqrt(3)*np.linalg.cholesky(C).T,-math.sqrt(3)*np.linalg.cholesky(C).T])
 raw=[];weights=[];Ds=[]
 for s,weight in [(1,.1),(0,.9)]:
  D=np.array([[s,0,0],[0,s,0],[0,0,s],[0,1,0],[0,0,1.]])
  for v in offsets+np.array([1,.5,rho+delta*(1-s)]):
   raw.append(D@v);weights.append(weight/6);Ds.append(D)
 raw=np.array(raw);weights=np.array(weights);D=sum(w*d for w,d in zip(weights,Ds));h=weights@raw;b1=np.linalg.lstsq(D,h,rcond=None)[0]
 residual=np.array([v-d@b1 for v,d in zip(raw,Ds)]);omega=(residual*weights[:,None]).T@residual;L=np.linalg.cholesky(omega);A=solve_triangular(L,D,lower=True);b=solve_triangular(L,h,lower=True);b2=np.linalg.lstsq(A,b,rcond=None)[0]
 assert np.allclose(b2,saved['beta'],rtol=1e-9,atol=1e-10)
 assert np.allclose(h-D@b2,saved['moment_at_stage_two'],rtol=1e-9,atol=1e-10)
 if delta==0:assert abs(b2[0]-1)<1e-10
 return b2.tolist()
def main(dest):
 assert json.loads((dest/'COMPLETE.json').read_text())['scenario_trials']==18000
 rows=[json.loads(l) for l in (dest/'records.jsonl').read_text().splitlines()];assert len(rows)==18000
 lookup={(r['scenario'],r['trial']):r for r in rows};assert len(lookup)==18000
 population=json.loads((dest/'population.json').read_text())
 for rho in [0,.8]:
  for delta in [0,.5,1]:check_population(rho,delta,population[f'r{int(rho*10)}-d{int(delta*10)}'])
 maxdiff=0.;checked=0
 for n in [32,128,512]:
  for rho in [0,.8]:
   for trial in range(1000):
    seed=int(hashlib.sha256(f'moment-compass-v1/{n}/{rho}/{trial}'.encode()).hexdigest()[:16],16);N=10*n
    draw=np.random.Generator(np.random.PCG64(seed)).standard_normal((N,3));y=1+draw[:,0];b=.5*y+np.sqrt(.75)*draw[:,1];a=rho*y+np.sqrt(1-rho*rho)*draw[:,2]
    base={'proxy':independent_fit(y,[b],n),'aligned':independent_fit(y,[b,a],n)}
    for delta in [0,.5,1]:
     sid=f'n{n}-r{int(rho*10)}-d{int(delta*10)}';r=lookup[(sid,trial)];assert r['seed']==seed
     shifted=np.where(np.arange(N)<n,a,a+delta);fits={**base,'label_dependent':independent_fit(y,[b,shifted],n)}
     for arm,(beta,se,initial,condition) in fits.items():
      v=r['arms'][arm];assert np.allclose(beta,v['beta'],rtol=1e-8,atol=1e-9);assert abs(beta[0]-v['theta'])<1e-9;assert np.allclose(initial,v['stage_one'],rtol=1e-8,atol=1e-9);assert np.isclose(se,v['se'],rtol=1e-8,atol=1e-10);assert np.isclose(condition,v['condition'],rtol=1e-8);assert condition<1e12;maxdiff=max(maxdiff,float(np.max(np.abs(beta-v['beta']))))
     v=r['arms']['human'];assert abs(v['theta']-sum(y[:n])/n)<1e-10;assert abs(v['se']-np.sqrt(np.sum((y[:n]-y[:n].mean())**2)/(n-1)/n))<1e-10
     C=np.array([[1,.5*rho],[.5*rho,1]]);c=np.array([.5,rho]);coef=np.linalg.lstsq(C,c,rcond=None)[0];aux=np.column_stack([b,a]);expected=y[:n].mean()-coef@(aux[:n].mean(0)-aux.mean(0));se=np.sqrt((1-c@coef)/n+(c@coef)/N);v=r['arms']['oracle'];assert abs(expected-v['theta'])<1e-10 and abs(se-v['se'])<1e-10
     for v in r['arms'].values():assert v['covered']==bool(abs(v['theta']-1)<=Z*v['se'])
     if delta==0:assert r['arms']['label_dependent']==r['arms']['aligned']
     checked+=1
   print('Independent checked',checked,'scenario-trials',flush=True)
 summary=json.loads((dest/'summary.json').read_text());assert len(summary['scenarios'])==18
 differences=[]
 for s in summary['scenarios']:
  part=[lookup[(s['id'],t)] for t in range(1000)]
  for arm,m in s['metrics'].items():
   errors=np.array([r['arms'][arm]['theta']-1 for r in part]);assert np.isclose(m['bias'],sum(errors)/1000);assert np.isclose(m['rmse'],np.linalg.norm(errors)/np.sqrt(1000));assert m['coverage']==sum(r['arms'][arm]['covered'] for r in part)/1000;assert np.isclose(m['mean_interval_width'],sum(2*Z*r['arms'][arm]['se'] for r in part)/1000)
  dif=np.array([int(r['arms']['aligned']['covered'])-int(r['arms']['label_dependent']['covered']) for r in part]);assert s['gains']==int((dif>0).sum()) and s['losses']==int((dif<0).sum()) and s['ties']==int((dif==0).sum());assert np.isclose(s['paired_coverage_gain_pp'],100*dif.mean());assert np.isclose(s['mcse_pp'],100*dif.std(ddof=1)/np.sqrt(1000))
  if s['delta']>0:differences.append(dif)
 mean=np.array(differences).sum(0)/12;gain=100*mean.mean();mcse=100*mean.std(ddof=1)/np.sqrt(1000);assert np.isclose(gain,summary['primary_mean_paired_coverage_gain_pp']);assert np.isclose(mcse,summary['primary_mcse_pp']);assert np.allclose(summary['primary_mc95_pp'],[gain-Z*mcse,gain+Z*mcse])
 report={'status':'passed','scenario_trials':checked,'estimates_checked':90000,'population_cubature_checks':6,'max_beta_difference':maxdiff,'method':'Independent Cholesky-whitened SciPy least squares, deterministic input replay and Gaussian cubature; imports no runner.'}
 (dest/'independent-check.json').write_text(json.dumps(report,indent=2)+'\n');print(json.dumps(report),flush=True)
if __name__=='__main__':main(R/'results'/sys.argv[1])
