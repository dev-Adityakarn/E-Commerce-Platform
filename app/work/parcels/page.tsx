import Link from "next/link";
import {notFound} from "next/navigation";
import {cookies} from "next/headers";
import {account} from "../../../lib/work.mjs";
import {staffPackages} from "../../../lib/parcels.mjs";
import {Shell} from "../../cart/order-view";
import {PackageView} from "../../package-view";
export default async function Parcels({searchParams}:{searchParams:Promise<{message?:string}>}){
 const {message}=await searchParams;
 const token=(await cookies()).get("folio_staff")?.value,rows=await staffPackages(token);if(!rows)notFound();
 return <Shell><Link href="/work">← Fulfillment queue</Link><p className="eyebrow">Delivery simulator</p><h1>Packages and support</h1>
 {message&&<p role="status">{message}</p>}{!rows.length&&<p>No packages for your store yet.</p>}{rows.map(p=><PackageView key={p.id} parcel={p} staff={account(token)??undefined}/>)}</Shell>;
}
