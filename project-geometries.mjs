import {uid} from './molecules.mjs';
import {parseMolden} from './results.mjs';
import {resultGeometry} from './geometry.mjs';
const coordinates=mol=>JSON.stringify(mol.atoms.map(a=>[a.symbol,a.x,a.y,a.z]));
export function rememberGeometry(project,mol,{kind='initial',runId,settings,name}={}) {
 project.geometries??=[];
 const key=runId?'run:'+runId:kind+':'+mol.id+':'+coordinates(mol);
 const existing=project.geometries.find(g=>g.key===key);if(existing)return existing;
 const entry={id:uid(),key,kind,name:name??mol.name,molecule:structuredClone(mol),settings:settings?structuredClone({...settings,charge:mol.charge??settings.charge}):undefined,runId,created:new Date().toISOString()};
 project.geometries.push(entry);return entry;
}
export function rememberOptimizedGeometry(project,run) {
 const existing=project.geometries?.find(g=>g.runId===run.id);if(existing)return existing;
 if(!run.results?.optimizationConverged||!['optimize','optimizeFrequencies','excitedOptimize'].includes(run.settings?.task))return null;
 const file=run.artifacts.find(a=>a.name==='molden.inp');if(!file)return null;
 try {
  const data=parseMolden(new TextDecoder().decode(file.data)),mol=resultGeometry(run,data);
  mol.name=run.molecule?.name??'Molecule';mol.source='optimized';mol.charge=run.settings.charge??0;
  return rememberGeometry(project,mol,{kind:'optimized',runId:run.id,settings:run.settings,name:mol.name});
 }catch{return null;}
}
export function recoverGeometries(project) {
 project.geometries??=[];
 if(!project.geometries.length)rememberGeometry(project,project.molecule,{kind:project.molecule.source==='generated'?'generated':project.molecule.source==='optimized'?'optimized':'initial',settings:project.calculation});
 for(const run of project.runs){
  if(run.molecule?.source==='generated')rememberGeometry(project,run.molecule,{kind:'generated',settings:run.settings});
  rememberOptimizedGeometry(project,run);
 }
}
export function geometryDescription(entry) {
 if(entry.kind==='optimized')return `QM optimized · ${entry.settings?.method==='DFT'?entry.settings.functional:entry.settings?.method??'Dalton'}${entry.settings?.basis?' / '+entry.settings.basis:''}`;
 if(entry.kind==='generated')return entry.molecule.preparation?.method==='MMFF94'?'MMFF94 starting geometry':entry.molecule.preparation?.method==='Conformer'?'Generated conformer':'Generated starting geometry';
 return entry.kind==='saved'?'Saved structure':entry.kind==='imported'?'Imported structure':'Initial structure';
}
