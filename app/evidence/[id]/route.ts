import {cookies} from "next/headers";
import {owner} from "../../../lib/session";
import {readEvidence} from "../../../lib/pickups.mjs";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 const item=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)&&await readEvidence(id,await owner(),(await cookies()).get("folio_staff")?.value);
 const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
 return item?new Response(new Uint8Array(item.bytes),{headers:{...headers,"Content-Type":"text/plain; charset=utf-8","Content-Disposition":"attachment; filename=sample-evidence.txt"}}):new Response(null,{status:404,headers});
}
