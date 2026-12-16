"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {returnAction} from "../../../lib/returns.mjs";
export async function change(form:FormData){
 let msg;
 try{
 const changed=await returnAction((await cookies()).get("folio_staff")?.value,String(form.get("line")),String(form.get("action")),
 {warehouse:String(form.get("warehouse")??""),ordinal:Number(form.get("ordinal"))});
 msg=changed?"Return updated.":"Already recorded.";
 }catch{msg="Action unavailable. Check the item, warehouse and current handler.";}
 redirect("/work/returns?message="+encodeURIComponent(msg));
}
