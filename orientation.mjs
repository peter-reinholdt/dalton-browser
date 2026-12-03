// Rigid alignment only: center of geometry, principal geometric axes, right-handed frame.
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),
 cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],
 norm=a=>Math.hypot(...a), unit=a=>a.map(v=>v/norm(a));
function principalAxes(points) {
 const a=Array.from({length:3},(_,i)=>Array.from({length:3},(_,j)=>points.reduce((s,p)=>s+p[i]*p[j],0)));
 const v=[[1,0,0],[0,1,0],[0,0,1]],scale=Math.max(...a.map((r,i)=>Math.abs(r[i])),1e-30);
 for(let iteration=0;iteration<40;iteration++) {
  const [p,q]=[[0,1],[0,2],[1,2]].sort(([i,j],[k,l])=>Math.abs(a[k][l])-Math.abs(a[i][j]))[0];
  if(Math.abs(a[p][q])<scale*1e-14)break;
  const tau=(a[q][q]-a[p][p])/(2*a[p][q]),t=(tau>=0?1:-1)/(Math.abs(tau)+Math.hypot(1,tau)),c=1/Math.hypot(1,t),s=t*c;
  a[p][p]-=t*a[p][q];a[q][q]+=t*a[p][q];a[p][q]=a[q][p]=0;
  for(let k=0;k<3;k++) {
   if(k!==p&&k!==q){const kp=a[k][p],kq=a[k][q];a[k][p]=a[p][k]=c*kp-s*kq;a[k][q]=a[q][k]=s*kp+c*kq;}
   const vp=v[k][p],vq=v[k][q];v[k][p]=c*vp-s*vq;v[k][q]=s*vp+c*vq;
  }
 }
 return [0,1,2].map(i=>({value:Math.max(0,a[i][i]),axis:unit(v.map(row=>row[i]))})).sort((a,b)=>b.value-a.value);
}
function rotationalOrder(points,atoms,axis,tolerance) {
 for(let order=12;order>=2;order--) {
  const angle=2*Math.PI/order,c=Math.cos(angle),s=Math.sin(angle),used=new Set();let matches=true;
  for(let i=0;i<points.length;i++) {
   const p=points[i],cp=cross(axis,p),along=dot(axis,p),rotated=p.map((v,k)=>c*v+s*cp[k]+(1-c)*along*axis[k]);
   let best=-1,distance=Infinity;
   for(let j=0;j<points.length;j++)if(!used.has(j)&&atoms[i].symbol===atoms[j].symbol){const d=norm(points[j].map((v,k)=>v-rotated[k]));if(d<distance){best=j;distance=d;}}
   if(distance>tolerance){matches=false;break;}used.add(best);
  }
  if(matches)return order;
 }
 return 1;
}
export function alignGeneratedAtoms(atoms) {
 if(!atoms.length||atoms.some(a=>![a.x,a.y,a.z].every(Number.isFinite)))throw Error('Alignment needs finite atomic coordinates.');
 const center=['x','y','z'].map(k=>atoms.reduce((s,a)=>s+a[k],0)/atoms.length),points=atoms.map(a=>[a.x-center[0],a.y-center[1],a.z-center[2]]),radius=Math.max(...points.map(norm));
 if(radius<1e-12)return {atoms:atoms.map(a=>({...a,x:0,y:0,z:0})),center,axes:[[1,0,0],[0,1,0],[0,0,1]],kind:'atom'};
 // Atom order resolves equivalent axes consistently without changing atom labels.
 // Ignore numerical drift of an atom at the molecular center (e.g. methane C).
 const anchors=points.filter(p=>norm(p)>radius*1e-4),eigen=principalAxes(points),gap=1e-4*eigen[0].value;
 const orient=axis=>{
  let direction=anchors.find(p=>Math.abs(dot(axis,p))>radius*1e-8);
  if(!direction)for(let i=0;i<anchors.length&&!direction;i++)for(let j=i+1;j<anchors.length;j++){const p=cross(anchors[i],anchors[j]);if(Math.abs(dot(axis,p))>radius*radius*1e-8){direction=p;break;}}
  return direction&&dot(axis,direction)<0?axis.map(v=>-v):axis;
 };
 let z,x,kind;
 if(eigen[1].value<1e-10*eigen[0].value){z=orient(eigen[0].axis);kind='linear';}
 else if(eigen[0].value-eigen[2].value<gap){z=unit(anchors[0]);kind='spherical';}
 else if(eigen[0].value-eigen[1].value<gap){z=orient(eigen[2].axis);kind='symmetric';}
 else if(eigen[1].value-eigen[2].value<gap){z=orient(eigen[0].axis);kind='symmetric';}
 else {
  const candidates=eigen.map((item,index)=>({...item,index,order:rotationalOrder(points,atoms,item.axis,Math.max(1e-3,radius*1e-3))})).sort((a,b)=>b.order-a.order||b.index-a.index);
  const chosen=candidates[0].order>1?candidates[0]:{...eigen[2],index:2};z=orient(chosen.axis);
  x=orient(eigen.find((_,i)=>i!==chosen.index).axis);kind=chosen.order>1?'symmetry':'principal';
 }
 if(!x){
  const projected=anchors.map(p=>p.map((v,i)=>v-dot(p,z)*z[i])).find(p=>norm(p)>radius*1e-7);
  if(projected)x=unit(projected);
  else {const reference=[0,0,0];reference[z.map(Math.abs).indexOf(Math.min(...z.map(Math.abs)))]=1;x=unit(cross(reference,z));}
 }
 // Gram-Schmidt plus a cross product enforces a proper rotation, never a reflection.
 x=unit(x.map((v,i)=>v-dot(x,z)*z[i]));const y=unit(cross(z,x));x=unit(cross(y,z));
 const axes=[x,y,z];
 return {atoms:atoms.map((a,i)=>{const [x,y,z]=axes.map(axis=>dot(axis,points[i]));return {...a,x,y,z};}),center,axes,kind};
}
