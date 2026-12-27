# VST3 0.1.0
WEB 811711d includes Teacher changes from 13884fd and startup fixes. MPC main fe6e3fc is the latest DSP, 3e5f50b adds lessons. WEB provides the FIELD dd6cdc1 renderer, 44 raw values including momentary reset slot 21, 6 voices, 128 frames at 88200 Hz and a 256-phase resampler. MPC drops slot 21 and uses ±2 bend vs WEB ±12. Use WEB audio as the target and MPC kernels as a comparator. No step sequencer found. Preserve the WEB randomizer verbatim. GPL-3.0-only with OFL fonts. FUUB 8931fb1 reference uses SingleComponentEffect, IMidiMapping, platform adapters, validator and host tests. Use the same pinned MIT SDK, separate IDs and native OS web engines for fidelity. No FUUB source copied. Next build the native wrapper and verify CI access.

## DSP checkpoint
Pinned SDK smoke CI 52136615641 passed on three platforms. Initial local Linux validator 47/47 without editor. Added switch text parsing after validator messages. g++ -O3 -fwrapv tests/render.cpp and node tests/audio.mjs passed, maximum absolute error 0 on 1.2M WEB samples across five rates, 50 fixed-point MPC comparisons passed. Initial elapsed/audio 0.0176 includes comparisons and I/O. Next attach editor, verify host and CI packages.

## Editor checkpoint
Linux and macOS processor-only CI passed. Normalized Windows SDK path after CMake invalid escape. Linux with WebKitGTK adapter passed validator 47/47. Added WKWebView, WebView2, GTK XEmbed, bridge, automation, project storage and MPC JSON. Next check actual windows, package tests and release draft.

## Host checkpoint
Linux hostcheck passed locally. Added SDK window hosts on three systems, fixed macOS language setup and Teacher selector contrast. Observed stalled rendering under Xvfb during continuous repaint. Skip repeated silent traces, use software rendering in the Linux test. Confirmed 1200 × 850 Linux editor includes footer. Next inspect menu, active output, CI matrix and package.

## Packaging checkpoint
Run 52138275521 passed Windows including a real preset click. Linked Cocoa into the macOS test host for CFRelease. Linux validator and automation passed, then X_SetInputFocus targeted a hidden window. Restrict lookup to the mapped host. Added 7+7 preset checks, matching source, ZIP and draft gating on all jobs. Test open menus without inherited tooltips.

## Native X11 checkpoint
Run 52155426585 Windows package passed. Corrected lipo input ordering. Linux test now uses a raw X11 host window on a distinct connection to represent a DAW. Map and size the foreign GtkPlug explicitly because an unmanaged parent left it at 200 × 200. Verified the full 1200 × 850 initial frame locally and wait for actual content before testing. Removed tooltip obscuring native menu entries. Require the exact expected cutoff after the Mac/Windows preset click.

## Editor regression checkpoint
Run 52155958504 passed macOS universal and Linux. Windows host checked Noisy Keys cutoff after Teacher loaded a different sound. Check it immediately after Next as on macOS. Added Intel validator and host execution on Mac. Local X11 review found a tooltip covering filter entries and a layout issue after Teacher. Verified clear menu and lesson list, restored studio, keyboard hide/show and all three languages. Enforce hidden lesson layout even after removing learning class.

## Release candidate
CI 52156363854 passed all jobs. Draft 499901759 created for 8e60886. Inspected macOS archive and found blank CMake plist metadata. Added explicit bundle ID and version check. Reopen test covers spectrum, octave, keyboard and Teacher, with release of editor-only notes on detach. Six voices over seven presets at five rates used 1.469–3.168% of one CPU locally (DSP-only, four seconds per case, g++ -O3 -fwrapv). Initial reference render repeated with zero WEB error. Refresh existing draft only after all new tests succeed.

## Final verification
Release build 2d52980, CI 52156793041. All platform jobs and draft refresh passed. 47/47 validator tests on each architecture. Reviewed attached editor captures. Mac reopen test passed, bundle metadata confirmed. All five download digests matched GitHub draft 499901759. See QA.md for coverage and limits. Source archive targets the tested build, followed only by documentation. No publication or merge. Windows unsigned, macOS ad hoc only. Check OS security and host compatibility before public distribution.
