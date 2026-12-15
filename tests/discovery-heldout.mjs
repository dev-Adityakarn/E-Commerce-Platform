// Separate synthetic evaluation set. Keep misses visible; do not tune on this set.
import {discover} from "../lib/discovery.mjs";
import {pool,requireDemo} from "../lib/db.mjs";
requireDemo();
const cases={
 "tara-flask":["steel bottle","cold drinks","Tara bottle","insulated steel","drinkware","water flask","insulated flask","bottel","paani bottle","पानी बोतल","thermos bottle","bottle Tara","cold bottle"],
 "aangan-light":["desk lamp","reading lamp","adjustable lamp","Aangan reading","table lighting","task light","study lamp","desk lighting","padhaai lamp","टेबल लैंप","lamp adjustable","reading Aangan","reading table light"],
 "safar-pack":["day trips","lightweight backpack","Safar backpack","travel bags","backpack Safar","day trip bag","travel backpack","safar ka bag","यात्रा बैग","back pack","small daypack","lightweight daypack","trips daypack"],
 "field-notes":["clothbound cover","ivory dot-grid","192 pages","A5 notebook","lay-flat binding","warm ivory","fieldwork A5","dot-grid notebook","fieldwork paper","likhne ki copy","कपड़े की कॉपी","paper notebook","A5 clothbound"]
};
const failures=[];
let total=0;
try {
  for(const [expected,queries] of Object.entries(cases)) for(const q of queries) {
    total++;
    const r=await discover(q,"","");
    if(r.products[0]?.id!==expected) failures.push({q,expected,actual:r.products[0]?.id??r.state});
  }
  console.log(JSON.stringify({total,topOneCorrect:total-failures.length,failures},null,2));
} finally {await pool.end();}
