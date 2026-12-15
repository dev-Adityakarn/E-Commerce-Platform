import {enroll,providerDesk} from "../lib/provider.mjs";
import {issueCode,redeem} from "../lib/work.mjs";
export async function approveFixtureSellers(){
 if(process.env.DISPOSABLE_CHECKOUT_DB!=="yes")throw Error("Disposable database required");
 const reviewer=await redeem(await issueCode("settlement-review"));
 for(const [id,login] of [["paper","paper-team"],["bind","bind-team"]]){
  const token=await redeem(await issueCode(login));
  const row=(await providerDesk(token)).sellers[0];
  if(row.status==="Eligible")continue;
  if(row.status!=="Pending")await enroll(token,id,row.revision,"apply");
  const pending=(await providerDesk(token)).sellers[0];
  await enroll(reviewer,id,pending.revision,"approve");
 }
}
