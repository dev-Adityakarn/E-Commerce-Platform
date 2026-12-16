"use server";
import {owner} from "../lib/session";
import {redirect} from "next/navigation";
import {cancelUnit} from "../lib/cancellations.mjs";
export async function cancel(form:FormData){
 const id=String(form.get("order"));
 let message;
 try{message=await cancelUnit(await owner(),id,String(form.get("package")),String(form.get("line")),Number(form.get("ordinal")))?"Unit cancelled. Your sample credit note is available on the receipt.":"This unit was already cancelled.";}
 catch(e){message=e instanceof Error&&!("code" in e)?e.message:"Cancellation unavailable. Refresh the order.";}
 redirect("/orders/"+encodeURIComponent(id)+"/returns?message="+encodeURIComponent(message));
}
