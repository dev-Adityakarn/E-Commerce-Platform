"use server";
import {cookies} from "next/headers";
import {redirect} from "next/navigation";
import {handleHelp} from "../../../lib/parcels.mjs";
export async function updateHelp(form:FormData){
 const changed=await handleHelp((await cookies()).get("folio_staff")?.value,String(form.get("package")),String(form.get("action")));
 redirect("/work/parcels?message="+encodeURIComponent(changed?"Support case updated.":"Case changed. Review the current owner and status."));
}
export async function split(form:FormData){
 const {splitPackage}=await import("../../../lib/parcels.mjs");
 let message="Package split. Review both allocations before recording scans.";
 try{await splitPackage((await cookies()).get("folio_staff")?.value,String(form.get("package")),String(form.get("line")),Number(form.get("quantity")));}
 catch(e){message=e instanceof Error?e.message:"Split unavailable.";}
 redirect("/work/parcels?message="+encodeURIComponent(message));
}
