import assert from "node:assert/strict";
import {expandQuery} from "../lib/query-language.mjs";
for(const [input,expected] of [
  ["brushed flask","brushed bottle"],["notepad cover","notebook cover"],
  ["large reading light","large lamp"],["replacement baig strap","replacement backpack strap"],
  ["protective headsets ABC-23",null],["PP-TARA-S",null],["unknown term",null]
]) assert.equal(expandQuery(input)?.term??null,expected,input);
