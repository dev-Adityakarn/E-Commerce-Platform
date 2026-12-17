import { validateResetToken } from "../../lib/auth.mjs";
import { Shell } from "../cart/order-view";
import { ResetClient } from "./reset-client";

export const metadata = {
  title: "Choose new password",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const rawToken = typeof token === "string" ? token : "";
  const valid = rawToken ? await validateResetToken(rawToken) : false;

  return (
    <Shell>
      <ResetClient token={rawToken} valid={valid} />
    </Shell>
  );
}
