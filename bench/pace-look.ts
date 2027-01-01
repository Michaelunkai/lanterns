// Numbers alone: what predicts the next step of a list best, once some of it is done.
import { read } from './truth'
const L = read(process.argv[2]!)
const med = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!
const out: Record<string, number[]> = {}
const put = (k: string, e: number) => (out[k] ??= []).push(Math.abs(e))
for (const l of L) { const d = l.shots.at(-1)!.steps.filter(s => s.status === 'done' && s.a !== undefined && s.b !== undefined && s.b - s.a >= 1000)
  for (let i = 3; i < d.length; i++) { const real = Math.log(d[i]!.b! - d[i]!.a!), past = d.slice(0, i).map(s => Math.log(s.b! - s.a!)), h = d[i]!.h
    put('own median', real - med(past)); put('own last 4', real - med(past.slice(-4)))
    if (h) { put('guess', real - Math.log(h)); const r = d.slice(0, i).filter(s => s.h).map(s => Math.log((s.b! - s.a!) / s.h!)); if (r.length > 2) { put('guess x own ratio', real - Math.log(h) - med(r)); put('same, plain guess', real - Math.log(h)); put('same, own median', real - med(past)) } } } }
for (const k in out) console.log(k.padEnd(20), out[k]!.length, 'typical miss x' + Math.exp(med(out[k]!)).toFixed(2))
console.log('zero-length finished steps', L.flatMap(l => l.shots.at(-1)!.steps).filter(s => s.status === 'done' && s.b !== undefined && s.b - (s.a ?? s.b) < 3000).length)
