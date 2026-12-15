// Frozen judgments; IDs inside each array are equally acceptable. Scores for
// expected-empty and ineligible states are reported separately from ranked hits.
import {discover} from "../lib/discovery.mjs";
import {pool,requireDemo} from "../lib/db.mjs";
import assert from "node:assert/strict";
requireDemo();
const bottle="tara-flask", lamp="aangan-light", pack="safar-pack", book="field-notes";
const cases=[
 ["identity","tf-50",[bottle]],["identity","al-40",[lamp]],["identity","sp-20",[pack]],
 ["composition","steel flask",[bottle]],["composition","adjustable reading light",[lamp]],
 ["composition","travel rucksack",[pack]],["composition","ivory notepad",[book]],
 ["composition","adjustable desk lighting",[lamp]],["composition","insulated botal",[bottle]],
 ["composition","day trips baig",[pack]],["composition","clothbound kaapi",[book]],
 ["composition","reading laimp",[lamp]],["composition","Tara cold drinks",[bottle]],
 ["broad","travel",[pack,bottle]],["broad","reading",[lamp,book]],["broad","stationery",[book]],
 ["broad","for day trips",[pack,bottle]],["broad","writing supplies",[book]],
 ["guards","PP-AANGAN",["empty"]],["guards","BH-TARA-L",["empty"]],
 ["guards","AL-41",["empty"]],["guards","bottle replacement gasket",["empty"]],
 ["guards","desk lamp shade only",["empty"]],["guards","unicorn rucksack",["empty"]],
 ["variant","Tara",["ineligible"],"Red","800","1000"],["variant","Tara",[bottle],"Red","950","1000"],
 ["variant","insulated bottle",["ineligible"],"Black","","1000"],
 ["variant","insulated bottle",[bottle],"Black","760","500"]
];
try {
  const scores={};
  for(const [intent,q,acceptable,colour="",budget="",capacity=""] of cases){
    const {products,state}=await discover(q,colour,budget,capacity);
    const hits=products.length?products.map(p=>p.id):[state];
    const tally=scores[intent]??={n:0,one:0,five:0};
    tally.n++;
    tally.one+=Number(acceptable.includes(hits[0]));
    tally.five+=Number(hits.slice(0,5).some(x=>acceptable.includes(x)));
    if(intent==="identity"||intent==="guards"||intent==="variant") assert.ok(acceptable.includes(hits[0]),q);
  }
  console.log(JSON.stringify(scores));
} finally {await pool.end();}
