"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { editLive, MarketError } from "../../../lib/market.mjs";
export async function save(f: FormData) {
  try {
    await editLive(
      (await cookies()).get("folio_staff")?.value,
      Object.fromEntries(f),
    );
  } catch (e) {
    if (e instanceof MarketError)
      redirect("/work/offers?error=" + encodeURIComponent(e.message));
    throw e;
  }
  redirect("/work/offers?saved=1");
}
