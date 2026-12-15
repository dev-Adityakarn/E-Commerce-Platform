import {readFile} from "node:fs/promises";
import os from "node:os";
import {pool,requireDemo} from "../lib/db.mjs";
import {discover} from "../lib/discovery.mjs";
import {transaction} from "../lib/checkout.mjs";
requireDemo();
if(process.env.DISPOSABLE_BENCHMARK_DB!=="yes") throw Error("Dedicated disposable benchmark DB required");
const url=new URL(process.env.TEST_URL);
if(!["localhost","127.0.0.1"].includes(url.hostname)) throw Error("Loopback app required");
try {
  const count=async()=>Number((await pool.query("SELECT count(*) FROM offer WHERE id LIKE 'bench-o%'")).rows[0].count);
  if(await count()===0) {
    await transaction(async c=>c.query(await readFile(new URL("./benchmark-fixture.sql",import.meta.url),"utf8")));
    await pool.query("ANALYZE");
  }
  if(await count()!==100000) throw Error("Incomplete benchmark fixture");
  const queries=[
    ["bench-p4321","",""],["BMODEL-8123","",""],["family 012","Black","500"],
    ["family 045","Red","850"],["nonexistent benchmark item","",""],["Bottle","Black","350"]
  ];
  const concurrency=4, samples=48;
  const measure=async(mode,i)=>{
    const [q,colour,budget]=queries[i%queries.length];
    const start=performance.now();
    if(mode==="service") await discover(q,colour,budget);
    else {
      const response=await fetch(url+"?"+new URLSearchParams({q,colour,budget}));
      const body=await response.text();
      if(response.status!==200 || body.includes("Catalog lookup failed.") || !body.includes("Search results")) throw Error("Unexpected search response");
    }
    return performance.now()-start;
  };
  const result={};
  for(const mode of ["service","http"]) {
    for(let i=0;i<queries.length;i++) await measure(mode,i);
    const times=[];
    for(let batch=0;batch<samples;batch+=concurrency)
      times.push(...await Promise.all(Array.from({length:concurrency},(_,j)=>measure(mode,batch+j))));
    times.sort((a,b)=>a-b);
    result[mode]={p50_ms:Math.round(times[Math.ceil(samples*.5)-1]),p95_ms:Math.round(times[Math.ceil(samples*.95)-1]),max_ms:Math.round(times.at(-1))};
  }
  const system=await pool.query("SELECT current_setting('server_version') postgres,current_setting('shared_buffers') shared_buffers,(SELECT count(*) FROM offer) total_offers");
  console.log(JSON.stringify({hardware:os.cpus()[0].model,cpuQuota:(await readFile("/sys/fs/cgroup/cpu.max","utf8")).trim(),memoryLimit:(await readFile("/sys/fs/cgroup/memory.max","utf8")).trim(),...system.rows[0],concurrency,samplesPerMode:samples,warmupsPerMode:queries.length,result},null,2));
} finally {await pool.end();}
