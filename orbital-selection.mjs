import { MolecularViewer } from './viewer.mjs';

// MP2 occupations are fractional. CAS electron counts instead use the integer
// reference occupation, preserving the total electron number after reordering.
export function selectedActiveSpace(indices, electrons, orbitalCount, multiplicity = 1) {
  const active = [...new Set(indices)].sort((a,b)=>a-b);
  if (!Number.isInteger(electrons) || !Number.isInteger(multiplicity) || multiplicity < 1 ||
      (electrons-multiplicity+1)%2 || active.some(i=>!Number.isInteger(i)||i<1||i>orbitalCount))
    throw Error('The active selection does not match the reference orbital space.');
  const doublyOccupied = (electrons-multiplicity+1)/2;
  const inactive = doublyOccupied-active.filter(i=>i<=doublyOccupied).length;
  return {activeIndices:active, activeOrbitals:active.length, inactive, activeElectrons:electrons-2*inactive};
}

// A single offscreen viewer renders actual MO isosurfaces sequentially. Only
// the current page is rendered; cached thumbnails survive selection changes.
export class OrbitalSelectionGrid {
  constructor(element) {
    this.element=element; this.images=new Map(); this.page=0; this.epoch=0;
  }
  clear() {
    this.request=null;
    this.reference=null; ++this.epoch; this.element.replaceChildren();
  }
  update(reference) {
    const changed=this.reference?.key!==reference.key;
    if(changed) {
      this.images.clear();
      this.page=Math.floor(Math.max(0,Math.ceil(reference.electrons/2)-1)/12);
    }
    this.reference=reference;
    const {orbitals,selected,busy,onSelect,onView,onClear}=reference;
    this.element.replaceChildren();
    const toolbar=document.createElement('div'); toolbar.className='orbital-grid-toolbar';
    const previous=document.createElement('button'),next=document.createElement('button'),info=document.createElement('span');
    previous.type=next.type='button';previous.className=next.className='outline';
    previous.textContent='←';next.textContent='→';previous.setAttribute('aria-label','Previous orbital page');next.setAttribute('aria-label','Next orbital page');
    const pages=Math.ceil(orbitals.length/12);
    this.page=Math.min(this.page,Math.max(0,pages-1));
    previous.disabled=!this.page;next.disabled=this.page>=pages-1;
    info.textContent=`${selected.length} selected · orbitals ${this.page*12+1}–${Math.min(orbitals.length,(this.page+1)*12)} of ${orbitals.length}`;
    previous.onclick=()=>{--this.page;this.update(this.reference);};next.onclick=()=>{++this.page;this.update(this.reference);};
    toolbar.append(previous,info,next);this.element.append(toolbar);
    const clear=document.createElement('button');clear.type='button';clear.className='text-button';clear.textContent='Clear orbital selection';clear.disabled=busy||!selected.length;clear.onclick=onClear;this.element.append(clear);
    const list=document.createElement('div');list.className='orbital-selection';
    for(const o of orbitals.slice(this.page*12,(this.page+1)*12)) {
      const card=document.createElement('div'),label=document.createElement('label'),input=document.createElement('input'),image=document.createElement('img'),text=document.createElement('span'),view=document.createElement('button');
      card.className='orbital-card';card.classList.toggle('selected',selected.includes(o.id));
      input.type='checkbox';input.checked=selected.includes(o.id);input.disabled=busy;input.setAttribute('aria-label',`Active orbital ${o.id}`);
      input.onchange=()=>onSelect(o.id,input.checked);
      image.alt=`Orbital ${o.id} isosurface`;image.width=240;image.height=180;image.dataset.orbitalImage=o.id;
      if(this.images.has(o.id))image.src=this.images.get(o.id);else image.hidden=true;
      const status=document.createElement('small');status.dataset.orbitalStatus=o.id;status.textContent=this.images.has(o.id)?'':'Rendering orbital…';
      text.textContent=`MO ${o.id} · occupation ${o.occupation.toFixed(4)}`;
      view.type='button';view.className='text-button';view.textContent='View in 3D';view.onclick=()=>onView(o.id);
      label.append(input,image,text,status);card.append(label,view);list.append(card);
    }
    this.element.append(list);
    const counts=document.createElement('p');counts.className='hint';counts.textContent='Toggle orbital pictures to define the active space. Electron and inactive counts use the reference configuration, rather than rounded MP2 occupations.';this.element.append(counts);
    const request=reference.key+':'+this.page;
    if(this.request!==request || changed){this.request=request;++this.epoch;}
    this.renderImages();
  }
  async renderImages() {
    if(this.rendering||!this.reference)return;
    this.rendering=true;
    try {
      if(!this.viewer) {
        this.host=document.createElement('div');this.host.className='orbital-thumbnail-renderer';this.host.setAttribute('aria-hidden','true');this.host.inert=true;document.body.append(this.host);
        this.viewer=new MolecularViewer(this.host);
      }
      while(this.reference) {
        const reference=this.reference,epoch=this.epoch,page=this.page;
        await this.viewer.orbitals(reference.text,reference.key,reference.native,reference.geometry);
        await this.viewer.call('thumbnailStyle');
        for(const orbital of reference.orbitals.slice(page*12,(page+1)*12)) {
          if(epoch!==this.epoch)break;
          if(this.images.has(orbital.id))continue;
          try {
            await this.viewer.showOrbital(orbital.id,0.04,0.9,'preview');
            const png=await this.viewer.png();
            if(epoch!==this.epoch)break;
            this.images.set(orbital.id,png);
            const image=this.element.querySelector(`[data-orbital-image="${orbital.id}"]`),status=this.element.querySelector(`[data-orbital-status="${orbital.id}"]`);
            if(image){image.src=png;image.hidden=false;}
            if(status)status.textContent='';
          } catch(error) {
            if(epoch!==this.epoch)break;
            const status=this.element.querySelector(`[data-orbital-status="${orbital.id}"]`);
            if(status)status.textContent='Preview unavailable; use View in 3D.';
            console.warn('Orbital thumbnail',error);
          }
        }
        if(epoch===this.epoch)break;
      }
    } catch(error) {
      for(const status of this.element.querySelectorAll('[data-orbital-status]'))status.textContent='Preview unavailable; use View in 3D.';
      console.warn('Orbital thumbnails',error);
    } finally {this.rendering=false;}
  }
}
