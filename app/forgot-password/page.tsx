import { Shell } from "../cart/order-view";
import { ForgotClient } from "./forgot-client";

export const metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};

export default function ForgotPasswordPage() {
  return (
    <Shell>
      <ForgotClient />
    </Shell>
  );
}
