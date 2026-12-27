// SPDX-License-Identifier: GPL-3.0-only
import {specs,validPatch} from './patches.js'
export function preset(p,number=0){
  if(!validPatch(p))throw Error('Invalid patch')
  const values={}
  specs.forEach(({options,min},i)=>{
    if(i!==21) values['p'+i]=options&&!min?options[p.values[i]]:p.values[i]
  })
  return {name:p.name,number,values}
}
export function unpack({name,values}){
  const p={name,values:specs.map(({options,min},i)=>{
    const x=values['p'+i]
    return i===21?0:options&&!min?options.indexOf(x):x
  })}
  if(!validPatch(p))throw Error('Incomplete MPC preset')
  return p
}
