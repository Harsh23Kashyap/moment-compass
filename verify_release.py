"""Verify sealed scientific evidence and all browser projections, without inference."""
import hashlib,json
from pathlib import Path
R=Path(__file__).resolve().parent
sha=lambda p:hashlib.sha256((R/p).read_bytes()).hexdigest()
read=lambda p:json.loads((R/p).read_text())
for p,h in read('FREEZE.json')['sha256'].items():assert sha(p)==h,p
for p,h in read('SCIENTIFIC_SEAL.json').items():assert sha(p)==h,p
manifest=read('WEBSITE_RELEASE.json');assert manifest=={str(p.relative_to(R)):sha(p.relative_to(R)) for p in (R/'website').rglob('*') if p.is_file()}
for name in ['records.jsonl','population.json','summary.json','COMPLETE.json']:assert (R/'results/first'/name).read_bytes()==(R/'results/fresh'/name).read_bytes(),name
study=read('website/study.json');source=read('results/first/summary.json');projected=[{k:v for k,v in s.items() if k!='data_sha256'} for s in study['summary']['scenarios']];assert projected==source['scenarios'];assert study['population']==read('results/first/population.json');assert study['records_sha256']==sha('results/first/records.jsonl')
for k,v in source.items():
 if k!='scenarios':assert study['summary'][k]==v,k
rows={(r['scenario'],r['trial']):r for r in map(json.loads,(R/'results/first/records.jsonl').read_text().splitlines())};assert len(rows)==18000
seen=0
for s in study['summary']['scenarios']:
 p='website/data/'+s['id']+'.json';assert sha(p)==s['data_sha256'];data=read(p);assert len(data['trials'])==1000 and data['id']==s['id']
 for t,row in enumerate(data['trials']):
  assert row['trial']==t;raw=rows[(s['id'],t)]['arms'];assert row['arms']=={a:{k:v[k] for k in ['theta','se','covered']} for a,v in raw.items()};seen+=1
assert seen==18000;assert read('results/first/independent-check.json')['status']=='passed';assert read('results/fresh/independent-check.json')['status']=='passed'
print(json.dumps({'passed':True,'scenario_trials_projected':seen,'estimates_projected':seen*5,'sealed_files':len(read('SCIENTIFIC_SEAL.json')),'runtime_files':len(manifest)}))
