"use client";
import Link from "next/link";
import { ShopHeader } from "../../shop-header";
import { AddToCartForm } from "../../components/add-to-cart-button";
import type { NavDepartmentItem } from "../../components/department-tabs";
import type { HomeStripItem } from "../../components/home-category-strip";
import { useState } from "react";
import type { Listing } from "../../../lib/catalog";
import { copy as t, money } from "../../../lib/en";
export default function ProductView({
  name,
  description,
  listings,
  origin,
  initialVariant,
  breadcrumbs = [],
  stripItems = [],
  departments = [],
  activeDepartmentSlug = null,
}: {
  name: string;
  description: string;
  listings: Listing[];
  origin: string;
  initialVariant?: string;
  breadcrumbs?: { name: string; href: string }[];
  stripItems?: HomeStripItem[];
  departments?: NavDepartmentItem[];
  activeDepartmentSlug?: string | null;
}) {
  const [id, select] = useState((listings.find(o=>o.variant===initialVariant)||listings[0]).id);
  const current = listings.find((o) => o.id === id)!;
  const variants = listings.filter(
    (o, i) => listings.findIndex((v) => v.variant === o.variant) === i,
  );
  const offers = listings.filter((o) => o.variant === current.variant);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({"@context":"https://schema.org","@type":"Product",name,description,url:origin,offers:offers.map(o=>({"@type":"Offer",price:((o.price+o.shipping)/100).toFixed(2),priceCurrency:"INR",seller:{"@type":"Organization",name:o.seller},availability:"https://schema.org/"+(o.stock?"InStock":"OutOfStock")}))}).replace(/</g,"\\u003c")}} />
      <ShopHeader
        stripItems={stripItems}
        departments={departments}
        activeDepartmentSlug={activeDepartmentSlug}
      />
      <main id="main-content" className="orderpage fs-container">
        <nav className="crumb" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          {breadcrumbs.length > 0 ? (
            breadcrumbs.map((b) => (
              <span key={b.href}>
                {" / "}
                <Link href={b.href}>{b.name}</Link>
              </span>
            ))
          ) : (
            <span> / {t.department} / {t.category}</span>
          )}
          <span> / <span aria-current="page">{name}</span></span>
        </nav>
        <div className="layout">
          <div
            className={"studio " + current.variant}
            role="img"
            aria-label={t.art + " · " + current.colour}
          >
            <div className="cover">
              <div className="bookname">
                Fieldwork<small>NOTEBOOK</small>
              </div>
              <div className="stamp">ƒ</div>
              <div className="bookfoot">FOLIO SUPPLY　 /　 A5</div>
            </div>
            <div className="caption">
              {t.edition}　 /　{current.colour.toUpperCase()}
            </div>
          </div>
          <section>
            <p className="eyebrow">{t.series}</p>
            <h1>{name}</h1>
            <strong className="headline-price">{money(current.price+current.shipping)} <small>delivered</small></strong>
            <p className="spec">{t.spec}</p>
            <p className="desc">{description}</p>
            <fieldset>
              <legend>{t.cover}</legend>
              <div className="swatches">
                {variants.map((v) => (
                  <label key={v.id}>
                    <input
                      type="radio"
                      name="colour"
                      checked={v.variant === current.variant}
                      onChange={() => {
                        select(v.id);
                        const url=new URL(window.location.href);
                        url.searchParams.set("variant",v.variant);
                        window.history.replaceState(null,"",url);
                      }}
                    />
                    <span>
                      <i className={v.variant} />
                      {v.colour}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <fieldset className="comparison">
              <legend>{t.compare}</legend>
              <p>{t.intro}</p>
              {offers.map((o) => (
                <label className="row" key={o.id}>
                  <input
                    type="radio"
                    name="seller"
                    checked={id === o.id}
                    onChange={() => select(o.id)}
                  />
                  <span className="seller">
                    <strong>{o.seller}</strong>
                    <small>
                      {t[o.kind]} · {t[o.condition]}
                    </small>
                  </span>
                  <span className="amount">
                    <b>{money(o.price + o.shipping)}</b>
                    <small>{o.stock ? t.eta(o.low, o.high) : t.sold}</small>
                  </span>
                </label>
              ))}
            </fieldset>
            <section className="receipt" aria-live="polite" aria-atomic="true">
              <p className="eyebrow">{t.summary}</p>
              <div>
                <b>{current.seller}</b>
                <strong>{money(current.price + current.shipping)}</strong>
              </div>
              <small>
                {t.item} {money(current.price)} +{" "}
                {current.shipping
                  ? t.shipping + " " + money(current.shipping)
                  : t.free}
              </small>
              <hr />
              <div>
                <span>{current.stock ? t.units(current.stock) : t.sold}</span>
                <span>
                  {current.stock ? t.eta(current.low, current.high) : t.noEta}
                </span>
              </div>
            </section>
            <AddToCartForm offerId={id} disabled={!current.stock} />
          </section>
        </div>
      </main>
    </>
  );
}
