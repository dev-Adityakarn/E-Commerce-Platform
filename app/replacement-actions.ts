"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {owner} from "../lib/session";
import {replacement} from "../lib/replacements.mjs";
export async function replaceUnit(form:FormData){
 const step=Number(form.get("step")),order=String(form.get("order"));
 const buyer=step===1||step===6;
 let msg;
 try{
  const changed=await replacement({step,order,owner:buyer?await owner():null,token:(await cookies()).get("folio_staff")?.value,
   parcel:String(form.get("parcel")),line:String(form.get("line")),ordinal:Number(form.get("ordinal")),warehouse:String(form.get("warehouse"))});
  msg=changed?"Replacement updated.":"Already recorded.";
 }catch(e){msg=e instanceof Error&&!(e as {code?:string}).code?e.message:"Unable to record the update. Refresh and try again.";}
 redirect((buyer?"/orders/"+encodeURIComponent(order)+"/returns":"/work/returns")+"?message="+encodeURIComponent(msg));
}
