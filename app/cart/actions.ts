"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentAccount } from "../../lib/auth.mjs";
import { owner } from "../../lib/session";
import {
  addItem,
  removeItem,
  acceptAttempt, settleAttempt,
  CheckoutError,
} from "../../lib/checkout.mjs";
export async function add(form: FormData) {
  try {
    const account = await getCurrentAccount();
    await addItem(await owner(true), String(form.get("offer")), account?.id || null);
    revalidatePath("/", "layout");
  } catch (e) {
    if (e instanceof CheckoutError)
      redirect("/cart?message=" + encodeURIComponent(e.message));
    throw e;
  }
  redirect("/cart");
}
export async function remove(form: FormData) {
  await removeItem(await owner(), String(form.get("offer")));
  revalidatePath("/", "layout");
  redirect("/cart");
}
export async function place(form: FormData) {
  const session=await owner();
  try {
    const attempt=await acceptAttempt(session,String(form.get("cart")),String(form.get("attempt")),String(form.get("quote")),String(form.get("result")));
    if(attempt.outcome==="delayed" && attempt.state==="pending") return "/cart";
    const result=await settleAttempt(session,attempt.id);
    if(result.state==="confirmed") return "/orders/"+result.basket_id;
  } catch(error) {
    if(error instanceof CheckoutError) return "/cart?message="+encodeURIComponent(error.message);
    throw error;
  }
  return "/cart";
}
export async function checkAttempt(form:FormData) {
  const attempt=await settleAttempt(await owner(),String(form.get("attempt")));
  return attempt.state==="confirmed" ? "/orders/"+attempt.basket_id : "/cart";
}
