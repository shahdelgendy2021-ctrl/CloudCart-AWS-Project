const base = process.env.API_BASE_URL;
if (!base) throw new Error('Set API_BASE_URL');
const duration = Number(process.env.DURATION_SECONDS || 30);
const concurrency = Number(process.env.CONCURRENCY || 3);
if (duration > 120 || concurrency > 10) throw new Error('For this coursework script, max duration is 120s and concurrency is 10.');
const end = Date.now() + duration * 1000;
const samples = []; let errors = 0;
async function worker(){ while(Date.now()<end){ const start=performance.now(); try { const r=await fetch(`${base.replace(/\/$/,'')}/products`); await r.arrayBuffer(); if(!r.ok) errors++; } catch { errors++; } samples.push(performance.now()-start); } }
await Promise.all(Array.from({length:concurrency},worker));
if(!samples.length) throw new Error('No requests completed.');
samples.sort((a,b)=>a-b); const pct=p=>samples[Math.min(samples.length-1,Math.floor(samples.length*p))]||0;
console.log(JSON.stringify({requests:samples.length,errors,errorRatePercent:Number((errors/samples.length*100).toFixed(2)),avgMs:Number((samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(1)),p50Ms:Number(pct(.5).toFixed(1)),p95Ms:Number(pct(.95).toFixed(1)),p99Ms:Number(pct(.99).toFixed(1)),maxMs:Number(samples[samples.length-1].toFixed(1)),requestsPerSecond:Number((samples.length/duration).toFixed(1)),startedAt:new Date(end-duration*1000).toISOString(),durationSeconds:duration,concurrency},null,2));
