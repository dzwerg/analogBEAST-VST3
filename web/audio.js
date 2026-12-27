// SPDX-License-Identifier: GPL-3.0-only
import { Engine } from './engine.js';
import { $ } from './controls.js';

export function wav(chunks, rate) {
  const count = chunks.reduce((n, c) => n + c.length, 0);
  const bytes = new ArrayBuffer(44 + 2 * count),
    data = new DataView(bytes);
  const str = (i, s) => [...s].forEach((ch, n) => data.setUint8(i + n, ch.charCodeAt(0)));
  const u32 = (i, x) => data.setUint32(i, x, true);
  const u16 = (i, x) => data.setUint16(i, x, true);
  str(0, 'RIFF');
  u32(4, 36 + 2 * count);
  str(8, 'WAVEfmt ');
  u32(16, 16);
  u16(20, 1);
  u16(22, 1);
  u32(24, rate);
  u32(28, rate * 2);
  u16(32, 2);
  u16(34, 16);
  str(36, 'data');
  u32(40, 2 * count);
  let i = 44;
  for (const chunk of chunks)
    for (const sample of chunk) {
      data.setInt16(i, Math.round(sample * 32767), true);
      i += 2;
    }
  return new Blob([bytes], { type: 'audio/wav' });
}

export function audio(read, status, finished) {
  let context,
    node,
    analyser,
    starting,
    preview,
    previewTimer,
    last = 0;
  let spectrum = false,
    recording = false,
    stopping = false,
    chunks = [],
    frames = 0;
  let queue = [];
  const module = fetch('./field.wasm')
    .then((r) => r.arrayBuffer())
    .then((b) => WebAssembly.compile(b));
  const trace = new Float32Array(2048),
    bins = new Uint8Array(1024);
  const canvas = $('canvas'),
    pen = canvas.getContext('2d');
  const running = () => context?.state === 'running' && !!node;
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
  function previewPatch() {
    if (!preview || running()) return;
    preview.panic();
    preview.set(read());
    preview.gain = preview.volume;
    preview.note('preview', 60, 110);
    preview.fill(trace);
    preview.fill(trace);
    $('#signal').textContent = 'Patch · C4';
    if (spectrum) {
      // DFT of the local preview, only when patch or view changes.
      for (let k = 0; k < 1024; k++) {
        let re = 0,
          im = 0;
        const c = Math.cos((2 * Math.PI * k) / 2048),
          s = Math.sin((2 * Math.PI * k) / 2048);
        for (let i = 0; i < 2048; i++) {
          const next = c * re - s * im + trace[i];
          im = s * re + c * im;
          re = next;
        }
        bins[k] = Math.max(
          0,
          Math.min(255, 255 + (255 / 70) * (20 * Math.log10(Math.hypot(re, im) / 2048) + 30)),
        );
      }
    }
    paint();
  }
  new ResizeObserver(() =>
    requestAnimationFrame(() => {
      canvas.width = canvas.clientWidth * 2;
      canvas.height = canvas.clientHeight * 2;
      paint();
    }),
  ).observe(canvas);
  module
    .then((m) => {
      preview = new Engine(m, 48000, read());
      previewPatch();
    })
    .catch(() => status('Cannot load FIELD WASM', true));
  function display(now) {
    requestAnimationFrame(display);
    if (now - last < 30 || !running()) return;
    last = now;
    analyser.getFloatTimeDomainData(trace);
    if (spectrum) analyser.getByteFrequencyData(bins);
    let peak = 0;
    for (const sample of trace) peak = Math.max(peak, Math.abs(sample));
    const db = 20 * Math.log10(peak);
    $('#signal').textContent = peak < 0.0001 ? '−∞ dB' : db.toFixed(1) + ' dB';
    $('#level').style.clipPath = 'inset(0 ' + Math.min(100, (-db * 100) / 60) + '% 0 0)';
    paint();
  }
  requestAnimationFrame(display);
  for (const id of ['scope', 'spectrum'])
    $('#' + id).onclick = () => {
      spectrum = id === 'spectrum';
      $('#scope').classList.toggle('selected', !spectrum);
      $('#spectrum').classList.toggle('selected', spectrum);
      previewPatch();
    };
  function light() {
    $('#power').classList.toggle('active', running());
    $('#power span').textContent = running() ? 'Audio on' : 'Start audio';
    if (!running()) {
      $('#level').style.clipPath = 'inset(0 100% 0 0)';
      previewPatch();
    }
  }
  function ondata({ data }) {
    if (data === null) {
      finished(wav(chunks, context.sampleRate), frames / context.sampleRate);
      chunks = [];
      frames = 0;
      stopping = false;
      $('#record').disabled = false;
    } else {
      chunks.push(data);
      frames += data.length;
      const sec = Math.floor(frames / context.sampleRate);
      if (recording)
        $('#record span').textContent =
          Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
      if (sec >= 600 && recording) stop();
    }
  }
  // WebKit can leave resume() pending until touchend, even after pointerdown.
  // Only retry an explicit start. Never wake a deliberately paused instrument.
  function retryGesture() {
    if (starting && context && context.state !== 'running' && context.state !== 'closed')
      context.resume().catch(() => {});
  }
  for (const event of ['touchend', 'pointerup'])
    $('#keys').addEventListener(event, retryGesture, { passive: true });

  function playbackSession() {
    // iOS may treat Web Audio as ambient sound when the ringer is silent.
    try {
      if (navigator.audioSession && navigator.audioSession.type !== 'playback')
        navigator.audioSession.type = 'playback';
    } catch { /* Optional on browsers with restricted audio sessions. */ }
  }

  async function deadline(promise, ms, message) {
    let timer;
    try {
      return await Promise.race([promise,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(new Error(message)),ms);
      })]);
    } finally { clearTimeout(timer); }
  }
  // Compatibility path for browsers that cannot clone a WASM module into a worklet.
  function compatibleNode(compiled) {
    const e = new Engine(compiled, context.sampleRate, read());
    const driver = context.createScriptProcessor(1024, 0, 1);
    let capture = false;
    driver.onaudioprocess = ({outputBuffer}) => {
      const out = outputBuffer.getChannelData(0);
      e.fill(out);
      if (capture) ondata({data:out.slice()});
    };
    return {
      connect: dest => driver.connect(dest),
      port: {postMessage([action,...args]) {
        switch(action) {
          case 'on': e.note(...args); break;
          case 'off': e.off(...args); break;
          case 'set': e.set(args[0]); break;
          case 'panic': e.panic(); break;
          case 'bend': e.bends[args[0]]=args[1]; break;
          case 'reset': e.dsp.resetEG(); break;
          case 'record':
            capture=args[0];
            if (!capture) queueMicrotask(()=>ondata({data:null}));
            break;
        }
      }}
    };
  }
  async function connect() {
    if (!window.isSecureContext) throw Error('Use HTTPS or localhost for audio');
    playbackSession();
    if (!context) {
      context = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      context.onstatechange = light;
    }
    // Request activation synchronously, before fetching the worklet.
    const resume = context.resume().then(() => null, (error) => error);
    if (!node) {
      const compiled = await deadline(module, 10000, 'WASM download timed out');
      try {
        await deadline(context.audioWorklet.addModule('./worklet.js'),3500,'AudioWorklet timed out');
        node = new AudioWorkletNode(context, 'analog-beast', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1],
          processorOptions: { module: compiled, patch: read() },
        });
        node.port.onmessage = ondata;
        node.onprocessorerror = () => {
          node.disconnect();
          if (recording) stop();
          if (stopping) ondata({data:null});
          node = null;
          try {
            node = compatibleNode(compiled);
            node.connect(analyser);
            status('Compatibility audio · Play again');
          } catch (error) {
            light();
            status('Audio processor: ' + error.message, true);
          }
        };
      } catch (error) {
        if (!context.createScriptProcessor) throw error;
        console.warn('Using compatibility audio', error);
        node = compatibleNode(compiled);
      }
      analyser = context.createAnalyser();
      analyser.fftSize = 2048;
      node.connect(analyser).connect(context.destination);
      queue.forEach((msg) => node.port.postMessage(msg));
      queue = [];
    }
    let timer;
    try {
      const error = await Promise.race([
        resume,
        new Promise(resolve => {
          timer = setTimeout(() => resolve(null), 3000);
        }),
      ]);
      if (error) throw error;
    } finally {
      clearTimeout(timer);
    }
    light();
    if (!running()) {
      node.port.postMessage(['panic']);
      status('Audio paused · Tap the power button, then play a key', true);
      return false;
    }
    status('Audio on · ' + context.sampleRate + ' Hz');
    return true;
  }
  function start() {
    if (running()) return Promise.resolve(true);
    if (starting) retryGesture();
    if (!starting) {
      status('Starting audio…');
      $('#power').style.opacity = '0.55';
      starting = connect()
        .catch((e) => {
          queue = [];
          status(e.message, true);
          console.error(e);
          return false;
        })
        .finally(() => {
          starting = null;
          $('#power').style.opacity = '';
        });
    }
    return starting;
  }
  function send(...msg) {
    if (node) node.port.postMessage(msg);
    else if (starting) queue.push(msg);
    if (msg[0] === 'set' && !running()) {
      clearTimeout(previewTimer);
      previewTimer = setTimeout(previewPatch, 60);
    }
  }
  function stop() {
    recording = false;
    stopping = true;
    $('#record').disabled = true;
    send('record', false);
    $('#record').classList.remove('active');
    $('#record span').textContent = 'Rec';
  }
  // Some touch browsers suppress the synthetic click. Consume only a single
  // completed tap and leave mouse, keyboard and assistive clicks intact.
  const power = $('#power');
  power.addEventListener('touchend', event => {
    if (!event.cancelable || event.touches.length || !power.onclick) return;
    const touch = event.changedTouches[0];
    if (!touch || !power.contains(document.elementFromPoint(touch.clientX,touch.clientY))) return;
    event.preventDefault();
    power.click();
  }, {passive:false});
  $('#record').onclick = async () => {
    if (recording) return stop();
    if (stopping || !(await start()) || recording) return;
    recording = true;
    send('record', true);
    $('#record').classList.add('active');
    $('#record span').textContent = '0:00';
    status('Recording output · Press REC again to finish');
  };
  return {
    start,
    send,
    running,
    suspend() {
      if (recording) stop();
      context.suspend();
      status('Audio paused · Play a key to resume');
    },
  };
}
