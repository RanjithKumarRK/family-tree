import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { toTamil } from '../lib/tamil';

const UI: Record<string, string> = Object.fromEntries(`Tree=குடும்ப மரம்|Family Tree=குடும்ப மரம்|Home=முகப்பு|Add me=என்னைச் சேர்|My profile=என் விவரம்|Approvals=ஒப்புதல்கள்|Reports=அறிக்கைகள்|Settings=அமைப்புகள்|Import=இறக்குமதி|Login=உள்நுழை|Sign in=உள்நுழை|Sign out=வெளியேறு|Continue with Google=Google மூலம் தொடர்க|Email=மின்னஞ்சல்|Password=கடவுச்சொல்|People=நபர்கள்|Families=குடும்பங்கள்|Name=பெயர்|Gender=பாலினம்|Male=ஆண்|Female=பெண்|Unknown=தெரியாது|Husband=கணவர்|Wife=மனைவி|Father=தந்தை|Mother=தாய்|Parents=பெற்றோர்|Spouse=துணைவர்|Spouses=துணைவர்கள்|Siblings=உடன்பிறந்தோர்|Children=பிள்ளைகள்|Grandchildren=பேரப்பிள்ளைகள்|Son=மகன்|Daughter=மகள்|Born=பிறப்பு|Died=இறப்பு|Age=வயது|Birth date=பிறந்த தேதி|Birth place=பிறந்த இடம்|Death date=இறந்த தேதி|Notes=குறிப்புகள்|Edit=திருத்து|Delete=நீக்கு|Save=சேமி|Cancel=ரத்து|View=பார்|Search=தேடு|Add person=நபரைச் சேர்|My family=என் குடும்பம்|Add another child=மேலும் ஒரு பிள்ளை|Save family=குடும்பத்தைச் சேமி|View as tree root=இவரிலிருந்து மரம்|Generation=தலைமுறை|Gen=தலைமுறை|Full tree=முழு மரம்|This person is living=இவர் உயிருடன் உள்ளார்|Yes, this is me=ஆம், இது நான்தான்|Export=ஏற்றுமதி|Make admin=நிர்வாகியாக்கு|Remove admin=நிர்வாகி நீக்கு|Name theriyala=பெயர் தெரியவில்லை`.split('|').map(x => x.split('=')));
const isTamil = () => { try { return localStorage.getItem('lang') === 'ta'; } catch { return false; } };

// translates the text already on screen, so every page is covered
export default function Language() {
  const tamil = isTamil();
  useEffect(() => {
    if (!tamil) return;
    let observer: MutationObserver | undefined;
    let stopped = false;
    (async () => {
      let res: any = await supabase.from('persons').select('given_name,surname,given_name_ta,surname_ta');
      if (res.error) res = await supabase.from('persons').select('given_name,surname');
      if (stopped) return;
      const names = new Set<string>();
      const saved: [string, string][] = [];
      for (const p of res.data ?? []) {
        for (const key of ['given_name', 'surname']) {
          const en: string = p[key] ?? '', ta: string = p[`${key}_ta`] ?? '';
          if (ta && en) saved.push([en, ta]);
          (en.match(/[A-Za-z]+/g) ?? []).forEach(w => names.add(w));
        }
      }
      saved.sort((a, b) => b[0].length - a[0].length);
      const convert = (node: Node) => {
        const text = node.nodeValue ?? '';
        const parent = node.parentElement;
        if (!/[A-Za-z]/.test(text) || text.includes('@') || !parent || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(parent.tagName)) return;
        const m = text.match(/^([^A-Za-z]*)(.*?)([\s:*]*(?:\([^)]*\))?[\s:]*)$/s);
        let next = m && UI[m[2]] ? m[1] + UI[m[2]] + m[3] : text;
        if (next === text) {
          saved.forEach(([en, ta]) => { next = next.split(en).join(ta); });
          next = next.replace(/[A-Za-z]+/g, w => names.has(w) ? toTamil(w) : UI[w] ?? w);
        }
        if (next !== text) node.nodeValue = next;
      };
      const walk = (root: Node) => {
        if (root.nodeType === Node.TEXT_NODE) return convert(root);
        root.childNodes.forEach(walk);
      };
      walk(document.body);
      observer = new MutationObserver(list => list.forEach(r => r.type === 'characterData' ? convert(r.target) : r.addedNodes.forEach(walk)));
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    })();
    return () => { stopped = true; observer?.disconnect(); };
  }, [tamil]);

  return (
    <button type="button" className="lang-button" onClick={() => {
      try { localStorage.setItem('lang', tamil ? 'en' : 'ta'); } catch { return; }
      window.location.reload();
    }}>{tamil ? 'English' : 'தமிழ்'}</button>
  );
}
