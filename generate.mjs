import fs from 'node:fs'
import {factory,specs} from './web/patches.js'
const field=fs.readFileSync('src/field.inc','utf8')
 .replaceAll('static const ','inline static constexpr ')
 .replaceAll('static volatile ','')
 .replace('extern "C" void','void')
fs.writeFileSync('src/generated.h',`// Generated from GPL-3.0-only WEB 811711d. Do not edit.
#pragma once
struct Spec {const char* name; int lo,hi,init;};
inline constexpr Spec spec[]={
${specs.map(({label,min,max},i)=>JSON.stringify([label,min,max,factory[3].values[i]]).replace('[','{').replace(']','}')).join(',\n')}
};
struct Field {
enum {OP1F_VOICE_BEGINS=1,OP1F_VOICE_ENDS=2,OP1F_VOICE_FRESH=4};
struct Op1fVoiceBlock {unsigned bytes,slot,voice,step,events; int* out; const int* values; void* state;};
${field}
};
`)
