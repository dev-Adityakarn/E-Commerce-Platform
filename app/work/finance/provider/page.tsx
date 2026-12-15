import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import Link from "next/link";
import {providerDesk} from "../../../../lib/provider.mjs";
import {Shell} from "../../../cart/order-view";
import {money} from "../../../../lib/en";
import {submit} from "./actions";
export default async function Provider({searchParams}:{searchParams:Promise<{message?:string}>}){
 const desk=await providerDesk((await cookies()).get("folio_staff")?.value);
 if(!desk)notFound();
 const {who,sellers,transfers,exceptions}=desk,msg=(await searchParams).message;
 return <Shell><Link href="/work/finance">← Finance</Link><p className="eyebrow">Local provider simulator</p><h1>Payout eligibility</h1>
 {msg&&<p className="notice" role="status">{msg}</p>}
 {sellers.map(s=>{
 const actions=who.role==="seller"&&["Not enrolled","Returned","Suspended"].includes(s.status)?[["apply","Request review"]]:
 who.role==="finance_approver"&&s.status==="Pending"?[["approve","Approve payouts"],["return","Return application"]]:
 who.role==="finance_approver"&&s.status==="Eligible"?[["suspend","Suspend payouts"]]:[];
 return <section className="parcel" key={s.id}><p className="eyebrow">{s.status}</p><h2>{s.name}</h2>
 <p>{s.status==="Eligible"?"Approved for simulated payouts.":s.status==="Pending"?"Awaiting independent review. New payouts are on hold.":"New payouts are on hold. Orders and balances remain available."}</p>
 {actions.length>0&&<form action={submit}><input name="seller" type="hidden" value={s.id}/><input name="revision" type="hidden" value={s.revision}/>{actions.map(([value,label])=><button className="stagebutton" key={value} name="action" value={value}>{label}</button>)}</form>}</section>;})}
 <h2>Transfer reconciliation</h2>{!transfers.length&&<p>No simulated transfers posted.</p>}
 {transfers.map(t=><section className="parcel" key={t.reference} style={{overflowWrap:"anywhere"}}><p className="eyebrow">{t.result}</p><h3>{t.name} · {money(Number(t.amount))}</h3><p>Batch {t.batch}</p><small>Reference {t.reference}</small>{t.reports.length>0&&<details><summary>Reported events ({t.reports.length})</summary>{t.reports.map((r:{id:string;currency:string;amount:string;stage:string;seller:string;difference:string})=><p key={r.id}>{r.stage} · {r.currency} {(BigInt(r.amount)/BigInt(100)).toString()}.{(BigInt(r.amount)%BigInt(100)).toString().padStart(2,"0")} · Seller {r.seller}{r.difference&&<strong> · Check {r.difference}</strong>}<small> · Event {r.id}</small></p>)}</details>}</section>)}
 {exceptions.length>0&&<section><h2>Unmatched reports</h2>{exceptions.map(r=><p style={{overflowWrap:"anywhere"}} key={r.event_id}>Batch {r.batch} · {r.currency} {(BigInt(r.amount)/BigInt(100)).toString()}.{(BigInt(r.amount)%BigInt(100)).toString().padStart(2,"0")} · {r.stage}<small> · Reference {r.reference}</small></p>)}</section>}</Shell>;
}
