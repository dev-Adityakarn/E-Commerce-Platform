"use client";
import {useState} from "react";
import {checkAttempt,place} from "./actions";

export function PaymentForm({children,checking=false}:{children:React.ReactNode;checking?:boolean}) {
  const [phase,setPhase]=useState("ready");
  if(phase!=="ready") return <div className="pending-box">
    <p role="status">{phase==="unknown" ? "We could not verify the result. Check your saved payment status." :
      checking ? "Checking the saved attempt…" : "Submitting your demo confirmation…"}</p>
    {phase==="unknown" && <a autoFocus href="/cart">Check payment status</a>}
  </div>;
  return <form action={async form=>{
    setPhase("sending");
    try {
      const target=await (checking ? checkAttempt(form) : place(form));
      window.location.assign(target);
    } catch {setPhase("unknown");}
  }}>{children}</form>;
}
