# analogBEAST VST3 0.1.0 verification

Tested revision 2d52980 on work/vst3. See [CI 52156793041](https://github.com/dzwerg/analogBEAST-VST3/actions/runs/52156793041). No merge, installation on owner hardware, or edits to reference projects.

## DSP

The checked-in renderer matches WEB 811711d dsp/field.inc byte for byte. The generated wrapper changes storage and linkage for independent instances. patches.js (including randomization), course.js, factory.js, logo.svg and reference engine.js also match byte for byte. No sequencer exists in that WEB snapshot.

The Linux render test used 50 six-note cases with 24,000 output samples each, varying filter type, waveform, unison and parameters. Maximum absolute error against the WEB WebAssembly reference was zero. In each case the test also compared 32 blocks of 128 integer samples against the MPC fe6e3fc voice kernel. All matched. This checks the shared voice algorithm, not MPC hardware, the whole MPC host mixer or arbitrary knob positions.

The preset test round-trips seven MPC records and seven WEB sounds through WEB, MPC and FIELD representations. Host checks exercise pitch bend, CC1, CC64, six voices, automation points, state recall, truncated state rejection, stereo and buffer lengths from one to 2048 frames. Internal rate is 88.2 kHz. Parameter changes affecting the voice kernel take effect at internal 128-frame boundaries.

## CPU

Process CPU time in percent of one core for the isolated native renderer. Each case renders four seconds of six voices, retriggering each second. Ranges cover seven factory sounds on the Linux cloud CPU. These exclude GUI and DAW costs and are not real-time guarantees.

| Hz | Minimum | Maximum |
| --- | ---: | ---: |
| 44100 | 1.709 | 2.618 |
| 48000 | 1.832 | 2.114 |
| 88200 | 1.469 | 2.667 |
| 96000 | 1.472 | 3.168 |
| 192000 | 2.229 | 2.538 |

Reproduce after building the source tree.

```sh
g++ -std=c++17 -O3 -fwrapv tests/benchmark.cpp -o /tmp/bench
node --input-type=module -e 'import {factory} from "./web/patches.js";for(const r of [44100,48000,88200,96000,192000])for(let x of factory)console.log(r,...x.values)' | /tmp/bench
```

## Windows and editor review

Native SDK test hosts instantiate the plugin and attach its editor. The Mac host checks opening Teacher and reattaching with hidden keyboard, raised octave and spectrum selected. Windows checks the actual Next click. Linux uses X11, WebKitGTK, simulated mouse input and an audio callback. Additional Linux captures cover presets, patch files, saving, randomization, scope, spectrum, keyboard toggle, Teacher and all three languages. The opened filter, language, lesson and preset lists show legible labels and contrasting selection. Those popup checks are Linux-specific. Additional views were captured during development before the metadata update. No commercial DAW, physical controller or touch device was tested.

## Release verification

All four validator runs passed 47/47 each. The two macOS runs exercise ARM64 and x86_64 on an Apple Silicon runner, including Intel execution via translation. Mac reattachment passed. Linux and Windows each passed on x64. The extracted Linux CI package also passed a local validator rerun. All three native editor screenshot sets were reviewed. The downloaded ZIPs passed integrity checks. Their SHA-256 values and the checksum manifest itself match all five GitHub draft assets.
