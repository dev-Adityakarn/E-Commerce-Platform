import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";

export const stages=["","Requested","Picked up","Waiting for seller stock","Reserved","Shipped","Received"];
export async function replacement({owner,token,order,parcel,line,ordinal,step,warehouse}){
 if(!Number.isInteger(step)||step<1||step>6)throw Error("Unknown replacement action.");
 const buyer=step===1||step===6;
 return transaction(async c=>{
  const args=[line,ordinal,parcel,order,buyer?owner:account(token)];
  const scope=buyer?"b.owner_hash=$5":"EXISTS(SELECT FROM staff_account a WHERE a.id=$5 AND a.enabled AND a.seller_id=s.seller_id AND a.role IN ('seller','operator'))";
  const {rows:[item]}=await c.query(`SELECT l.offer_id,s.seller_id,t.status FROM purchase_line l JOIN package_unit u ON u.line_id=l.id
   JOIN seller_order s ON s.id=u.group_id JOIN basket b ON b.id=s.purchase_id JOIN package_tracking t ON t.id=u.package_id
   WHERE l.id=$1 AND u.ordinal=$2 AND u.package_id=$3 AND b.id=$4 AND ${scope} FOR NO KEY UPDATE OF l`,args);
  if(!item)throw Error("Unit unavailable.");
  await c.query("SELECT id FROM fixture_sale WHERE id=$1 FOR UPDATE",[order]);
  const {rows:[prior]}=await c.query("SELECT coalesce(max(step),0) step FROM replacement_event WHERE line_id=$1 AND ordinal=$2",[line,ordinal]);
  if(prior.step>=step)return false;
  if(prior.step+1!==step)throw Error("Refresh to see the next replacement action.");
  if(item.status!=="Delivered")throw Error("This package has not been delivered.");
  if(step===1&&(await c.query("SELECT FROM pickup_event WHERE line_id=$1 AND ordinal=$2 UNION ALL SELECT FROM return_refund WHERE line_id=$1 AND ordinal=$2 UNION ALL SELECT FROM unit_redemption WHERE line_id=$1 AND ordinal=$2 UNION ALL SELECT FROM returned_unit WHERE line_id=$1 AND ordinal=$2",[line,ordinal])).rowCount)throw Error("A remedy already exists for this unit.");
  let location=null;
  if(step===3){
   if(!(await c.query("SELECT FROM warehouse WHERE id=$1 AND seller_id=$2",[warehouse,item.seller_id])).rowCount)throw Error("Choose a warehouse for this seller.");
   location=warehouse;
   await c.query("INSERT INTO returned_unit VALUES($1,$2,$3,$4,'Quarantined')",[line,ordinal,warehouse,item.seller_id]);
  }
  if(step===4){
   if((await c.query("SELECT FROM exchange_quote q WHERE q.line_id=$1 AND q.ordinal=$2 AND NOT EXISTS(SELECT FROM exchange_decision d WHERE d.quote_id=q.id)",[line,ordinal])).rowCount)throw Error("Waiting for buyer exchange decision.");
   const {rows:[stock]}=await c.query("SELECT warehouse_id FROM stock WHERE offer_id=$1 AND seller_id=$2 AND quantity>0 ORDER BY warehouse_id LIMIT 1 FOR UPDATE",[item.offer_id,item.seller_id]);
   if(!stock)throw Error("No spare from this seller. The replacement is waiting for stock.");
   location=stock.warehouse_id;
   await c.query("UPDATE stock SET quantity=quantity-1 WHERE offer_id=$1 AND warehouse_id=$2",[item.offer_id,location]);
  }
  await c.query("INSERT INTO replacement_event(original_package,line_id,ordinal,step,actor,warehouse_id,shipment) VALUES($1,$2,$3,$4,$5,$6,CASE WHEN $4=4 THEN gen_random_uuid() END)",[parcel,line,ordinal,step,buyer?null:account(token),location]);
  return true;
 });
}
