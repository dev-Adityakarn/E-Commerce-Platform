import {notFound} from "next/navigation";
import {owner} from "../../../../lib/session";
import {buyerPackages} from "../../../../lib/parcels.mjs";
import {buyerReturns} from "../../../../lib/returns.mjs";
import {supportDesk} from "../../../../lib/support.mjs";
import {Shell} from "../../../cart/order-view";
import {Cases} from "../../../support-cases";
import {supportAction} from "../../../support-actions";
export default async function Help({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{message?:string}>}){
 const {id}=await params;if(!/^[a-f0-9-]{36}$/.test(id))notFound();
 const buyer=await owner(),packages=await buyerPackages(buyer,id);if(!packages.length)notFound();
 const desk=await supportDesk({order:id,owner:buyer,token:null});if(!desk)notFound();
 const lines=await buyerReturns(buyer,id),msg=(await searchParams).message;
 return <Shell><a href={"/orders/"+id}>← Receipt</a><p className="eyebrow">Support simulator</p><h1>Order help</h1>{msg&&<p role="status" className="notice">{msg}</p>}<Cases desk={desk} order={id}/>
 <h2>Request help</h2>{packages.map(p=><section className="parcel" key={p.id}><p className="eyebrow">{p.seller_name} · Delivery {p.invoice_no}</p><h3>Package {p.sequence} · {p.status}</h3>
 {[{label:"Package",line:"",n:0},...lines.flatMap(l=>l.allocations.filter((u:{parcel:string})=>u.parcel===p.id).map((u:{n:number})=>({label:l.title+" · Unit "+u.n,line:l.id,n:u.n})))].filter(x=>!desk.rows.some(t=>t.package_id===p.id&&(t.line_id??"")===x.line&&(!x.line||t.ordinal===x.n))).map(x=><details key={x.line+x.n}><summary>{x.label} help</summary><form action={supportAction}><input type="hidden" name="order" value={id}/><input type="hidden" name="parcel" value={p.id}/>{x.line&&<><input type="hidden" name="line" value={x.line}/><input type="hidden" name="ordinal" value={x.n}/></>}<label>Describe the issue using demo details <input required name="message" maxLength={320}/></label> <button name="action" value="Open" className="stagebutton">Request help</button></form></details>)}</section>)}</Shell>;
}
