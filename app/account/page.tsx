import { redirect } from "next/navigation";
import { getViewerState } from "../../lib/viewer.mjs";
import { Shell } from "../cart/order-view";
import { AccountClient } from "./account-client";

export const metadata = {
  title: "Your Account",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const viewer = await getViewerState();
  if (!viewer.account) {
    redirect("/login?next=/account");
  }

  return (
    <Shell>
      <AccountClient initialAccount={viewer.account} />
    </Shell>
  );
}
