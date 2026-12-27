// SPDX-License-Identifier: GPL-3.0-only
import { specs, unit, fromUnit, format } from './patches.js';
export const $ = (s) => document.querySelector(s);
const glyphs = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  save: 'M4 3h13l4 4v14H3V3z M8 3v6h8V3 M7 21v-8h10v8',
  folder: 'M2 19V5h8l2 3h9v3 M2 20l3-9h18l-3 9z',
  dice: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2 M7 7h1 M16 7h1 M12 12h.5 M7 17h1 M16 17h1',
  power: 'M12 2v10 M6.5 5a9 9 0 1 0 11 0',
  reset: 'M4 5v6h6 M4 11a8 8 0 1 1 2 7',
  help: 'M12 2a10 10 0 1 0 .1 0 M9 9a3 3 0 1 1 4 3l-1 1v1 M12 17v.2',
  panic: 'M6 3h12l4 6v6l-4 6H6l-4-6V9z M12 7v6 M12 17v.1',
  close: 'M5 5l14 14 M19 5L5 19',
  Saw: 'M1 17L11 7v10L22 7v10',
  Pulse: 'M1 17V7h5v10h7V7h5v10h5',
  Triangle: 'M1 17L6 7l6 10 6-10 5 10',
  Sine: 'M1 12C4 0 9 7 12 12S20 22 23 12',
  Supersaw: 'M1 16L10 6v10l10-10v10 M4 18l9-10v10L23 8',
  Square: 'M1 17V7h10v10h11V7',
};
const icon = (name) =>
  '<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24"><path d="' +
  glyphs[name] +
  '"/></svg>';
for (const el of document.querySelectorAll('[data-icon]')) {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon));
  if (!el.textContent && el.title) el.setAttribute('aria-label', el.title);
}

function dial() {
  let marks = '';
  for (let n = 0; n <= 20; n++) {
    marks +=
      '<path transform="rotate(' +
      (-138 + n * 13.8) +
      ' 50 50)" d="M50 2v' +
      (n % 5 ? 2.8 : 5.5) +
      '"/>';
  }
  return (
    '<div class="dial"><svg viewBox="0 0 100 100" fill="none" stroke="#52534e" stroke-width="1.7">' +
    marks +
    '<g transform="rotate(132 50 50)" stroke-width="3.7"><circle cx="50" cy="50" r="40" stroke="#bdbbb2" pathLength="360" stroke-dasharray="276 360"/><circle class="arc" cx="50" cy="50" r="40" stroke="#f46224" pathLength="360" /></g></svg><div class="cap"><i></i></div></div>'
  );
}

function drag(el, i, read, write, spring = false) {
  const horizontal = el.hasAttribute('data-slider');
  const range = specs[i];
  const apply = (t) => write(fromUnit(i, t));
  el.tabIndex = 0;
  el.setAttribute('role', 'slider');
  el.setAttribute('aria-label', range.label);
  el.setAttribute('aria-valuemin', range.min);
  el.setAttribute('aria-valuemax', range.max);
  el.setAttribute('aria-orientation', horizontal ? 'horizontal' : 'vertical');
  let active, last, t;
  el.onpointerdown = (e) => {
    if (active != null || e.button !== 0) return;
    e.preventDefault();
    active = e.pointerId;
    el.setPointerCapture(active);
    last = horizontal ? e.clientX : e.clientY;
    t = unit(i, read());
  };
  el.onpointermove = (e) => {
    if (active !== e.pointerId) return;
    const pos = horizontal ? e.clientX : e.clientY;
    const dist = horizontal ? pos - last : last - pos;
    const length = el.querySelector('.track,.wheel,.rail');
    const pixels = length ? (horizontal ? length.offsetWidth : length.offsetHeight) : 150;
    t = Math.min(1, Math.max(0, t + dist / (Math.max(56, pixels) * (e.shiftKey ? 10 : 1))));
    last = pos;
    apply(t);
  };
  el.onlostpointercapture =
    el.onpointercancel =
    el.onpointerup =
      (e) => {
        if (active !== e.pointerId) return;
        active = null;
        if (spring) write(0);
      };
  el.onkeydown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const d = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1;
    const step = e.shiftKey ? 1 : Math.max(1, Math.round((range.max - range.min) / 127));
    apply(
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? 1
          : unit(i, read()) + (d * step) / (range.max - range.min),
    );
  };
  if (spring) el.onkeyup = el.onblur = () => write(0);
}

export function controls(read, change, reset, learn) {
  const update = [];
  function register(el, i, paint) {
    el.dataset.param = i;
    el.title = specs[i].label;
    el.ondblclick = () => reset(i);
    el.addEventListener('pointerdown', () => learn(i, el), true);
    update[i] = () => {
      const v = read(i),
        t = unit(i, v),
        value = format(i, v);
      el.style.setProperty('--t', t * 100 + '%');
      if (el.getAttribute('role') === 'slider') {
        el.setAttribute('aria-valuenow', v);
        el.setAttribute('aria-valuetext', value);
      }
      el.title = specs[i].label + ' · ' + value + (i === 22 ? ' · Steiner filters only' : '');
      paint(v, t, value);
    };
  }
  for (const el of document.querySelectorAll('[data-knob],[data-fader],[data-slider]')) {
    const { knob, fader, slider } = el.dataset;
    const i = Number(knob ?? fader ?? slider);
    const label = { 6: 'Level', 37: 'LFO rate', 3: 'Amount' }[i] || specs[i].label;
    el.innerHTML = knob
      ? dial() + '<span>' + label + '</span><output></output>'
      : fader
        ? '<div class="track"><i></i></div><b>' +
          'ADSR'[i - (i < 30 ? 17 : 39)] +
          '</b><output></output>'
        : '<div class="rail"><i></i></div><output></output>';
    drag(
      el,
      i,
      () => read(i),
      (v) => change(i, v),
    );
    register(el, i, (v, t, value) => {
      if (i === 2) {
        const mode = ['Shape', 'Width', 'Tri fold', 'Phase mod', 'Spread'][read(8)];
        el.querySelector('span').textContent = mode;
        el.title = mode + ' · ' + value;
      }
      if (knob) {
        el.style.setProperty('--angle', -138 + t * 276 + 'deg');
        el.querySelector('.arc').setAttribute('stroke-dasharray', t * 276 + ' 360');
      }
      el.querySelector('output').value = value;
    });
  }
  for (const el of document.querySelectorAll('[data-wave]')) {
    const i = Number(el.dataset.wave);
    specs[i].options.forEach((name, n) => {
      const b = document.createElement('button');
      b.innerHTML =
        icon(name) + (name === 'Triangle' ? 'Tri' : name === 'Supersaw' ? 'Super' : name);
      b.title = name;
      b.setAttribute('aria-label', name);
      b.onclick = () => change(i, n);
      el.append(b);
    });
    register(el, i, (v) =>
      Array.from(el.children).forEach((b, n) => {
        b.classList.toggle('active', n === v);
        b.setAttribute('aria-pressed', n === v);
      }),
    );
  }
  for (const el of document.querySelectorAll('[data-select]')) {
    const i = Number(el.dataset.select),
      s = specs[i];
    const prefix = { 10: 'Mod', 24: 'Oct', 26: 'Harm', 28: 'Glide', 29: 'Unison' }[i];
    el.className = 'sel';
    el.innerHTML =
      (prefix ? '<b>' + prefix + '</b>' : '') +
      '<span></span>' +
      icon('down') +
      '<select aria-label="' +
      s.label +
      '"></select>';
    const sel = el.querySelector('select');
    s.options.forEach((name, j) => sel.add(new Option(name, j + s.min)));
    sel.onchange = () => change(i, Number(sel.value));
    register(el, i, (v, t, value) => {
      sel.value = v;
      el.removeAttribute("title");
      el.querySelector('span').textContent = value;
    });
  }
  const dist = $('#dist');
  dist.onclick = () => change(16, 1 - read(16));
  register(dist, 16, (v, t, value) => {
    dist.classList.toggle('active', !!v);
    dist.setAttribute('aria-pressed', !!v);
    dist.querySelector('output').value = value;
  });
  return (i) => {
    if (i == null) update.forEach((fn) => fn());
    else {
      update[i]();
      if (i === 8) update[2]();
    }
  };
}

export function wheels(bend, change) {
  for (const [id, i] of [
    ['pitch', 15],
    ['wheel', 11],
  ]) {
    const el = $('#' + id);
    el.insertAdjacentHTML('afterbegin', '<div class="wheel"><i></i></div>');
    let n = 0;
    function set(value) {
      n = value;
      el.setAttribute('aria-valuenow', n);
      el.style.setProperty('--t', unit(i, n) * 100 + '%');
    }
    drag(
      el,
      i,
      () => n,
      (v) => {
        set(v);
        if (id === 'pitch') bend(v / 63);
        else change(11, v);
      },
      id === 'pitch',
    );
    el.setAttribute('aria-label', id === 'pitch' ? 'Pitch bend' : 'Mod wheel · Vibrato');
    el.paint = set;
    set(0);
  }
}
