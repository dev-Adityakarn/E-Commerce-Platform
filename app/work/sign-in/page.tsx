import { Shell } from "../../cart/order-view";
import { login } from "../actions";
export default async function SignIn({
  searchParams,
}: {
  searchParams: Promise<{ invalid?: string }>;
}) {
  return (
    <Shell>
      <p className="eyebrow">Staff access</p>
      <h1>Work queue</h1>
      <form className="parcel signin" action={login}>
        <label>
          One-time access code
          <input
            name="code"
            type="password"
            autoComplete="one-time-code"
            required
          />
        </label>
        {(await searchParams).invalid && (
          <p role="alert">Code expired or already used.</p>
        )}
        <button className="buy">Sign in</button>
      </form>
    </Shell>
  );
}
