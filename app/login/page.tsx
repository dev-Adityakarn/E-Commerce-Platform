import { redirect } from "next/navigation";
import { getCurrentAccount } from "../../lib/auth.mjs";
import { getViewerState } from "../../lib/viewer.mjs";
import { Shell } from "../cart/order-view";
import { LoginClient } from "./login-client";

export const metadata = {
  title: "Sign in",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

function sanitizeNext(nextParam?: string) {
  if (!nextParam || typeof nextParam !== "string") return "/";
  if (!nextParam.startsWith("/") || nextParam.startsWith("//")) return "/";
  return nextParam;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  const safeNext = sanitizeNext(next);
  const [account, viewer] = await Promise.all([getCurrentAccount(), getViewerState()]);
  if (account) {
    redirect(safeNext);
  }

  return (
    <Shell>
      <LoginClient
        siteName={viewer.siteName}
        nextUrl={safeNext}
        resetSuccess={reset === "1"}
      />
    </Shell>
  );
}
