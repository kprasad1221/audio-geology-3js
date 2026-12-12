# Spectral Geology · 03.1

*Pixel Rhythms Labs · 11 December 2026 · [Run the study](../../README.md#run-the-terrain-experiment)*

A small bend of light in the valley, a blue answer in a cut, a warm edge on the snow. Can you still tell which part of the mountain played when the light has gone?

[![Alpenglow over the Alpine valley, with the map and audio controls visible](spectral.jpg)](spectral.jpg)

## One pause, three readings

The same Alpine landscape, default paint, 100% relief and *Moraine* paused around 9.19 s. Watch the gap between the projecting spurs on the near ridge. Open a frame to inspect it at full size.

| A · Painted | B · Landforms | C · Spectral |
| --- | --- | --- |
| [![Broad frequency zones](painted-mask.jpg)](painted-mask.jpg) | [![Static geology masks](landforms-mask.jpg)](landforms-mask.jpg) | [![Selected facets of the same terrain](spectral-mask.jpg)](spectral-mask.jpg) |
| Study 03 combines the live meters and scrolling spectrum. | The brush follows the rock. Each register shares one envelope across its region. | The flanks sample different frequencies and recent times. Relief follows the signed detail of the rock. |

**Sound only** shows the three local light contributions. In B and C, displacement is a separate fourth value. A dark gully can still have residual movement. Switching between B and C keeps the same analyzed passage. Comparing A to C changes the analysis as well as the geometry. For the [original presentation](https://github.com/kprasad1221/audio-geology-3js/tree/2bd998e304c2689bfe56e2f79605fcc5df80bf82), select Painted and Daylight.

## What to try

Follow the winding stream, then watch which snow edge answers the next high note. The **Alpenglow** look draws on Pixel Rhythms’ Krea H3 visual music studies. The stream carries warm reflections, blue light picks out cuts, and individual crests catch a shorter flash. Switch to **Daylight** to study the shape under the earlier lighting.

## Where the code came from

- [Living Particles · composed motion](https://github.com/kprasad1221/Living-Particles-3js/tree/c654ae403c5bece4822dd38024228c1fc468acd4/src/analysis) supplied the FFT, feature extraction and harmony files. Its [response channels](https://github.com/kprasad1221/Living-Particles-3js/blob/c654ae403c5bece4822dd38024228c1fc468acd4/src/response.js) keep lift, hits, rim light and color separate. [MIT license](../../terrain/analysis/LICENSE).
- [Jellyfish Palace · Fluid](https://github.com/kprasad1221/jellyfish-palace-3js/blob/cc8f8e7442d497677bbb440dbcc9136f5112f3d3/dist/src/response-filter.js) supplied the per-band range mapping adapted in [range.js](../../terrain/analysis/range.js). Each band has its own quiet and bright endpoints.
- [Audio Geology · Currents](https://github.com/kprasad1221/audio-geology-3js/tree/299344d0280ceaf665dc98fa11e67f24786225d1) and [Pixel Rhythms visual music studies](https://github.com/kprasad1221/pixel-rhythms-visual-music-skills/tree/main/skills/tune-audio-reactive-motion) explore how one gesture can leave a trace for a second gesture to answer.
- [Shikhar · Terrabanana](https://github.com/xikhar/terrabanana/tree/baceade1312bd01b35d8603d64c758dc02891444) provides the landscapes, terrain processing, materials and viewer. The pinned submodule stays unchanged. This branch adds [musical relief](../../terrain/geology.js), [Alpenglow](../../terrain/alpenglow.js) and the comparison interface.

## Playback notes

**Track ranges** means the local worker has measured the recording. Microphones, tracks over five minutes, files with more than two channels and the period while a track loads use **Live ranges**. The latter uses rolling levels and has less precise attack timing. If the worker cannot run, the live path stays active.

For your own audio, use [the test setup](../../README.md#verification). With Vite on port 5173, run the following on a stereo file at least five seconds long. The first command needs FFmpeg. The Python script compares motion at fixed ridge locations in Landforms and Spectral.

```sh
ffmpeg -i song.wav -vn -ac 2 -ar 48000 -f f32le recording.f32
node tools/inspect_recording.mjs recording.f32 0 5
python tools/ridge_check.py song.wav 0 5
```
