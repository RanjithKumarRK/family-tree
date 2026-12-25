// approximate Tamil spelling of a romanised Tamil name; admins can override it
const WORDS: Record<string, string> = { kali: 'காளி', kaliammal: 'காளியம்மாள்', nadar: 'நாடார்', arun: 'அருண்', bala: 'பாலா', ganesh: 'கணேஷ்', ganesan: 'கணேசன்', karthik: 'கார்த்திக்', karthick: 'கார்த்திக்', mani: 'மணி', moorthy: 'மூர்த்தி', murthy: 'மூர்த்தி',
  natarajan: 'நடராஜன்', perumal: 'பெருமாள்', pandian: 'பாண்டியன்', raja: 'ராஜா', rajan: 'ராஜன்', ramesh: 'ரமேஷ்', suresh: 'சுரேஷ்', senthil: 'செந்தில்', siva: 'சிவா',
  subramani: 'சுப்பிரமணி', subramanian: 'சுப்பிரமணியன்', sundaram: 'சுந்தரம்', velu: 'வேலு', vel: 'வேல்', vijay: 'விஜய்', meena: 'மீனா', meenakshi: 'மீனாட்சி',
  kavitha: 'கவிதா', latha: 'லதா', mala: 'மாலா', valli: 'வள்ளி', ponnu: 'பொன்னு', pandiammal: 'பாண்டியம்மாள்', muthu: 'முத்து', karuppan: 'கருப்பன்',
  karuppaiah: 'கருப்பையா', ayyanar: 'அய்யனார்', palani: 'பழனி', velammal: 'வேலம்மாள்', seetha: 'சீதா', geetha: 'கீதா', sasikala: 'சசிகலா', kumar: 'குமார்', raj: 'ராஜ்', devi: 'தேவி', lakshmi: 'லட்சுமி', rani: 'ராணி',
  selvi: 'செல்வி', priya: 'பிரியா', ram: 'ராம்', krishnan: 'கிருஷ்ணன்', murugan: 'முருகன்', ammal: 'அம்மாள்', samy: 'சாமி', swamy: 'சாமி', chandrakala: 'சந்திரகலா', chandra: 'சந்திரா', kala: 'கலா', pandi: 'பாண்டி', saravanan: 'சரவணன்', kannan: 'கண்ணன்' };
const LETTERS: Record<string, string> = { F: 'எஃப்', O: 'ஓ', Q: 'க்யூ', W: 'டபிள்யூ', X: 'எக்ஸ்', Z: 'இசட்', A: 'ஏ', B: 'பி', C: 'சி', D: 'டி', E: 'இ', G: 'ஜி', H: 'எச்', I: 'ஐ', J: 'ஜே', K: 'கே',
  L: 'எல்', M: 'எம்', N: 'என்', P: 'பி', R: 'ஆர்', S: 'எஸ்', T: 'டி', U: 'யு', V: 'வி', Y: 'ஒய்' };
const VOWELS: [string, string, string][] = [['aa', 'ஆ', 'ா'], ['ai', 'ஐ', 'ை'], ['au', 'ஔ', 'ௌ'], ['ee', 'ஈ', 'ீ'], ['ii', 'ஈ', 'ீ'],
  ['oo', 'ஊ', 'ூ'], ['uu', 'ஊ', 'ூ'], ['a', 'அ', ''], ['i', 'இ', 'ி'], ['u', 'உ', 'ு'], ['e', 'எ', 'ெ'], ['o', 'ஒ', 'ொ']];
const CONS: [string, string][] = [['ksh', 'க்ஷ'], ['ndr', 'ந்திர'], ['nth', 'ந்த'], ['ndh', 'ந்த'], ['nn', 'ன்ன'], ['tt', 'ட்ட'], ['pp', 'ப்ப'], ['kk', 'க்க'], ['nd', 'ண்ட'], ['ng', 'ங்க'], ['nk', 'ங்க'], ['nj', 'ஞ்ச'],
  ['zh', 'ழ'], ['th', 'த'], ['dh', 'த'], ['sh', 'ஷ'], ['ch', 'ச'], ['ph', 'ப'], ['bh', 'ப'], ['kh', 'க'], ['gh', 'க'],
  ['k', 'க'], ['g', 'க'], ['c', 'க'], ['q', 'க'], ['j', 'ஜ'], ['t', 'ட'], ['d', 'ட'], ['n', 'ன'], ['p', 'ப'], ['b', 'ப'], ['m', 'ம'],
  ['y', 'ய'], ['r', 'ர'], ['l', 'ல'], ['v', 'வ'], ['w', 'வ'], ['s', 'ச'], ['h', 'ஹ'], ['f', 'ஃப'], ['z', 'ஸ'], ['x', 'க்ஸ']];

function spell(word: string): string {
  let out = '', i = 0, open = false; // open: last consonant still needs a vowel
  while (i < word.length) {
    const rest = word.slice(i);
    const v = VOWELS.find(x => rest.startsWith(x[0]));
    if (v) {
      const finalA = v[0] === 'a' && open && i === word.length - 1;
      out += open ? (finalA ? 'ா' : v[2]) : v[1];
      open = false; i += v[0].length; continue;
    }
    const c = CONS.find(x => rest.startsWith(x[0]));
    if (!c) { out += word[i++]; continue; }
    if (open) out += '்';
    if (!(c[0].length === 1 && c[0] === word[i + 1])) out += i === 0 && c[0] === 'n' ? 'ந' : c[1];
    else out += c[1];
    open = true; i += c[0].length;
  }
  return open ? out + '்' : out;
}

// spellings confirmed by an admin, and suggestions from Google (remembered on this device)
const saved: Record<string, string> = {};
let google: Record<string, string[]> = {};
try { google = JSON.parse(localStorage.getItem('ta-google') ?? '{}'); } catch { /* start empty */ }

export const remember = (rows: { en: string; ta: string }[]) => rows.forEach(r => { saved[r.en.toLowerCase()] = r.ta; });
export const choicesFor = (word: string) => google[word.toLowerCase()] ?? [];

export async function askGoogle(words: string[]) {
  const todo = [...new Set(words.map(w => w.toLowerCase()))].filter(w => w.length > 1 && !saved[w] && !google[w]);
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async w => {
      try {
        const res = await fetch(`https://inputtools.google.com/request?text=${encodeURIComponent(w)}&itc=ta-t-i0-und&num=6&ie=utf-8&oe=utf-8`,
          { signal: AbortSignal.timeout(6000) });
        const json = await res.json();
        if (json[0] === 'SUCCESS' && json[1][0][1].length) google[w] = json[1][0][1];
      } catch { /* the built-in spelling is used instead */ }
    }));
  }
  try { localStorage.setItem('ta-google', JSON.stringify(google)); } catch { /* not remembered */ }
}

export function toTamil(name: string): string {
  if (name.length === 1) return LETTERS[name.toUpperCase()] ?? name;
  const w = name.toLowerCase();
  if (saved[w]) return saved[w];
  if (WORDS[w]) return WORDS[w];
  if (google[w]) return google[w][0];
  const end = Object.keys(WORDS).find(k => w.endsWith(k) && w.length > k.length + 1);
  return end ? spell(w.slice(0, -end.length)) + WORDS[end] : spell(w);
}
