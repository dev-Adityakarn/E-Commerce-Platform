import {pool,requireDemo} from "./db.mjs";
import {account} from "./work.mjs";
import {transaction} from "./checkout.mjs";
import {refundOneInTransaction} from "./purchase-finance.mjs";

const who=async(c,token)=>(await c.query("SELECT id,role,seller_id FROM staff_account WHERE enabled AND id=$1",[account(token)])).rows[0];
const merchant=a=>a&&["operator","seller"].includes(a.role);
const base=`SELECT s.purchase_id,l.id,l.title,l.colour,l.units,s.seller_name,s.invoice_no,s.stage,
 (SELECT jsonb_agg(jsonb_build_object('n',a.ordinal,'choices',CASE WHEN x.step=3 THEN (SELECT jsonb_agg(to_jsonb(o) ORDER BY label,offer_id) FROM compatible_exchange_offer o WHERE o.line_id=a.line_id) END,'exchange',(SELECT to_jsonb(q)||jsonb_build_object('state',d.state) FROM exchange_quote q LEFT JOIN exchange_decision d ON d.quote_id=q.id WHERE q.line_id=a.line_id AND q.ordinal=a.ordinal ORDER BY created_at DESC LIMIT 1),'parcel',pu.package_id,'sequence',pt.sequence,'pickup',(SELECT jsonb_agg(jsonb_build_object('revision',ev.revision,'state',ev.state,'at',ev.simulated_at,'start',ev.window_start,'end',ev.window_end,'evidence',pe.id) ORDER BY ev.revision) FROM pickup_event ev LEFT JOIN pickup_evidence pe USING(line_id,ordinal,revision) WHERE ev.line_id=a.line_id AND ev.ordinal=a.ordinal),'cancelReason',ce.reason,'packageStatus',pt.status,'credit',r.credit_id,'delivered',pt.status='Delivered','step',coalesce(x.step,0),'shipment',x.shipment,'history',x.history,'amount',a.amount::text,'state',coalesce(u.disposition,'Not received'),'warehouse',u.warehouse_id,
 'refund',CASE WHEN r.credit_id IS NOT NULL THEN 'Refunded' ELSE coalesce(f.state,'Not initiated') END,'handler',f.assignee) ORDER BY a.ordinal)
 FROM unit_allocation a JOIN package_unit pu USING(line_id,ordinal) JOIN cancellation_eligibility ce USING(line_id,ordinal) JOIN package_tracking pt ON pt.id=pu.package_id LEFT JOIN LATERAL (SELECT max(step) step,max(shipment::text) shipment,jsonb_agg(jsonb_build_object('step',step,'at',at) ORDER BY step) history FROM replacement_event e WHERE e.line_id=a.line_id AND e.ordinal=a.ordinal) x ON true LEFT JOIN returned_unit u USING(line_id,ordinal) LEFT JOIN return_refund f USING(line_id,ordinal)
 LEFT JOIN unit_redemption r USING(line_id,ordinal) WHERE a.line_id=l.id) allocations
 FROM purchase_line l JOIN seller_order s ON s.id=l.suborder_id`;
export async function buyerReturns(owner,order){
 return (await pool.query(base+" JOIN basket b ON b.id=s.purchase_id WHERE b.id=$1 AND b.owner_hash=$2 ORDER BY (EXISTS(SELECT FROM pickup_event pick WHERE pick.line_id=l.id) OR EXISTS(SELECT FROM returned_unit u WHERE u.line_id=l.id) OR EXISTS(SELECT FROM fixture_event e WHERE e.line_id=l.id AND e.kind='refund')) DESC,s.invoice_no,l.id",[order,owner])).rows;
}
export async function returnDesk(token){
 const actor=await who(pool,token);
 if(!merchant(actor)&&actor?.role!=="return_support")return null;
 const rows=(await pool.query(base+" WHERE s.seller_id=$1 OR ($2='return_support' AND EXISTS(SELECT FROM return_refund f WHERE f.line_id=l.id)) ORDER BY s.invoice_no DESC,l.id",[actor.seller_id,actor.role])).rows;
 const warehouses=(await pool.query("SELECT id FROM warehouse WHERE seller_id=$1 ORDER BY id",[actor.seller_id])).rows;
 return {actor,rows,warehouses};
}
export async function returnAction(token,lineId,action,{warehouse,ordinal}={}){
 requireDemo();
 return transaction(async c=>{
  const a=await who(c,token);
  if(!merchant(a)&&a?.role!=="return_support")throw Error("Unavailable");
  const l=(await c.query(`SELECT l.*,s.seller_id,s.stage,s.purchase_id,b.owner_hash FROM purchase_line l JOIN seller_order s ON s.id=l.suborder_id
    JOIN basket b ON b.id=s.purchase_id WHERE l.id=$1 AND (s.seller_id=$2 OR $3='return_support') FOR NO KEY UPDATE OF l`,[lineId,a.seller_id,a.role])).rows[0];
  if(!l)throw Error("Unavailable");
  if(!Number.isSafeInteger(ordinal)||ordinal<1||!(await c.query("SELECT FROM unit_allocation WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rowCount)throw Error("Unknown purchased unit");
  if((await c.query("SELECT FROM replacement_event WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rowCount)throw Error("Replacement already requested.");
  if((await c.query("SELECT FROM unit_cancellation WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rowCount)throw Error("Unit cancelled.");
  const trace=async(label,n=ordinal)=>c.query("INSERT INTO return_trace(line_id,ordinal,action,actor) VALUES($1,$2,$3,$4)",[lineId,n,label,a.id]);
  if(action==="receive"){
   const last=(await c.query("SELECT state FROM pickup_event WHERE line_id=$1 AND ordinal=$2 ORDER BY revision DESC LIMIT 1",[lineId,ordinal])).rows[0];
   if(last&&last.state!=="Collected")throw Error("Confirm pickup before warehouse intake.");
   if(!merchant(a)||!(await c.query("SELECT FROM package_unit u JOIN package_tracking t ON t.id=u.package_id WHERE u.line_id=$1 AND u.ordinal=$2 AND t.status='Delivered'",[lineId,ordinal])).rowCount)throw Error("Delivered seller item required");
   if(!(await c.query("SELECT FROM warehouse WHERE id=$1 AND seller_id=$2",[warehouse,l.seller_id])).rowCount)throw Error("Warehouse unavailable");
   const prior=(await c.query("SELECT warehouse_id FROM returned_unit WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rows[0];
   if(prior){if(prior.warehouse_id!==warehouse)throw Error("Receipt warehouse changed");return false;}
   await c.query("INSERT INTO returned_unit VALUES($1,$4,$2,$3,'Awaiting inspection')",[lineId,warehouse,l.seller_id,ordinal]);
   await trace("Received for inspection");return true;
  }
  if(action==="restock"||action==="quarantine"){
   if(!merchant(a))throw Error("Warehouse role required");
   const unit=(await c.query("SELECT * FROM returned_unit WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rows[0];
   if(!unit)throw Error("Receive the unit first");
   const state=action==="restock"?"Restocked":"Quarantined";
   if(unit.disposition===state)return false;
   if(unit.disposition!=="Awaiting inspection")throw Error("Inspection already recorded");
   if(action==="restock")await c.query("INSERT INTO stock(offer_id,warehouse_id,seller_id,quantity) VALUES($1,$2,$3,1) ON CONFLICT(offer_id,warehouse_id) DO UPDATE SET quantity=stock.quantity+1",[l.offer_id,unit.warehouse_id,l.seller_id]);
   await c.query("UPDATE returned_unit SET disposition=$3 WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal,state]);
   await trace(state,ordinal);return true;
  }
  if(!["initiate","takeover","refund"].includes(action))throw Error("Unavailable");
  await c.query("SELECT id FROM fixture_sale WHERE id=$1 FOR UPDATE",[l.purchase_id]);
  const f=(await c.query("SELECT * FROM return_refund WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rows[0];
  if(action==="initiate"){
   if(!merchant(a))throw Error("Seller initiation required");
   if(f)return false;
   if(!(await c.query("SELECT FROM returned_unit WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rowCount)throw Error("Receive the item first");
   if((await c.query("SELECT FROM unit_redemption WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal])).rowCount)throw Error("Unit already refunded");
   await c.query("INSERT INTO return_refund(line_id,ordinal,assignee,state) VALUES($1,$2,$3,'Pending')",[lineId,ordinal,a.id]);await trace("One-unit refund initiated");return true;
  }
  if(!f)throw Error("Refund case unavailable");
  if(action==="takeover"){
   if(a.role!=="return_support")throw Error("Support role required");
   if(f.state==="Refunded"||f.assignee===a.id)return false;
   await c.query("UPDATE return_refund SET assignee=$2 WHERE line_id=$1 AND ordinal=$3",[lineId,a.id,ordinal]);await trace("Support took ownership");return true;
  }
  if(f.assignee!==a.id)throw Error("Refund belongs to another handler");
  if(f.state==="Refunded")return false;
  const previous=(await c.query("SELECT count(*)::int n FROM unit_redemption WHERE line_id=$1",[lineId])).rows[0].n;
  await c.query("UPDATE return_refund SET previous=$3 WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal,previous]);
  await refundOneInTransaction(c,l.owner_hash,l.purchase_id,lineId,previous);
  await c.query("UPDATE return_refund SET state='Refunded' WHERE line_id=$1 AND ordinal=$2",[lineId,ordinal]);await trace("Refund settled");return true;
 });
}
