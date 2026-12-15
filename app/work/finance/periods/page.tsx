import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import Link from "next/link";
import {periodDesk} from "../../../../lib/periods.mjs";
import {Shell} from "../../../cart/order-view";
import {money} from "../../../../lib/en";
import {submitPeriod} from "./actions";
export default async function Periods({searchParams}:{searchParams:Promise<{message?:string}>}){
 const desk=await periodDesk((await cookies()).get("folio_staff")?.value);
 if(!desk)notFound();
 const {who,rows,sellers}=desk,msg=(await searchParams).message;
 return <Shell><Link href="/work/finance">← Finance</Link><p className="eyebrow">Settlement simulator · INR</p><h1>Settlement periods</h1>
 {msg&&<p className="notice" role="status">{msg}</p>}
 {who.role==="finance_operator"&&<form className="parcel" action={submitPeriod}><h2>Prepare a period</h2>
 <p>Include outstanding receipts delivered by the cutoff. Later receipts can cover this seller’s earlier recovery.</p>
 <p><label>Seller <select name="seller">{sellers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label></p>
 <p><label>Delivery cutoff (UTC) <input name="cutoff" type="datetime-local" step="1" required/></label></p>
 <button className="stagebutton" name="action" value="open">Prepare period</button></form>}
 {who.role==="finance_operator"&&<details className="parcel"><summary>Hold or release a seller receipt</summary><form action={submitPeriod}><p><label>Invoice number <input type="number" min="1" name="invoice" required/></label></p><p><label>Reason <input maxLength={160} name="reason" required/></label></p><button className="stagebutton" name="action" value="hold">Hold receipt</button> <button className="stagebutton" name="action" value="release">Release receipt</button></form></details>}
 {!rows.length&&<p>No settlement periods yet.</p>}
 {rows.map(p=><section className="parcel" key={p.id}><p className="eyebrow">Period {p.id} · {p.state}</p><h2>{p.name}</h2>
 <p>Through {new Date(p.cutoff).toISOString().replace("T"," ").slice(0,19)} UTC · {p.snapshot.claims.length} receipts</p>
 <dl>{[["Eligible payable","gross"],["Recovery applied","offset"],["Simulated payment","net"],["Recovery carried forward","carry"]].map(([label,key])=><div className="sum" key={key}><dt>{label}</dt><dd>{money(Number(p.snapshot[key]))}</dd></div>)}</dl>
 <p>{p.reason}</p>
 {((who.role==="finance_approver"&&p.state==="Held")||(who.role==="finance_operator"&&p.state==="Approved"))&&<form action={submitPeriod}>
 <input type="hidden" name="id" value={p.id}/><input type="hidden" name="revision" value={p.revision}/>
 {p.reference&&<p style={{overflowWrap:"anywhere"}}>Simulator reference <code>{p.reference}</code><br/><label>Received payment reference <input name="reference" autoComplete="off"/></label></p>}
 <button className="stagebutton" name="action" value={p.state==="Held"?"approve":"close"}>{p.state==="Held"?"Approve period":p.reference?"Record simulated callback":"Close zero balance"}</button></form>}
 </section>)}</Shell>;
}
