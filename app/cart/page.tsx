import Link from "next/link";
import { owner } from "../../lib/session";
import { randomUUID } from "node:crypto";
import { latestAttempt,review } from "../../lib/checkout.mjs";
import { money } from "../../lib/en";
import { Shell, Groups, total } from "./order-view";
import { PaymentForm } from "./payment-form";
export default async function Cart({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const session=await owner();
  const cart=await review(session);
  const attempt=await latestAttempt(session,cart?.id || null);
  const paused=cart?.lines.filter(row=>row.trading_paused).map(row=>row.seller) ?? [];
  const msg = (await searchParams).message;
  return (
    <Shell>
      <Link href="/products/field-notes">← Continue shopping</Link>
      <p className="eyebrow">Checkout / Review</p>
      <h1>Your cart</h1>
      {msg && (
        <p className="notice" role="alert">
          {msg}
        </p>
      )}
      {attempt?.state==="pending" ? <section className="parcel pending-box">
        <h2>Checking your demo payment</h2><p role="status">We received your confirmation for {money(Number(attempt.accepted_paise))}. The payment result is pending.</p>
        <PaymentForm checking><input type="hidden" name="attempt" value={attempt.id}/><button autoFocus className="stagebutton">Check again</button></PaymentForm>
      </section> : attempt?.state==="confirmed" && !cart ? <section className="parcel">
        <h2>Order confirmed</h2><p role="status">Your demo payment of {money(Number(attempt.accepted_paise))} was recorded.</p>
        <Link href={"/orders/"+attempt.basket_id}>Open original receipt</Link>
      </section> : cart?.lines.length ? (
        <div className="ordergrid">
          <Groups lines={cart.lines} editable />
          <aside>
            <h2>Order summary</h2>
            <p>Delivery to Bengaluru</p>
            <hr />
            <div className="sum">
              <b>Delivered total</b>
              <strong>{money(total(cart.lines))}</strong>
            </div>
            {attempt?.detail && <p className="notice" role="alert">{attempt.detail}</p>}
            {paused.length>0 && <p role="status" className="notice">{Array.from(new Set(paused)).join(", ")} has paused sales. Remove the affected items or try again later.</p>}
            <PaymentForm>
              <input type="hidden" name="attempt" value={randomUUID()}/>
              <input type="hidden" name="cart" value={cart.id} />
              <input type="hidden" name="quote" value={cart.quote} />
              <label>
                Demo payment
                <select name="result">
                  <option value="success">Simulate success</option>
                  <option value="delayed">Confirm on status check</option>
                  <option value="decline">Simulate decline</option>
                </select>
              </label>
              <button disabled={paused.length>0} className="buy">Place test order</button>
            </PaymentForm>
            <small>Local simulation. No money moves.</small>
            {!paused.length&&<Link href={"/quotations/"+cart.id}>Review a fixed-price quotation</Link>}
          </aside>
        </div>
      ) : (
        <p>Your cart is empty. Choose an offer to get started.</p>
      )}
    </Shell>
  );
}
