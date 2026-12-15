import Link from "next/link";
export function ShopHeader({home=false,query=""}:{home?:boolean;query?:string}) {
  return <header className="shopbar">
    <Link className="wordmark" href="/" aria-label="Folio Supply home">Folio<span>Supply</span></Link>
    <form id="catalog-search" className="topsearch" action="/" role="search">
      <input aria-label={home?"Search catalog":"Search the marketplace"} defaultValue={query} name="q" placeholder="Search for products, brands and more"/>
      <button aria-label="Search" title="Search"><span aria-hidden="true">⌕</span></button>
    </form>
    <Link className="cartnav" href="/cart"><span aria-hidden="true">🛒</span> Cart</Link>
  </header>;
}
