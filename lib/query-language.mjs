// English expansions are curated. Hindi and Romanized forms are demo entries
// awaiting independent language review. Preserve the original query for rank.
const vocabulary = [
  {term:"bottle", synonyms:["flask","water bottle"], hindi:["बोतल","पानी की बोतल"], roman:["botal","paani ki botal","pani ki botal"]},
  {term:"lamp", synonyms:["desk light","reading light"], hindi:["लैंप","पढ़ने की बत्ती"], roman:["laimp","padhne ki batti"]},
  {term:"backpack", synonyms:["rucksack","daypack"], hindi:["बैग","पिट्ठू बैग"], roman:["baig","pitthu bag"]},
  {term:"notebook", synonyms:["notepad","writing book"], hindi:["कॉपी","नोटबुक"], roman:["kaapi","notbuk"]},
  {term:"headphones", synonyms:["headset"], hindi:["हेडफोन"], roman:["hedfon"]},
];
function oneEdit(a,b) {
  if (Math.abs(a.length-b.length)>1) return false;
  if (a.length>b.length) return oneEdit(b,a);
  let i=0,j=0,edits=0;
  while(i<a.length && j<b.length) {
    if(a[i]===b[j]) { i++; j++; continue; }
    if(++edits>1) return false;
    if(a.length===b.length) i++;
    j++;
  }
  return edits + (b.length-j) <= 1;
}
export function expandQuery(input) {
  const key=input.normalize("NFC").trim().replace(/\s+/gu," ").toLowerCase();
  for(const entry of vocabulary) {
    if(entry.hindi.includes(key)||entry.roman.includes(key))
      return {term:entry.term, note:"Demo Hindi/Hinglish mapping · language review pending"};
    if(entry.synonyms.includes(key)) return {term:entry.term,note:"Related catalog term"};
  }
  // Compose only recognized aliases. Keep every other token as a constraint,
  // including accessory terms. Exclude identifiers from this path.
  const words=key.split(" ");
  if(words.length>=2 && words.length<=7 && /^[\p{L}\p{M} ]+$/u.test(key)) {
    const normalized=[];
    let changed=false, language=false;
    for(let i=0;i<words.length;) {
      let match=null;
      for(const entry of vocabulary) {
        for(const alias of [...entry.synonyms,...entry.hindi,...entry.roman]) {
          const size=alias.split(" ").length;
          if((!match || size>match.size) && words.slice(i,i+size).join(" ")===alias)
            match={size,term:entry.term,language:!entry.synonyms.includes(alias)};
        }
      }
      if(match) {
        normalized.push(match.term);
        language ||= match.language;
        changed=true;
        i+=match.size;
      } else normalized.push(words[i++]);
    }
    if(changed) return {term:normalized.join(" "),note:language?"Demo Hindi/Hinglish mapping · language review pending":"Related catalog term"};
  }
  if(!/^[a-z]{5,16}$/.test(key)) return null;
  const near=vocabulary.filter(e=>e.term!==key && oneEdit(e.term,key));
  return near.length===1 ? {term:near[0].term,note:"Possible spelling match"} : null;
}
