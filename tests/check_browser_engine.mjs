import fs from 'node:fs';
import assert from 'node:assert/strict';
import {fit,parseCSV,audit} from '../website/engine.mjs';
const fixtures=JSON.parse(fs.readFileSync(new URL('./browser-engine-fixtures.json',import.meta.url)));let maximum=0;
for(const fixture of fixtures)for(const [arm,channels]of [['proxy',['B']],['label_dependent',['B','A']]]){const observed=fit(fixture.rows,channels),expected=fixture.expected[arm];for(const key of ['theta','se']){const difference=Math.abs(observed[key]-expected[key]);assert(difference<1e-9,fixture.id+' '+key);maximum=Math.max(maximum,difference);}}
const csv=fs.readFileSync(new URL('../website/example.csv',import.meta.url),'utf8'),example=audit(parseCSV(csv)),reference=fixtures.find(f=>f.id==='n128-r8-d5-0').expected.label_dependent;
assert(Math.abs(example.synth.theta-reference.theta)<1e-9);assert(Math.abs(example.synth.se-reference.se)<1e-9);
for(const text of ['', 'S,Y,B,A\n1,2,3,NaN','S,Y,B,A\n1,,2,3','S,Y,B,A\n2,2,3,4','S,Y,B,A\n1,2,3,4,5','S,Y,B,A\n1,2,3,=process.exit()'])assert.throws(()=>parseCSV(text));
assert.throws(()=>fit(Array.from({length:12},(_,i)=>({S:i<5?1:0,Y:i<5?1:null,B:1,A:1}))));
const report={passed:true,source_bound_fixtures:fixtures.length,gmm_fits:fixtures.length*2,max_numeric_difference:maximum,example_matches_saved_trial:true,invalid_parser_fixtures:6,singular_input_rejected:true};fs.writeFileSync(new URL('./browser-engine-check.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(report);
