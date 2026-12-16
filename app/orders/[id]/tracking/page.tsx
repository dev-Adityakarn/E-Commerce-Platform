import Link from "next/link";
import {notFound} from "next/navigation";
import {owner} from "../../../../lib/session";
import {buyerPackages} from "../../../../lib/parcels.mjs";
import {Shell} from "../../../cart/order-view";
import {PackageView} from "../../../package-view";
export default async function Tracking({params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id))notFound();
 const rows=await buyerPackages(await owner(),id);if(!rows.length)notFound();
 return <Shell><Link href={"/orders/"+id}>← Order receipt</Link><p className="eyebrow">Delivery simulator</p><h1>Track your packages</h1>
 <p>{rows.length} {rows.length===1?"package":"packages"} in this order · {rows.filter(p=>p.status==="Delivered").length} delivered</p><div className="packagegrid">{rows.map(p=><PackageView key={p.id} parcel={p}/>)}</div></Shell>;
}
