// SPDX-License-Identifier: GPL-3.0-only
// Only the visual analyser lives here. Audio is rendered by the native processor.
import {$} from './controls.js'
export function host(msg){
 if(window.chrome?.webview)window.chrome.webview.postMessage(msg)
 else window.webkit.messageHandlers.beast.postMessage(msg)
}
export function audio(){
 const canvas=$('canvas'),pen=canvas.getContext('2d')
 const trace=new Float32Array(2048),bins=new Uint8Array(1024)
 let spectrum=false
  function paint() {
    const w = canvas.width,
      h = canvas.height;
    pen.clearRect(0, 0, w, h);
    pen.strokeStyle = '#ff8242';
    pen.lineWidth = 2.7;
    pen.shadowColor = '#ff5a15';
    pen.shadowBlur = 6;
    pen.beginPath();
    if (spectrum) {
      pen.fillStyle = '#ff7734';
      for (let x = 0; x < 96; x++) {
        const a = Math.floor(1024 ** (x / 96)),
          b = Math.ceil(1024 ** ((x + 1) / 96));
        let height = 0;
        for (let i = a; i < b; i++) height = Math.max(height, bins[i] / 255);
        pen.fillRect((x * w) / 96, h, (w / 96) * 0.72, -height * h);
      }
    } else {
      let peak = 0.04;
      for (const sample of trace) peak = Math.max(peak, Math.abs(sample));
      let start = 0;
      for (let i = 1; i < 950; i++) {
        if (trace[i - 1] < 0 && trace[i] >= 0) {
          start = i;
          break;
        }
      }
      for (let i = 0; i < 800; i++)
        pen.lineTo((i * w) / 799, h * (0.5 - (0.43 * trace[start + i]) / peak));
      pen.stroke();
    }
  }
 const re=new Float32Array(2048),im=new Float32Array(2048)
 function fft(){
  im.fill(0)
  for(let i=0,j=0;i<2048;i++){
   re[j]=trace[i]*(.5-.5*Math.cos(Math.PI*i/1024))
   let bit=1024
   while(j&bit){j^=bit;bit>>=1}
   j^=bit
  }
  for(let n=2;n<=2048;n*=2)for(let k=0;k<n/2;k++){
   const r=Math.cos(-2*Math.PI*k/n),s=Math.sin(-2*Math.PI*k/n)
   for(let a=k;a<2048;a+=n){
    const b=a+n/2,x=r*re[b]-s*im[b],y=r*im[b]+s*re[b]
    re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y
   }
  }
  for(let i=0;i<1024;i++)bins[i]=Math.max(0,Math.min(255,(100+20*Math.log10(Math.hypot(re[i],im[i])/1024))*255/70))
 }
 new ResizeObserver(()=>{canvas.width=canvas.clientWidth*2;canvas.height=canvas.clientHeight*2;paint()}).observe(canvas)
 for(const id of ['scope','spectrum'])$('#'+id).onclick=()=>{
  spectrum=id==='spectrum'
  silent=false
  $('#scope').classList.toggle('selected',!spectrum)
  $('#spectrum').classList.toggle('selected',spectrum)
 }
 let silent=false
 let next=0
 const held=new Map()
 return {
  start(){},running(){return true},
  frame(samples){
   let peak=0
   for(let i=0;i<2048;i++)peak=Math.max(peak,Math.abs(trace[i]=samples[i]/32767))
   if(!peak&&silent)return
   silent=!peak
   if(spectrum)fft()
   const db=20*Math.log10(peak)
   $('#signal').textContent=peak<.0001?'−∞ dB':db.toFixed(1)+' dB'
   $('#level').style.clipPath='inset(0 '+Math.min(100,-db*100/60)+'% 0 0)'
   paint()
  },
  send(action,id,n,v){
   if(action==='set'){window.edited?.(id);return}
   if(action==='on'){held.set(id,++next);host('on '+next+' '+n+' '+Math.round(v))}
   if(action==='off'&&held.has(id)){host('off '+held.get(id));held.delete(id)}
   if(action==='bend')host('bend '+Math.round(n*8192))
   if(action==='reset')host('reset')
   if(action==='panic'&&held.size){held.clear();host('panic')}
  }
 }
}
