import {transaction} from "./checkout.mjs";
import {refundOneInTransaction} from "./purchase-finance.mjs";
export async function cancelUnit(owner,order,parcel,line,ordinal){
 return transaction(async c=>{
  // Serialize against parcel scans, group dispatch and package splitting.
  const {rows:[group]}=await c.query(`SELECT s.seller_id FROM delivery_package p JOIN seller_order s ON s.id=p.group_id
   JOIN basket b ON b.id=s.purchase_id WHERE p.id=$1 AND b.id=$2 AND b.owner_hash=$3 FOR UPDATE OF s`,[parcel,order,owner]);
  if(!group)throw Error("Order unavailable.");
  const {rows:[item]}=await c.query("SELECT offer_id FROM purchase_line WHERE id=$1 FOR NO KEY UPDATE",[line]);
  await c.query("SELECT id FROM fixture_sale WHERE id=$1 FOR UPDATE",[order]);
  const {rows:[unit]}=await c.query("SELECT * FROM cancellation_eligibility WHERE package_id=$1 AND line_id=$2 AND ordinal=$3",[parcel,line,ordinal]);
  if(!unit||!item)throw Error("The package assignment changed. Refresh the order.");
  if(unit.reason==="Cancelled")return false;
  if(unit.reason)throw Error(unit.reason);
  const {rows:[refund]}=await c.query("SELECT count(*)::int previous FROM unit_redemption WHERE line_id=$1",[line]);
  await c.query("INSERT INTO unit_cancellation(package_id,line_id,ordinal,warehouse_id,previous) VALUES($1,$2,$3,$4,$5)",[parcel,line,ordinal,unit.warehouse_id,refund.previous]);
  await refundOneInTransaction(c,owner,order,line,refund.previous);
  await c.query("INSERT INTO stock(offer_id,warehouse_id,seller_id,quantity) VALUES($1,$2,$3,1) ON CONFLICT(offer_id,warehouse_id) DO UPDATE SET quantity=stock.quantity+1",[item.offer_id,unit.warehouse_id,group.seller_id]);
  // A cancelled sibling ceases to hold back completion of a split delivery.
  await c.query(`UPDATE seller_order s SET stage='Delivered' WHERE s.id=$1 AND stage<>'Delivered'
    AND EXISTS(SELECT FROM package_tracking WHERE group_id=s.id AND status='Delivered')
    AND NOT EXISTS(SELECT FROM package_tracking WHERE group_id=s.id AND status NOT IN ('Cancelled','Delivered'))`,[unit.group_id]);
  return true;
 });
}
