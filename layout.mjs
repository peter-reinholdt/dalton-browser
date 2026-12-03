export function initializeLayout() {
 const grid=document.querySelector('.stage-layout');
 const divider=document.createElement('button');divider.id='panel-divider';divider.className='panel-divider';divider.setAttribute('role','separator');divider.setAttribute('aria-orientation','vertical');divider.setAttribute('aria-label','Resize settings and molecule panels');divider.title='Drag to resize panels; arrow keys adjust widths';
 grid.querySelector('.content-pane').after(divider);
 let fraction=.49;
 try{fraction=Number(localStorage.getItem('dalton-panel-fraction'))||fraction;}catch{}
 function update(value){fraction=Math.min(.7,Math.max(.3,value));grid.style.setProperty('--content-share',fraction+'fr');grid.style.setProperty('--viewer-share',(1-fraction)+'fr');divider.setAttribute('aria-valuemin','30');divider.setAttribute('aria-valuemax','70');divider.setAttribute('aria-valuenow',String(Math.round(fraction*100)));try{localStorage.setItem('dalton-panel-fraction',String(fraction));}catch{}}
 divider.onpointerdown=ev=>{divider.setPointerCapture(ev.pointerId);document.body.classList.add('resizing-panels');};
 divider.onpointermove=ev=>{if(divider.hasPointerCapture(ev.pointerId)){const box=grid.getBoundingClientRect();update((ev.clientX-box.left)/box.width);}};
 const stop=ev=>{if(divider.hasPointerCapture(ev.pointerId))divider.releasePointerCapture(ev.pointerId);document.body.classList.remove('resizing-panels');};divider.onpointerup=stop;divider.onpointercancel=stop;
 divider.onkeydown=ev=>{if(['ArrowLeft','ArrowRight','Home'].includes(ev.key)){ev.preventDefault();update(ev.key==='Home'?.49:fraction+(ev.key==='ArrowRight'?.025:-.025));}};
 update(fraction);
 const sidebar=document.querySelector('.sidebar'),toggle=document.createElement('button');toggle.id='workspace-toggle';toggle.className='outline';toggle.textContent='Projects & history';toggle.setAttribute('aria-expanded','false');sidebar.id='workspace-sidebar';toggle.setAttribute('aria-controls',sidebar.id);document.querySelector('main').before(toggle);
 toggle.onclick=()=>{const expanded=sidebar.dataset.expanded!=='true';sidebar.dataset.expanded=String(expanded);toggle.setAttribute('aria-expanded',String(expanded));};
}
