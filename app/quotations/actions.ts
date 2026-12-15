"use server";
import {redirect} from "next/navigation";
import {owner} from "../../lib/session";
import {CheckoutError,convertQuotation,issueQuotation} from "../../lib/checkout.mjs";
export async function issue(form:FormData){
  const basket=String(form.get("basket")), previous=String(form.get("previous")||"")||null;
  let target="/quotations/"+encodeURIComponent(basket);
  try {await issueQuotation(await owner(),basket,previous,form.get("discount")==="yes");}
  catch(e){if(!(e instanceof CheckoutError)) throw e;target+="?message="+encodeURIComponent(e.message);}
  redirect(target);
}
export async function accept(form:FormData){
  const basket=String(form.get("basket"));
  let target;
  try {target="/orders/"+await convertQuotation(await owner(),basket,String(form.get("revision")));}
  catch(e){if(!(e instanceof CheckoutError))throw e;target="/quotations/"+encodeURIComponent(basket)+"?message="+encodeURIComponent(e.message);}
  redirect(target);
}
