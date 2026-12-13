import hashlib,json,math
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1]
def main():
 assert json.loads((R/'REPRODUCTION.json').read_text())['status']=='both_independently_checked'
 rows=[json.loads(l) for l in (R/'results/first/records.jsonl').read_text().splitlines()];summary=json.loads((R/'results/first/summary.json').read_text())
 for s in summary['scenarios']:
  selected=sorted([r for r in rows if r['scenario']==s['id']],key=lambda r:r['trial']);payload={'id':s['id'],'trials':[{'trial':r['trial'],'arms':{a:{k:v[k] for k in ['theta','se','covered']} for a,v in r['arms'].items()}} for r in selected]}
  p=R/'website/data'/(s['id']+'.json');p.write_text(json.dumps(payload,separators=(',',':'))+'\n');s['data_sha256']=hashlib.sha256(p.read_bytes()).hexdigest()
 data={'schema':1,'summary':summary,'population':json.loads((R/'results/first/population.json').read_text()),'records_sha256':hashlib.sha256((R/'results/first/records.jsonl').read_bytes()).hexdigest(),'reproduction':json.loads((R/'REPRODUCTION.json').read_text())}
 (R/'website/study.json').write_text(json.dumps(data,separators=(',',':'))+'\n')
 # One fully exposed authored trial for an actual local CSV calculation.
 n=128;rho=.8;t=0;seed=int(hashlib.sha256(f'moment-compass-v1/{n}/{rho}/{t}'.encode()).hexdigest()[:16],16);draw=np.random.Generator(np.random.PCG64(seed)).standard_normal((10*n,3));y=1+draw[:,0];b=.5*y+math.sqrt(.75)*draw[:,1];a=rho*y+math.sqrt(1-rho*rho)*draw[:,2];a[n:]+=.5
 text='S,Y,B,A\n'+'\n'.join(f'{int(i<n)},{repr(float(y[i])) if i<n else ""},{repr(float(b[i]))},{repr(float(a[i]))}' for i in range(10*n))+'\n';(R/'website/example.csv').write_text(text)
 print('Projected18scenarios/18000trials/90000estimates and one1280row CSV')
if __name__=='__main__':main()
