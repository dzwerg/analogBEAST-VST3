// SPDX-License-Identifier: GPL-3.0-only
import { Engine } from './engine.js';

class Beast extends AudioWorkletProcessor {
  constructor({ processorOptions: { module, patch } }) {
    super();
    this.engine = new Engine(module, sampleRate, patch);
    this.port.onmessage = ({ data: [action, ...args] }) => {
      const e = this.engine;
      switch (action) {
        case 'on':
          e.note(...args);
          break;
        case 'off':
          e.off(...args);
          break;
        case 'bend':
          e.bends[args[0]] = args[1];
          break;
        case 'panic':
          e.panic();
          break;
        case 'reset':
          e.dsp.resetEG();
          break;
        case 'set':
          e.set(args[0]);
          break;
        case 'record':
          this.recording = args[0];
          if (this.recording) {
            this.chunk = new Float32Array(8192);
            this.used = 0;
          } else {
            this.flush();
            this.port.postMessage(null);
          }
          break;
      }
    };
  }
  flush() {
    if (!this.used) return;
    const data = this.chunk.subarray(0, this.used);
    this.port.postMessage(data, [data.buffer]);
    this.chunk = new Float32Array(8192);
    this.used = 0;
  }
  process(_, outputs) {
    const out = outputs[0][0];
    this.engine.fill(out);
    if (this.recording) {
      for (let i = 0; i < out.length; i++) {
        this.chunk[this.used++] = out[i];
        if (this.used === this.chunk.length) this.flush();
      }
    }
    return true;
  }
}
registerProcessor('analog-beast', Beast);
