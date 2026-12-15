"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {openPeriod,stepPeriod,receiptHold} from "../../../../lib/periods.mjs";
export async function submitPeriod(form:FormData){
 const token=(await cookies()).get("folio_staff")?.value,action=String(form.get("action"));
 let message;
 try{
 if(action==="hold" || action==="release"){await receiptHold(token,String(form.get("invoice")),action==="hold",String(form.get("reason")));message=action==="hold"?"Receipt held.":"Receipt released.";}
 else if(action==="open"){await openPeriod(token,String(form.get("seller")),String(form.get("cutoff"))+"Z");message="Period prepared.";}
 else message=(await stepPeriod(token,String(form.get("id")),Number(form.get("revision")),action,String(form.get("reference")??"")))?"Review the updated period.":"Already processed. Review the current revision.";
 }catch(e){
 const allowed=["Seller needs simulated payout approval","External seller invoice required","No delivered receipts by this cutoff","Period already claimed or cutoff too early","Use a past cutoff","Single-order batch is open","Payment reference mismatch","Independent approval required"];
 message=e instanceof Error&&allowed.includes(e.message)?e.message:"Action unavailable. Check the period and your role.";
 }
 redirect("/work/finance/periods?message="+encodeURIComponent(message));
}
