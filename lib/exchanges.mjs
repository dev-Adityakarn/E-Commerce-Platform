import {transaction} from "./checkout.mjs";

// Prices are item-only paise. Original freight stays on the original invoice.
export async function exchange(owner,{order,line,ordinal,parcel,offer,quote,action}){
 if(!["quote","accept","decline","fail"].includes(action))throw Error("Unknown exchange action.");
 return transaction(async c=>{
  const {rows:[unit]}=await c.query(`SELECT u.item_paise paid,s.seller_id FROM unit_allocation u JOIN purchase_line l ON l.id=u.line_id JOIN seller_order s ON s.id=l.suborder_id
   JOIN package_unit p USING(line_id,ordinal) JOIN basket b ON b.id=s.purchase_id WHERE u.line_id=$1 AND u.ordinal=$2 AND p.package_id=$3 AND b.id=$4 AND b.owner_hash=$5 FOR NO KEY UPDATE OF l`,[line,ordinal,parcel,order,owner]);
  if(!unit)throw Error("Unit unavailable.");
  const {rows:[seller]}=await c.query("SELECT kind,trading_paused FROM seller WHERE id=$1 FOR SHARE",[unit.seller_id]);
  await c.query("SELECT id FROM fixture_sale WHERE id=$1 FOR UPDATE",[order]);
  const {rows:[latest]}=await c.query("SELECT q.*,d.state FROM exchange_quote q LEFT JOIN exchange_decision d ON d.quote_id=q.id WHERE q.line_id=$1 AND q.ordinal=$2 ORDER BY q.created_at DESC LIMIT 1",[line,ordinal]);
  if(action!=="quote"&&(!latest||latest.id!==quote))throw Error("Quote changed. Review the latest offer.");
  if(action!=="quote"&&latest.state){
   if(({accept:"Accepted",decline:"Declined",fail:"Payment failed"})[action]===latest.state)return latest.state;
   throw Error("Quote already closed.");
  }
  const decide=state=>c.query("INSERT INTO exchange_decision VALUES($1,$2,DEFAULT)",[latest.id,state]);
  if(action==="decline"){await decide("Declined");return "Declined";}
  const {rows:[stage]}=await c.query("SELECT max(step) step FROM replacement_event WHERE line_id=$1 AND ordinal=$2",[line,ordinal]);
  if(stage.step!==3)throw Error("Original unit must be quarantined and awaiting reservation.");
  if(seller.trading_paused)throw Error("Seller is unavailable.");
  if((await c.query("SELECT FROM fixture_event WHERE sale_id=$1 AND seller_id=$2 AND kind IN ('period_close','payout') UNION ALL SELECT FROM seller_period WHERE seller_id=$2 AND state<>'Closed' UNION ALL SELECT FROM settlement_batch WHERE sale_id=$1",[order,unit.seller_id])).rowCount)throw Error("Finance review required for this exchange.");
  const target=action==="quote"?offer:latest.offer_id;
  await c.query("SELECT id FROM offer WHERE id=$1 AND seller_id=$2 FOR SHARE",[target,unit.seller_id]);
  const {rows:[alt]}=await c.query("SELECT * FROM compatible_exchange_offer WHERE line_id=$1 AND offer_id=$2",[line,target]);
  if(!alt)throw Error("Choose a compatible variant from the original seller.");
  if(action!=="quote"&&(alt.price!==latest.price||alt.variant_id!==latest.variant_id||alt.label!==latest.label))throw Error("Variant or price changed. Request a fresh quote.");
  const {rows:[stock]}=await c.query("SELECT warehouse_id FROM stock WHERE offer_id=$1 AND seller_id=$2 AND quantity>0 ORDER BY warehouse_id LIMIT 1 FOR UPDATE",[target,unit.seller_id]);
  if(!stock)throw Error("This seller has no spare for the selected variant.");
  if(action==="quote"){
   if(latest&&!latest.state)await decide("Superseded");
   await c.query("INSERT INTO exchange_quote(line_id,ordinal,parcel,seller_id,offer_id,variant_id,label,paid,price) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[line,ordinal,parcel,unit.seller_id,target,alt.variant_id,alt.label,unit.paid,alt.price]);
   return "Quote ready";
  }
  const diff=latest.price-latest.paid;
  if(action==="fail"){
   if(diff<=0)throw Error("This quote needs no collection.");
   await decide("Payment failed");return "Payment failed";
  }
  await decide("Accepted");
  await c.query("UPDATE stock SET quantity=quantity-1 WHERE warehouse_id=$1 AND offer_id=$2",[stock.warehouse_id,target]);
  await c.query("INSERT INTO replacement_event(original_package,line_id,ordinal,step,warehouse_id,shipment) VALUES($1,$2,$3,4,$4,gen_random_uuid())",[parcel,line,ordinal,stock.warehouse_id]);
  if(diff){
   const key="exchange:"+latest.id;
   await c.query("INSERT INTO fixture_event(sale_id,event_key,version,kind,seller_id,line_id) SELECT $1,$2,max(version)+1,$3,$4,$5 FROM fixture_event WHERE sale_id=$1",[order,key,diff>0?"exchange_collection":"exchange_refund",unit.seller_id,line]);
   const {rows:[i]}=await c.query("SELECT rate_bp FROM fixture_item WHERE sale_id=$1 AND seller_id=$2",[order,unit.seller_id]);
   const fee=Math.floor(latest.price*i.rate_bp/10000)-Math.floor(latest.paid*i.rate_bp/10000),external=seller.kind==="third_party";
   await c.query("INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable) VALUES($1,$2,$3,$4,$5,$6,$7)",[order,key,unit.seller_id,diff,external?0:-diff,external?-fee:0,external?fee-diff:0]);
  }
  return "Accepted";
 });
}
