"""Fixed-design Monte Carlo summaries; no trial selection."""
import json,math,sys
from pathlib import Path
import numpy as np
R=Path(__file__).resolve().parents[1]
def main(dest):
 assert json.loads((dest/'COMPLETE.json').read_text())['scenario_trials']==18000
 rows=[json.loads(l) for l in (dest/'records.jsonl').read_text().splitlines()];assert len(rows)==18000
 manifest=json.loads((R/'inputs/scenarios.json').read_text())['scenarios'];summaries=[];differences=[]
 for s in manifest:
  part=sorted([r for r in rows if r['scenario']==s['id']],key=lambda r:r['trial']);assert len(part)==1000
  metrics={}
  for arm in ['human','proxy','label_dependent','aligned','oracle']:
   vals=[r['arms'][arm] for r in part];errors=np.array([v['theta']-1 for v in vals]);metrics[arm]={'bias':float(errors.mean()),'rmse':float(np.sqrt((errors**2).mean())),'coverage':sum(v['covered'] for v in vals)/1000,'mean_interval_width':float(np.mean([2*1.959963984540054*v['se'] for v in vals])),'max_condition':max(v.get('condition',0) for v in vals),'nominal_misses':sum(not v['covered'] for v in vals)}
  delta=np.array([int(r['arms']['aligned']['covered'])-int(r['arms']['label_dependent']['covered']) for r in part]);d=float(delta.mean());se=float(delta.std(ddof=1)/math.sqrt(1000));summaries.append({**s,'metrics':metrics,'paired_coverage_gain_pp':100*d,'mcse_pp':100*se,'paired_coverage_mc95_pp':[100*(d-1.959963984540054*se),100*(d+1.959963984540054*se)],'gains':int((delta>0).sum()),'losses':int((delta<0).sum()),'ties':int((delta==0).sum())})
  if s['delta']>0:differences.append(delta)
 primary=np.mean(differences,axis=0);d=float(primary.mean());se=float(primary.std(ddof=1)/math.sqrt(1000))
 result={'status':'complete_fixed_design_summary','scenario_trials':18000,'estimates':90000,'primary_mean_paired_coverage_gain_pp':100*d,'primary_mcse_pp':100*se,'primary_mc95_pp':[100*(d-1.959963984540054*se),100*(d+1.959963984540054*se)],'scenarios':summaries,'scope':'Authored Gaussian diagnostic; deliberate incompatibility, not paper benchmark or empirical correction. Monte Carlo interval for fixed design, not generalization.'}
 (dest/'summary.json').write_text(json.dumps(result,indent=2)+'\n');print('Summary saved',len(summaries),'scenarios',flush=True)
if __name__=='__main__':main(R/'results'/sys.argv[1])
