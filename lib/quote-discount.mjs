// Demo policy: 1% of items priced at least ₹1. Shipping is excluded.
// Work in hundredths of a paise until the basket discount is rounded down.
export function allocateDiscount(lines,enabled) {
  const entries=lines.map(line=>{
    const weight=enabled && line.price_paise>=100 ? line.price_paise : 0;
    return {...line,unit_discount_paise:Math.floor(weight/100),discount_extra_units:0,remainder:weight%100};
  });
  let residual=Math.floor(entries.reduce((sum,l)=>sum+l.units*l.remainder,0)/100);
  const ranked=[...entries].sort((a,b)=>b.remainder-a.remainder || (a.id<b.id?-1:a.id>b.id?1:0));
  for(const entry of ranked){
    entry.discount_extra_units=Math.min(residual,entry.units);
    residual-=entry.discount_extra_units;
  }
  return entries.map(entry=>{
    const {remainder,...line}=entry;
    return line;
  });
}
export function settlementLines(lines) {
  return lines.flatMap(line=>{
    const extra=line.discount_extra_units??0,base=line.unit_discount_paise??0;
    return [[line.units-extra,base],[extra,base+1]].filter(([units])=>units>0).map(([units,discount])=>
      ({...line,units,unit_discount_paise:discount,price_paise:line.price_paise-discount}));
  });
}
