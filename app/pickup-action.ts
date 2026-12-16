"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {owner} from "../lib/session";
import {pickup,sampleEvidence} from "../lib/pickups.mjs";
export async function updatePickup(form:FormData){
 const order=String(form.get("order")),action=String(form.get("action"));let msg;
 try{
 const changed=await pickup({action,order,parcel:String(form.get("parcel")),line:String(form.get("line")),ordinal:Number(form.get("ordinal")),revision:Number(form.get("revision")),slot:String(form.get("slot")),owner:await owner(),token:(await cookies()).get("folio_staff")?.value,evidence:form.has("sample")?{mime:"text/plain",bytes:Buffer.from(sampleEvidence)}:null});
 msg=changed?"Pickup updated.":"Already recorded.";
 }catch(e){msg=e instanceof Error&&!("code" in e)?e.message:"Refresh the return and try again.";}
 redirect((action==="Booked"?"/orders/"+encodeURIComponent(order)+"/returns":"/work/returns")+"?message="+encodeURIComponent(msg));
}
