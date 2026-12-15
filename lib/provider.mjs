import {createHmac,timingSafeEqual} from "node:crypto";
import {readFileSync} from "node:fs";
import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";
import {pool,requireDemo} from "./db.mjs";

const staff=async(c,token)=>(await c.query("SELECT id,role,seller_id FROM staff_account WHERE id=$1 AND enabled",[account(token)])).rows[0];
export async function enroll(token,seller,revision,action){
 requireDemo();
 return transaction(async c=>{
  const who=await staff(c,token);
  if(!who || (action==="apply" ? who.role!=="seller" || who.seller_id!==seller : who.role!=="finance_approver"))throw Error("Role unavailable");
  if(!(await c.query("SELECT id FROM seller WHERE id=$1 AND kind='third_party' FOR UPDATE",[seller])).rowCount)throw Error("External seller required");
  const entry=(await c.query("SELECT * FROM provider_enrollment WHERE seller_id=$1 FOR UPDATE",[seller])).rows[0];
  if((entry?.revision??0)!==revision)return false;
  let status;
  if(action==="apply" && (!entry||["Suspended","Returned"].includes(entry.status)))status="Pending";
  else if(action==="suspend" && entry?.status==="Eligible")status="Suspended";
  else if(entry?.status==="Pending" && entry.applicant!==who.id && ["approve","return"].includes(action))status=action==="approve"?"Eligible":"Returned";
  else throw Error("Action unavailable");
  const applicant=action==="apply"?who.id:entry.applicant;
  await c.query("INSERT INTO provider_enrollment VALUES($1,$2,$3,$4) ON CONFLICT(seller_id) DO UPDATE SET status=excluded.status,revision=excluded.revision,applicant=excluded.applicant",[seller,status,revision+1,applicant]);
  await c.query("INSERT INTO enrollment_history(seller_id,revision,status,actor) VALUES($1,$2,$3,$4)",[seller,revision+1,status,who.id]);return true;
 });
}
function canonical(r){
 const fields=[r.event_id,r.seller_id,r.batch,r.reference,r.amount,r.currency,r.stage];
 if(fields.some(v=>typeof v!=="string"||v.length>140||!v.length) ||
 !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(r.event_id) || !/^[1-9]\d{0,15}$/.test(r.amount) ||
 !/^[A-Z]{3}$/.test(r.currency)||!["Submitted","Confirmed"].includes(r.stage))throw Error("Invalid simulator report");
 return fields;
}
export function signReport(report){
 requireDemo();
 return createHmac("sha256",readFileSync(".local/provider-simulator-key")).update(JSON.stringify(canonical(report))).digest("hex");
}
export async function receiveReport(report,signature){
 requireDemo();
 if(!/^[a-f0-9]{64}$/.test(signature)||!timingSafeEqual(Buffer.from(signature,"hex"),Buffer.from(signReport(report),"hex")))throw Error("Unauthenticated simulator report");
 const fields=canonical(report);
 return transaction(async c=>{
 const inserted=await c.query("INSERT INTO provider_report(event_id,seller_id,batch,reference,amount,currency,stage) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT DO NOTHING",fields);
 if(inserted.rowCount)return "Recorded";
 const existing=(await c.query("SELECT * FROM provider_report WHERE event_id=$1",[report.event_id])).rows[0];
 if(JSON.stringify(canonical(existing))!==JSON.stringify(fields))throw Error("Conflicting event ID");
 return "Replay";
 });
}
export async function providerDesk(token){
 const who=await staff(pool,token);
 if(!who||!["finance_operator","finance_approver","seller"].includes(who.role))return null;
 const scope=[who.seller_id];
 const sellers=(await pool.query("SELECT s.id,s.name,coalesce(e.status,'Not enrolled') status,coalesce(e.revision,0) revision FROM seller s LEFT JOIN provider_enrollment e ON s.id=e.seller_id WHERE kind='third_party' AND ($1::text IS NULL OR s.id=$1) ORDER BY s.name",scope)).rows;
 const transfers=(await pool.query("SELECT t.*,s.name,(SELECT coalesce(jsonb_agg(jsonb_build_object('id',r.event_id,'currency',r.currency,'amount',r.amount::text,'stage',r.stage,'seller',r.seller_id,'difference',concat_ws(', ',CASE WHEN r.seller_id<>t.seller_id THEN 'seller' END,CASE WHEN r.amount<>t.amount THEN 'amount' END,CASE WHEN r.currency<>t.currency THEN 'currency' END)) ORDER BY received_at),'[]') FROM provider_report r WHERE r.batch=t.batch AND r.reference=t.reference AND ($1::text IS NULL OR r.seller_id=$1)) reports FROM transfer_reconciliation t JOIN seller s ON s.id=t.seller_id WHERE ($1::text IS NULL OR s.id=$1) ORDER BY batch,reference",scope)).rows;
 const exceptions=who.role==="seller"?[]:(await pool.query("SELECT r.* FROM provider_report r WHERE NOT EXISTS(SELECT FROM projected_transfer p WHERE r.batch=p.batch AND r.reference=p.reference) ORDER BY received_at DESC LIMIT 50")).rows;
 return {who,sellers,transfers,exceptions};
}
