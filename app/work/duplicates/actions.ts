"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  recordIdentity,
  proposeDuplicate,
  decideDuplicate,
  MarketError,
} from "../../../lib/market.mjs";
export async function review(f: FormData) {
  const x = Object.fromEntries(f) as Record<string, string>,
    t = (await cookies()).get("folio_staff")?.value;
  try {
    switch (x.task) {
      case "identity":
        await recordIdentity(t, x.id, x.maker, x.model, x.pack);
        break;
      case "propose":
        await proposeDuplicate(t, x.source, x.target, x.reason);
        break;
      case "approve":
      case "decline":
        await decideDuplicate(t, x.id, x.task === "approve");
        break;
      default:
        throw new MarketError("Unknown review action.");
    }
  } catch (e) {
    if (e instanceof MarketError)
      redirect("/work/duplicates?error=" + encodeURIComponent(e.message));
    throw e;
  }
  redirect("/work/duplicates");
}
