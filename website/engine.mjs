// Scalar-mean augmented GMM. Inputs stay in the browser.
export function inverse(matrix) {
  const n=matrix.length, a=matrix.map((row,i)=>[...row,...Array.from({length:n},(_,j)=>Number(i===j))]);
  for(let j=0;j<n;j++) {
    let pivot=j;
    for(let i=j+1;i<n;i++)if(Math.abs(a[i][j])>Math.abs(a[pivot][j]))pivot=i;
    if(Math.abs(a[pivot][j])<1e-12)throw Error('Singular moment matrix. More variation or fewer auxiliary channels is required.');
    [a[j],a[pivot]]=[a[pivot],a[j]];
    const v=a[j][j];for(let k=0;k<2*n;k++)a[j][k]/=v;
    for(let i=0;i<n;i++)if(i!==j){const v=a[i][j];for(let k=0;k<2*n;k++)a[i][k]-=v*a[j][k];}
  }
  return a.map(row=>row.slice(n));
}
const transpose=a=>a[0].map((_,i)=>a.map(row=>row[i]));
const multiply=(a,b)=>a.map(row=>b[0].map((_,j)=>row.reduce((v,x,k)=>v+x*b[k][j],0)));
const norm=a=>Math.max(...a[0].map((_,j)=>a.reduce((v,row)=>v+Math.abs(row[j]),0)));
export function fit(rows, channels=['B','A']) {
  const N=rows.length,n=rows.filter(r=>r.S===1).length,k=channels.length;
  if(N<8||n<5||n>=N)throw Error('Use at least 8 rows, 5 labeled rows, and 1 unlabeled row.');
  const D=Array.from({length:1+2*k},()=>Array(1+k).fill(0));D[0][0]=n/N;
  for(let j=0;j<k;j++){D[1+j][1+j]=n/N;D[1+k+j][1+j]=1;}
  const raw=rows.map(r=>[r.S===1?r.Y:0,...channels.map(c=>r.S*r[c]),...channels.map(c=>r[c])]);
  const h=raw[0].map((_,j)=>raw.reduce((v,row)=>v+row[j],0)/N).map(v=>[v]);
  const Dt=transpose(D), initial=multiply(multiply(inverse(multiply(Dt,D)),Dt),h).map(v=>v[0]);
  const residual=rows.map((r,i)=>[raw[i][0]-r.S*initial[0],...channels.map((c,j)=>r.S*(r[c]-initial[j+1])),...channels.map((c,j)=>r[c]-initial[j+1])]);
  const omega=multiply(transpose(residual),residual).map(row=>row.map(v=>v/N));const W=inverse(omega),condition=norm(omega)*norm(W);
  if(!Number.isFinite(condition)||condition>1e12)throw Error('Moment matrix is too ill-conditioned for this calculation.');
  const V=inverse(multiply(multiply(Dt,W),D)),beta=multiply(multiply(multiply(V,Dt),W),h).map(v=>v[0]);
  const se=Math.sqrt(V[0][0]/N);if(!Number.isFinite(se)||se<=0||beta.some(v=>!Number.isFinite(v)))throw Error('The calculated variance is not usable.');
  return {theta:beta[0],se,interval:[beta[0]-1.959963984540054*se,beta[0]+1.959963984540054*se],condition_one_norm:condition,N,n,beta,stage_one:initial};
}
export function parseCSV(text) {
  const lines=text.trim().split(/\r?\n/);if(lines.length<2||lines.length>5001)throw Error('Use 1–5,000 rows with the header S,Y,B,A.');
  if(lines[0].trim()!=='S,Y,B,A')throw Error('The first line must be exactly S,Y,B,A. Use plain comma-separated numbers, without quoted fields.');
  return lines.slice(1).map((line,i)=>{const parts=line.split(',');if(parts.length!==4)throw Error('Row '+(i+2)+' needs four comma-separated fields.');const [s,y,b,a]=parts.map(x=>x.trim());
    if(!['0','1'].includes(s)||b===''||a===''||(s==='1'&&y===''))throw Error('Row '+(i+2)+' needs S=0/1, finite B/A, and Y for labeled rows.');
    const row={S:Number(s),Y:y===''?null:Number(y),B:Number(b),A:Number(a)};
    if(!Number.isFinite(row.B)||!Number.isFinite(row.A)||(row.Y!==null&&!Number.isFinite(row.Y)))throw Error('Row '+(i+2)+' contains a non-finite number.');return row;});
}
export function audit(rows) {
  const result=fit(rows),proxy=fit(rows,['B']),labeled=rows.filter(r=>r.S===1),unlabeled=rows.filter(r=>r.S===0);
  const mean=(r,key)=>r.reduce((v,x)=>v+x[key],0)/r.length;
  return {synth:result,proxy,human_mean:mean(labeled,'Y'),stratum_means:{B_labeled:mean(labeled,'B'),B_unlabeled:mean(unlabeled,'B'),A_labeled:mean(labeled,'A'),A_unlabeled:mean(unlabeled,'A')},scope:'Descriptive means and nominal two-step GMM interval; no proof of compatible population moments or valid coverage.'};
}
