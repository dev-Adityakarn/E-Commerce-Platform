import {pool} from "./db.mjs";
import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";
const who=async(c,token)=>(await c.query("SELECT id,role,seller_id FROM staff_account WHERE id=$1 AND enabled",[account(token)])).rows[0];
const seller=a=>["seller","operator"].includes(a?.role);
export async function openTicket(owner,order,parcel,line,ordinal,message,now=new Date()){
 const note=String(message??"").trim();if(!note||note.length>320)throw Error("Enter a message of 1–320 characters.");
 return transaction(async c=>{
  const {rows:[p]}=await c.query("SELECT t.id FROM package_tracking t JOIN basket b ON b.id=t.purchase_id WHERE b.owner_hash=$1 AND b.id=$2 AND t.id=$3",[owner,order,parcel]);
  if(!p)throw Error("Order unavailable.");
  if(line&&!(await c.query("SELECT FROM package_unit WHERE package_id=$1 AND line_id=$2 AND ordinal=$3",[parcel,line,ordinal])).rowCount)throw Error("Item unavailable.");
  const {rows:[t]}=await c.query("INSERT INTO support_ticket(package_id,line_id,ordinal,created_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id",[parcel,line,ordinal,now]);
  if(!t)return false;
  await c.query("INSERT INTO support_update(ticket,revision,action,actor,message,queue,at) VALUES($1,1,'Opened','Buyer',$2,'Seller',$3)",[t.id,note,now]);return true;
 });
}
export async function updateTicket({owner,token,id,revision,action,message},now=new Date()){
 const note=String(message??"").trim();if(!note||note.length>320)throw Error("Enter a message or reason of 1–320 characters.");
 return transaction(async c=>{
  const a=await who(c,token);
  const {rows:[target]}=await c.query("SELECT b.owner_hash,s.seller_id FROM support_ticket t JOIN delivery_package p ON p.id=t.package_id JOIN seller_order s ON s.id=p.group_id JOIN basket b ON b.id=s.purchase_id WHERE t.id=$1 FOR UPDATE OF t",[id]);
  if(!target)throw Error("Case unavailable.");
  const t=(await c.query("SELECT * FROM support_current WHERE id=$1",[id])).rows[0];
  const buyer=owner&&owner===target.owner_hash,merchant=seller(a)&&a.seller_id===target.seller_id,platform=a?.role==="return_support"&&t.queue==="Platform";
  if(!buyer&&!merchant&&!platform)throw Error("Case unavailable.");
  const actor=buyer?"Buyer":a.id;
  const existing=(await c.query("SELECT * FROM support_update WHERE ticket=$1 AND revision=$2",[id,revision+1])).rows[0];
  if(existing?.action===action&&existing.actor===actor&&existing.message===note)return false;
  if(t.closed||revision!==t.revision)throw Error("Case closed or changed. Refresh the conversation.");
  let queue=t.queue,assigned=t.assignee,closed=false;
  const responsible=!buyer&&(merchant&&queue==="Seller"||platform);
  if(action==="Claim"&&responsible&&!assigned)assigned=actor;
  else if(action==="Handoff"&&responsible&&merchant&&assigned===actor){queue="Platform";assigned=null;}
  else if(action==="Resolve"&&responsible&&assigned===actor)closed=true;
  else if(action!=="Message"||(!buyer&&!responsible))throw Error("Action unavailable for this account.");
  await c.query("INSERT INTO support_update VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)",[id,revision+1,action,actor,note,queue,assigned,closed,now]);return true;
 });
}
// Invoked on the local platform review queue; no delivery or notification side effects.
export async function routeAged(token,now=new Date()){
 return transaction(async c=>{
  if((await who(c,token))?.role!=="return_support")throw Error("Support role required.");
  const {rows}=await c.query("SELECT id FROM support_current WHERE NOT closed AND queue='Seller' AND created_at<=$1::timestamptz-interval '24 hours' ORDER BY id",[now]);
  let count=0;
  for(const {id} of rows){
   await c.query("SELECT id FROM support_ticket WHERE id=$1 FOR UPDATE",[id]);
   const inserted=await c.query("INSERT INTO support_update SELECT id,revision+1,'Escalated','Simulator','Unresolved after the 24-hour demo review target','Platform',NULL,false,$2 FROM support_current WHERE id=$1 AND NOT closed AND queue='Seller'",[id,now]);
   count+=inserted.rowCount;
  }
  return count;
 });
}
export async function supportDesk({order,owner,token}){
 const a=order?null:await who(pool,token);
 if(order?!owner:!seller(a)&&a?.role!=="return_support")return null;
 const scope=order?"b.id=$1 AND b.owner_hash=$2":seller(a)?"p.seller_id=$1":"t.queue='Platform'";
 const args=order?[order,owner]:seller(a)?[a.seller_id]:[];
 const {rows}=await pool.query(`SELECT t.*,p.seller_name,p.invoice_no,p.sequence,p.status delivery,l.title,
 (SELECT disposition FROM returned_unit r WHERE (r.line_id,r.ordinal)=(t.line_id,t.ordinal)) inspection,
 (SELECT c.number FROM unit_redemption r JOIN credit_document c ON c.id=r.credit_id WHERE (r.line_id,r.ordinal)=(t.line_id,t.ordinal)) credit,
 (SELECT jsonb_agg(e.id) FROM pickup_evidence e WHERE (e.line_id,e.ordinal)=(t.line_id,t.ordinal)) evidence,
 (SELECT jsonb_agg(jsonb_build_object('finding',r.result,'stage',r.step,'at',r.recorded_at) ORDER BY r.recorded_at)
  FROM reconciliation_action r WHERE r.seller_id=p.seller_id AND r.batch='order-'||p.purchase_id AND r.reference='payout:'||p.seller_id||':'||p.purchase_id) finance_history,
 (SELECT jsonb_agg(to_jsonb(h) ORDER BY revision) FROM support_update h WHERE h.ticket=t.id) history
 FROM support_current t JOIN package_tracking p ON p.id=t.package_id JOIN basket b ON b.id=p.purchase_id LEFT JOIN purchase_line l ON l.id=t.line_id WHERE ${scope} ORDER BY t.closed,t.created_at,t.id`,args);
 for(const row of rows){
  if(order||!seller(a))row.finance_history=null;
  if(!order&&a.role==="return_support"&&row.assignee!==a.id)row.evidence=null;
 }
 return {actor:a,rows};
}
