// SPDX-License-Identifier: GPL-3.0-only
import { factory, validPatch, randomPatch, specs, format } from './patches.js';
import { controls, wheels, $ } from './controls.js';
import {preset,unpack} from './mpc.js'
import { audio,host } from './audio.js';
import { input } from './input.js';
import {
  webPatch,
  exportField,
  fieldText,
  encodeAif,
  safeName,
  minVolume,
  readPreset,
} from './field.js';
import { importBank, exportBank, mergeBank } from './bank.js';
import { maxBankBytes } from './zip.js';

function status(message, alert = false) {
  $('#status').textContent = message;
  $('#status').classList.toggle('alert', alert);
}
const memory={}
const localStorage={getItem:k=>memory[k],setItem:(k,v)=>memory[k]=v}
const storage = {
  get(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem('beast:' + key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  save(key, value) {
    try {
      localStorage.setItem('beast:' + key, JSON.stringify(value));
      return true;
    } catch {
      status('Local storage full or disabled · Export JSON', true);
      return false;
    }
  },
};
const saved = storage.get('patches', []);
let user = Array.isArray(saved) ? saved.filter(validPatch) : [];
let previous = JSON.stringify(user);

function persist(next) {
  let current;
  try {
    current = JSON.stringify(JSON.parse(localStorage.getItem('beast:patches') ?? '[]'));
  } catch {
    // An unreadable library must never be treated as an empty one.
  }
  if (current !== previous) {
    fileNotice('Library changed or unreadable. Export your patch and reload before saving.');
    return false;
  }
  if (!storage.save('patches', next)) {
    fileNotice('Storage unavailable. No presets changed.');
    return false;
  }
  user = next;
  previous = JSON.stringify(next);
  list();
  menu.value = index;
  return true;
}
let patches, patch, values, index;
const menu = $('#presets');
const modal = $('#dialog');
function dialog(title, html) {
  $('h3').textContent = title;
  $('#content').innerHTML = html;
  modal.showModal();
}
function download(blob, name) {
  const reader=new FileReader()
  reader.onload=()=>host('save '+encodeURIComponent(name.replace(/[^a-zA-Z0-9._ -]/g,"_"))+' '+reader.result.split(',')[1])
  reader.readAsDataURL(blob)
}
let lastTake;
function recorded(blob, seconds) {
  lastTake = blob;
  dialog(
    'Recording ready',
    '<p>' +
      seconds.toFixed(2) +
      ' seconds · Mono · 16-bit PCM</p><button class="dialog-btn" id="wav">Download WAV</button>',
  );
  $('#wav').onclick = () => download(blob, 'analogBEAST-' + Date.now() + '.wav');
}
values = factory[3].values.slice();
const sound = audio(() => values, status, recorded);
wheels((value) => sound.send('bend', 0, value), change);
const keyboard = input(sound, change, status, dialog, storage);
const paint = controls(
  (i) => values[i],
  change,
  (i) => change(i, patch.values[i]),
  keyboard.learn,
);
function name() {
  $('#name').textContent = patch.name + (patch.values.some((n, i) => n !== values[i]) ? ' *' : '');
}
function change(i, v) {
  values[i] = v;
  sound.send('set', values);
  paint(i);
  if (i === 11) $('#wheel').paint(v);
  name();
  status(specs[i].label + ' · ' + format(i, v) + (i === 22 ? ' · Steiner filters only' : ''));
}
function list() {
  patches = [...factory, ...user];
  menu.replaceChildren();
  patches.forEach((p, i) => {
    if (i === 0 || i === 5 || i === factory.length || (i < factory.length && p.category !== patches[i-1]?.category)) {
      const group = document.createElement('optgroup');
      group.label = { 0: 'FIELD factory', 5: 'FIELD extras', [factory.length]: "My patches" }[i] ?? p.category;
      menu.append(group);
    }
    menu.lastChild.append(new Option(p.name, i));
  });
}
function load(p,keepPlaying=false) {
  if(!keepPlaying) keyboard.panic();
  patch = p;
  index = patches.indexOf(p);
  values = p.values.slice();
  menu.value = index;
  $('#number').textContent = index < 0 ? '––' : String(index + 1).padStart(2, '0');
  name();
  paint();
  $('#wheel').paint(values[11]);
  sound.send('set', values);
  status(p.original ? 'FIELD · ' + p.original : p.name);
}
menu.onchange = () => {
  load(patches[menu.value]);
  menu.blur();
};
$('#prev').onclick = () =>
  load(patches[(Math.max(0, index) - 1 + patches.length) % patches.length]);
$('#next').onclick = () => load(patches[(index + 1) % patches.length]);
$('#random').onclick = () => load(randomPatch());
$('#power').onclick = () => {
  if (sound.running()) {
    keyboard.panic();
    sound.suspend();
  } else sound.start();
};
$('#reset').onclick = () => {
  sound.send('reset');
  status('Filter envelope restarted');
};
$('#save').onclick = () => {
  dialog(
    'Save patch',
    '<input maxlength="40" id="title" aria-label="Patch name"><button id="commit" class="dialog-btn">Save</button><p id="file-notice" role="status"></p>',
  );
  const title = $('#title');
  title.value = patch.name;
  title.select();
  title.oninput = () => {
    $('#commit').disabled = !title.value.trim();
    $('#commit').textContent = user.some((p) => p.name === title.value.trim())
      ? 'Overwrite'
      : 'Save';
  };
  title.oninput();
  title.onkeydown = (e) => {
    if (e.key === 'Enter') $('#commit').click();
  };
  $('#commit').onclick = () => {
    const p = webPatch(patch, values, title.value.trim());
    const at = user.findIndex((u) => u.name === p.name);
    const next = user.slice();
    next[at < 0 ? next.length : at] = p;
    if (!persist(next)) return;
    load(p);
    modal.close();
  };
};
function activePatch() {
  return webPatch(patch, values);
}

function fileNotice(text) {
  const area = $('#file-notice');
  if (area) area.textContent = text;
  else status(text, true);
}

function fieldNotes(p) {
  const doc = exportField(p);
  const notices = [];
  if (p.values[43] < minVolume)
    notices.push('FIELD raises master volume to 10%. WEB keeps the original level.');
  if (doc.name !== p.name) notices.push('FIELD name: ' + doc.name + '.');
  if (
    doc.fx_active ||
    doc.lfo_active ||
    doc.op1f_effect ||
    doc.op1f_lfo ||
    doc.octave ||
    doc.adsr.slice(4, 7).some((n, i) => n !== [4000, 4800, 18432][i])
  ) {
    notices.push(
      'Host FX, LFO, octave and play settings are retained but may sound different in WEB.',
    );
  }
  return notices.join(' ');
}

function jsonDownload(text, filename) {
  download(new Blob([text], { type: 'application/json' }), filename + '.json');
}

$('#files').onclick = () => {
  dialog(
    'Patch files',
    `
    <div class="file-actions">
      <button class="dialog-btn" id="mpc">Export MPC JSON</button>
      <button class="dialog-btn" id="import-field">Import FIELD Preset</button>
      <button class="dialog-btn" id="export-field">Export FIELD Preset</button>
      <button class="dialog-btn" id="import">Import WEB / MPC</button>
      <button class="dialog-btn" id="export">Export WEB Preset</button>
      <button class="dialog-btn" id="import-bank">Import Preset Bank</button>
      <button class="dialog-btn" id="export-bank">Export All Presets (ZIP)</button>
    </div>
    <p>FIELD exports .aif for synth/ on open-field Base 74+ with analogBEAST v1.4.0 or v1.3. Hardware transfer is unverified. Import accepts .aif or FIELD JSON.</p>
    <p>Save a single import to keep it. Importing a bank adds presets to this project without replacing existing sounds.</p>
    <p role="status" id="file-notice"></p>
    <input id="file" type="file" hidden>
    <button class="dialog-btn" id="init">Init patch</button>
    <button class="dialog-btn" id="field-json">FIELD JSON</button>`,
  );
  fileNotice(fieldNotes(activePatch()));
  if (lastTake) {
    const button = document.createElement('button');
    button.className = 'dialog-btn';
    button.textContent = 'Last WAV';
    button.onclick = () => download(lastTake, 'analogBEAST-' + Date.now() + '.wav');
    $('#content').append(button);
  }
  $('#init').onclick = () => {
    load(factory[0]);
    modal.close();
  };
  $('#mpc').onclick=()=>jsonDownload(JSON.stringify({presets:[preset(activePatch())]}),patch.name)
  $('#export').onclick = () => jsonDownload(JSON.stringify(activePatch()), patch.name);
  $('#field-json').onclick = () => {
    const doc = exportField(activePatch());
    jsonDownload(fieldText(doc), safeName(doc.name) + '.field');
  };
  $('#export-field').onclick = () => {
    try {
      const current = activePatch();
      const doc = exportField(current);
      const data = encodeAif(doc);
      download(new Blob([data], { type: 'audio/aiff' }), safeName(doc.name) + '.aif');
      fileNotice(fieldNotes(current) || 'FIELD preset ready.');
    } catch (e) {
      fileNotice(e.message);
    }
  };
  $('#export-bank').onclick = () => {
    try {
      const all = patches.slice();
      if (index < 0 || values.some((v, i) => v !== patch.values[i])) all.push(activePatch());
      const { blob, warnings } = exportBank(all);
      download(blob, 'analogBEAST-presets.zip');
      let message = all.length + ' WEB presets saved.';
      if (warnings.volume) message += ' ' + warnings.volume + ' FIELD level(s) raised to 10%.';
      if (warnings.oversize)
        message += ' ' + warnings.oversize + ' oversize preset(s) saved in WEB only.';
      fileNotice(message);
    } catch (e) {
      fileNotice(e.message);
    }
  };
  const file = $('#file');
  const pick = (kind, accept) => {
    file.value = '';
    file.accept = accept;
    file.onchange = async () => {
      const f = file.files[0];
      if (!f) return;
      try {
        if (f.size > (kind === 'bank' ? maxBankBytes : 65536)) throw new Error('File too large');
        const bytes = new Uint8Array(await f.arrayBuffer());
        if(kind==='web'){
          const data=JSON.parse(new TextDecoder().decode(bytes))
          if(Array.isArray(data.presets)){
            const bank=data.presets.map(unpack)
            if(!bank.length)throw Error('Empty MPC bank')
            if(bank.length>1&&!persist(mergeBank(user,bank)))return
            load(bank[0]);modal.close();return
          }
        }
        if (kind === 'bank') {
          const bank = await importBank(bytes);
          if (!file.isConnected || !modal.open) return;
          const merged = mergeBank(user, bank);
          const count = merged.length - user.length;
          if (!count) return fileNotice('All presets are already in your library.');
          if (!persist(merged)) return;
          modal.close();
          status(count + ' preset(s) added · ' + (bank.length - count) + ' already present');
        } else {
          const p = readPreset(bytes, kind);
          if (!file.isConnected || !modal.open) return;
          load(p);
          modal.close();
          status(fieldNotes(p) || 'Imported · ' + p.name + ' · Save to keep');
        }
      } catch (e) {
        fileNotice(e.message);
      }
    };
    file.click();
  };
  $('#import').onclick = () => pick('web', '.json,application/json');
  $('#import-field').onclick = () =>
    pick('field', '.aif,.aifc,.aiff,.json,audio/aiff,application/json');
  $('#import-bank').onclick = () => pick('bank', '.zip,.json,application/zip,application/json');
};
$('#help').onclick = () =>
  dialog(
    'Controls',
    '<p>Play A W S E D F T G Y H U J K · Z / X shift octaves · Esc stops all voices. Slide across the keys or play with several fingers. Strike lower on a key for more velocity.</p>' +
      '<p>Drag up or down. Hold Shift for fine adjustment, or use arrow keys. Double-click to restore a loaded value. The mod wheel sets vibrato. Brute feedback requires a Steiner filter.</p>' +
      '<p>Use your DAW for MIDI routing, automation and recording.</p>' +
      '<p>FIELD v1.3 DSP · dzwerg · GPL-3.0-only · See installation archive</p>',
  );
list();
load(factory[3]);
status('Play keys A – K or tap the keyboard');
// Keep both editing sessions in memory. Only the active one drives the synth.
const teacher=document.createElement('button')
teacher.id='teacher'
teacher.type='button'
teacher.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M1 9 12 4 23 9 12 14Z M5 11v6q7 5 14 0v-6 M22 10v7"/></svg><span>BEAST</span>'
$('#files').after(teacher)
const teacherStyle=document.createElement('style')
teacherStyle.textContent=`
#teacher span{display:none}
#teacher svg{width:1.75em;height:1.75em}
#teacher:hover,#teacher:focus-visible{color:var(--accent)}
.learning header .library{display:flex!important;width:auto;order:0}
.learning header .library>:not(#teacher){display:none}
.learning #teacher{background:var(--accent);color:#171717;padding:0 12px}
.learning #teacher span{display:inline}
#lesson[hidden]{display:none}
@media(max-width:680px){.learning #teacher span{display:none}.learning #teacher{padding:0}.learning .brand{font-size:4cqw}.library .browser,.library .patch{min-width:0}}
`
document.head.append(teacherStyle)
let studio, lessonState, lessonBox, inClass=false
function buttonLabel(){
  teacher.title=inClass?'Back to analogBEAST':'Teacher · BEAST Lessons'
  teacher.setAttribute('aria-label',teacher.title)
  teacher.setAttribute('aria-pressed',String(inClass))
}
function snapshot(){
  return {patch,values:values.slice(),title:document.title,brand:$('.brand small').textContent,
    lang:document.documentElement.lang,spectrum:$('#spectrum').textContent,panic:$('#panic').title}
}
function restore(frame){
  document.title=frame.title
  document.documentElement.lang=frame.lang
  $('.brand small').textContent=frame.brand
  $('#spectrum').textContent=frame.spectrum
  $('#panic').title=frame.panic
  load(frame.patch,true)
  values=frame.values.slice()
  paint()
  name()
  $('#wheel').paint(values[11])
  sound.send('set',values)
}
function updatePower(){
  const lang=inClass?document.documentElement.lang:'en'
  const labels=({de:['Audio starten','Audio an'],tl:['Simulan ang tunog','May tunog']})[lang]||['Start audio','Audio on']
  const label=labels[Number($('#power').classList.contains('active'))]
  if($('#power span').textContent!==label)$('#power span').textContent=label
}
new MutationObserver(updatePower).observe($('#power span'),{childList:true})
async function switchMode(){
  if(teacher.disabled)return
  teacher.disabled=true
  try{
    if(inClass){
      keyboard.panic()
      lessonState=snapshot()
      lessonBox.hidden=true
      document.body.classList.remove('learning')
      inClass=false
      restore(studio)
    }else{
      const modules=lessonBox?null:await Promise.all([import('./learn.js'),import('./course.js')])
      studio=snapshot()
      keyboard.panic()
      inClass=true
      if(!lessonBox){
        modules[0].teach(modules[1].default,load,specs,storage)
        lessonBox=$('#lesson')
      }else{
        document.body.classList.add('learning')
        lessonBox.hidden=false
        restore(lessonState)
      }
    }
    const url=new URL(location.href)
    if(inClass)url.searchParams.set('learn','1')
    else url.searchParams.delete('learn')

  }catch(e){
    if(inClass&&!lessonBox){
      document.body.classList.remove('learning')
      $('#lesson')?.remove()
      inClass=false
      restore(studio)
    }
    status('BEAST Lessons · '+e.message,true)
  }finally{
    teacher.disabled=false
    buttonLabel()
    updatePower()
    teacher.blur()
  }
}
teacher.onclick=switchMode
buttonLabel()
if(new URLSearchParams(location.search).has('learn'))switchMode()

for(const id of ['power','record','learn'])$('#'+id).style.setProperty('display','none','important')
const toggle=$('#midi')
toggle.title='Show / hide keyboard'
toggle.textContent='Keys'
toggle.onclick=()=>{$('.lower').hidden=!$('.lower').hidden;saveFrame()}
$('#panic').onclick=()=>{keyboard.panic();host('panic')}
let last=[],ready=false,pending=false,prior=''
function saveFrame(){
 if(!ready)return
 const doc=JSON.stringify({patch,memory,octave:keyboard.octave,spectrum:$("#spectrum").classList.contains("selected"),hidden:$('.lower').hidden,inClass,studio,lessonState})
 if(doc!==prior){prior=doc;host('meta '+btoa(unescape(encodeURIComponent(doc))))}
}
window.edited=next=>{
 if(!ready)return
 let cmd='set'
 next.forEach((v,i)=>{if(v!==last[i])cmd+=' '+i+' '+v})
 last=next.slice()
 if(cmd!=='set')host(cmd)
 saveFrame()
}
window.receive=async(raw,samples,meta)=>{
 try{
 if(meta!==null){
 ready=false
 const state=meta?JSON.parse(decodeURIComponent(escape(atob(meta)))):{}
 for(const k of Object.keys(memory))delete memory[k]
 Object.assign(memory,state.memory||{})
 user=storage.get('patches',[]).filter(validPatch);previous=JSON.stringify(user);list()
 if(inClass)await switchMode()
 lessonBox?.remove();lessonBox=null
 if(state.inClass)await switchMode()
 studio=state.studio
 lessonState=state.lessonState
 $('.lower').hidden=!!state.hidden
 keyboard.restoreOctave(state.octave)
 $(state.spectrum?"#spectrum":"#scope").click()
 const target=validPatch(state.patch)?state.patch:factory[3]
 load(patches.find(x=>x.name===target.name&&x.values.every((v,i)=>v===target.values[i]))||target,true)
 last=[]
 ready=true
 }
 if(raw.some((v,i)=>v!==last[i])){
  values=raw.slice();last=raw.slice();paint();name();$('#wheel').paint(raw[11])
  if(inClass)lessonBox?.syncValues(raw)
 }
 sound.frame(samples)
 saveFrame()
 }finally{pending=false}
}
setInterval(()=>{if(!pending){pending=true;host('poll')}},40)
