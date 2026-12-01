// CC response has its own driver and input sections; **RESPONSE is for the
// SCF/MCSCF/SOPPA family. Keep these routes explicit to avoid HF substitutions.
export const CCSD_TASKS = ['polarizability', 'excitations', 'hyperpolarizability',
  'secondHyperpolarizability', 'twoPhoton', 'quadrupole', 'dipoleMoment'];
export const SOPPA_TASKS = ['excitations', 'nmrShielding', 'spinSpin',
  'magnetizability', 'opticalRotation'];

export function ccResponseInput(settings) {
  const { task } = settings, frequency = Number(settings.responseFrequency ?? 0).toPrecision(12);
  const roots = `*CCEXCI\n.NCCEXCI\n${settings.excitedStates}\n.THREXC\n1.0D-8\n`;
  if (task === 'excitations') return roots + '*CCLRSD\n.DIPOLE\n';
  if (task === 'twoPhoton') return roots + '*CCTPA\n.DIPLEN\n.HALFFR\n.SELEXC\n' +
    Array.from({ length: settings.excitedStates }, (_, i) => `1 ${i + 1} 0.0\n`).join('');
  if (task === 'polarizability') return `*CCLR\n.DIPOLE\n.FREQUENCIES\n1\n${frequency}\n`;
  if (task === 'hyperpolarizability') return `*CCQR\n.DIPOLE\n.SHGFRE\n1\n${frequency}\n`;
  if (task === 'secondHyperpolarizability') return `*CCCR\n.DIPOLE\n.THGFRE\n1\n${frequency}\n`;
  if (task === 'quadrupole') return '*CCFOP\n.QUADRU\n';
  if (task === 'dipoleMoment') return '*CCFOP\n.DIPMOM\n';
  return '';
}
const N = '([-+]?\\d*\\.?\\d+(?:[dDeE][-+]?\\d+)?)';
const number = s => Number(s.replace(/[dD]/g, 'e'));
export function ccTensor(text, order) {
  const heading = {2:'SECOND-ORDER PROPERTIES',3:'FIRST HYPERPOLARIZABILITIES',4:'SECOND HYPERPOLARIZABILITIES'}[order];
  const block = text.split(new RegExp(`FINAL CCSD\\s+RESULTS FOR THE ${heading}`)).at(-1);
  if (block === text) return [];
  const rows = [];
  for (const line of block.split('\n')) {
    const operators = [...line.matchAll(new RegExp(`([XYZ])DIPLEN\\s+(?:\\(unrel\\.\\)\\s+)?${N}`, 'g'))];
    if (operators.length !== order) continue;
    const result = line.slice(operators.at(-1).index + operators.at(-1)[0].length).trim();
    if (new RegExp(`^${N}$`).test(result)) rows.push({component:operators.map(m=>m[1]).join(''),value:number(result)});
  }
  return rows;
}
export function ccDipole(text) {
  const block = text.split('Total Molecular Dipole Moment').at(-1);
  if (block === text) return null;
  const rows = [...block.slice(0,800).matchAll(new RegExp(`^\\s*([xyz])\\s+${N}\\s+${N}\\s+${N}\\s*$`, 'gm'))];
  if (rows.length !== 3) return null;
  return { vector: rows.map(m=>number(m[2])), debye:Math.hypot(...rows.map(m=>number(m[3]))) };
}
export function ccQuadrupole(text) {
  const block = text.split('Total Molecular quadrupole moment').at(-1);
  if (block === text) return null;
  const rows = [...block.slice(0,800).matchAll(new RegExp(`^\\s*[123]\\s+${N}\\s+${N}\\s+${N}\\s*$`, 'gm'))];
  return rows.length === 3 ? rows.map(m=>m.slice(1).map(number)) : null;
}
export function ccTwoPhoton(text) {
  const rows = [], block=text.split(/FINAL CCSD RESULTS FOR TWO-PHOTON ABSORPTION STRENGTHS/).at(-1);
  if (block === text) return rows;
  for (const m of block.matchAll(/transition\s*:\s*X\s+\^\d+\S+\s+<--\s+(\d+)\^\d+(\S+)([\s\S]*?)(?=\n\s*transition\s*:|SUMMARY OF COUPLED|$)/g)) {
    const energy=m[3].match(new RegExp(`excitation energy\\s*:\\s*${N}\\s+a\\.u\\.`));
    if (!energy) continue;
    for (const p of m[3].matchAll(new RegExp(`\\|\\s*(linear \\(para\\)|linear \\(perp\\)|circular)\\s*\\|\\s*${N}\\s*\\|\\s*${N}\\s*\\|`, 'g')))
      rows.push({state:Number(m[1]),symmetry:m[2],energy:number(energy[1])*27.2114,polarization:p[1],strength:number(p[2]),rate:number(p[3])});
  }
  return rows;
}
