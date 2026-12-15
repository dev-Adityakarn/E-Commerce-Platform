"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  evolveTemplate,
  correctProduct,
  MarketError,
} from "../../../lib/market.mjs";
export async function update(form: FormData) {
  const x = Object.fromEntries(form) as Record<string, string>,
    token = (await cookies()).get("folio_staff")?.value;
  try {
    if (x.task === "evolve")
      await evolveTemplate(token, x.id, x.version, x.key, x.type, x.choices);
    else
      await correctProduct(
        token,
        x.id,
        x.version,
        x.target,
        Object.fromEntries(
          Object.entries(x)
            .filter(([k]) => k.startsWith("attr:"))
            .map(([k, v]) => [k.slice(5), v]),
        ),
      );
  } catch (e) {
    if (e instanceof MarketError)
      redirect("/work/templates?error=" + encodeURIComponent(e.message));
    throw e;
  }
  redirect("/work/templates");
}
