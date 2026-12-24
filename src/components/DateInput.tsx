const M = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// shows a calendar, stores the GEDCOM form "12 MAR 1950"
export default function DateInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const m = value.match(/^(\d{1,2}) ([A-Za-z]{3}) (\d{4})$/);
  const iso = m ? `${m[3]}-${String(M.indexOf(m[2].toUpperCase()) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
  return (
    <div>
      <input type="date" value={iso} onChange={e => {
        const [y, mo, d] = e.target.value.split('-');
        onChange(e.target.value ? `${+d} ${M[+mo - 1]} ${y}` : '');
      }} />
      {value && !iso && <small>Saved value: {value} (pick a date to replace it)</small>}
    </div>
  );
}
