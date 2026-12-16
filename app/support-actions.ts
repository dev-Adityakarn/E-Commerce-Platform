"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {owner} from "../lib/session";
import {openTicket,routeAged,updateTicket} from "../lib/support.mjs";
export async function supportAction(f:FormData){
 const order=String(f.get("order")||""),action=String(f.get("action")),token=(await cookies()).get("folio_staff")?.value;let msg;
 try{
 if(action==="Age"){msg=(await routeAged(token))+" cases routed to platform review.";}
 else{
 const buyer=order?await owner():null,note=String(f.get("message")||"");
 const changed=action==="Open"?await openTicket(buyer,order,String(f.get("parcel")),f.get("line")||null,f.has("ordinal")?Number(f.get("ordinal")):null,note):
 await updateTicket({owner:buyer,token:order?null:token,id:String(f.get("id")),revision:Number(f.get("revision")),action,message:note});
 msg=changed?"Case updated.":"Already recorded. See the conversation.";
 }
 }catch(e){msg=e instanceof Error&&!("code" in e)?e.message:"Unable to update this case.";}
 redirect((order?"/orders/"+encodeURIComponent(order)+"/help":"/work/support")+"?message="+encodeURIComponent(msg));
}
