"""Generate source-bound deterministic JS engine fixtures; never change science."""
import hashlib,json,math,subprocess
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1]
rows={(r['scenario'],r['trial']):r for r in map(json.loads,(R/'results/first/records.jsonl').read_text().splitlines())}
fixtures=[]
for n in [32,128,512]:
 for rho in [0,.8]:
  for trial in [0,499,999]:
   seed=int(hashlib.sha256(f'moment-compass-v1/{n}/{rho}/{trial}'.encode()).hexdigest()[:16],16);v=np.random.Generator(np.random.PCG64(seed)).standard_normal((n*10,3));y=1+v[:,0];b=.5*y+math.sqrt(.75)*v[:,1];a=rho*y+math.sqrt(1-rho*rho)*v[:,2]
   for delta in [0,.5,1]:
    shifted=a.copy();shifted[n:]+=delta;sid=f'n{n}-r{int(rho*10)}-d{int(delta*10)}'
    fixtures.append({'id':sid+f'-{trial}','rows':[{'S':int(i<n),'Y':float(y[i]) if i<n else None,'B':float(b[i]),'A':float(shifted[i])} for i in range(len(y))],'expected':rows[(sid,trial)]['arms']})
p=R/'qa/browser-engine-fixtures.json';p.write_text(json.dumps(fixtures,separators=(',',':'))+'\n');print('Wrote',len(fixtures),'source-bound fixtures')
