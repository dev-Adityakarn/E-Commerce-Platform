import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {settlementDesk} from "../../../lib/settlements.mjs";
import {Shell} from "../../cart/order-view";
import {money} from "../../../lib/en";
import {submit} from "./actions";
import {logout} from "../actions";
export default async function Finance({searchParams}:{searchParams:Promise<{message?:string}>}){
 const desk=await settlementDesk((await cookies()).get("folio_staff")?.value);
 if(!desk)notFound();
 const {who,rows,audit}=desk;
 const message=(await searchParams).message;
 const orders=Array.from(new Set<string>(rows.map(r=>r.purchase_id)));
 return <Shell><div className="sum"><p className="eyebrow">Settlement simulator · INR</p><form action={logout}><button className="textbutton">Sign out</button></form></div>
 <h1>{who.role==="seller"?"Seller statement":"Settlement batches"}</h1>
 {who.role!=="seller"&&<p><a href="/work/operations">Review reconciliation exceptions</a></p>}
 <p>{who.role==="seller"?"Your store’s commission, outstanding balance and simulated payments.":who.role==="finance_operator"?"Prepare batches and run approved payments in the simulator.":"Review seller amounts before authorizing a simulated batch."}</p>
 <p><a href="/work/finance/periods">Settlement periods</a></p>
 <p><a href="/work/finance/provider">Payout eligibility and reconciliation</a></p>
 {message&&<p role="status">{message}</p>}
 {!orders.length&&<p>No eligible sales yet.</p>}
 {orders.map(id=>{
 const lines=rows.filter(r=>r.purchase_id===id),first=lines[0];
 const actions=who.role==="finance_approver" && first.state==="Held"?[["approve","Approve amounts"]]:
 who.role!=="finance_operator"?[]:first.state==="Unprepared"?[["prepare","Prepare batch"]]:
 ["Approved","Failed"].includes(first.state)?[["settle",first.state==="Failed"?"Retry simulated payment":"Simulate payment"],["fail","Simulate failure"]]:[];
 return <section className="parcel" key={id}><p className="eyebrow">Order {id.slice(0,8)}</p><h2>{first.state}</h2>
 {lines.map(l=><div key={l.invoice_no}><h3>{l.seller_name}</h3><p>Invoice DEMO-{l.invoice_no} · {l.rate_bp/100}% commission · {l.policy_id?"Policy "+l.policy_id:"Historical rate"}</p>
 <dl>{[["Commission",l.commission],["Payable",l.payable],["Simulated payout",l.disbursed],["Recovery due",l.recovery]].map(([label,value])=><div className="sum" key={label}><dt>{label}</dt><dd>{money(Number(value))}</dd></div>)}</dl></div>)}
 {actions.length>0&&<form action={submit}><input type="hidden" name="sale" value={id}/><input type="hidden" name="version" value={first.version}/>{actions.map(([action,label])=><button className="stagebutton" key={action} name="action" value={action}>{label}</button>)}</form>}</section>;
 })}
 {who.role==="finance_approver"&&<details className="parcel"><summary>Schedule a 5% commission policy revision</summary><form action={submit}><label>Effective time (UTC) <input required type="datetime-local" name="effective"/></label><p><label>Reason <input required maxLength={160} name="reason"/></label></p><button name="action" value="policy" className="stagebutton">Save schedule</button></form></details>}
 {audit.length>0&&<section><h2>Batch history</h2>{audit.map(e=><p key={e.sale_id+e.version}><strong>{e.state}</strong> · {e.actor} · order {e.sale_id.slice(0,8)} · {e.reason}</p>)}</section>}</Shell>;
}
