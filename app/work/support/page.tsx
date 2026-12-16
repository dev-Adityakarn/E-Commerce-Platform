import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {supportDesk} from "../../../lib/support.mjs";
import {Shell} from "../../cart/order-view";
import {Cases} from "../../support-cases";
import {supportAction} from "../../support-actions";
export default async function Support({searchParams}:{searchParams:Promise<{message?:string}>}){
 const desk=await supportDesk({token:(await cookies()).get("folio_staff")?.value,owner:null,order:null});if(!desk)notFound();const msg=(await searchParams).message;
 return <Shell><a href="/work">← Work queue</a><p className="eyebrow">Support simulator · {desk.actor.id}</p><h1>{desk.actor.role==="return_support"?"Platform review":"Seller support"}</h1>{msg&&<p className="notice" role="status">{msg}</p>}{desk.actor.role==="return_support"&&<form action={supportAction}><button name="action" value="Age" className="stagebutton">Route cases older than 24 hours</button></form>}<Cases desk={desk}/></Shell>;
}
