"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { draft, transition, ListingError } from "../../../lib/listings.mjs";
export async function save(form: FormData) {
  const token = (await cookies()).get("folio_staff")?.value;
  try {
    if (form.get("target"))
      await transition(
        token,
        String(form.get("id")),
        String(form.get("target")),
      );
    else await draft(token, Object.fromEntries(form.entries()));
  } catch (e) {
    if (e instanceof ListingError)
      redirect("/work/catalog?error=" + encodeURIComponent(e.message));
    throw e;
  }
  redirect("/work/catalog");
}
