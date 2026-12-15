import {owner} from "../../../../lib/session";
import {authorizedPdf} from "../../../../lib/sample-pdf.mjs";
export async function GET(_request:Request,{params}:{params:Promise<{kind:string;id:string}>}) {
  const {kind,id}=await params;
  const pdf=await authorizedPdf(kind,id,await owner());
  const headers={"Cache-Control":"private, no-store","X-Robots-Tag":"noindex"};
  if (!pdf) return new Response(null,{status:404,headers});
  return new Response(new Uint8Array(pdf),{headers:{...headers,"Content-Type":"application/pdf",
    "Content-Disposition":`attachment; filename="sample-${kind}-${id}.pdf"`}});
}
