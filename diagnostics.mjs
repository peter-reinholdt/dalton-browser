export function diagnoseRun(text,run={}) {
 const result=[];
 const add=(code,title,detail,action)=>result.push({code,title,detail,action});
 const reason=[...text.matchAll(/Reason(?: for quit)?:\s*([^\n]+)/gi)].at(-1)?.[1];
 const failed=['failed','unconverged','interrupted','cancelled'].includes(run.status);
 if(failed && /(?:not enough|insufficient|out of|cannot allocate|failed.*allocat|allocation.*fail).*memory|memory access out of bounds|work\s*space exceeded|STOPIT|LWORK.*(?:small|insufficient)|requested workspace exceeds/i.test(text+'\n'+(run.failure??'')))
  add('memory','Insufficient calculation memory','Increase work memory per process. Fewer MPI processes may reduce total tab memory.','memory');
 if(failed && /TROINV|TRAROT|TRCOOR|T matrix|INIRED|redundant coordinate|singular.*(?:coordinate|matrix)/i.test(text+'\n'+(run.failure??'')))
  add('coordinates','Geometry coordinate or derivative failure',reason??'Inspect the last geometry and atom separations. A Cartesian retry is available for guided optimizations.','cartesian');
 if(failed && (/SCF.{0,50}(?:not converged|failed to converge)|wave function not converged|(?:maximum|max).{0,80}(?:SCF|DIIS).{0,80}iterations.{0,30}(?:reached|exceeded)|DIIS.*(?:not converged|failed)/i.test(text)||run.results?.scf?.at(-1)?.length>=50))
  add('scf','SCF convergence failed','Check charge, multiplicity and the starting geometry. Advanced SCF controls can be edited in the Dalton input preview.');
 if(run.status==='unconverged')add('geometry','Geometry optimization did not converge','Continue from the last exported geometry with additional steps.','continue');
 if(failed&&/basis.*(?:not found|missing|no basis)|cannot.*(?:open|find).*basis/i.test(text))add('basis','Basis data could not be loaded','Check the element coverage and uploaded basis filename.');
 if(failed&&!result.length)add('engine','Calculation stopped',reason??run.failure??'Inspect the saved output for the failing Dalton module.','retry');
 if(run.status==='completed' && run.settings?.task==='excitations' && run.results?.response?.states?.length<run.settings.excitedStates)
  add('states','Some requested states are missing','Inspect response convergence before interpreting the spectrum.');
 return result;
}
export function liveConvergence(text) {
 const lines=text.split('\n'),rows=[];let active=false;
 for(const line of lines){if(/Iter\s+Total energy\s+Error norm/.test(line)){active=true;rows.length=0;continue;}
  if(/DIIS converged|Final (?:HF|DFT)|End of Wave Function/.test(line))active=false;
  const m=active&&line.match(/^\s*@?\s*(\d+)\s+(-\d+\.\d+(?:[DEde][-+]?\d+)?)\s+([-\d.EeDd+]+)/);
  if(m)rows.push({iteration:Number(m[1]),energy:Number(m[2].replace(/[dD]/,'e')),error:Number(m[3].replace(/[dD]/,'e'))});}
 return rows;
}

// Collect optimizer records separately from the bounded output/SCF buffer.
export function geometryProgress() {
 const rows=[];let partial='',iteration=null;
 return {rows,append(chunk){
  const lines=(partial+chunk).split('\n');partial=lines.pop().slice(-8192);
  for(const line of lines){
   const step=line.match(/^\s*Iteration number\s*:\s*(\d+)\s*$/);if(step)iteration=Number(step[1]);
   const energy=line.match(/^\s*Energy at this geometry is\s*:\s*([-+]?\d+\.\d+(?:[DEde][-+]?\d+)?)\s*$/);
   if(energy&&iteration!==null){const value=Number(energy[1].replace(/[dD]/,'e')),existing=rows.find(r=>r.iteration===iteration);if(existing)existing.energy=value;else rows.push({iteration,energy:value});}
  }
  return rows;
 }};
}
