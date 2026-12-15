import type { Metadata } from "next";
export function siteUrl(path: string) {
  const origin = new URL(process.env.STOREFRONT_ORIGIN || "http://localhost:3000");
  if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash)
    throw Error("STOREFRONT_ORIGIN must be an HTTP(S) origin.");
  return origin.origin + path;
}
export function publicPage(title:string,path:string,description?:string): Metadata {
  return {title:title+" · Folio Supply",description,alternates:{canonical:siteUrl(path)},robots:{index:true,follow:true}};
}
export function offerData(seller:string,deliveredPaise:number,available:number) {
  return {"@type":"Offer",price:(deliveredPaise/100).toFixed(2),priceCurrency:"INR",
    seller:{"@type":"Organization",name:seller},availability:"https://schema.org/"+(available>0?"InStock":"OutOfStock")};
}
export function productJson(name:string,description:string,path:string,offers:ReturnType<typeof offerData>[]) {
  return JSON.stringify({"@context":"https://schema.org","@type":"Product",name,description,url:siteUrl(path),offers}).replace(/</g,"\\u003c");
}
