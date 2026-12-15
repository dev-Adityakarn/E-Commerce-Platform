import { buyerFinance } from "../../../lib/purchase-finance.mjs";
import { refund } from "./actions";
import Link from "next/link";
import { notFound } from "next/navigation";
import { owner } from "../../../lib/session";
import { receipt } from "../../../lib/checkout.mjs";
import { money } from "../../../lib/en";
import { Shell, Groups, total } from "../../cart/order-view";
export default async function Confirmation({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/.test(id)) notFound();
  const lines = await receipt(await owner(), id);
  if (!lines.length) notFound();
  const finance = await buyerFinance(await owner(), id);
  const returned = finance.reduce(
    (n, l) => n + l.refunded * Number(l.unit_total),
    0,
  );
  return (
    <Shell>
      <p className="eyebrow">Test order · {id.slice(0, 8)}</p>
      <h1>Order confirmed</h1>
      <p>
        Each seller fulfills a separate delivery group. Shipment updates appear
        below.
      </p>
      <div className="ordergrid confirmation">
        <Groups lines={lines} />
        <aside>
          <h2>Payment summary</h2>
          <p>Local demo payment accepted</p>
          <hr />
          <div className="sum">
            <b>Total paid</b>
            <strong>{money(total(lines))}</strong>
          </div>
          {returned > 0 && (
            <>
              <p>Refunded {money(returned)}</p>
              <div className="sum">
                <b>Net payment</b>
                <strong>{money(total(lines) - returned)}</strong>
              </div>
            </>
          )}
          <details className="refund">
            <summary>Simulate a refund</summary>
            <p>
              Refund one unit, including its shipping. Inventory stays reserved.
            </p>
            {finance.map((l) => (
              <form key={l.id} action={refund}>
                <p>
                  {l.seller_name} · {l.title} · {l.colour}
                </p>
                <input type="hidden" name="order" value={id} />
                <input type="hidden" name="line" value={l.id} />
                <input type="hidden" name="previous" value={l.refunded} />
                <button
                  className="stagebutton"
                  disabled={l.refunded >= l.units}
                >
                  {l.refunded >= l.units
                    ? "Fully refunded"
                    : "Refund " + money(Number(l.unit_total))}
                </button>
              </form>
            ))}
          </details>
          <Link href="/">Continue shopping</Link>
        </aside>
      </div>
    </Shell>
  );
}
