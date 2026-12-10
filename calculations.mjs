import { FUNCTIONALS, PROPERTY_TASKS, propertyInput } from './properties.mjs';
import { CCSD_TASKS, SOPPA_TASKS, ccResponseInput } from './correlated.mjs';
export { FUNCTIONALS, PROPERTY_TASKS } from './properties.mjs';
import { validateMolecule, toDaltonMolecule, fingerprint } from './molecules.mjs';
export const METHODS = {
  HF: {
    label: 'Hartree–Fock',
    tasks: [
      'energy',
      'optimize',
      'optimizeFrequencies',
      'frequencies',
      'polarizability',
      'excitations',
      'excitedOptimize',
    ],
  },
  DFT: {
    label: 'Density functional theory',
    tasks: [
      'energy',
      'optimize',
      'optimizeFrequencies',
      'frequencies',
      'polarizability',
      'excitations',
      'excitedOptimize',
    ],
  },
  HFsrDFT: { label: 'HFsrDFT', tasks: ['energy', 'optimize', 'optimizeFrequencies', 'frequencies', 'polarizability', 'excitations'], rangeSeparated: true },
  MP2srDFT: { label: 'MP2srDFT', tasks: ['energy'], rangeSeparated: true },
  CASsrDFT: { label: 'CASsrDFT', tasks: ['energy', 'polarizability', 'excitations'], multireference: true, rangeSeparated: true },
  MP2: { label: 'MP2', tasks: ['energy'] },
  CCSD: { label: 'CCSD', tasks: ['energy'] },
  SOPPA: { label: 'SOPPA', tasks: ['polarizability'] },
  CASSCF: { label: 'CASSCF', tasks: ['energy'], multireference: true },
  CI: { label: 'CAS-CI', tasks: ['energy'], multireference: true },
};
export const TASKS = {
  energy: 'Single-point energy',
  scan: 'Coordinate scan',
  optimize: 'Geometry optimization',
  optimizeFrequencies: 'Geometry optimization and frequencies',
  frequencies: 'Harmonic frequencies',
  polarizability: 'Static polarizability',
  excitations: 'Electronic excitations / UV–vis',
  excitedOptimize: 'Excited-state geometry optimization',
};
for (const method of Object.values(METHODS))
  if (method.tasks.includes('energy')) method.tasks.push('scan');
for (const method of ['HF','DFT','CASSCF','CI']) {
  METHODS[method].tasks.push(...Object.keys(PROPERTY_TASKS).filter(task=>!PROPERTY_TASKS[task].methods || PROPERTY_TASKS[task].methods.includes(method)));
  if (['CASSCF','CI'].includes(method)) METHODS[method].tasks.push('polarizability','excitations');
}
METHODS.CI.tasks = METHODS.CI.tasks.filter(task => !['nmrShielding','magnetizability','opticalRotation'].includes(task));
METHODS.CCSD.tasks.push(...CCSD_TASKS);
METHODS.SOPPA.tasks.push(...SOPPA_TASKS);
Object.assign(TASKS,Object.fromEntries(Object.entries(PROPERTY_TASKS).map(([key,p])=>[key,p.label])));
export const SR_FUNCTIONALS = { srLDA: 'SRLDA', srPBE: 'SRPBEGWS', srTPSS: 'SRTPSS' };
export const ORBITAL_GUESSES = { HF: 'HF canonical', MP2: 'MP2 natural', 'MP2-MC': 'Approximate MP2 natural (.MP2-MC)' };
export const DISPERSION_FUNCTIONALS = new Set(['B3LYP','PBE','PBE0','CAM-B3LYP','BP86','BLYP','B3PW91']);
const nonlinearTasks = new Set(['hyperpolarizability','secondHyperpolarizability','twoPhoton','raman']);
const nonlinearFunctionals = new Set(['LDA','B3LYP','BLYP','B1LYP','BHandH','BHandHLYP','CAM-B3LYP']);
export function taskAvailable(settings, task) {
  return !!METHODS[settings.method]?.tasks.includes(task) &&
    !(settings.method === 'DFT' && nonlinearTasks.has(task) && !nonlinearFunctionals.has(settings.functional));
}
export const defaults = () => ({
  responseFrequency: 0,
  ramanWavelength: 532,
  method: 'DFT',
  task: 'energy',
  functional: 'B3LYP',
  srFunctional: 'srPBE',
  mu: 0.4,
  dispersion: 'none',
  environment: 'gas',
  pcmPrecision: 'course',
  excitedStates: 6,
  targetState: 1,
  basis: 'def2-SVP',
  charge: 0,
  multiplicity: 1,
  maxSteps: 50,
  cartesian: false,
  frozenCore: 0,
  activeElectrons: 2,
  activeOrbitals: 2,
  inactive: 0,
  roots: '1',
  weights: '1',
  stateAverage: false,
  activeIndices: [],
  orbitalGuess: 'MP2',
  mode: 'guided',
});
function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let v = 1;
  for (let i = 1; i <= Math.min(k, n - k); i++) v = (v * (n - i + 1)) / i;
  return Math.round(v);
}
export function rootsAndWeights(s) {
  const roots = String(s.roots)
      .trim()
      .split(/[\s,]+/)
      .map(Number),
    raw = String(s.weights)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
  if (
    !roots.length ||
    roots.some((r) => !Number.isInteger(r) || r < 1 || r > 20) ||
    new Set(roots).size !== roots.length
  )
    throw new Error('Choose unique roots between 1 and 20.');
  if (
    s.stateAverage &&
    (raw.length !== roots.length || raw.some((w) => !Number.isFinite(w) || w <= 0))
  )
    throw new Error('Provide one positive weight per selected root.');
  const sum = raw.reduce((a, b) => a + b, 0);
  return { roots, weights: s.stateAverage ? raw.map((w) => w / sum) : [] };
}
export function validateCalculation(mol, s, prepared) {
  const { errors, warnings, electrons } = validateMolecule(
    mol,
    Number(s.charge),
    Number(s.multiplicity),
  );
  if (!taskAvailable(s,s.task))
    errors.push('This method/functional/task combination is not enabled. Nonlinear DFT response requires a functional with higher derivatives (for example B3LYP, BLYP, LDA or CAM-B3LYP).');
  if (
    s.multiplicity !== 1 &&
    !METHODS[s.method]?.multireference &&
    (!['HF', 'DFT', 'HFsrDFT'].includes(s.method) || !['energy', 'optimize'].includes(s.task))
  )
    errors.push('Open-shell HF/DFT is available for energies and geometry optimization.');
  if (
    s.task !== 'energy' &&
    mol.atoms.length === 1 &&
    ['optimize', 'optimizeFrequencies', 'excitedOptimize', 'frequencies'].includes(s.task)
  )
    errors.push('An isolated atom has no internal geometry to optimize or vibrational modes.');
  if (!['none', 'd3', 'd3bj'].includes(s.dispersion ?? 'none'))
    errors.push('Choose a supported dispersion correction.');
  if ((s.dispersion ?? 'none') !== 'none' && s.method === 'DFT' && !DISPERSION_FUNCTIONALS.has(s.functional)) errors.push('No guided D3 parameters are available for this functional. Choose no dispersion.');
  if ((s.dispersion ?? 'none') !== 'none' && s.method !== 'DFT')
    errors.push('Dispersion presets require DFT.');
  if (!['course', 'strict'].includes(s.pcmPrecision ?? 'course'))
    errors.push('Choose a supported PCM geometry precision.');
  if (!['gas', 'water'].includes(s.environment ?? 'gas'))
    errors.push('Choose gas phase or PCM water.');
  if (
    (s.environment ?? 'gas') !== 'gas' &&
    (!['HF', 'DFT'].includes(s.method) || !['energy', 'optimize'].includes(s.task))
  )
    errors.push('The guided PCM workflow supports HF/DFT energies and ground-state optimization.');
  if (!Number.isFinite(s.responseFrequency ?? 0) || (s.responseFrequency ?? 0) < 0 || (s.responseFrequency ?? 0) > 2) errors.push('Response frequency must be between 0 and 2 Hartree.');
  if(s.task==='raman' && (!Number.isFinite(s.ramanWavelength)||s.ramanWavelength<200||s.ramanWavelength>2000))errors.push('Choose a Raman wavelength from 200 to 2000 nm.');
  if (['excitations', 'excitedOptimize', 'twoPhoton'].includes(s.task)) {
    if (s.multiplicity !== 1)
      errors.push('Excitations currently require a closed-shell singlet reference.');
    if (!Number.isInteger(s.excitedStates) || s.excitedStates < 1 || s.excitedStates > 20)
      errors.push('Request 1–20 excited singlet states.');
    if (!Number.isInteger(s.targetState) || s.targetState < 1 || s.targetState > s.excitedStates)
      errors.push('Select a target among the requested states.');
    if (s.task === 'excitedOptimize')
      warnings.push(
        `Numerical excited-state optimization needs about ${6 * mol.atoms.length} response calculations per gradient. Larger basis sets can take hours; the study makes this task optional.`,
      );
  }
  if (s.multiplicity > 1 && ['HF', 'DFT', 'HFsrDFT'].includes(s.method))
    warnings.push(
      'Restricted high-spin reference; singly occupied spatial orbitals share the same spin.',
    );
  if (!/^[A-Za-z0-9_+*()-]+$/.test(s.basis)) errors.push('Choose a bundled basis set.');
  if (s.method === 'DFT' && !FUNCTIONALS.some(([name]) => name === s.functional))
    errors.push('Choose a supported built-in functional.');
  if (METHODS[s.method]?.rangeSeparated) {
    if (!Object.hasOwn(SR_FUNCTIONALS, s.srFunctional)) errors.push('Choose srLDA, srPBE or srTPSS.');
    if (!Number.isFinite(s.mu) || s.mu <= 0 || s.mu > 10) errors.push('Range separation μ must be greater than zero and at most 10 bohr⁻¹.');
  }
  if (!Number.isInteger(s.maxSteps) || s.maxSteps < 1 || s.maxSteps > 200)
    errors.push('Maximum geometry steps must be between 1 and 200.');
  if (
    ['MP2', 'MP2srDFT', 'CCSD'].includes(s.method) &&
    (!Number.isInteger(s.frozenCore) || s.frozenCore < 0 || 2 * s.frozenCore >= electrons)
  )
    errors.push('Frozen-core count must leave correlated electrons.');
  let determinants = null;
  if (METHODS[s.method]?.multireference) {
    if (!Object.hasOwn(ORBITAL_GUESSES, s.orbitalGuess ?? 'MP2')) errors.push('Choose HF, MP2 or approximate MP2 starting orbitals.');
    if (s.stateAverage)
      errors.push(
        'State-averaged CASSCF is unavailable: this Dalton version parses .MCAVER but does not apply its weights in orbital optimization. Use state-specific CASSCF or CAS-CI roots.',
      );
    const n = s.activeElectrons,
      m = s.activeOrbitals,
      inactive = s.inactive,
      unpaired = s.multiplicity - 1;
    if (
      ![n, m, inactive].every(Number.isInteger) ||
      m < 1 ||
      n < 1 ||
      n > 2 * m ||
      inactive < 0 ||
      2 * inactive + n !== electrons ||
      n < unpaired ||
      (n - unpaired) % 2
    )
      errors.push(
        'CAS needs integer counts, 2 × inactive + active electrons = total electrons, and a compatible active-space spin.',
      );
    else {
      determinants = choose(m, (n + unpaired) / 2) * choose(m, (n - unpaired) / 2);
      if (determinants > 1000000)
        errors.push(
          'The estimated determinant space exceeds the guided browser limit of one million. Reduce the CAS or use expert input.',
        );
      else if (determinants > 100000)
        warnings.push(
          `Large CAS: approximately ${determinants.toLocaleString()} determinants before spin adaptation.`,
        );
    }
    try {
      const { roots } = rootsAndWeights(s);
      if (!s.stateAverage && s.method !== 'CI' && roots.length !== 1)
        errors.push(
          'State-specific CASSCF takes one root; enable state averaging for several roots.',
        );
      if (s.method === 'CI' && s.stateAverage)
        errors.push('State averaging applies to CASSCF orbital optimization.');
      if (determinants != null && Math.max(...roots) > determinants)
        errors.push('Requested root exceeds the determinant-space size.');
    } catch (e) {
      errors.push(e.message);
    }
    if (prepared && m + inactive > prepared.orbitalCount)
      errors.push('The inactive and active spaces exceed the number of prepared orbitals.');
    if (s.activeIndices?.length) {
      if (!prepared?.orbitals || prepared.fingerprint !== fingerprint(mol, s))
        errors.push('Prepare reference orbitals for this geometry, basis, charge, and spin again.');
      if (s.activeIndices.length !== m || new Set(s.activeIndices).size !== m)
        errors.push('Select exactly the requested number of distinct active orbitals.');
      if (
        prepared &&
        s.activeIndices.some((i) => !Number.isInteger(i) || i < 1 || i > prepared.orbitalCount)
      )
        errors.push('An active orbital is outside the reference orbital space.');
    }
  }
  if (s.environment === 'water' && s.task === 'optimize')
    warnings.push(
      `PCM geometry criterion: gradient norm ${s.pcmPrecision === 'strict' ? '1e-4' : '1e-3'} a.u.; gradient convergence is required. Atomic-sphere cavity; no added interstitial spheres.`,
    );
  if (s.task === 'frequencies')
    warnings.push('Harmonic frequencies are most meaningful at a converged stationary geometry.');
  if(s.task==='raman') warnings.push(`Raman evaluates numerical polarizability derivatives (about ${6*mol.atoms.length} displaced calculations), plus a harmonic Hessian at the current geometry. Use an optimized structure.`);
  return { errors, warnings, electrons, determinants };
}
// Permutation includes all orbitals: inactive first, chosen active next, virtual last.
export function orbitalPermutation(s, count) {
  const all = Array.from({ length: count }, (_, i) => i + 1),
    active = new Set(s.activeIndices);
  const rest = all.filter((i) => !active.has(i));
  return [...rest.slice(0, s.inactive), ...s.activeIndices, ...rest.slice(s.inactive)];
}
export function generateInput(mol, s, prepared) {
  s = { ...defaults(), ...s };
  if (s.task === 'scan') throw new Error('Coordinate scans generate a separate input for each point.');
  const check = validateCalculation(mol, s, prepared);
  if (check.errors.length) throw new Error(check.errors.join('\n'));
  const mr = METHODS[s.method].multireference, sr = METHODS[s.method].rangeSeparated;
  const usePrepared = mr && prepared?.orbitals && prepared.fingerprint === fingerprint(mol,s) && (s.activeIndices.length > 0 || s.orbitalGuess !== 'HF');
  let dal =
    '**DALTON INPUT\n' +
    (s.multiplicity > 1 && !mr ? '.DIRECT\n' : '') +
    (s.method === 'CCSD' ? '.RUN WAVE FUNCTIONS\n' : {
      energy: '.RUN WAVE FUNCTIONS\n',
      optimize: '.OPTIMIZE\n*OPTIMIZE\n.MAX IT\n' + s.maxSteps + '\n',
      optimizeFrequencies: '.OPTIMIZE\n*OPTIMIZE\n.MAX IT\n' + s.maxSteps + '\n',
      frequencies: '.RUN PROPERTIES\n',
      raman: '.WALK\n.MAX IT\n0\n*WALK\n.NUMERI\n.DISPLA\n0.001\n',
      polarizability: '.RUN RESPONSE\n',
      excitations: '.RUN RESPONSE\n',
      excitedOptimize: '.OPTIMIZE\n*OPTIMIZE\n.MAX IT\n' + s.maxSteps + '\n',
      ...Object.fromEntries(Object.entries(PROPERTY_TASKS).filter(([key])=>key!=='raman').map(([key,p]) => [key,p.module === 'properties' ? '.RUN PROPERTIES\n' : '.RUN RESPONSE\n'])),
    }[s.task]);
  if (s.method === 'CCSD' && CCSD_TASKS.includes(s.task))
    dal += '**INTEGRALS\n.DIPLEN\n' + (s.task === 'quadrupole' ? '.THETA\n' : '');
  if (s.task === 'excitedOptimize') dal += '.TRUSTR\n0.15\n';
  if (s.cartesian && ['optimize','optimizeFrequencies','excitedOptimize'].includes(s.task)) dal += '.CARTES\n';
  if (s.environment === 'water') {
    if (s.task === 'optimize')
      dal = dal.replace(
        '*OPTIMIZE\n',
        `*OPTIMIZE\n.GRADIENT\n${s.pcmPrecision === 'strict' ? '1.0D-4' : '1.0D-3'}\n.STEP THRESHOLD\n${s.pcmPrecision === 'strict' ? '1.0D-4' : '1.0D-3'}\n`,
      );
    dal += '*PCM\n.SOLVNT\nWATER\n.RET\n100\n*PCMCAV\n.OLDCEN\n';
  }
  if (sr) dal += `**INTEGRALS\n*TWOINT\n.ERF\n${s.mu}\n`;
  dal += '**WAVE FUNCTIONS\n';
  if (s.method === 'DFT') dal += `.DFT\n${s.functional}\n`;
  else if (!mr || (!usePrepared && s.multiplicity === 1)) dal += sr ? '.HFSRDFT\n' : '.HF\n';
  const mcStart = mr && (s.method !== 'CI' || s.orbitalGuess !== 'HF') && !usePrepared && s.multiplicity === 1;
  if (s.method === 'MP2' || s.method === 'MP2srDFT' || s.method === 'SOPPA' || mcStart)
    dal += s.orbitalGuess === 'MP2-MC' && (mcStart || s.orbitalPreparation) ? '.MP2-MC\n' : sr ? '.MP2SRDFT\n' : '.MP2\n';
  if (sr) dal += `.SRFUN\n${SR_FUNCTIONALS[s.srFunctional]}\n`;
  if (s.method === 'CCSD') dal += '.CC\n';
  if (mr) {
    dal += s.method === 'CI' ? '.CI\n' : sr ? '.MCSRDFT\n' : '.MCSCF\n';
    dal += `*CONFIGURATION INPUT\n.SYMMETRY\n1\n.SPIN MUL\n${s.multiplicity}\n.INACTIVE\n${s.inactive}\n.ELECTRONS\n${s.activeElectrons}\n.CAS SPACE\n${s.activeOrbitals}\n`;
    const { roots, weights } = rootsAndWeights(s);
    if (s.method === 'CI') dal += `*CI INPUT\n.CIROOTS\n${Math.max(...roots)}\n`;
    else
      dal +=
        '*OPTIMIZATION\n' +
        (s.stateAverage
          ? `.MCAVER\n${roots.length}\n${roots.join(' ')}\n${weights.map((w) => w.toPrecision(14)).join(' ')}\n`
          : `.STATE\n${roots[0]}\n`);
    if (usePrepared) {
      dal += '*ORBITAL INPUT\n.MOSTART\n FORM18\n';
      if(s.activeIndices.length) {
        const permutation = orbitalPermutation(s, prepared.orbitalCount);
        dal += `.REORDER\n${permutation.length}\n${permutation.map((old, i) => `${i + 1} ${old}`).join(' ')}\n`;
      }
    }
  }
  if (s.method === 'DFT' && s.dispersion !== 'none')
    dal += '*DFT INPUT\n' + (s.dispersion === 'd3' ? '.DFTD3\n' : '.DFD3BJ\n');
  if (s.multiplicity > 1 && !mr) dal += '*SCF INPUT\n';
  if (s.multiplicity > 1 && !mr)
    dal += `.DOUBLY OCCUPIED\n${(check.electrons - s.multiplicity + 1) / 2}\n.SINGLY OCCUPIED\n${s.multiplicity - 1}\n`;
  if (s.method === 'CCSD')
    dal += `*CC INPUT\n.CCSD\n.FREEZE\n${s.frozenCore} 0\n`;
  if (['MP2','MP2srDFT'].includes(s.method) && s.frozenCore) dal += `*MP2 INPUT\n.MP2 FROZEN\n${s.frozenCore}\n`;
  if (['HF','MP2','HFsrDFT','MP2srDFT'].includes(s.method)) dal += '*ORBITAL INPUT\n.PUNCHOUTPUTORBITALS\n';
  if (['frequencies','optimizeFrequencies'].includes(s.task)) dal += '**PROPERTIES\n.VIBANA\n';
  if (s.task === 'polarizability' && s.method !== 'CCSD')
    dal += '**RESPONSE\n' + (s.method === 'SOPPA' ? '.SOPPA\n' : '') + '*LINEAR\n.DIPLEN\n';
  if (['excitations', 'excitedOptimize'].includes(s.task) && s.method !== 'CCSD')
    dal += `**RESPONSE\n${s.method === 'HF' ? '.CIS\n' : s.method === 'DFT' ? '.TDA\n' : s.method === 'SOPPA' ? '.SOPPA\n' : ''}*LINEAR\n.SINGLE RESIDUE\n.DIPLEN\n.ROOTS\n${s.excitedStates}\n`;
  dal += s.method === 'CCSD' ? ccResponseInput(s) : propertyInput(s.task, s);
  const numerical =
    s.task === 'excitedOptimize' ||
    (s.task === 'optimize' && s.method === 'DFT' && s.multiplicity > 1);
  if (numerical) dal += '**NMDDRV\n.DORDR\n1 0\n.DISPLACEMENT\n0.001\n';
  return {
    atomOrder: [...new Set(mol.atoms.map((a) => a.symbol))].flatMap((symbol) =>
      mol.atoms.filter((a) => a.symbol === symbol).map((a) => a.id),
    ),
    extraFiles:
      s.task === 'excitedOptimize'
        ? { 'BROWSER.ES': `${s.targetState}\n`, 'BROWSER.GEOCONV': '1\n' }
        : numerical
          ? {
              'BROWSER.NUMGRAD': '1\n',
              ...(s.environment === 'water' ? { 'BROWSER.GEOCONV': '1\n' } : {}),
            }
          : s.environment === 'water' && s.task === 'optimize'
            ? { 'BROWSER.GEOCONV': '1\n' }
            : {},
    dal:
      dal +
      '**END OF DALTON INPUT\n' +
      (usePrepared ? prepared.orbitals + '\n' : ''),
    mol: toDaltonMolecule(mol, s),
  };
}

// Input edits intentionally do not synchronize the controls. Infer only the
// supported result metadata from the immutable input used for this run.
export function settingsFromInput(dal, mol) {
  const has=keyword=>new RegExp('^\\s*\\.'+keyword+'(?:\\s|$)','im').test(dal);
  const method=has('MCSRDFT')?'CASsrDFT':has('MP2SRDFT')?'MP2srDFT':has('HFSRDFT')?(has('MP2-MC')?'MP2srDFT':'HFsrDFT'):has('CI')?'CI':has('MCSCF')?'CASSCF':has('CCSD')?'CCSD':has('SOPPA')?'SOPPA':has('DFT')?'DFT':has('MP2')||has('MP2-MC')?'MP2':has('HF')?'HF':undefined;
  let task=Object.entries(PROPERTY_TASKS).find(([,p])=>p.keyword&&has(p.keyword.slice(1)))?.[0];
  if(method==='CCSD')task=/^\s*\*CCTPA/im.test(dal)?'twoPhoton':/^\s*\*CCCR/im.test(dal)?'secondHyperpolarizability':/^\s*\*CCQR/im.test(dal)?'hyperpolarizability':/^\s*\*CCLR\s*$/im.test(dal)?'polarizability':/^\s*\*CCEXCI/im.test(dal)?'excitations':has('QUADRU')?'quadrupole':has('DIPMOM')?'dipoleMoment':task;
  task ??= has('TWO-PHOTON')?'twoPhoton':/^\s*\*CUBIC/im.test(dal)?'secondHyperpolarizability':/^\s*\*QUADRATIC/im.test(dal)?'hyperpolarizability':has('VIBANA')?'frequencies':has('OPTIMIZE')||has('WALK')?'optimize':has('SINGLE RESIDUE')?'excitations':has('RUN RESPONSE')?'polarizability':'energy';
  if(has('OPTIMIZE')&&has('VIBANA'))task='optimizeFrequencies';
  const count=keyword=>{const m=dal.match(new RegExp('^\\s*\\.'+keyword+'[^\\n]*\\n\\s*([0-9 ]+)','im'));return m?m[1].trim().split(/\s+/).map(Number).reduce((a,b)=>a+b,0):undefined;};
  return {mode:'expert',method,task,basis:/^BASIS\s*\n([^\n]+)/i.exec(mol)?.[1].trim(),
    functional:/^\s*\.DFT\s*\n\s*([^\n]+)/im.exec(dal)?.[1].trim(),
    ...(has('MP2-MC') ? {orbitalGuess:'MP2-MC'} : {}),
    mu: dal.match(/^\s*\.ERF\s*\n\s*([\d.eEdD+-]+)/im) ? Number(dal.match(/^\s*\.ERF\s*\n\s*([\d.eEdD+-]+)/im)[1].replace(/[dD]/,'e')) : undefined,
    srFunctional: Object.entries(SR_FUNCTIONALS).find(([,name])=>new RegExp('^\\s*'+name+'\\s*$','im').test(dal))?.[0],
    inactive:count('INACTIVE'),activeOrbitals:count('CAS SPACE'),excitedStates:count(method==='CCSD'?'NCCEXCI':'ROOTS')};
}
