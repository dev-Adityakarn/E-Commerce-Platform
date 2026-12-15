"use server";
import { owner } from "../../../lib/session";
import { refundOne } from "../../../lib/purchase-finance.mjs";
import { revalidatePath } from "next/cache";
export async function refund(form: FormData) {
  const id = String(form.get("order"));
  await refundOne(
    await owner(),
    id,
    String(form.get("line")),
    Number(form.get("previous")),
  );
  revalidatePath("/orders/" + id);
}
