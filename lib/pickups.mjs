import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";
import {pool} from "./db.mjs";

export const sampleEvidence="Synthetic inspection note: demo carton has a dent. No personal details.";
export function validatedEvidence(mime,bytes){
 if(mime!=="text/plain"||!Buffer.isBuffer(bytes)||bytes.length>256||!bytes.equals(Buffer.from(sampleEvidence)))throw Error("Choose the supported fictional text sample.");
 return bytes;
}
export async function pickup({owner,token,order,parcel,line,ordinal,revision,action,slot,evidence},clock=new Date(process.env.DISPOSABLE_CHECKOUT_DB==="yes"&&process.env.DEMO_PICKUP_CLOCK||Date.now())){
 const booking=action==="Booked";
 if(!["Booked","Missed","Collected"].includes(action)||!Number.isSafeInteger(revision)||revision<0)throw Error("Invalid pickup update.");
 if(booking&&!["morning","afternoon"].includes(slot))throw Error("Choose a window.");
 const bytes=evidence?validatedEvidence(evidence.mime,evidence.bytes):null;
 return transaction(async c=>{
  const who=booking?owner:account(token);
  const scope=booking?"b.owner_hash=$5":"EXISTS(SELECT FROM staff_account a WHERE a.id=$5 AND a.enabled AND a.role IN ('operator','seller') AND a.seller_id=s.seller_id)";
  const {rows:[unit]}=await c.query(`SELECT t.status FROM package_unit u JOIN purchase_line l ON l.id=u.line_id JOIN seller_order s ON s.id=u.group_id JOIN basket b ON b.id=s.purchase_id JOIN package_tracking t ON t.id=u.package_id WHERE u.line_id=$1 AND u.ordinal=$2 AND u.package_id=$3 AND b.id=$4 AND ${scope} FOR NO KEY UPDATE OF l`,[line,ordinal,parcel,order,who]);
  if(!unit)throw Error("Unit unavailable.");
  await c.query("SELECT id FROM fixture_sale WHERE id=$1 FOR UPDATE",[order]);
  const rows=(await c.query("SELECT * FROM pickup_event WHERE line_id=$1 AND ordinal=$2 ORDER BY revision DESC",[line,ordinal])).rows;
  const last=rows[0];
  if((last?.revision??0)!==revision){
   if(last?.revision===revision+1&&last.state===action&&(!booking||last.window_start.getUTCHours()===(slot==="morning"?4:8)))return false;
   throw Error("Pickup changed. Refresh to see the current window.");
  }
  if(unit.status!=="Delivered"||(await c.query("SELECT FROM replacement_event WHERE line_id=$1 AND ordinal=$2 UNION ALL SELECT FROM returned_unit WHERE line_id=$1 AND ordinal=$2 UNION ALL SELECT FROM unit_redemption WHERE line_id=$1 AND ordinal=$2",[line,ordinal])).rowCount)throw Error("This unit is unavailable for pickup.");
  if(booking?last&&last.state!=="Missed":last?.state!=="Booked")throw Error("Action unavailable for this pickup.");
  const now=new Date(Math.max(clock.getTime(),last?.simulated_at.getTime()??0));
  const start=booking?new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+1,slot==="morning"?4:8,30)):last.window_start;
  const end=new Date(start.getTime()+7200000);
  const at=booking?now:new Date(Math.max(now.getTime(),(action==="Missed"?end:start).getTime()));
  await c.query("INSERT INTO pickup_event VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[parcel,line,ordinal,revision+1,action,start,end,at,booking?null:who]);
  if(bytes)await c.query("INSERT INTO pickup_evidence(line_id,ordinal,revision,mime,bytes) VALUES($1,$2,$3,'text/plain',$4)",[line,ordinal,revision+1,bytes]);
  return true;
 });
}
export async function readEvidence(id,owner,token){
 return (await pool.query(`SELECT e.bytes FROM pickup_evidence e JOIN purchase_line l ON l.id=e.line_id JOIN seller_order s ON s.id=l.suborder_id JOIN basket b ON b.id=s.purchase_id WHERE e.id=$1 AND (b.owner_hash=$2 OR EXISTS(SELECT FROM staff_account a WHERE a.id=$3 AND a.enabled AND ((a.role IN ('operator','seller') AND a.seller_id=s.seller_id) OR (a.role='return_support' AND (EXISTS(SELECT FROM return_refund f WHERE f.line_id=e.line_id AND f.ordinal=e.ordinal AND f.assignee=a.id) OR EXISTS(SELECT FROM support_current t WHERE t.line_id=e.line_id AND t.ordinal=e.ordinal AND t.queue='Platform' AND t.assignee=a.id))))))`,[id,owner,account(token)])).rows[0];
}
