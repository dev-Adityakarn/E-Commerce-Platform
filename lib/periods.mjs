import {pool,requireDemo} from "./db.mjs";
import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";

async function staff(c,token){
 return (await c.query("SELECT id,role,seller_id FROM staff_account WHERE enabled AND id=$1",[account(token)])).rows[0];
}
const roles=["finance_operator","finance_approver"];
async function lockSeller(c,seller){
 if(!(await c.query("SELECT id FROM seller WHERE id=$1 AND kind='third_party' FOR UPDATE",[seller])).rowCount)throw Error("External seller required");
 await c.query("SELECT f.id FROM fixture_sale f JOIN seller_order s ON s.purchase_id=f.id WHERE s.seller_id=$1 ORDER BY f.id FOR UPDATE OF f,s",[seller]);
}
async function snapshot(c,seller,cutoff){
 const {rows}=await c.query(`SELECT s.purchase_id sale,s.invoice_no invoice,(extract(epoch FROM p.placed_at)*1000000)::bigint purchased_us,-sum(j.payable) payable,sum(j.recovery) recovery,
 coalesce(s.stage='Delivered' AND s.delivered_at<=$2 AND NOT EXISTS(SELECT FROM current_receipt_hold h WHERE h.suborder_id=s.id AND h.held),false) eligible
 FROM seller_order s JOIN purchase p ON p.id=s.purchase_id JOIN fixture_journal j ON j.sale_id=s.purchase_id AND j.seller_id=s.seller_id
 WHERE s.seller_id=$1 GROUP BY s.id,p.id ORDER BY p.placed_at,s.invoice_no`,[seller,cutoff]);
 const claims=rows.filter(r=>r.eligible && BigInt(r.payable)>0n);
 // Apply earlier collections FIFO within their source sale. Keep distinct refund
 // timestamps so a newer refund cannot consume a receipt that predates it.
 const {rows:refunds}=await c.query(`SELECT sale_id sale,recovery amount,(extract(epoch FROM recorded_at)*1000000)::bigint posted_us,
 sum(recovery) OVER(PARTITION BY sale_id ORDER BY recorded_at,event_key) running
 FROM fixture_journal WHERE seller_id=$1 AND recovery>0 ORDER BY recorded_at,sale_id,event_key`,[seller]);
 const due=new Map(rows.map(r=>[r.sale,BigInt(r.recovery)]));
 const totals=new Map();
 for(const r of refunds)totals.set(r.sale,BigInt(r.running));
 const debts=refunds.map(r=>{
  const remaining=BigInt(r.running)-(totals.get(r.sale)-due.get(r.sale));
  const amount=remaining<=0n?0n:remaining<BigInt(r.amount)?remaining:BigInt(r.amount);
  return {sale:r.sale,time:BigInt(r.posted_us),amount,used:0n};
 }).filter(r=>r.amount>0n);
 let gross=0n,offset=0n;
 const receipts=claims.map(r=>{
  const amount=BigInt(r.payable);let available=amount;
  for(const debt of debts){
   if(debt.time>=BigInt(r.purchased_us) || !available)break;
   const open=debt.amount-debt.used,used=open<available?open:available;
   available-=used;debt.used+=used;
  }
  gross+=amount;offset+=amount-available;
  return {sale:r.sale,amount:String(amount),used:String(amount-available)};
 });
 const sources=new Map();
 for(const d of debts)sources.set(d.sale,(sources.get(d.sale)??0n)+d.used);
 const totalDue=debts.reduce((n,d)=>n+d.amount,0n);
 return {claims:receipts,debts:[...sources].map(([sale,used])=>({sale,used:String(used)})),gross:String(gross),offset:String(offset),net:String(gross-offset),carry:String(totalDue-offset)};
}
async function history(c,p,who,reason){
 await c.query("INSERT INTO period_history(period_id,revision,actor,reason,snapshot) VALUES($1,$2,$3,$4,$5)",[p.id,p.revision,who.id,reason,p.snapshot]);
}
export async function openPeriod(token,seller,cutoff){
 requireDemo();
 return transaction(async c=>{
 const who=await staff(c,token);if(who?.role!=="finance_operator")throw Error("Operator required");
 await lockSeller(c,seller);
 if(!(await c.query("SELECT 1 WHERE $1::timestamptz<=clock_timestamp()",[cutoff])).rowCount)throw Error("Use a past cutoff");
 if((await c.query("SELECT 1 FROM seller_period WHERE seller_id=$1 AND (state<>'Closed' OR cutoff >= $2)",[seller,cutoff])).rowCount)throw Error("Period already claimed or cutoff too early");
 if((await c.query("SELECT 1 FROM settlement_batch b JOIN seller_order s ON s.purchase_id=b.sale_id WHERE s.seller_id=$1 AND b.state<>'Settled'",[seller])).rowCount)throw Error("Single-order batch is open");
 const snap=await snapshot(c,seller,cutoff);
 if(!snap.claims.length)throw Error("No delivered receipts by this cutoff");
 const {rows:[p]}=await c.query("INSERT INTO seller_period(seller_id,cutoff,state,maker,snapshot) VALUES($1,$2,'Held',$3,$4) RETURNING *",[seller,cutoff,who.id,snap]);
 await history(c,p,who,"Prepared for independent approval");return p.id;
 });
}
async function post(c,period,line,kind,payable,recovery,disbursed,clearing){
 const key="period:"+period.id+":"+kind;
 await c.query("INSERT INTO fixture_event(sale_id,event_key,version,kind,seller_id) SELECT $1,$2,max(version)+1,$3,$4 FROM fixture_event WHERE sale_id=$1",[line.sale,key,kind,period.seller_id]);
 await c.query("INSERT INTO fixture_journal(sale_id,event_key,seller_id,cash,own_revenue,commission,payable,recovery,disbursed,clearing) VALUES($1,$2,$3,0,0,0,$4,$5,$6,$7)",[line.sale,key,period.seller_id,payable,recovery,disbursed,clearing]);
}
export async function stepPeriod(token,id,revision,action,reference=""){
 requireDemo();
 const result=await transaction(async c=>{
 const who=await staff(c,token);
 if(!["approve","close"].includes(action)||who?.role!==(action==="approve"?"finance_approver":"finance_operator"))throw Error("Role unavailable");
 const p=(await c.query("SELECT *,cutoff::text exact_cutoff FROM seller_period WHERE id=$1 FOR UPDATE",[id])).rows[0];
 if(!p)throw Error("Period unavailable");
 async function callback(result){
  await c.query("INSERT INTO period_callback(period_id,revision,actor,result,reference_digest) VALUES($1,$2,$3,$4,md5(nullif($5,'')))",[p.id,p.revision,who.id,result,reference]);
 }
 if(action==="close" && (p.reference??"")!==reference){
  await callback(reference?"Wrong reference":"Missing reference");return "mismatch";
 }
 if(action==="close" && p.state==="Closed" && p.reference)await callback("Duplicate callback");
 if(p.state==="Closed" || p.revision!==revision)return false;
 if(action==="approve" && (p.state!=="Held"||who.id===p.maker) || action==="close" && p.state!=="Approved")throw Error("Independent approval required");
 await lockSeller(c,p.seller_id);
 const snap=await snapshot(c,p.seller_id,p.exact_cutoff);
 const same=(await c.query("SELECT $1::jsonb=$2::jsonb AS same",[p.snapshot,snap])).rows[0].same;
 let state,reason;
 if(!same){state="Held";reason="Balances changed; review updated amounts";}
 else if(action==="approve"){state="Approved";reason="Cutoff and amounts approved";}
 else{
  if(p.reference)await callback("Matched callback");
  for(const l of snap.claims){const a=BigInt(l.amount),used=BigInt(l.used);await post(c,p,l,"period_close",a,0n,used-a,-used);}
  for(const l of snap.debts){const used=BigInt(l.used);if(used)await post(c,p,l,"recovery_offset",0n,-used,0n,used);}
  state="Closed";reason=snap.net==="0"?"Zero balance closed without transfer":"Matched simulated payment reference";
 }
 const updated=(await c.query("UPDATE seller_period SET revision=revision+1,state=$2,snapshot=$3,reference=CASE WHEN $2='Approved' AND $4::bigint>0 THEN gen_random_uuid() WHEN $2='Closed' THEN reference ELSE NULL END WHERE id=$1 RETURNING *",[id,state,snap,snap.net])).rows[0];
 await history(c,updated,who,reason);return true;
 });
 if(result==="mismatch")throw Error("Payment reference mismatch");
 return result;
}
export async function periodDesk(token){
 const who=await staff(pool,token);if(!who||![...roles,"seller"].includes(who.role))return null;
 const {rows}=await pool.query(`SELECT p.*,s.name,(SELECT h.reason FROM period_history h WHERE h.period_id=p.id ORDER BY h.revision DESC LIMIT 1) reason FROM seller_period p JOIN seller s ON s.id=p.seller_id WHERE ($1::text IS NULL OR s.id=$1) ORDER BY p.id DESC`,[who.seller_id]);
 const sellers=who.role==="finance_operator"?(await pool.query("SELECT id,name FROM seller WHERE kind='third_party' ORDER BY name")).rows:[];
 return {who,rows,sellers};
}

export async function receiptHold(token,invoice,held,reason){
 requireDemo();
 return transaction(async c=>{
  const who=await staff(c,token);if(who?.role!=="finance_operator")throw Error("Operator required");
  const order=(await c.query("SELECT s.id,s.seller_id FROM seller_order s JOIN seller m ON m.id=s.seller_id WHERE invoice_no=$1 AND m.kind='third_party'",[invoice])).rows[0];
  if(!order)throw Error("External seller invoice required");
  await lockSeller(c,order.seller_id);
  const current=(await c.query("SELECT held FROM current_receipt_hold WHERE suborder_id=$1",[order.id])).rows[0]?.held??false;
  if(current===held)return false;
  await c.query("INSERT INTO receipt_hold_event(suborder_id,held,reason,actor) VALUES($1,$2,$3,$4)",[order.id,held,reason,who.id]);
  return true;
 });
}
