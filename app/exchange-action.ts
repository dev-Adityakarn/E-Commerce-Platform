"use server";
import {owner} from "../lib/session";
import {redirect} from "next/navigation";
import {exchange} from "../lib/exchanges.mjs";
export async function chooseExchange(f:FormData){
 const order=String(f.get("order"));let message;
 try{message=await exchange(await owner(),{order,line:String(f.get("line")),parcel:String(f.get("parcel")),ordinal:Number(f.get("ordinal")),offer:String(f.get("offer")),quote:String(f.get("quote")),action:String(f.get("action"))});}
 catch(e){message=e instanceof Error&&!("code" in e)?e.message:"Exchange unavailable. Refresh and try again.";}
 redirect("/orders/"+encodeURIComponent(order)+"/returns?message="+encodeURIComponent(message));
}
