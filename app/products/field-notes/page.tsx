import {publicPage,siteUrl} from "../../../lib/seo";
import { notFound } from "next/navigation";
import { getNotebook } from "../../../lib/catalog";
import ProductView from "./view";
export const dynamic = "force-dynamic";
export async function generateMetadata() {
  const p=await getNotebook();
  if(!p) notFound();
  return publicPage(p.name,"/products/field-notes",p.description);
}
export default async function Page({searchParams}:{searchParams:Promise<{variant?:string}>}) {
  const product = await getNotebook();
  if (!product) notFound();
  const variant=(await searchParams).variant;
  if(variant && !product.listings.some(o=>o.variant===variant)) notFound();
  return <ProductView origin={siteUrl("/products/field-notes")} initialVariant={variant} {...product} />;
}
