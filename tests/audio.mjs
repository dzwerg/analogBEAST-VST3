import {Engine} from '../web/engine.js'
import {factory} from '../web/patches.js'
import {readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const wasm=await WebAssembly.compile(readFileSync('tests/field.wasm'))
const cases=Array.from({length:50},(_,i)=>{
 const p=factory[i%7].values.slice()
 p[13]=i%10;p[8]=i%5;p[29]=i%3;p[23]=i%2*52
 return [[44100,48000,88200,96000,192000][Math.floor(i/10)],...p]
})
for(const p of factory.slice(7)) cases.push([48000,...p.values])
const r=spawnSync(process.argv[2],[],{input:cases.map(x=>x.join(' ')).join('\n'),maxBuffer:8000000})
console.log(r.stderr?.toString());assert.equal(r.status,0)
const buf=new Float32Array(r.stdout.buffer,r.stdout.byteOffset,r.stdout.length/4)
let peak=0,k=0
for(const [rate,...p] of cases){
 const e=new Engine(wasm,rate,p)
 const out=new Float32Array(24000)
 for(let i=0;i<6;i++)e.note(i,48+i*4,100-i)
 e.fill(out.subarray(0,14000))
 for(let i=0;i<6;i++)e.off(i)
 e.fill(out.subarray(14000))
 for(const x of out)peak=Math.max(peak,Math.abs(buf[k++]-x))
}
console.log('Maximum WEB error',peak)
assert(peak<1e-5)
