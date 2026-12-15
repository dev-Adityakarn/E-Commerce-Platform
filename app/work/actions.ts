"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { redeem, advance } from "../../lib/work.mjs";
export async function login(form: FormData) {
  const token = await redeem(String(form.get("code")));
  if (!token) redirect("/work/sign-in?invalid=1");
  (await cookies()).set("folio_staff", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.COOKIE_HTTPS === "true",
    path: "/work",
    maxAge: 3600,
  });
  redirect("/work");
}
export async function move(form: FormData) {
  const id = String(form.get("id"));
  const token = (await cookies()).get("folio_staff")?.value;
  if (
    !/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id) ||
    !(await advance(token, id, String(form.get("stage"))))
  )
    redirect("/work?stale=1");
  redirect("/work");
}
export async function logout() {
  (await cookies()).set("folio_staff", "", { path: "/work", maxAge: 0 });
  redirect("/work/sign-in");
}
