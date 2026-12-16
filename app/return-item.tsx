import {money} from "../lib/en";
import {change} from "./work/returns/actions";
import {cancel} from "./cancel-action";
import {replaceUnit} from "./replacement-actions";
import {stages} from "../lib/replacements.mjs";
const eventTime=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
import {updatePickup} from "./pickup-action";
import {chooseExchange} from "./exchange-action";
type Unit={choices:{offer_id:string;label:string;price:number}[]|null;exchange:{id:string;label:string;state:string|null;paid:number;price:number}|null;pickup:{revision:number;state:string;at:string;start:string;end:string;evidence:string|null}[]|null;packageStatus:string;credit:string|null;cancelReason:string|null;history:{step:number;at:string}[]|null;parcel:string;sequence:number;delivered:boolean;step:number;shipment:string|null;n:number;state:string;warehouse:string|null;refund:string;handler:string|null;amount:string};
type Item={purchase_id:string;id:string;title:string;colour:string;seller_name:string;stage:string;invoice_no:string;units:number;allocations:Unit[]};
export function ReturnItem({item:l,actor,warehouses=[]}:{item:Item;actor?:{id:string;role:string};warehouses?:{id:string}[]}){
 const merchant=actor&&actor.role!=="return_support";
 return <section className="parcel"><p className="eyebrow">{l.seller_name} · Invoice DEMO-{l.invoice_no}</p><h2>{l.title}</h2><p>{l.colour} · {l.units} ordered</p>
 {l.allocations.map(u=>{
 const q=u.exchange;
 const exchangeFields=<><input type="hidden" name="order" value={l.purchase_id}/><input type="hidden" name="parcel" value={u.parcel}/><input type="hidden" name="line" value={l.id}/><input type="hidden" name="ordinal" value={u.n}/></>;
 const latest=u.pickup?.at(-1);
 const fields=<><input type="hidden" name="line" value={l.id}/><input type="hidden" name="ordinal" value={u.n}/></>;
 return <section key={u.n} aria-label={`Unit ${u.n}`} className="returnunit"><h3>Unit {u.n}</h3><p>Package {u.sequence} · {u.packageStatus==="Picked up"?"In transit":u.packageStatus}</p>{u.cancelReason!=="Cancelled"&&<p>Inspection · <strong>{u.state}</strong>{actor&&u.warehouse&&" · "+u.warehouse}</p>}
 {merchant&&(!latest||latest.state==="Collected")&&u.state==="Not received"&&u.delivered&&!u.step&&<form action={change}>{fields}<label>Receiving warehouse <select name="warehouse">{warehouses.map(w=><option key={w.id}>{w.id}</option>)}</select></label><p><button className="stagebutton" name="action" value="receive">Receive unit {u.n}</button></p></form>}
 {merchant&&u.state==="Awaiting inspection"&&<form action={change}>{fields}<button className="stagebutton" name="action" value="restock">Restock unit {u.n}</button>{" "}<button className="stagebutton" name="action" value="quarantine">Quarantine unit {u.n}</button></form>}
 {(latest||(!actor&&u.delivered&&!u.step&&u.state==="Not received"&&u.refund==="Not initiated"))&&<div><h4>Return pickup</h4>
 {latest&&<><p><strong>{latest.state}</strong> · {eventTime.format(new Date(latest.start))} – {new Intl.DateTimeFormat("en-IN",{timeStyle:"short",timeZone:"Asia/Kolkata"}).format(new Date(latest.end))} IST</p><p>{latest.state==="Missed"?(actor?"Awaiting a new window from the buyer.":"Choose a new pickup window."):latest.state==="Booked"?"Keep this unit ready for collection.":u.state==="Not received"?"Awaiting seller warehouse intake.":"Warehouse intake recorded."}</p></>}
 {(!actor&&(!latest||latest.state==="Missed")||merchant&&latest?.state==="Booked")&&<form action={updatePickup}>{fields}<input type="hidden" name="order" value={l.purchase_id}/><input type="hidden" name="parcel" value={u.parcel}/><input type="hidden" name="revision" value={latest?.revision??0}/>
 {!actor?<><label>Next demo day · IST <select name="slot"><option value="morning">10 am – noon</option><option value="afternoon">2 pm – 4 pm</option></select></label><p><label><input type="checkbox" name="sample"/> Attach fictional carton inspection note</label></p><button name="action" value="Booked" className="stagebutton">{latest?"Reschedule pickup":"Book pickup"}</button></>:<><button name="action" value="Missed" className="stagebutton">Simulate missed pickup</button>{" "}<button name="action" value="Collected" className="stagebutton">Confirm simulated collection</button></>}</form>}
 {latest&&<details><summary>Pickup history</summary><ol>{u.pickup?.map(e=><li key={e.revision}>{e.state} · {eventTime.format(new Date(e.at))} IST {e.evidence&&(!actor||merchant||actor.id===u.handler)&&<a href={"/evidence/"+e.evidence}>Download fictional evidence</a>}</li>)}</ol></details>}</div>}
 {(u.step>0||(!latest&&!actor&&u.delivered&&u.state==="Not received"&&u.refund==="Not initiated"))&&<div>
 <h4>{q?.state==="Accepted"?"Variant exchange · "+q.label:"Like-for-like replacement"}</h4>
 <p>{u.step===0?"Return this defective unit for the same item from this seller.":stages[u.step]}</p>
 {u.step>0&&<p>{["","Seller will arrange simulated reverse pickup.","Seller must receive and quarantine the defective unit.","The seller must reserve a sellable spare before shipment.","Seller can now dispatch the reserved spare.","Buyer can confirm receipt.","Replacement complete."][u.step]}</p>}
 {u.history&&<details><summary>Replacement history ({u.history.length})</summary><ol>{u.history.map(e=><li key={e.step}>{e.step===3?"Defective unit received and quarantined":stages[e.step]} · <time dateTime={e.at}>{eventTime.format(new Date(e.at))} IST</time></li>)}</ol></details>}
 {u.shipment&&<p>Replacement package · {u.shipment.slice(0,8)}</p>}
 {((!actor&&(u.step===0||u.step===5))||(merchant&&u.step>=1&&u.step<=4&&!(u.step===3&&q&&!q.state)))&&<form action={replaceUnit}>{fields}
 <input type="hidden" name="order" value={l.purchase_id}/><input type="hidden" name="parcel" value={u.parcel}/><input type="hidden" name="step" value={u.step+1}/>
 {u.step===2&&<label>Intake warehouse <select name="warehouse">{warehouses.map(w=><option key={w.id}>{w.id}</option>)}</select></label>}
 <button className="stagebutton">{["Request replacement","Record reverse pickup","Receive and quarantine","Reserve seller spare","Dispatch replacement","Confirm replacement receipt"][u.step]}</button></form>}</div>}
 {(u.step===3||q)&&<div><h4>Alternative variant</h4>
 {q&&<section aria-label="Exchange quote"><strong>{l.colour} → {q.label} · {money(q.price)}</strong><p>Original paid item · {money(q.paid)}<br/>{q.price>q.paid?"Additional simulated payment":q.price<q.paid?"Simulated refund":"Price difference"} · {money(Math.abs(q.price-q.paid))}</p><p>{q.state??(actor?"Awaiting buyer decision":"Awaiting your decision")} · Original freight retained. No new freight.</p>
 {!actor&&!q.state&&<form action={chooseExchange}>{exchangeFields}<input type="hidden" name="quote" value={q.id}/><button className="stagebutton" name="action" value="accept">Accept exchange</button>{" "}<button className="textbutton" name="action" value="decline">Decline quote</button>{q.price>q.paid&&<button className="textbutton" name="action" value="fail">Simulate payment failure</button>}</form>}</section>}
 {!actor&&u.step===3&&!!u.choices?.length&&<form action={chooseExchange}>{exchangeFields}<label>Same seller · choose variant <select name="offer">{u.choices.map(o=><option key={o.offer_id} value={o.offer_id}>{o.label} · {money(o.price)}</option>)}</select></label> <button className="stagebutton" name="action" value="quote">{q&&!q.state?"Refresh exchange quote":"Review exchange price"}</button></form>}</div>}
 {!u.cancelReason&&!actor?<form action={cancel}>{fields}<input type="hidden" name="order" value={l.purchase_id}/><input type="hidden" name="package" value={u.parcel}/><p>Cancel before dispatch for a {money(Number(u.amount))} simulated refund.</p><button className="stagebutton">Cancel unit {u.n}</button></form>:u.cancelReason&&u.cancelReason!=="Cancelled"&&<p>Cancellation · <strong>{u.cancelReason}</strong></p>}
 <p>Refund · <strong>{u.refund}</strong>{u.refund!=="Not initiated"&&" · "+money(Number(u.amount))}</p>
 {u.credit&&<p><a href={"/documents/credit/"+u.credit}>Download sample credit note</a></p>}
 {actor&&u.handler&&<p>Handler · {u.handler}</p>}
 {actor&&<form action={change}>{fields}
 {merchant&&u.state!=="Not received"&&!u.step&&u.refund==="Not initiated"&&<button className="stagebutton" name="action" value="initiate">Initiate refund for unit {u.n}</button>}
 {actor.role==="return_support"&&u.refund==="Pending"&&u.handler!==actor.id&&<button className="stagebutton" name="action" value="takeover">Take over unit {u.n}</button>}
 {u.refund==="Pending"&&u.handler===actor.id&&<button className="stagebutton" name="action" value="refund">Refund unit {u.n}</button>}</form>}</section>;
 })}</section>;
}
