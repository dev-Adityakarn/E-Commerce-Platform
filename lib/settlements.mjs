import {pool,requireDemo} from "./db.mjs";
import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";
import {postSimulatedPayout} from "./purchase-finance.mjs";

async function actor(c,token){
 return (await c.query("SELECT id,role,seller_id FROM staff_account WHERE enabled AND id=$1",[account(token)])).rows[0];
}
const finance=["finance_operator","finance_approver"];
export async function settlementDesk(token){
 const who=await actor(pool,token);
 if(!who || ![...finance,"seller"].includes(who.role)) return null;
 const {rows}=await pool.query(`SELECT s.purchase_id,s.invoice_no,s.seller_name,i.policy_id,i.rate_bp,
 -sum(j.commission) commission,-sum(j.payable) payable,sum(j.recovery) recovery,-sum(j.disbursed) disbursed,
 coalesce(b.state,'Unprepared') state,coalesce(b.version,0) version
 FROM seller_order s JOIN fixture_item i ON i.sale_id=s.purchase_id AND i.seller_id=s.seller_id
 JOIN fixture_journal j ON j.sale_id=i.sale_id AND j.seller_id=i.seller_id LEFT JOIN settlement_batch b ON b.sale_id=i.sale_id
 WHERE i.rate_bp>0 AND ($1::text IS NULL OR i.seller_id=$1)
 GROUP BY s.id,i.sale_id,i.seller_id,b.sale_id ORDER BY s.invoice_no DESC`,[who.seller_id]);
 const audit=finance.includes(who.role)?(await pool.query("SELECT * FROM settlement_audit ORDER BY at DESC LIMIT 30")).rows:[];
 return {who,rows,audit};
}
export async function schedulePolicy(token,effective,reason){
 requireDemo();
 return transaction(async c=>{
  const who=await actor(c,token);
  if(who?.role!=="finance_approver")throw Error("Approval role required");
  const result=await c.query("INSERT INTO commission_policy(effective_at,rate_bp,actor,reason) SELECT $1,500,$2,$3 WHERE $1::timestamptz>=statement_timestamp() RETURNING id",[effective,who.id,reason]);
  if(!result.rowCount)throw Error("Use a future effective time");
  return result.rows[0].id;
 });
}
export async function changeBatch(token,sale,version,action){
 requireDemo();
 return transaction(async c=>{
  const who=await actor(c,token);
  const role={prepare:"finance_operator",approve:"finance_approver",fail:"finance_operator",settle:"finance_operator"}[action];
  if(!role || who?.role!==role)throw Error("Role unavailable");
  if(!(await c.query("SELECT id FROM fixture_sale WHERE purchase_id=$1 FOR UPDATE",[sale])).rowCount)throw Error("Order unavailable");
  const batch=(await c.query("SELECT * FROM settlement_batch WHERE sale_id=$1",[sale])).rows[0];
  if((batch?.version??0)!==version)return false;
  const {rows}=await c.query("SELECT seller_id,-sum(payable) amount FROM fixture_journal WHERE sale_id=$1 GROUP BY seller_id HAVING -sum(payable)>0 ORDER BY seller_id",[sale]);
  const amounts=Object.fromEntries(rows.map(r=>[r.seller_id,r.amount]));
  let state,reason,approved=batch?.approved_amounts??{};
  if(action==="prepare" && (await c.query("SELECT 1 FROM seller_period WHERE seller_id=ANY($1::text[]) AND state<>'Closed'",[rows.map(r=>r.seller_id)])).rowCount)throw Error("Seller has an open period");
  if(action==="prepare" && !batch && rows.length){
   state="Held";reason="Prepared for independent review";
   await c.query("INSERT INTO settlement_batch(sale_id,state,version,prepared_by) VALUES($1,'Held',0,$2)",[sale,who.id]);
  }else if(action==="approve" && batch?.state==="Held" && who.id!==batch.prepared_by && rows.length){
   state="Approved";reason="Seller amounts approved";approved=amounts;
  }else if(["fail","settle"].includes(action) && ["Approved","Failed"].includes(batch?.state)){
   if(Object.keys(approved).length!==rows.length || rows.some(r=>approved[r.seller_id]!==r.amount)){
    state="Held";reason="Payables changed; fresh approval required";approved={};
   }else if(action==="fail"){state="Failed";reason="Simulator declined batch";}
   else{for(const row of rows)await postSimulatedPayout(c,sale,row.seller_id);state="Settled";reason="Simulated disbursements posted";}
  }else throw Error("Action unavailable");
  await c.query("UPDATE settlement_batch SET state=$2,version=$3,approved_amounts=$4 WHERE sale_id=$1",[sale,state,version+1,approved]);
  await c.query("INSERT INTO settlement_audit(sale_id,version,actor,state,reason) VALUES($1,$2,$3,$4,$5)",[sale,version+1,who.id,state,reason]);
  return true;
 });
}
