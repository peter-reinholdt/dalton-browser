// Guided references use C1 symmetry. PUNMO writes one NBAS-column matrix,
// including zero columns for deleted orbitals, as four 18-character fields per
// record. Move whole MO columns without reserializing their coefficients.
function records(lines) {
  const result = lines.slice();
  while (result.length && !result.at(-1).trim()) result.pop();
  const fields = [];
  for (const line of result) {
    if (!line.trim() || line.slice(72).trim()) throw Error('Invalid FORM18 orbital record. Prepare reference orbitals again.');
    const row = [];
    for (let offset = 0; offset < Math.min(line.length, 72); offset += 18) {
      const field = line.slice(offset, offset + 18).padEnd(18);
      if (!field.trim()) continue;
      // G18 output can omit E before a three-digit exponent. Validation never
      // changes the original field, including its precision or exponent form.
      const value = field.trim().replace(/[dD]/, 'e').replace(/([\d.])([+-]\d{2,3})$/, '$1e$2');
      if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(value) || !Number.isFinite(Number(value)))
        throw Error('Invalid orbital coefficient. Prepare reference orbitals again.');
      row.push(field);
    }
    if (!row.length) throw Error('Empty FORM18 orbital record.');
    fields.push(row);
  }
  return { lines: result, fields };
}

export function permuteStartingOrbitals(text, permutation) {
  if (!Array.isArray(permutation) || !permutation.length ||
      new Set(permutation).size !== permutation.length ||
      permutation.some(i => !Number.isInteger(i) || i < 1 || i > permutation.length))
    throw Error('Starting orbitals require a complete, unique permutation.');
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  if (!/^\*\*(?:MOLORB|NATORB)\b/.test(lines[0]))
    throw Error('Missing formatted starting orbitals. Prepare reference orbitals again.');
  const occupationHeader = lines.findIndex((line, i) => i > 0 && /^\*\*/.test(line));
  const end = occupationHeader < 0 ? lines.length : occupationHeader;
  const coefficients = records(lines.slice(1, end));
  const fieldCount = coefficients.fields.reduce((sum, row) => sum + row.length, 0);
  const basisCount = Math.sqrt(fieldCount);
  const perOrbital = Math.ceil(basisCount / 4);
  if (!Number.isInteger(basisCount) || basisCount < permutation.length ||
      coefficients.lines.length !== basisCount * perOrbital ||
      coefficients.fields.some((row, i) => row.length !== Math.min(4, basisCount - 4 * (i % perOrbital))))
    throw Error('Starting-orbital dimensions do not match the reference. Prepare reference orbitals again.');

  let occupations;
  if (occupationHeader >= 0) {
    if (!/^\*\*NATOCC\b/.test(lines[occupationHeader])) throw Error('Unexpected section in starting-orbital data.');
    occupations = records(lines.slice(occupationHeader + 1)).fields.flat();
    if (occupations.length !== permutation.length ||
        occupations.length > basisCount) throw Error('Natural occupations do not match the reference orbitals.');
  }
  // Preserve unchanged references byte for byte, including their line endings.
  if (permutation.every((old, i) => old === i + 1)) return text;
  const order = [...permutation, ...Array.from({length:basisCount-permutation.length}, (_, i) => permutation.length+i+1)];
  const output = [lines[0]];
  for (const old of order)
    output.push(...coefficients.lines.slice((old - 1) * perOrbital, old * perOrbital));
  if (occupations) {
    output.push(lines[occupationHeader]);
    const reordered = permutation.map(old => occupations[old - 1]);
    for (let i = 0; i < reordered.length; i += 4) output.push(reordered.slice(i, i + 4).join(''));
  }
  return output.join(eol) + eol;
}
