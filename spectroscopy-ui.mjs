import {spectrumCurve,spectrumCSV,shieldingShifts,couplingMatrix} from './spectroscopy.mjs';
import {xyPlot} from './plots.mjs';
import {csv} from './results.mjs';
export function spectroscopyResults(run,data,ctx) {
 const {element:el,$,escape:e,save,download,guard,animate,highlight}=ctx;
 const plotDownload=(id,name)=>{const svg=$(id)?.querySelector('svg');if(svg)download(name,new XMLSerializer().serializeToString(svg),'image/svg+xml');};
 if(data?.frequencies.length){
  el.insertAdjacentHTML('beforeend',`<section class="card"><h2>Explore the IR spectrum</h2><div class="form-grid"><label class="field">Frequency scale<input id="ir-scale" type="number" min="0.5" max="1.5" step="0.001"></label><label class="field">FWHM / cm⁻¹<input id="ir-width" type="number" min="0.1" max="500" step="any"></label><label class="field">Broadening<select id="ir-shape"><option value="lorentzian">Lorentzian</option><option value="gaussian">Gaussian</option></select></label><label class="field">Minimum / cm⁻¹<input id="ir-min" type="number" step="any"></label><label class="field">Maximum / cm⁻¹<input id="ir-max" type="number" step="any"></label></div><div id="ir-plot"></div><p class="hint">Click a peak or its mode below to animate. Raw frequencies are retained. Curves and experimental overlays are normalized independently; these are relative intensities.</p><div id="ir-peaks" class="row wrap"></div><details><summary>Overlay an experimental IR spectrum</summary><p class="hint">CSV: wavenumber in cm⁻¹, intensity. Supply absorbance or another increasing absorption signal.</p><input id="ir-experimental" type="file" accept=".csv,.txt"><button id="ir-clear" class="text-button">Clear overlay</button></details><div class="row wrap"><button id="ir-csv" class="outline">Spectrum CSV</button><button id="ir-svg" class="outline">Spectrum SVG</button></div><p id="ir-error" class="warning" hidden></p></section>`);
  const options=run.irOptions??={scale:1,width:30,shape:'lorentzian',min:0,max:Math.ceil(Math.max(4000,...data.frequencies)*1.1)};
  let curve=[];
  const intensities=data.frequencies.map((_,i)=>run.results.intensities?.find(r=>r.mode===i+1)?.intensity),available=intensities.every(Number.isFinite);
  function render(){try{
   if(!Number.isFinite(options.scale)||options.scale<.5||options.scale>1.5)throw Error('Frequency scale must be from 0.5 to 1.5.');
   const peaks=data.frequencies.map((f,i)=>({x:f*options.scale,y:available?intensities[i]:1,index:i})).filter(p=>p.x>0);
   curve=spectrumCurve(peaks,options);
   const normalize=points=>{const max=Math.max(...points.map(p=>Math.abs(p.y)),1e-30);return points.map(p=>({x:p.x,y:p.y/max}));};
   const series=[{name:available?'Calculated IR':'Frequency positions',points:normalize(curve)}];
   if(run.irExperimental?.length)series.push({name:'Experiment',points:normalize(run.irExperimental.filter(p=>p.x>=options.min&&p.x<=options.max))});
   $('ir-plot').innerHTML=xyPlot(series,'IR spectrum',{xLabel:'Wavenumber / cm⁻¹',yLabel:'relative intensity'}) ;
   // Overlay accessible, clickable sticks on the same plot coordinates.
   const svg=$('ir-plot').querySelector('svg'),xmin=Math.min(...series.flatMap(s=>s.points.map(p=>p.x))),xmax=Math.max(...series.flatMap(s=>s.points.map(p=>p.x)));
   for(const peak of peaks.filter(p=>p.x>=options.min&&p.x<=options.max)){
    const group=document.createElementNS('http://www.w3.org/2000/svg','g');group.setAttribute('role','button');group.setAttribute('tabindex','0');group.setAttribute('aria-label',`Animate mode ${peak.index+1}, ${peak.x.toFixed(1)} cm⁻¹`);group.style.cursor='pointer';
    const x=55+350*(peak.x-xmin)/(xmax-xmin||1);group.innerHTML=`<title>Mode ${peak.index+1}: ${peak.x.toFixed(2)} cm⁻¹</title><path d="M${x} 125V142" stroke="#9a5c3d" stroke-width="3"/><rect x="${x-6}" y="20" width="12" height="122" fill="transparent" pointer-events="all"/>`;
    group.onclick=()=>animate(peak.index);group.onkeydown=ev=>{if(['Enter',' '].includes(ev.key)){ev.preventDefault();animate(peak.index);}};svg.append(group);
   }
   $('ir-peaks').innerHTML=peaks.map(p=>`<button class="text-button" data-ir-mode="${p.index}" ${data.modes[p.index]?'':'disabled'}>${p.index+1}: ${p.x.toFixed(1)} cm⁻¹</button>`).join('');
   $('ir-error').hidden=true;
  }catch(error){$('ir-error').hidden=false;$('ir-error').textContent=error.message;}}
  for(const key of Object.keys(options)){const field=$('ir-'+key);field.value=options[key];const update=()=>{const value=key==='shape'?field.value:Number(field.value);if(options[key]!==value){options[key]=value;render();}};field.oninput=update;field.onchange=()=>{update();save();};}
  $('ir-peaks').onclick=ev=>{const b=ev.target.closest('[data-ir-mode]');if(b)animate(Number(b.dataset.irMode));};
  $('ir-experimental').onchange=guard(async()=>{const file=$('ir-experimental').files[0];if(!file)return;if(file.size>4*1024**2)throw Error('Experimental spectrum must be smaller than 4 MB.');run.irExperimental=spectrumCSV(await file.text());render();save();});
  $('ir-clear').onclick=()=>{delete run.irExperimental;render();save();};
  $('ir-csv').onclick=()=>download('ir-spectrum.csv',csv([['Wavenumber / cm^-1','Relative calculated intensity'],...curve.map(p=>[p.x,p.y/Math.max(...curve.map(p=>p.y),1e-30)])]));
  $('ir-svg').onclick=()=>plotDownload('ir-plot','ir-spectrum.svg');render();
 }
 const property=run.results?.property;
 if(property?.task==='raman'&&property.rows.length){
  const rows=property.rows,max=Math.max(4000,...rows.map(r=>r.frequency))+200;
  const polarized=spectrumCurve(rows.map(r=>({x:r.frequency,y:r.polarized})),{min:0,max,width:30}),depolarized=spectrumCurve(rows.map(r=>({x:r.frequency,y:r.depolarized})),{min:0,max,width:30});
  const peak=Math.max(...polarized.map(p=>p.y),...depolarized.map(p=>p.y),1e-30);
  el.insertAdjacentHTML('beforeend',`<section class="card"><h2>Raman spectrum · ${e(run.settings.ramanWavelength??532)} nm excitation</h2><div id="raman-plot">${xyPlot([{name:'Polarized',points:polarized.map(p=>({x:p.x,y:p.y/peak}))},{name:'Depolarized',points:depolarized.map(p=>({x:p.x,y:p.y/peak}))}],'Relative Raman intensity',{xLabel:'Raman shift / cm⁻¹',yLabel:'Lorentzian FWHM 30 cm⁻¹; common normalization'})}</div><div class="row wrap">${rows.map((r,i)=>`<button class="text-button" data-raman-mode="${i}">Mode ${r.mode}: ${r.frequency.toFixed(1)} cm⁻¹</button>`).join('')}</div><button id="raman-svg" class="outline">Spectrum SVG</button></section>`);
  for(const button of el.querySelectorAll('[data-raman-mode]'))button.onclick=()=>animate(Number(button.dataset.ramanMode));$('raman-svg').onclick=()=>plotDownload('raman-plot','raman-spectrum.svg');
 }
 if(property?.task==='nmrShielding'&&property.rows.length){
  const references=run.nmrReferences??={},elements=[...new Set(property.rows.map(r=>r.atom.match(/^[A-Z][a-z]?/)?.[0]))];
  el.insertAdjacentHTML('beforeend',`<section class="card"><h2>Referenced NMR shifts</h2><p class="hint">δ ≈ σ(reference) − σ(sample), in ppm. Enter a reference calculated with the same method, basis and environment for each element. Values are not populated from experimental shifts.</p><div class="form-grid">${elements.map(symbol=>`<label class="field">${e(symbol)} reference shielding / ppm<input id="nmr-ref-${symbol}" type="number" step="any"></label>`).join('')}</div><div id="nmr-shifts"></div><div id="nmr-plot"></div><button id="nmr-csv" class="outline">Download shift table CSV</button><button id="nmr-svg" class="outline">Spectrum SVG</button></section>`);
  let shifts=[];
  function render(){shifts=shieldingShifts(property.rows,references);$('nmr-shifts').innerHTML=`<table><thead><tr><th>Atom</th><th>Shielding / ppm</th><th>Shift / ppm</th></tr></thead><tbody>${shifts.map(r=>`<tr><td><button class="text-button" data-nmr-atom="${e(r.atom)}">${e(r.atom)}</button></td><td>${r.isotropic.toFixed(4)}</td><td>${r.shift==null?'Enter reference':r.shift.toFixed(4)}</td></tr>`).join('')}</tbody></table>`;
   const ready=shifts.filter(r=>r.shift!=null),series=elements.map(element=>({name:element+' · unsplit shifts',points:ready.filter(r=>r.element===element).flatMap(r=>[{x:r.shift,y:0},{x:r.shift,y:1},{x:r.shift,y:0},{x:r.shift,y:NaN}])}));
   $('nmr-plot').innerHTML=ready.length?xyPlot(series,'NMR shift positions',{xLabel:'Chemical shift / ppm',yLabel:'Unsplit positions; no J-coupling simulation'}):'';
  }
  for(const symbol of elements){const field=$('nmr-ref-'+symbol);field.value=references[symbol]??'';const update=()=>{const value=field.value.trim()&&Number.isFinite(Number(field.value))?Number(field.value):undefined;if(references[symbol]===value)return;if(value===undefined)delete references[symbol];else references[symbol]=value;render();};field.oninput=update;field.onchange=()=>{update();save();};}
  $('nmr-shifts').onclick=guard(ev=>{const b=ev.target.closest('[data-nmr-atom]');if(b)return highlight([b.dataset.nmrAtom]);});
  $('nmr-csv').onclick=()=>download('nmr-shifts.csv',csv([['Atom','Shielding / ppm','Reference / ppm','Shift / ppm'],...shifts.map(r=>[r.atom,r.isotropic,references[r.element],r.shift])]));$('nmr-svg').onclick=()=>plotDownload('nmr-plot','nmr-shifts.svg');render();
 }
 if(property?.task==='spinSpin'&&property.rows.length){const matrix=couplingMatrix(property.rows);
  el.insertAdjacentHTML('beforeend',`<section class="card"><h2>NMR coupling matrix / Hz</h2><p class="hint">Select an atom pair to highlight it. Missing pairs remain blank.</p><div class="table-scroll"><table id="nmr-matrix"><thead><tr><th>Atom</th>${matrix.labels.map(l=>`<th>${e(l)}</th>`).join('')}</tr></thead><tbody>${matrix.values.map((row,i)=>`<tr><th>${e(matrix.labels[i])}</th>${row.map((v,j)=>`<td>${v==null?'—':`<button class="text-button" data-pair="${i},${j}">${v.toFixed(3)}</button>`}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button id="coupling-csv" class="outline">Download matrix CSV</button></section>`);
  $('nmr-matrix').onclick=guard(ev=>{const b=ev.target.closest('[data-pair]');if(b)return highlight(b.dataset.pair.split(',').map(i=>matrix.labels[Number(i)]));});
  $('coupling-csv').onclick=()=>download('nmr-couplings.csv',csv([['J / Hz',...matrix.labels],...matrix.values.map((row,i)=>[matrix.labels[i],...row])]));
 }
}
