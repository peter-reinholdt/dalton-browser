import {uid} from './molecules.mjs';
import {METHODS,taskAvailable} from './calculations.mjs';
export function createWorkflow(molecule,settings,property='none',processes=1) {
 if(settings.mode==='expert')throw Error('Regenerate guided input before starting a workflow.');
 if(!['HF','DFT'].includes(settings.method)||settings.multiplicity!==1||settings.environment!=='gas')throw Error('Optimization–frequency workflows currently require gas-phase singlet SCF.');
 if(property!=='none'&&(!taskAvailable(settings,property)||['energy','scan','optimize','frequencies','excitedOptimize'].includes(property)))throw Error('Choose a supported final property.');
 return {id:uid(),name:'Optimize → frequencies'+(property==='none'?'':' → property'),created:new Date().toISOString(),status:'ready',molecule:structuredClone(molecule),settings:structuredClone(settings),processes,steps:['optimize','frequencies',...(property==='none'?[]:[property])].map(task=>({id:uid(),task,status:'ready',attempts:[]}))};
}
export function recoverWorkflows(project) {
 project.workflows??=[];project.workflowSettings??={enabled:false,property:'none'};
 for(const workflow of project.workflows){if(workflow.status==='running')workflow.status='interrupted';for(const step of workflow.steps)if(step.status==='running')step.status='interrupted';}
}
