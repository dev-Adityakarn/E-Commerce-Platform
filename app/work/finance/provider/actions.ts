"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {enroll} from "../../../../lib/provider.mjs";
export async function submit(form:FormData){
 let message;
 try{
 const changed=await enroll((await cookies()).get("folio_staff")?.value,String(form.get("seller")),Number(form.get("revision")),String(form.get("action")));
 message=changed?"Status updated.":"This application changed. Review the latest status.";
 }catch{message="Action unavailable for this account or application.";}
 redirect("/work/finance/provider?message="+encodeURIComponent(message));
}
