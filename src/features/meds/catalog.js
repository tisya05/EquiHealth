// Name suggestions while typing a medicine (spelling help only: the person
// still enters exactly what is on their prescription). Common medicines for
// blood pressure, diabetes and cholesterol.
const COMMON = [
  'Amlodipine', 'Atenolol', 'Atorvastatin', 'Chlorthalidone', 'Dapagliflozin', 'Empagliflozin',
  'Enalapril', 'Glimepiride', 'Gliclazide', 'Hydrochlorothiazide', 'Insulin glargine',
  'Insulin (rapid-acting)', 'Lisinopril', 'Losartan', 'Metformin', 'Metformin XR (extended release)',
  'Metoprolol', 'Olmesartan', 'Pioglitazone', 'Ramipril', 'Rosuvastatin', 'Simvastatin',
  'Sitagliptin', 'Telmisartan', 'Valsartan', 'Vildagliptin', 'Aspirin (low dose)'
];

export function suggestMedicineNames(query, limit = 4) {
  const q = (query || '').trim().toLowerCase();
  if (q.length < 2) return [];
  const starts = COMMON.filter((n) => n.toLowerCase().startsWith(q));
  const contains = COMMON.filter((n) => !n.toLowerCase().startsWith(q) && n.toLowerCase().includes(q));
  return [...starts, ...contains].slice(0, limit);
}
