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
  const collected=finance.reduce((sum,l)=>sum+Number(l.exchange_collected),0);
  const exchangeRefund=finance.reduce((sum,l)=>sum+Number(l.exchange_refunded),0);
  const returned = finance.reduce(
    (n, l) => n + l.refunded * Number(l.unit_total),
    0,
  );
  return (
    <Shell>
      <p className="eyebrow">Test order · {id.slice(0, 8)}</p>
      <h1>Order confirmed</h1><p><Link href={"/orders/"+id+"/help"}>Get help with this order</Link></p>
      <p><Link href={`/orders/${id}/returns`}>Returns and refunds</Link> · Cancel an eligible unit before dispatch</p>
      <p><Link href={`/orders/${id}/tracking`}>Track your packages</Link></p>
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
            <b>{collected||exchangeRefund?"Original payment":"Total paid"}</b>
            <strong>{money(total(lines))}</strong>
          </div>
          {(returned>0||collected>0||exchangeRefund>0) && (
            <>
              {returned>0&&<p>Refunded {money(returned)}</p>}{collected>0&&<p>Exchange collection {money(collected)}</p>}{exchangeRefund>0&&<p>Exchange refund {money(exchangeRefund)}</p>}
              <div className="sum">
                <b>Net payment</b>
                <strong>{money(total(lines) - returned + collected - exchangeRefund)}</strong>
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
                  disabled={l.return_pending || l.refunded >= l.units}
                >
                  {l.return_pending ? "Return refund in progress" : l.refunded >= l.units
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
