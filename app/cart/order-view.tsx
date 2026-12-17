import { ShopHeader } from "../shop-header";
import type { ReactNode } from "react";
import { money } from "../../lib/en";
import { remove } from "./actions";
import {
  getCachedFooterCategories,
  getCachedHomeStripItems,
} from "../lib/storefront-nav";
import { StorefrontFooter } from "../storefront-footer";
export type Line = {
  id: string;
  seller: string;
  seller_id: string;
  title: string;
  colour: string;
  units: number;
  price_paise: number;
  shipping_paise: number;
  available?: number;
  unit_discount_paise?: number;
  suborder?: string;
  stage?: string;
  invoice_no?: string;
  credits?: { id: string; number: number; total: number }[];
  invoice?: { issuer: string; issued_at: string; items: Line[]; total_paise: number };
};
export const total = (lines: Line[]) =>
  lines.reduce((n, l) => n + l.units * (l.price_paise + l.shipping_paise), 0);
export async function Shell({
  children,
  home = false,
  query = "",
  footer,
  showFooter = true,
  activeDepartmentSlug = null,
}: {
  children: ReactNode;
  home?: boolean;
  query?: string;
  footer?: ReactNode;
  showFooter?: boolean;
  activeDepartmentSlug?: string | null;
}) {
  const [stripItems, footerCats] = await Promise.all([
    getCachedHomeStripItems(),
    footer === undefined && showFooter ? getCachedFooterCategories() : Promise.resolve(null),
  ]);

  const resolvedFooter =
    footer !== undefined
      ? footer
      : showFooter && footerCats
        ? <StorefrontFooter categories={footerCats} />
        : null;

  return (
    <>
      <ShopHeader
        home={home}
        query={query}
        stripItems={stripItems}
        activeDepartmentSlug={activeDepartmentSlug}
      />
      <main id="main-content" className="orderpage fs-container">
        {children}
      </main>
      {resolvedFooter}
    </>
  );
}
export function Groups({
  lines,
  editable = false,
}: {
  lines: Line[];
  editable?: boolean;
}) {
  const groups = new Map<string, Line[]>();
  for (const l of lines) {
    const key = l.suborder || l.seller_id;
    groups.set(key, [...(groups.get(key) || []), l]);
  }
  return (
    <div>
      {Array.from(groups, ([key, items]) => (
        <section className="parcel" key={key}>
          <p className="eyebrow">Sold by</p>
          <h2>{items[0].seller}</h2>
          {items[0].suborder && (
            <>
              <p>
                Simulated shipment · <b>{items[0].stage}</b>
              </p>
              <small>Seller order · {key.slice(0, 8)}</small>
              <details>
                <summary>Sample invoice DEMO-{items[0].invoice_no}</summary>
                <p><a href={`/documents/invoice/${key}`}>Download sample invoice PDF</a></p>
                <p>Issued by {items[0].invoice?.issuer ?? items[0].seller}</p>
                {items[0].invoice && <small>Issued {new Date(items[0].invoice.issued_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})} · INR</small>}
                {(items[0].invoice?.items ?? items).map((l) => (
                  <p key={l.id}>
                    {l.units} × {l.title} · {l.colour} — {money(total([l]))}{!!l.unit_discount_paise && " (includes "+money(l.unit_discount_paise)+" discount per unit)"}
                  </p>
                ))}
                <b>Invoice total {money(items[0].invoice?.total_paise ?? total(items))}</b>
              </details>
              {items[0].credits?.map(note=><p key={note.id}><a href={`/documents/credit/${note.id}`}>Download sample credit note CN-{note.number} · {money(note.total)}</a></p>)}
            </>
          )}
          {items.map((l) => (
            <div className="lineitem" key={l.id}>
              <div>
                <b>{l.title}</b>
                <p>
                  {l.colour} · Qty {l.units}
                </p>
                <small>
                  {money(l.price_paise)} item + {money(l.shipping_paise)}{" "}
                  shipping per unit
                </small>
                {l.available !== undefined && l.units > l.available && (
                  <p role="alert">Only {l.available} available</p>
                )}
              </div>
              <div>
                <b>{money(total([l]))}</b>
                {editable && (
                  <form action={remove}>
                    <input type="hidden" name="offer" value={l.id} />
                    <button className="textbutton">Remove</button>
                  </form>
                )}
              </div>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
