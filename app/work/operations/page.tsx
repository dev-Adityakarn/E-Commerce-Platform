import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {operationsDesk,decide} from "../../../lib/operations.mjs";
import {Shell} from "../../cart/order-view";
async function update(form:FormData){
 "use server";
 let message="Action recorded.";
 try{if(!await decide((await cookies()).get("folio_staff")?.value,String(form.get("id")),String(form.get("action")),String(form.get("reason"))))message="Already recorded.";}catch(e){message=e instanceof Error?e.message:"Action unavailable.";}
 redirect("/work/operations?message="+encodeURIComponent(message));
}
function Decision({id,action,label}:{id:string,action:string,label:string}){
 return <form action={update}><input type="hidden" name="id" value={id}/><input type="hidden" name="action" value={action}/><label>Decision reason <input required maxLength={240} name="reason"/></label> <button className="stagebutton">{label}</button></form>;
}
export default async function Operations({searchParams}:{searchParams:Promise<{message?:string}>}){
 const data=await operationsDesk((await cookies()).get("folio_staff")?.value);if(!data)redirect("/work/sign-in");
 const trading=data.who.role==="admin",message=(await searchParams).message;
 return <Shell><a href="/work">← Work queue</a><p className="eyebrow">Operations simulator · {data.who.id}</p><h1>{trading?"Seller trading status":"Reconciliation exceptions"}</h1>
 <p>{trading?"Pause or restore new sales. Finance manages payout eligibility separately.":"Review simulator evidence. Closing a review records a decision and leaves the transfer ledger intact."}</p>{message&&<p role="status" className="notice">{message}</p>}
 {!trading&&<p><a href="/work/finance/provider">Compare projected and reported transfers</a></p>}
 {data.sellers.map(s=><section key={s.id} className="parcel"><h2>{s.name}</h2><p>{s.trading_paused?"Sales paused":"Accepting orders"}</p><Decision id={s.id} action={s.trading_paused?"restore":"pause"} label={s.trading_paused?"Restore sales":"Pause sales"}/></section>)}
 {data.decisions.map(d=><p key={d.id}>{d.name} · {d.paused?"Paused":"Restored"} by {d.actor} · {d.reason}</p>)}
 {!trading&&!data.signals.length&&<p>No exceptions to review.</p>}
 {data.signals.map(s=>{const n=s.history.length;return <section key={s.id} className="parcel" style={{overflowWrap:"anywhere"}}><p className="eyebrow">{s.seller_id} · {["Unassigned","Assigned","Awaiting independent review","Review closed"][n]}</p><h2>{s.result}</h2><p>Batch {s.batch}<br/>Reference {s.reference}</p>
 {n===0&&data.who.role==="finance_approver"&&<p>A finance operator must claim this exception before independent review.</p>}
 {s.history.map((h:{step:number,actor:string,reason:string,at:string})=><p key={h.step}>{["","Assigned","Submitted","Closed"][h.step]} · {h.actor} · {h.reason} · <time dateTime={h.at}>{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(h.at))} IST</time></p>)}
 {((n===0&&data.who.role==="finance_operator")||(n===1&&s.history[0].actor===data.who.id)||(n===2&&data.who.role==="finance_approver"))&&<Decision id={s.id} action={["claim","submit","resolve"][n]} label={["Assign to me","Submit for review","Close review"][n]}/>}</section>})}</Shell>;
}
