import {settlementLines} from "../../../lib/quote-discount.mjs";
import Link from "next/link";
import {notFound} from "next/navigation";
import {owner} from "../../../lib/session";
import {quotationHistory,review} from "../../../lib/checkout.mjs";
import {Shell,Groups,total,type Line} from "../../cart/order-view";
import {money} from "../../../lib/en";
import {accept,issue} from "../actions";
const time=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
export default async function Quotation({params,searchParams}:{params:Promise<{basket:string}>;searchParams:Promise<{message?:string}>}){
  const {basket}=await params;
  if(!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(basket)) notFound();
  const session=await owner(), history=await quotationHistory(session,basket);
  const current=history[0],message=(await searchParams).message;
  if(!current && (await review(session))?.id!==basket) notFound();
  return <Shell><Link href="/cart">← Return to cart</Link><h1>Your quotation</h1>
    {message && <p role="alert" className="notice">{message}</p>}
    {current && <section className="parcel"><h2>Revision {current.revision}</h2>
      <p>Delivered total · INR <strong>{money(total(settlementLines(current.lines)))}</strong></p>
      <p>Delivery to Bengaluru. Valid until {time.format(current.expires_at)} IST.</p>
      <p>Item prices are fixed for this revision. Stock is not reserved. Availability and delivery terms are checked when you accept.</p>
      <a href={`/documents/quote/${current.id}`}>Download sample quotation PDF</a><Groups lines={current.lines}/>
      {current.discount_policy==="demo_one_percent" && <p>Demo item discount · −{money(total(current.lines)-total(settlementLines(current.lines)))}</p>}
      {current.lines.map((l:Line & {eta_min:number;eta_max:number;condition:string})=><p key={l.id}>{l.title} · {l.colour} · {l.condition.replace("_"," ")} · {l.eta_min}–{l.eta_max} business days</p>)}
      {current.purchase_id ? <Link href={"/orders/"+current.purchase_id}>Open original receipt</Link> :
        current.closed ? <p>Cart already ordered.</p> : current.expired ? <p role="status">This quotation expired. Request a new revision below.</p> :
        <form action={accept}><input type="hidden" name="basket" value={basket}/><input type="hidden" name="revision" value={current.id}/><button className="buy">Accept quote and place test order</button></form>}
    </section>}
    {!current?.closed && <form action={issue}><input type="hidden" name="basket" value={basket}/><input type="hidden" name="previous" value={current?.id||""}/><label className="quote-discount"><input type="checkbox" name="discount" value="yes" defaultChecked={current?.discount_policy==="demo_one_percent"}/> Apply demo 1% item discount (items ₹1 and up)</label><button className="stagebutton">{current?"Request new revision":"Get quotation"}</button></form>}
    {history.length>1 && <section><h2>Quotation history</h2>{history.slice(1).map(q=><details key={q.id} className="parcel"><summary>Revision {q.revision} · Superseded · {money(total(settlementLines(q.lines)))}</summary><p>Issued {time.format(q.issued_at)} IST</p><a href={`/documents/quote/${q.id}`}>Download revision {q.revision} PDF</a><Groups lines={q.lines}/></details>)}</section>}
  </Shell>;
}
