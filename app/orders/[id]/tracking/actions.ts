"use server";
import {owner} from "../../../../lib/session";
import {openHelp} from "../../../../lib/parcels.mjs";
import {revalidatePath} from "next/cache";
export async function requestHelp(form:FormData){
 const order=String(form.get("order"));
 await openHelp(await owner(),order,String(form.get("package")));
 revalidatePath("/orders/"+order+"/tracking");
}
