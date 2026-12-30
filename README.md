# analogBEAST VST3 0.1.1

## Installation

Download the ZIP for your host architecture. Compare its SHA-256 with SHA256SUMS using Get-FileHash on Windows, shasum -a 256 on macOS or sha256sum on Linux. Quit your host, extract the archive and copy the **whole analogBEAST.vst3 folder** into the following directory.

| Host | Destination | Requirements |
| --- | --- | --- |
| Windows x64 | C:\Program Files\Common Files\VST3 | Microsoft Edge WebView2 Evergreen Runtime |
| macOS 12+ Intel / Apple Silicon | ~/Library/Audio/Plug-Ins/VST3 | System WebKit |
| Linux x64 | ~/.vst3 | Ubuntu 24.04 compatible, libwebkit2gtk-4.1-0, GTK 3, X11/XWayland, XEmbed and host run loop |

Rescan VST3 instruments, add analogBEAST to an instrument track, enable monitoring and play MIDI notes. Windows builds lack Authenticode signing. Mac bundles are ad hoc signed and lack notarization. OS security settings may block them. Use only a verified build. Remove the same folder to uninstall.

## Playing

Six voices, velocity, pitch bend (12 semitones each way), CC1, sustain CC64 and host automation. MIDI routing, learn and recording belong to the DAW. Keys toggles the keyboard. Click the graduation cap to enter Teacher and BEAST to return. Use the folder for preset exchange. User patches are project-local. Export a copy for reuse. The source WEB instrument has no step sequencer.

## Build and verification

GPL-3.0-only. See LICENSE and the bundled OFL font licenses. Steinberg VST3 SDK uses MIT terms. WebView2 is a Microsoft runtime dependency. VST is a trademark of Steinberg Media Technologies GmbH.

Use Node 22, CMake 3.25+, Python 3 and a C++17 compiler. From a clean source checkout run the platform dependencies and commands in .github/workflows/build.yml. Run bash sdk.sh sdk, npm ci and npm run build before CMake. Configure with cmake -S . -B build -DVST3_SDK="$PWD/sdk" -DCMAKE_BUILD_TYPE=Release then run cmake --build build --config Release --target analogBEAST validator hostcheck windowtest. For universal macOS pass "-DCMAKE_OSX_ARCHITECTURES=arm64;x86_64" -DCMAKE_OSX_DEPLOYMENT_TARGET=12.0 at configure time. Find the bundle in build/VST3/Release. The matching source archive and SHA256SUMS accompany each draft.

Factory bank v1 includes 7 legacy patches and 32 categorized MOVE patches. See RELEASE.md.
