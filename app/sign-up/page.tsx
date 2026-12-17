import { redirect } from "next/navigation";
import { getCurrentAccount } from "../../lib/auth.mjs";
import { getViewerState } from "../../lib/viewer.mjs";
import { Shell } from "../cart/order-view";
import { SignUpClient } from "./signup-client";

export const metadata = {
  title: "Create account",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function sanitizeNext(nextParam?: string) {
  if (!nextParam || typeof nextParam !== "string") return "/";
  if (!nextParam.startsWith("/") || nextParam.startsWith("//")) return "/";
  return nextParam;
}

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const safeNext = sanitizeNext(next);
  const [account, viewer] = await Promise.all([getCurrentAccount(), getViewerState()]);
  if (account) {
    redirect(safeNext);
  }

  return (
    <Shell>
      <SignUpClient siteName={viewer.siteName} nextUrl={safeNext} />
    </Shell>
  );
}
