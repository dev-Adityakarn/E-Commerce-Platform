import {pool,requireDemo} from "./db.mjs";
import {transaction} from "./checkout.mjs";
import {account} from "./work.mjs";

export async function recordScan({event_id,suborder_id,kind,occurred_at}){
 requireDemo();
 return transaction(async c=>{
  const group=(await c.query("SELECT s.id FROM seller_order s JOIN delivery_package p ON p.group_id=s.id WHERE p.id=$1 FOR UPDATE OF s",[suborder_id])).rows[0];
  if(!group)throw Error("Unknown package");
  const values=[event_id,suborder_id,kind,occurred_at];
  const inserted=await c.query("INSERT INTO parcel_event(event_id,suborder_id,kind,occurred_at) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING",values);
  if(!inserted.rowCount){
   if(!(await c.query("SELECT 1 FROM parcel_event WHERE event_id=$1 AND suborder_id=$2 AND kind=$3 AND occurred_at=$4",values)).rowCount)throw Error("Conflicting event ID");
   return false;
  }
  if((await c.query("SELECT FROM package_tracking WHERE id=$1 AND status='Cancelled'",[suborder_id])).rowCount)throw Error("Package cancelled.");
  const target={"Label created":"Packed","Picked up":"Dispatched","Delivered":"Delivered"}[kind];
  const {rows:[progress]}=await c.query("SELECT bool_and(status='Delivered') delivered,bool_and(status IN('Delivered','Picked up')) dispatched,count(*)::int n FROM package_tracking WHERE group_id=$1 AND status<>'Cancelled'",[group.id]);
  const stage=progress.n===1&&!(await c.query("SELECT FROM delivery_package WHERE group_id=$1 AND sequence>1",[group.id])).rowCount?target:progress.delivered?"Delivered":progress.dispatched?"Dispatched":null;
  if(stage)await c.query("UPDATE seller_order SET stage=$2 WHERE id=$1 AND array_position(ARRAY['Reserved','Packed','Dispatched','Delivered'],stage)<array_position(ARRAY['Reserved','Packed','Dispatched','Delivered'],$2)",[group.id,stage]);
  return true;
 });
}
const reviewDue="(SELECT CASE WHEN t.closed THEN 'Resolved' ELSE t.queue||' review' END FROM support_current t WHERE t.package_id=p.id AND t.line_id IS NULL AND EXISTS(SELECT FROM support_update h WHERE h.ticket=t.id AND h.action NOT IN ('Open','Investigating','Reviewed'))) support_status,case_review_due(p.case_status,(p.case_history->0->>'at')::timestamptz,now()) review_due";
export async function buyerPackages(owner,id){
 return (await pool.query("SELECT p.*,"+reviewDue+" FROM package_tracking p JOIN basket b ON b.id=p.purchase_id WHERE b.owner_hash=$1 AND b.id=$2 ORDER BY (p.status<>'Delivered' AND (p.status='Delayed' OR p.unavailable OR p.stale)) DESC,p.invoice_no",[owner,id])).rows;
}
const scope="a.enabled AND a.role IN('operator','seller') AND a.seller_id=p.seller_id";
export async function staffPackages(token){
 const who=account(token);
 if(!(await pool.query("SELECT FROM staff_account WHERE enabled AND role IN('operator','seller') AND id=$1",[who])).rowCount)return null;
 return (await pool.query("SELECT p.*,"+reviewDue+" FROM package_tracking p JOIN staff_account a ON "+scope+" WHERE a.id=$1 ORDER BY review_due DESC,(p.status='Delayed') DESC,p.invoice_no DESC,p.sequence",[who])).rows;
}
export async function openHelp(owner,order,id){
 return transaction(async c=>{
  const insert=await c.query(`INSERT INTO parcel_case(suborder_id,status) SELECT p.id,'Open' FROM package_tracking p JOIN basket b ON b.id=p.purchase_id
   WHERE b.owner_hash=$1 AND b.id=$2 AND p.id=$3 AND NOT EXISTS(SELECT FROM support_ticket t WHERE t.package_id=p.id AND t.line_id IS NULL) AND p.status<>'Delivered' AND (p.status='Delayed' OR p.unavailable OR p.stale) ON CONFLICT DO NOTHING`,[owner,order,id]);
  if(insert.rowCount)await c.query("INSERT INTO parcel_case_history(suborder_id,status) VALUES($1,'Open')",[id]);
  return !!insert.rowCount;
 });
}
export async function handleHelp(token,id,action){
 const who=account(token),target={claim:"Investigating",review:"Reviewed"}[action];
 if(!target)return false;
 return transaction(async c=>{
 const tracked=await c.query("SELECT id FROM support_ticket WHERE package_id=$1 AND line_id IS NULL FOR UPDATE",[id]);
 if(tracked.rowCount&&(await c.query("SELECT FROM support_update WHERE ticket=$1 AND action NOT IN ('Open','Investigating','Reviewed')",[tracked.rows[0].id])).rowCount)return false;
 const result=await c.query("UPDATE parcel_case k SET status=$3,assigned_to=a.id FROM package_tracking p,staff_account a WHERE k.suborder_id=$1 AND k.suborder_id=p.id AND a.id=$2 AND "+scope+" AND (($3='Investigating' AND k.status='Open') OR ($3='Reviewed' AND k.status='Investigating' AND k.assigned_to=a.id))",[id,who,target]);
 if(result.rowCount)await c.query("INSERT INTO parcel_case_history(suborder_id,status) VALUES($1,$2)",[id,target]);
 return !!result.rowCount;
 });
}

// Split unopened parcels only. Lock the group before inspecting scans or moving allocations.
export async function splitPackage(token,source,line,quantity){
 if(!Number.isInteger(quantity)||quantity<1)throw Error("Choose a positive whole quantity.");
 return transaction(async c=>{
  const p=(await c.query(`SELECT p.* FROM delivery_package p JOIN seller_order s ON s.id=p.group_id
   JOIN staff_account a ON a.seller_id=s.seller_id AND a.enabled AND a.role IN('seller','operator')
   WHERE a.id=$1 AND p.id=$2 AND s.stage='Reserved' FOR UPDATE OF s`,[account(token),source])).rows[0];
  if(!p)throw Error("Package unavailable for splitting.");
  if((await c.query("SELECT FROM parcel_event WHERE suborder_id=$1 UNION ALL SELECT FROM parcel_case WHERE suborder_id=$1",[source])).rowCount)throw Error("Package tracking has started.");
  const units=(await c.query("SELECT line_id,ordinal FROM shipping_unit WHERE package_id=$1 ORDER BY ordinal DESC",[source])).rows;
  const selected=units.filter(u=>u.line_id===line).slice(0,quantity);
  if(selected.length!==quantity||quantity>=units.length)throw Error("Keep at least one unit in the original package and select an available quantity.");
  const {rows:[parcel]}=await c.query("INSERT INTO delivery_package SELECT gen_random_uuid(),$1,max(sequence)+1 FROM delivery_package WHERE group_id=$1 RETURNING id",[p.group_id]);
  await c.query("UPDATE package_unit SET package_id=$1 WHERE package_id=$2 AND line_id=$3 AND ordinal=ANY($4::int[])",[parcel.id,source,line,selected.map(u=>u.ordinal)]);
  return parcel.id;
 });
}
