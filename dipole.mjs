// Match the conversion printed by this Dalton version. Coordinates are in Å.
export const DIPOLE_DEBYE_PER_AU = 2.5415;
export const DIPOLE_ARROW_MIN_DEBYE = 1e-4;
export const DIPOLE_ARROW_MAX_ANGSTROM = 3;

export function dipoleNeedsRerun(run) {
  const engine = run?.execution?.engine ?? run?.engine;
  return engine?.preset?.startsWith('wasm') &&
    !engine.scientificFixes?.includes('sirius-dipole-vector-buffer');
}

export function dipoleDisplay(vector, origin = [0, 0, 0], convention = 'physical') {
  if (vector?.length !== 3 || origin?.length !== 3 ||
      ![...vector, ...origin].every(Number.isFinite))
    throw new Error('Invalid dipole vector.');
  if (!['physical','chemistry'].includes(convention)) throw new Error('Invalid dipole arrow convention.');
  const magnitudeDebye = Math.hypot(...vector) * DIPOLE_DEBYE_PER_AU;
  const visible = magnitudeDebye >= DIPOLE_ARROW_MIN_DEBYE;
  // One Å per Debye, with a maximum length but no minimum-length magnification.
  const lengthAngstrom = visible ? Math.min(DIPOLE_ARROW_MAX_ANGSTROM, magnitudeDebye) : 0;
  const factor = visible ? (convention === 'chemistry' ? -1 : 1) * lengthAngstrom / Math.hypot(...vector) : 0;
  let tailBar = null;
  if (visible && convention === 'chemistry') {
    const unit = vector.map(v=>v/Math.hypot(...vector));
    const axis = unit.map(Math.abs).indexOf(Math.min(...unit.map(Math.abs)));
    const ref = [0,0,0];ref[axis]=1;
    const cross = [unit[1]*ref[2]-unit[2]*ref[1],unit[2]*ref[0]-unit[0]*ref[2],unit[0]*ref[1]-unit[1]*ref[0]];
    const width = Math.min(.12,lengthAngstrom*.12)/Math.hypot(...cross);
    tailBar = [-1,1].map(sign=>origin.map((v,i)=>v+sign*width*cross[i]));
  }
  return { magnitudeDebye, visible, lengthAngstrom,
    tip: origin.map((v, i) => v + factor * vector[i]), tailBar };
}
