import {factory} from '../web/patches.js'
import {preset,unpack} from '../web/mpc.js'
import {webPatch,importWeb,exportField,importField} from '../web/field.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const bank=JSON.parse(readFileSync('tests/mpc/presets.json')).presets
for(const x of bank)assert.deepEqual(preset(unpack(x),x.number),x)
for(const p of factory){
 assert.deepEqual(unpack(preset(p)).values,p.values)
 assert.deepEqual(importWeb(webPatch(p)).values,p.values)
 assert.deepEqual(importField(exportField(p)).values,p.values)
}
console.log(bank.length,'MPC presets and',factory.length,'WEB patches passed')
