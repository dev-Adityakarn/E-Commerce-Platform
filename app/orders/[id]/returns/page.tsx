import Link from "next/link";
import {notFound} from "next/navigation";
import {owner} from "../../../../lib/session";
import {buyerReturns} from "../../../../lib/returns.mjs";
import {Shell} from "../../../cart/order-view";
import {ReturnItem} from "../../../return-item";
export default async function Returns({params,searchParams}:{params:Promise<{id:string}>,searchParams:Promise<{message?:string}>}){
 const {message}=await searchParams;
 const {id}=await params;if(!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))notFound();
 const rows=await buyerReturns(await owner(),id);if(!rows.length)notFound();
 return <Shell><Link href={"/orders/"+id}>← Receipt</Link><p className="eyebrow">Returns simulator</p><h1>Returns and refunds</h1>{message&&<p className="notice" role="status">{message}</p>}{rows.map(l=><ReturnItem key={l.id} item={l}/>)}</Shell>;
}
