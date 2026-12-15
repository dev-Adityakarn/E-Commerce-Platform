"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import {
  category,
  sharedProduct,
  saveOffer,
  moderate,
  importOffers,
  MarketError,
} from "../../../lib/market.mjs";
const token = async () => (await cookies()).get("folio_staff")?.value;
export async function act(f: FormData) {
  const t = await token(),
    x = Object.fromEntries(f) as Record<string, string>;
  try {
    switch (x.action) {
      case "Category":
        await category(t, x.name, x.parent, x.keys);
        break;
      case "Product":
        await sharedProduct(
          t,
          x.category,
          x.name,
          x.description,
          x.variant,
          Object.fromEntries(
            Object.entries(x)
              .filter(([k]) => k.startsWith("attr:"))
              .map(([k, v]) => [k.slice(5), v]),
          ),
        );
        break;
      case "Save":
        await saveOffer(t, x);
        break;
      default:
        await moderate(t, x.id, x.revision, x.action, x.reason);
    }
  } catch (e) {
    const msg =
      e instanceof MarketError
        ? e.message
        : (e as { code?: string }).code === "23505"
          ? "This name is already in use."
          : null;
    if (!msg) throw e;
    redirect(
      "/work/market?error=" +
        encodeURIComponent(msg) +
        (x.category ? "&category=" + encodeURIComponent(x.category) : ""),
    );
  }
  redirect("/work/market");
}
export async function bulk(
  _state: { row: number; status: string }[],
  form: FormData,
) {
  try {
    const results = await importOffers(
      await token(),
      JSON.parse(String(form.get("rows"))),
    );
    revalidatePath("/work/market");
    return results;
  } catch (e) {
    if (e instanceof SyntaxError || e instanceof MarketError)
      return [
        {
          row: 0,
          status:
            e instanceof SyntaxError
              ? "Enter a JSON array of rows."
              : e.message,
        },
      ];
    throw e;
  }
}
