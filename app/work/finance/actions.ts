"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {changeBatch,schedulePolicy} from "../../../lib/settlements.mjs";
export async function submit(form:FormData){
 const token=(await cookies()).get("folio_staff")?.value;
 let message;
 try{
   if(form.get("action")==="policy"){
     await schedulePolicy(token,String(form.get("effective"))+"Z",String(form.get("reason")));
     message="Commission schedule saved.";
   }else{
     const changed=await changeBatch(token,String(form.get("sale")),Number(form.get("version")),String(form.get("action")));
     message=changed?"Batch updated.":"The batch changed. Review its current status.";
   }
 }catch(error){message=error instanceof Error && error.message==="Seller needs simulated payout approval"?"Seller needs simulated payout approval. Open Payout eligibility and reconciliation.":"Action unavailable. Check your permissions, values and current batch status.";}
 redirect("/work/finance?message="+encodeURIComponent(message));
}
