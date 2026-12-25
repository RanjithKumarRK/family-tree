import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { toTamil, remember, askGoogle } from '../lib/tamil';

const UI: Record<string, string> = Object.fromEntries(`Tree=குடும்ப மரம்|Family Tree=குடும்ப மரம்|Home=முகப்பு|Add me=என்னைச் சேர்|My profile=என் விவரம்|Approvals=ஒப்புதல்கள்|Reports=அறிக்கைகள்|Settings=அமைப்புகள்|Import=இறக்குமதி|Login=உள்நுழை|Sign in=உள்நுழை|Sign out=வெளியேறு|Continue with Google=Google மூலம் தொடர்க|Email=மின்னஞ்சல்|Password=கடவுச்சொல்|People=நபர்கள்|Families=குடும்பங்கள்|Name=பெயர்|Gender=பாலினம்|Male=ஆண்|Female=பெண்|Unknown=தெரியாது|Husband=கணவர்|Wife=மனைவி|Father=தந்தை|Mother=தாய்|Parents=பெற்றோர்|Spouse=துணைவர்|Spouses=துணைவர்கள்|Siblings=உடன்பிறந்தோர்|Children=பிள்ளைகள்|Grandchildren=பேரப்பிள்ளைகள்|Son=மகன்|Daughter=மகள்|Born=பிறப்பு|Died=இறப்பு|Age=வயது|Birth date=பிறந்த தேதி|Birth place=பிறந்த இடம்|Death date=இறந்த தேதி|Notes=குறிப்புகள்|Edit=திருத்து|Delete=நீக்கு|Save=சேமி|Cancel=ரத்து|View=பார்|Search=தேடு|Add person=நபரைச் சேர்|My family=என் குடும்பம்|Add another child=மேலும் ஒரு பிள்ளை|Save family=குடும்பத்தைச் சேமி|View as tree root=இவரிலிருந்து மரம்|Generation=தலைமுறை|Gen=தலைமுறை|Full tree=முழு மரம்|This person is living=இவர் உயிருடன் உள்ளார்|Yes, this is me=ஆம், இது நான்தான்|Export=ஏற்றுமதி|Make admin=நிர்வாகியாக்கு|Remove admin=நிர்வாகி நீக்கு|Name theriyala=பெயர் தெரியவில்லை|Add another wife=மேலும் ஒரு மனைவி|Add another husband=மேலும் ஒரு கணவர்|Add parents / spouse / children=பெற்றோர் / துணைவர் / பிள்ளைகளைச் சேர்|Sons and daughters=மகன்கள் மற்றும் மகள்கள்|Great-grandchildren=கொள்ளுப் பேரப்பிள்ளைகள்|S.No=வ.எண்|Family tree=குடும்ப மரம்|Clear=அழி|Zoom=பெரிதாக்கு|Photo=புகைப்படம்|Sex=பாலினம்|Surname=குடும்பப் பெயர்|Given name=பெயர்|Delete wife=மனைவியை நீக்கு|Delete husband=கணவரை நீக்கு|Delete son=மகனை நீக்கு|Delete daughter=மகளை நீக்கு|Delete child=பிள்ளையை நீக்கு|Add father=தந்தையைச் சேர்|Add mother=தாயைச் சேர்|Add father / mother=தந்தை / தாயைச் சேர்|Not selected=தேர்வு செய்யவில்லை|Change=மாற்று|Father (optional)=தந்தை|Registered users=பதிவு செய்த பயனர்கள்|Admins=நிர்வாகிகள்|Admin=நிர்வாகி|Super admin=தலைமை நிர்வாகி|User=பயனர்|Families: all=குடும்பங்கள்: அனைத்தும்|Loading...=ஏற்றப்படுகிறது...|Loading tree...=மரம் ஏற்றப்படுகிறது...|Pinch / scroll to zoom · Drag to pan · Tap a person for options or details · + / − opens or closes a branch=பெரிதாக்க விரல்களால் விரிக்கவும் · நகர்த்த இழுக்கவும் · விவரத்திற்கு நபரைத் தொடவும் · + / − கிளையைத் திறக்கும் / மூடும்|Back=பின் செல்|Generation view=தலைமுறைப் பார்வை|Add person=நபரைச் சேர்`.split('|').map(x => x.split('=')));
const isTamil = () => { try { return localStorage.getItem('lang') === 'ta'; } catch { return false; } };

// translates the text already on screen, so every page is covered
export default function Language() {
  const [tamil, setTamil] = useState(isTamil);
  const [version, setVersion] = useState(0); // bumps when a Tamil name is saved
  useEffect(() => {
    const refresh = () => setVersion(v => v + 1);
    window.addEventListener('tamil-names', refresh);
    return () => window.removeEventListener('tamil-names', refresh);
  }, []);
  useEffect(() => {
    if (!tamil) return;
    let observer: MutationObserver | undefined;
    let stopped = false;
    const changed = new Map<Node, { en: string; ta: string }>(); // to switch back without reloading
    (async () => {
      let res: any = await supabase.from('persons').select('given_name,surname,given_name_ta,surname_ta');
      if (res.error) res = await supabase.from('persons').select('given_name,surname');
      if (stopped) return;
      const names = new Set<string>();
      const saved: [string, string][] = [];
      for (const p of res.data ?? []) {
        for (const key of ['given_name', 'surname']) {
          const en: string = p[key] ?? '', ta: string = p[`${key}_ta`] ?? '';
          if (ta && en && !/[A-Za-z]/.test(ta)) saved.push([en, ta]);
          (en.match(/[A-Za-z]+/g) ?? []).forEach(w => names.add(w));
        }
      }
      const words = await supabase.from('name_words').select('en,ta');
      remember(words.data ?? []);
      await askGoogle([...names]);
      if (stopped) return;
      for (const p of res.data ?? []) {
        if (p.given_name && p.surname && p.given_name_ta)
          saved.push([`${p.given_name} ${p.surname}`, `${p.given_name_ta} ${p.surname_ta ?? ''}`.trim()]);
      }
      saved.sort((a, b) => b[0].length - a[0].length);
      const translate = (node: Node) => {
        const text = node.nodeValue ?? '';
        const parent = node.parentElement;
        if (!/[A-Za-z]/.test(text) || text.includes('@') || !parent || parent.closest('[data-no-translate]') || ['SCRIPT', 'STYLE', 'TEXTAREA'].includes(parent.tagName)) return;
        const label = text.trim().match(/^(\d+)(?:st|nd|rd|th) (wife|husband|spouse|child name|child)$/i);
        const child = text.trim().match(/^(Son|Daughter|Child|wife|husband) of (.+)$/);
        const word: Record<string, string> = { wife: 'மனைவி', husband: 'கணவர்', spouse: 'துணைவர்', child: 'பிள்ளை', 'child name': 'பிள்ளையின் பெயர்', Son: 'மகன்', Daughter: 'மகள்', Child: 'பிள்ளை' };
        if (label) { node.nodeValue = `${label[1]}-வது ${word[label[2].toLowerCase()]}`; return; }
        if (child) {
          const who = child[2].replace(/[A-Za-z]+/g, w => names.has(w) ? toTamil(w) : w);
          node.nodeValue = `${who} அவர்களின் ${word[child[1]]}`; return;
        }
        const m = text.match(/^([^A-Za-z]*)(.*?)([\s:*]*(?:\([^)]*\))?[\s:]*)$/s);
        let next = m && UI[m[2]] ? m[1] + UI[m[2]] + m[3] : text;
        if (next === text) {
          saved.forEach(([en, ta]) => {
            const safe = en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            next = next.replace(new RegExp(`(?<![A-Za-z])${safe}(?![A-Za-z])`, 'g'), ta);
          });
          next = next.replace(/[A-Za-z]+/g, w => names.has(w) ? toTamil(w) : UI[w] ?? w);
        }
        if (next !== text) node.nodeValue = next;
      };
      const convert = (node: Node) => {
        const en = node.nodeValue ?? '';
        if (changed.get(node)?.ta === en) return; // our own change
        translate(node);
        if (node.nodeValue !== en) changed.set(node, { en, ta: node.nodeValue ?? '' });
      };
      function placeholders() {
        const map: Record<string, string> = { 'Search by name…': 'பெயர் மூலம் தேடு…', 'Search': 'தேடு', 'Search family': 'குடும்பத்தைத் தேடு',
          'Type a name to search': 'பெயரைத் தட்டச்சு செய்து தேடு', 'Search name or e-mail': 'பெயர் அல்லது மின்னஞ்சல்', 'Search English name': 'ஆங்கிலப் பெயர்' };
        document.querySelectorAll<HTMLInputElement>('input[placeholder]').forEach(i => {
          if (map[i.placeholder]) { i.dataset.en = i.placeholder; i.placeholder = map[i.placeholder]; }
        });
      }
      const walk = (root: Node) => {
        if (root.nodeType === Node.TEXT_NODE) return convert(root);
        root.childNodes.forEach(walk);
      };
      walk(document.body);
      placeholders();
      observer = new MutationObserver(list => (placeholders(), list.forEach(r => r.type === 'characterData' ? convert(r.target) : r.addedNodes.forEach(walk))));
      observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    })();
    return () => {
      stopped = true;
      observer?.disconnect();
      document.querySelectorAll<HTMLInputElement>('input[data-en]').forEach(i => { i.placeholder = i.dataset.en!; delete i.dataset.en; });
      changed.forEach(({ en, ta }, node) => { if (node.nodeValue === ta) node.nodeValue = en; });
    };
  }, [tamil, version]);

  return (
    <button type="button" className="lang-button" onClick={() => {
      try { localStorage.setItem('lang', tamil ? 'en' : 'ta'); } catch { /* choice is just not remembered */ }
      setTamil(!tamil);
    }}>{tamil ? 'English' : 'தமிழ்'}</button>
  );
}
