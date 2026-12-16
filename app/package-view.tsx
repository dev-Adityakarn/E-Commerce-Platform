import {requestHelp} from "./orders/[id]/tracking/actions";
import {split,updateHelp} from "./work/parcels/actions";
type Parcel={support_status?:string;review_due:boolean;sequence:number;package_count:number;id:string;invoice_no:string;purchase_id:string;seller_name:string;status:string;last_event:string|null;assigned_to:string|null;stale:boolean;unavailable:boolean;
 events:{event_id:string;kind:string;occurred_at:string;received_at:string}[];items:{line:string;title:string;units:number;colour:string}[];
 case_status:string;case_history:{status:string;at:string}[]};
const clock=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
const time=(s:string)=>clock.format(new Date(s))+" IST";
export function PackageView({parcel:p,staff}:{parcel:Parcel;staff?:string}){
 const trouble=p.status!=="Delivered"&&(p.unavailable||p.stale||p.status==="Delayed");
 return <section className="parcel packagecard" data-attention={trouble}><p className="eyebrow">Delivery {p.invoice_no} · Package {p.sequence} of {p.package_count} · {p.seller_name}</p><h2>{p.status==="Label created"?"Awaiting pickup":p.status}</h2>
 {p.last_event&&<p>Last package update · <time dateTime={new Date(p.last_event).toISOString()}>{time(p.last_event)}</time></p>}
 {p.status==="Delivered"&&<p>Delivery recorded. Open tracking history for the scan details.</p>}
 {p.items.map((item,i)=><p key={i}>{item.units} × {item.title} · {item.colour}</p>)}
 {p.status==="Label created"&&<p>The seller prepared the label. Pickup confirmation is pending.</p>}
 {p.unavailable&&<p className="notice">Tracking feed unavailable. Showing the last known package status.</p>}
 {p.stale&&p.status!=="Delivered"&&<p>Last package update is over 48 hours old.</p>}
 {p.support_status?<p><a href={staff?"/work/support":"/orders/"+p.purchase_id+"/help"}>Order support · {p.support_status}</a></p>:p.case_status?<div><p role="status"><strong>Support case · {p.case_status}</strong></p>
 {staff&&p.case_status!=="Reviewed"&&<p>{p.review_due?"Priority review due · ":""}{p.assigned_to?"Owner · "+p.assigned_to:"Unassigned · Seller support"}</p>}
 <ol>{p.case_history.map(h=><li key={h.status}>{h.status} · {time(h.at)}</li>)}</ol>
 {p.case_status==="Open"&&<p>{staff?"Claim the case to review the delayed delivery.":"Your seller can now review this package."}</p>}
 {p.case_status==="Reviewed"&&<p>Check back here for the next movement scan.</p>}
 {staff&&(p.case_status==="Open"||p.assigned_to===staff)&&p.case_status!=="Reviewed"&&<form action={updateHelp}><input type="hidden" name="package" value={p.id}/><button className="stagebutton" name="action" value={p.case_status==="Open"?"claim":"review"}>{p.case_status==="Open"?"Assign case to me":"Mark case reviewed"}</button></form>}</div>:
 trouble&&!staff&&<form action={requestHelp}><input type="hidden" name="order" value={p.purchase_id}/><input type="hidden" name="package" value={p.id}/><button className="stagebutton">Request delivery help</button></form>}
 {staff&&p.status==="Preparing"&&!p.events.length&&p.items.reduce((n,i)=>n+i.units,0)>1&&<details><summary>Split package</summary><form action={split}><input type="hidden" name="package" value={p.id}/><label>Item <select name="line">{p.items.map(i=><option key={i.line} value={i.line}>{i.title} · {i.colour} · {i.units} units</option>)}</select></label> <label>Units to move <input name="quantity" type="number" required min="1" defaultValue="1"/></label> <button className="stagebutton">Create separate package</button></form></details>}
 <details><summary>Tracking history ({p.events.length})</summary>{!p.events.length&&<p>No tracking scans recorded.</p>}
 <ol>{p.events.map(e=><li key={e.event_id}><strong>{e.kind}</strong><br/>Occurred {time(e.occurred_at)}<br/>Received {time(e.received_at)}</li>)}</ol></details></section>;
}
