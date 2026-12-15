import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";
import { pool } from "./db.mjs";
import { settlementLines } from "./quote-discount.mjs";

const money = new Intl.NumberFormat("en-IN", {style:"currency", currency:"INR"});
const format = paise => money.format(paise / 100);
const escape = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const date = value => new Intl.DateTimeFormat("en-IN",{dateStyle:"medium", timeStyle:"short",timeZone:"Asia/Kolkata"}).format(value)+" IST";

export async function renderSample(doc) {
  const font = await readFile("assets/fonts/NotoSansDevanagari-Regular.ttf");
  const rows = doc.items.map(line => {
    const discount = line.unit_discount_paise || 0;
    return { ...line, gross:line.units*(line.price_paise+discount), freight:line.units*line.shipping_paise,
      discount:line.units*discount, net:line.units*(line.price_paise+line.shipping_paise) };
  });
  const sum = key => rows.reduce((n,line)=>n+line[key],0);
  if (sum("net") !== Number(doc.total)) throw Error("Document total mismatch");
  const html = `<!doctype html><html lang="en-IN"><meta charset="utf-8"><title>Sample ${escape(doc.label)}</title><style>
  @font-face{font-family:Hindi;src:url(data:font/ttf;base64,${font.toString("base64")})} @page{size:A4;margin:16mm}
  *{box-sizing:border-box}body{font:11pt Arial,Hindi,sans-serif;color:#16253c;margin:0}header{border-top:5px solid #1758ae;padding-top:12px}
  h1{font-size:23pt;margin:8px 0}p{margin:5px 0}table{margin:15px 0;width:100%;border-collapse:collapse;table-layout:fixed}
  th,td{text-align:right;padding:6px;border-bottom:1px solid #ced6e0}th{background:#edf3fa}th:first-child,td:first-child{text-align:left;width:49%;overflow-wrap:anywhere}
  thead{display:table-header-group}tfoot{display:table-footer-group}tr,.summary{break-inside:avoid}small{display:block;color:#41516a}
  </style><header>${doc.logo_png ? `<img alt="" width="42" height="42" style="vertical-align:middle;margin-right:10px" src="data:image/png;base64,${doc.logo_png.toString("base64")}">` : ""}<strong>${escape(doc.issuer)}</strong><h1>Sample ${escape(doc.label)}</h1><p>${escape(doc.number)}</p>
  <p>Issued ${date(doc.issued_at)}${doc.expires_at ? " · Expires "+date(doc.expires_at):""}</p><p>Simulated transaction · No tax document issued</p></header>
  <table><thead><tr><th>Item / विवरण</th><th>Qty</th><th>Unit¹</th><th>Delivered</th></tr></thead><tbody>
  ${rows.map(l=>`<tr><td>${escape(l.title)}<small>${escape([l.colour,l.seller].filter(Boolean).join(" · "))}</small></td><td>${l.units}</td><td>${format(l.gross/l.units)}</td><td>${format(l.net)}</td></tr>`).join("")}
  </tbody><tfoot><tr><th colspan="3">${doc.label==="credit note"?"Amount credited":"Document total"} · INR</th><th>${format(doc.total)}</th></tr></tfoot></table>
  <section class="summary"><p>¹ Merchandise before discounts · ${format(sum("gross"))}</p><p>Freight · ${format(sum("freight"))}</p><p>Discount · ${format(sum("discount"))}</p><p>Tax · ${format(0)}</p></section></html>`;
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
  try {
    const page = await browser.newPage({javaScriptEnabled:false});
    await page.route(/^https?:/,route=>route.abort());
    await page.setContent(html);
    await page.evaluate(()=>document.fonts.ready);
    return await page.pdf({preferCSSPageSize:true, printBackground:true, tagged:true});
  } finally { await browser.close(); }
}

export async function authorizedPdf(kind,id,owner) {
  if (!owner || !["quote","invoice","credit"].includes(kind) || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(id)) return null;
  const statement = kind==="quote" ?
    "SELECT q.* FROM quotation q JOIN basket b ON b.id=q.basket_id WHERE q.id=$1 AND b.owner_hash=$2" :
    kind==="credit" ? "SELECT c.number,c.issued_at,c.total_paise,jsonb_build_array(c.item) items,d.number invoice_no,d.issuer,d.logo_png FROM credit_document c JOIN invoice_document d USING(suborder_id) JOIN basket b ON b.id=c.sale_id WHERE c.id=$1 AND b.owner_hash=$2" :
    "SELECT d.* FROM invoice_document d JOIN seller_order s ON s.id=d.suborder_id JOIN basket b ON b.id=s.purchase_id WHERE d.suborder_id=$1 AND b.owner_hash=$2";
  const {rows:[snapshot]} = await pool.query(statement,[id,owner]);
  if (!snapshot) return null;
  const stored = async()=> (await pool.query("SELECT content FROM sample_pdf WHERE kind=$1 AND document_id=$2",[kind,id])).rows[0]?.content;
  const cached = await stored();
  if (cached) return cached;
  const items = kind==="quote" ? settlementLines(snapshot.lines) : snapshot.items;
  const pdf = await renderSample({...snapshot,items,label:kind==="quote"?"quotation":kind==="credit"?"credit note":"invoice",
    number:kind==="quote"?id+" · Revision "+snapshot.revision:kind==="credit"?"CN-"+snapshot.number+" · Original invoice DEMO-"+snapshot.invoice_no:"DEMO-"+snapshot.number,
    total:snapshot.total_paise ?? items.reduce((n,l)=>n+l.units*(l.price_paise+l.shipping_paise),0)});
  await pool.query("INSERT INTO sample_pdf VALUES($1,$2,$3) ON CONFLICT DO NOTHING",[kind,id,pdf]);
  return stored();
}
