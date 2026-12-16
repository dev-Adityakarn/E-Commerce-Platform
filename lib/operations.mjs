import {account} from "./work.mjs";
import {pool} from "./db.mjs";
import {transaction} from "./checkout.mjs";
const actor=async(c,token)=>(await c.query("SELECT id,role FROM staff_account WHERE enabled AND id=$1",[account(token)])).rows[0];
export async function operationsDesk(token){
 const who=await actor(pool,token);
 if(!who||!["admin","finance_operator","finance_approver"].includes(who.role))return null;
 const trading=who.role==="admin";
 const sellers=trading?(await pool.query("SELECT id,name,trading_paused FROM seller ORDER BY name")).rows:[];
 const decisions=trading?(await pool.query("SELECT d.*,s.name FROM trading_decision d JOIN seller s ON s.id=d.seller_id ORDER BY d.id DESC")).rows:[];
 const signals=trading?[]:(await pool.query(`WITH evidence AS (SELECT * FROM reconciliation_signal UNION SELECT signal,seller_id,batch,reference,result FROM reconciliation_action)
 SELECT e.*,coalesce((SELECT jsonb_agg(jsonb_build_object('step',a.step,'actor',a.actor,'reason',a.reason,'at',a.recorded_at) ORDER BY a.step) FROM reconciliation_action a WHERE a.signal=e.id),'[]') history
 FROM evidence e ORDER BY EXISTS(SELECT FROM reconciliation_action closed WHERE closed.signal=e.id AND closed.step=3),e.seller_id,e.batch,e.id`)).rows;
 return {who,sellers,decisions,signals};
}
export async function decide(token,id,action,reason){
 reason=String(reason??"").trim();
 if(!reason||reason.length>240)throw Error("Enter a reason of 1–240 characters.");
 return transaction(async c=>{
  const who=await actor(c,token);
  if(["pause","restore"].includes(action)){
   if(who?.role!=="admin")throw Error("Administrator required.");
   const changed=await c.query("UPDATE seller SET trading_paused=$2 WHERE id=$1 AND trading_paused<>$2 RETURNING id",[id,action==="pause"]);
   if(!changed.rowCount)return false;
   await c.query("INSERT INTO trading_decision(seller_id,paused,actor,reason) VALUES($1,$2,$3,$4)",[id,action==="pause",who.id,reason]);return true;
  }
  const step=["claim","submit","resolve"].indexOf(action)+1;
  if(!step||who?.role!==(step===3?"finance_approver":"finance_operator"))throw Error("Role unavailable.");
  await c.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))",[id]);
  const history=(await c.query("SELECT * FROM reconciliation_action WHERE signal=$1 ORDER BY step",[id])).rows;
  if(history[step-1]?.actor===who.id&&history[step-1]?.reason===reason)return false;
  if(history.length!==step-1||(step===2&&history[0].actor!==who.id)||(step===3&&history[0].actor===who.id))throw Error("Case changed or belongs to another reviewer.");
  const signal=history[0]??(await c.query("SELECT * FROM reconciliation_signal WHERE id=$1",[id])).rows[0];
  if(!signal)throw Error("Evidence changed. Refresh the queue.");
  await c.query("INSERT INTO reconciliation_action(signal,step,actor,reason,seller_id,batch,reference,result) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",[id,step,who.id,reason,signal.seller_id,signal.batch,signal.reference,signal.result]);return true;
 });
}
