import {cookies} from "next/headers";
import {notFound} from "next/navigation";
import {returnDesk} from "../../../lib/returns.mjs";
import {Shell} from "../../cart/order-view";
import {ReturnItem} from "../../return-item";
export default async function Returns({searchParams}:{searchParams:Promise<{message?:string}>}){
 const desk=await returnDesk((await cookies()).get("folio_staff")?.value);if(!desk)notFound();
 const msg=(await searchParams).message;
 return <Shell><p className="eyebrow">Returns simulator · {desk.actor.id}</p><h1>{desk.actor.role==="return_support"?"Refund cases":"Warehouse returns"}</h1>
 <p><a href="/work/support">Support conversations</a></p>{msg&&<p role="status" className="notice">{msg}</p>}{!desk.rows.length&&<p>No items in this queue.</p>}
 {desk.rows.map(l=><ReturnItem key={l.id} item={l} actor={desk.actor} warehouses={desk.warehouses}/>)}</Shell>;
}
