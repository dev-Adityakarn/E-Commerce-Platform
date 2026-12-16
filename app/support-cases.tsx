import {supportAction} from "./support-actions";
import {supportDesk} from "../lib/support.mjs";
type Desk=NonNullable<Awaited<ReturnType<typeof supportDesk>>>;
export function Cases({desk,order=""}:{desk:Desk,order?:string}){
 return <>{!desk.rows.length&&<p>No conversations in this queue.</p>}{desk.rows.map(t=>{
 const actor=desk.actor,own=t.assignee===actor?.id,canWork=actor&&(actor.role==="return_support"?t.queue==="Platform":t.queue==="Seller");
 return <section className="parcel" key={t.id}><p className="eyebrow">{t.seller_name} · Delivery {t.invoice_no} · Package {t.sequence}</p>
 <h2>{t.line_id?t.title+" · Unit "+t.ordinal:"Package help"}</h2><p>{t.delivery}{t.inspection&&" · "+t.inspection}{t.credit&&" · Sample credit CN-"+t.credit}</p>
 <p><strong>{t.closed?"Resolved":t.queue+" review"}</strong> · {t.assignee??"Awaiting assignment"}</p>
 {t.evidence?.map((id:string)=><p key={id}><a href={"/evidence/"+id}>Download fictional return evidence</a></p>)}
 {t.finance_history&&<details><summary>Order transfer review</summary>{t.finance_history.map((h:{finding:string,stage:number,at:string})=><p key={h.at}>{h.finding} · {["","Assigned","Submitted","Review closed"][h.stage]}</p>)}</details>}
 <p>{t.closed?"Conversation complete.":!t.assignee?"Next action · A "+t.queue.toLowerCase()+" reviewer can claim this case.":"Next action · "+t.assignee+" reviews the issue and responds."}</p>
 <p><strong>Latest update · {t.history.at(-1).actor}</strong></p><p style={{overflowWrap:"anywhere"}}>{t.history.at(-1).message}</p><details><summary>Case history ({t.history.length})</summary><ol>{t.history.map((h:{revision:number,action:string,actor:string,message:string,at:string})=><li key={h.revision}><strong>{h.action} · {h.actor}</strong><p style={{overflowWrap:"anywhere"}}>{h.message}</p><small>{new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(h.at))} IST</small></li>)}</ol></details>
 {!t.closed&&(order||canWork)&&<form action={supportAction}><input type="hidden" name="order" value={order}/><input type="hidden" name="id" value={t.id}/><input type="hidden" name="revision" value={t.revision}/><label>Message or decision reason <input required maxLength={320} name="message"/></label><p><button className="stagebutton" name="action" value="Message">Add message</button>{" "}{canWork&&!t.assignee&&<button className="stagebutton" name="action" value="Claim">Assign to me</button>} {canWork&&own&&t.queue==="Seller"&&<button className="stagebutton" name="action" value="Handoff">Hand off to platform</button>} {canWork&&own&&<button className="stagebutton" name="action" value="Resolve">Resolve case</button>}</p></form>}</section>;})}</>;
}
