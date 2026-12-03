export function spectrumCurve(peaks,{width=15,min=0,max=4000,shape='lorentzian',points=600}={}) {
 if(!Number.isFinite(width)||width<=0||!Number.isFinite(min)||!Number.isFinite(max)||min>=max)throw Error('Choose a positive linewidth and an increasing spectral range.');
 if(!['lorentzian','gaussian'].includes(shape))throw Error('Choose Gaussian or Lorentzian broadening.');
 return Array.from({length:points},(_,i)=>{const x=min+(max-min)*i/(points-1);return {x,y:peaks.reduce((s,p)=>{const t=(x-p.x)/width;return s+p.y*(shape==='gaussian'?Math.exp(-4*Math.log(2)*t*t):1/(1+4*t*t));},0)};});
}
export function spectrumCSV(text) {
 const rows=[];
 for(const line of text.trim().split(/\r?\n/)){const p=line.trim().split(/[,;\t ]+/).map(v=>Number(v.replace(/^"|"$/g,'')));if(p.length>=2&&p.slice(0,2).every(Number.isFinite))rows.push({x:p[0],y:p[1]});else if(rows.length)throw Error('Spectrum CSV contains an invalid row.');}
 if(rows.length<2)throw Error('Spectrum CSV needs at least two numeric rows (wavenumber, intensity).');
 return rows.sort((a,b)=>a.x-b.x);
}
export function shieldingShifts(rows,references) {
 return rows.map(row=>{const element=row.atom.match(/^[A-Z][a-z]?/)?.[0],ref=references[element];return {...row,element,shift:typeof ref==='number'&&Number.isFinite(ref)?ref-row.isotropic:null};});
}
export function couplingMatrix(rows) {
 const labels=[...new Set(rows.flatMap(r=>r.atoms.split('–')))];
 const values=labels.map(a=>labels.map(b=>a===b?null:rows.find(r=>r.atoms===a+'–'+b||r.atoms===b+'–'+a)?.isotropic??null));
 return {labels,values};
}
