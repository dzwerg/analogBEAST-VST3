// SPDX-License-Identifier: GPL-3.0-only
import { $ } from './controls.js';
import { specs, fromUnit } from './patches.js';

export function input(audio, change, status, dialog, storage) {
  let octave = 0,
    access,
    device,
    learning = false,
    target = null,
    flash;
  const held = new Map(),
    pedals = new Set(),
    sustained = new Map();
  const map = storage.get('cc', { 1: 11, 7: 43, 71: 1, 74: 0 });
  const layout = 'awsedftgyhujkolp;';
  const keys = [];
  let white = 0;
  for (let n = 0; n <= 36; n++) {
    const black = [1, 3, 6, 8, 10].includes(n % 12);
    const key = document.createElement('button');
    key.className = black ? 'key black' : 'key';
    key.dataset.note = n;
    key.tabIndex = -1;
    key.style.left = (100 * white) / 22 + '%';
    if (!black) white++;
    key.textContent = layout[n - 12] || '';
    $('#keys').append(key);
    keys.push(key);
  }
  function base() {
    return 48 + octave * 12;
  }
  function highlight() {
    const down = new Set(Array.from(held.values(), (v) => v.note - base()));
    keys.forEach((key, i) => key.classList.toggle('active', down.has(i)));
  }
  function transpose(delta) {
    octave = Math.min(3, Math.max(-3, octave + delta));
    $('.octave b').textContent = (octave > 0 ? '+' : '') + octave;
    $('#plus').disabled = octave === 3;
    $('#minus').disabled = octave === -3;
    keys.forEach((key, i) => {
      const n = base() + i;
      key.setAttribute(
        'aria-label',
        ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][n % 12] +
          (Math.floor(n / 12) - 1),
      );
    });
    highlight();
  }
  transpose(0);
  $('#plus').onclick = () => transpose(1);
  $('#minus').onclick = () => transpose(-1);
  function off(id) {
    if (!held.has(id)) return;
    const { channel } = held.get(id);
    held.delete(id);
    if (pedals.has(channel)) sustained.set(id, channel);
    else audio.send('off', id);
    highlight();
  }
  function on(id, note, velocity, channel = 0) {
    if (held.get(id)?.note === note && id[0] === 'p') return;
    off(id);
    sustained.delete(id);
    held.set(id, { note, channel });
    audio.start();
    audio.send('on', id, note, velocity, channel);
    highlight();
  }
  function panic() {
    held.clear();
    pedals.clear();
    sustained.clear();
    audio.send('panic');
    $('#pitch').paint(0);
    highlight();
  }
  $('#panic').onclick = () => {
    panic();
    status('All notes off');
  };
  window.addEventListener('blur', panic);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) panic();
  });
  const board = $('#keys');
  function touch(e) {
    const id = 'p' + e.pointerId;
    const key = document.elementFromPoint(e.clientX, e.clientY)?.closest('.key');
    if (!key) return off(id);
    const rect = key.getBoundingClientRect();
    const velocity = Math.round(68 + (59 * (e.clientY - rect.top)) / rect.height);
    on(id, base() + Number(key.dataset.note), velocity);
  }
  board.onpointerdown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    board.setPointerCapture(e.pointerId);
    touch(e);
  };
  board.onpointermove = (e) => {
    if (board.hasPointerCapture(e.pointerId)) touch(e);
  };
  board.onpointerup =
    board.onpointercancel =
    board.onlostpointercapture =
      (e) => off('p' + e.pointerId);
  board.oncontextmenu = (e) => e.preventDefault();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      panic();
      endLearn();
      return;
    }
    if (
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.repeat ||
      $('#dialog').open ||
      e.target.matches('input,textarea')
    )
      return;
    const k = e.key.toLowerCase(),
      n = layout.indexOf(k);
    if (n >= 0) {
      e.preventDefault();
      on('k' + e.code, base() + 12 + n, 106);
    }
    if (k === 'z' || k === 'x') transpose(k === 'z' ? -1 : 1);
  });
  window.addEventListener('keyup', (e) => off('k' + e.code));

  function endLearn() {
    learning = false;
    target = null;
    $('.learning')?.classList.remove('learning');
    $('#learn').classList.remove('active');
  }
  function midi({ data: [byte, a, b] }) {
    if (byte >= 240) return;
    $('#midi').classList.add('flash');
    clearTimeout(flash);
    flash = setTimeout(() => $('#midi').classList.remove('flash'), 130);
    const type = byte >> 4,
      ch = byte & 15,
      id = 'm' + ch + '-' + a;
    if (type === 9 && b) on(id, a, b, ch);
    if (type === 8 || (type === 9 && !b)) off(id);
    if (type === 14) {
      const amount = ((a | (b << 7)) - 8192) / 8192;
      if (!ch) $('#pitch').paint(Math.round(amount * 63));
      audio.send('bend', ch, amount);
    }
    if (type !== 11) return;
    if (a === 120 || a === 123) return panic();
    if (a === 64) {
      if (b >= 64) pedals.add(ch);
      else {
        pedals.delete(ch);
        for (const [key, c] of sustained)
          if (c === ch) {
            audio.send('off', key);
            sustained.delete(key);
          }
      }
      return;
    }
    if (learning && target !== null && a < 120) {
      map[a] = target;
      status('CC ' + a + ' → ' + specs[target].label);
      storage.save('cc', map);
      endLearn();
    }
    if (specs[map[a]] && map[a] !== 21) change(map[a], fromUnit(map[a], b / 127));
  }
  function listen(input) {
    panic();
    endLearn();
    if (device) device.onmidimessage = null;
    device = input;
    if (device) device.onmidimessage = midi;
    $('#midi').classList.toggle('connected', !!device);
    status(device ? 'MIDI · ' + device.name : 'MIDI disconnected');
  }
  async function midiMenu() {
    if (!navigator.requestMIDIAccess) {
      dialog(
        'MIDI',
        '<p>Web MIDI is unavailable here. Use Chromium via HTTPS or localhost for MIDI hardware. Touch and computer keys remain available.</p>',
      );
      return;
    }
    audio.start();
    try {
      access ??= await navigator.requestMIDIAccess({ sysex: false });
      dialog(
        'MIDI input',
        '<select id="devices" aria-label="MIDI device"></select><p>CC 1 Vibrato · 7 Volume · 71 Resonance · 74 Cutoff · 64 Sustain. Use MIDI Learn to assign a knob, switch or fader.</p><button class="dialog-btn" id="defaults">Restore CC defaults</button>',
      );
      const select = $('#devices');
      function refresh() {
        const inputs = Array.from(access.inputs.values()).filter((d) => d.state !== 'disconnected');
        if (device && !inputs.includes(device)) listen(null);
        select.replaceChildren(
          new Option(inputs.length ? 'Disconnected' : 'No inputs detected', ''),
        );
        for (const d of inputs) select.add(new Option(d.name, d.id));
        select.value = device?.id || '';
      }
      refresh();
      access.onstatechange = refresh;
      select.onchange = () => listen(access.inputs.get(select.value));
      $('#defaults').onclick = () => {
        for (const key in map) delete map[key];
        Object.assign(map, { 1: 11, 7: 43, 71: 1, 74: 0 });
        storage.save('cc', map);
        endLearn();
        $('#dialog').close();
      };
    } catch {
      status('MIDI permission denied or unavailable', true);
    }
  }
  $('#midi').onclick = midiMenu;
  $('#learn').onclick = () => {
    if (!device) return midiMenu();
    if (learning) {
      endLearn();
      status('MIDI Learn off');
      return;
    }
    learning = true;
    $('#learn').classList.add('active');
    status('MIDI Learn · Touch a control');
  };
  return {
    panic,
    get octave(){return octave},
    restoreOctave(n){transpose((Number.isInteger(n)?n:0)-octave)},
    learn(i, el) {
      if (!learning) return;
      $('.learning')?.classList.remove('learning');
      target = i;
      el.classList.add('learning');
      status(specs[i].label + ' · Move a MIDI controller');
    },
  };
}
