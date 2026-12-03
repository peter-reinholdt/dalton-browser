// Ideal-gas rigid-rotor / harmonic-oscillator model. SI constants (CODATA/SI).
// Equations: https://cccbdb.nist.gov/thermox.asp
export const THERMO = {R:8.31446261815324,k:1.380649e-23,h:6.62607015e-34,c:299792458,amu:1.66053906660e-27,EhMol:2625499.6394799};
export function parseThermoData(text) {
  const masses=[...text.matchAll(/Total mass:\s*([\d.]+)\s*amu/g)].at(-1);
  const block=text.split('Principal moments of inertia (u*A**2)').at(-1);
  const inertia=block===text?[]:[...block.slice(0,600).matchAll(/^\s*I[ABC]\s+([-\d.Ee+]+)/gm)].map(m=>Number(m[1]));
  const zpe=[...text.matchAll(/electronic\s+vibrational\s+total\s+energy\s*\n\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+Hartrees/g)].at(-1);
  const spin=[...text.matchAll(/Spin multiplicity(?:\s*:\s*|\s+)(\d+)/gi)].at(-1);
  return {massAmu:masses?Number(masses[1]):null,inertia,printedZPE:zpe?Number(zpe[2]):null,multiplicity:spin?Number(spin[1]):null};
}
export function thermochemistry({frequencies,energy,massAmu,inertia,atomCount,multiplicity=1}, {temperature=298.15,pressureBar=1.01325,symmetry=1,scale=1}={}) {
  const {R,k,h,c,amu,EhMol}=THERMO;
  if(!Number.isFinite(temperature)||temperature<20||temperature>3000)throw Error('Choose a temperature from 20 to 3000 K.');
  if(!Number.isFinite(pressureBar)||pressureBar<=0||pressureBar>1000)throw Error('Pressure must be positive, at most 1000 bar.');
  if(!Number.isInteger(symmetry)||symmetry<1||symmetry>120)throw Error('Rotational symmetry number must be an integer from 1 to 120.');
  if(!Number.isFinite(scale)||scale<.5||scale>1.5)throw Error('Frequency scale must be from 0.5 to 1.5.');
  if(!Number.isFinite(energy)||!Number.isFinite(massAmu)||massAmu<=0||inertia.length!==3||!inertia.every(Number.isFinite))throw Error('Thermochemistry needs an energy, mass and three moments of inertia from Dalton.');
  if(!Number.isInteger(multiplicity)||multiplicity<1)throw Error('Thermochemistry needs a positive spin multiplicity.');
  if(!frequencies?.every(Number.isFinite)||frequencies.some(f=>f<=0))throw Error('Equilibrium thermochemistry requires positive vibrational frequencies. Inspect imaginary or zero modes first.');
  const moments=[...inertia].sort((a,b)=>a-b),linear=atomCount===2||moments[0]<Math.max(1e-8,moments[2]*1e-6);
  const expected=atomCount===1?0:3*atomCount-(linear?5:6);
  if(frequencies.length!==expected)throw Error(`Expected ${expected} vibrational modes for this ${linear?'linear':'nonlinear'} molecule; found ${frequencies.length}.`);
  const T=temperature, logQt=1.5*Math.log(2*Math.PI*massAmu*amu*k*T/(h*h))+Math.log(k*T/(pressureBar*1e5));
  const translation={u:1.5*R*T,s:R*(logQt+2.5),cv:1.5*R};
  const theta=moments.map(I=>I>0?h*h/(8*Math.PI**2*I*amu*1e-20*k):Infinity);
  const logQr=atomCount===1?0:linear?Math.log(T)-Math.log(Math.sqrt(theta[1]*theta[2]))-Math.log(symmetry):.5*Math.log(Math.PI)+1.5*Math.log(T)-.5*theta.reduce((s,v)=>s+Math.log(v),0)-Math.log(symmetry);
  const rdof=atomCount===1?0:linear?1:1.5;
  const rotation={u:rdof*R*T,s:atomCount===1?0:R*(logQr+rdof),cv:rdof*R};
  let zpe=0;const vibration={u:0,s:0,cv:0};
  for(const f of frequencies) {
    const tv=h*c*100*f*scale/k,x=tv/T,em=Math.exp(-x),den=-Math.expm1(-x);
    zpe+=.5*R*tv;
    vibration.u+=R*tv*(.5+em/den);
    vibration.s+=R*(x*em/den-Math.log(den));
    vibration.cv+=R*x*x*em/(den*den);
  }
  const electronic={u:0,s:R*Math.log(multiplicity),cv:0};
  const terms={translation,rotation,vibration,electronic};
  const uCorrection=Object.values(terms).reduce((s,t)=>s+t.u,0),hCorrection=uCorrection+R*T,s=Object.values(terms).reduce((s,t)=>s+t.s,0),gCorrection=hCorrection-T*s;
  const warnings=[];
  if(symmetry===1)warnings.push('Symmetry number is 1. Set the physical rotational symmetry number for symmetric molecules; Dalton input uses C1.');
  if(frequencies.some(f=>f*scale<100))warnings.push('Modes below 100 cm⁻¹ can make harmonic entropies unreliable; hindered rotors are not modeled.');
  if(theta.filter(Number.isFinite).some(t=>T<10*t))warnings.push('The classical rotational approximation may be inaccurate at this temperature, especially for light diatomics.');
  return {temperature:T,pressureBar,symmetry,scale,linear,zpe:zpe/EhMol,uCorrection:uCorrection/EhMol,hCorrection:hCorrection/EhMol,gCorrection:gCorrection/EhMol,entropy:s,cp:Object.values(terms).reduce((s,t)=>s+t.cv,0)+R,internalEnergy:energy+uCorrection/EhMol,enthalpy:energy+hCorrection/EhMol,gibbsEnergy:energy+gCorrection/EhMol,terms,warnings};
}
