# Spectral Geology · Study 05.1 — Weather on the ridge

![A stream of gold grains crosses a violet ridge above the Alpine lake](terrain/fold/stills/together.jpg)

**What can move while the rock rests?** The ridge takes several notes to rise and settle. A gust crosses the saddle. A bright attack can fall as blue rain, and a heavier note can send a gold stream toward the lake. The light colors the stone as it passes.

## Run Study 05

**Already on the Study 05 branch?** Stop the development server, then run these commands from the repository root. The dependencies and terrain submodule are unchanged since [the first pass](https://github.com/kprasad1221/audio-geology-3js/tree/07ad4c254f8bed3b96b7ca61fc4dd87cf54b2885).

```sh
git pull --ff-only
npm run dev:05
```

Use Node.js 22 or 24 and a hardware-accelerated browser with WebGL 2 and linear filtering for floating-point textures. The Alpine maps live in a Git submodule, which GitHub’s source ZIP omits.

**From an existing Study 04 clone** (including a single-branch clone), run the following once from the repository root with your work saved.

```sh
git remote set-branches --add origin study-05-a-fold-above-the-lake
git fetch origin study-05-a-fold-above-the-lake
git switch --track origin/study-05-a-fold-above-the-lake
git submodule update --init --recursive
npm ci
npm run dev:05
```

**For a fresh copy** use a separate folder.

```sh
git clone --recurse-submodules --branch study-05-a-fold-above-the-lake https://github.com/kprasad1221/audio-geology-3js.git spectral-geology-05
cd spectral-geology-05
npm ci
npm run dev:05
```

Vite opens `/fold.html`. If the browser stays closed, append `fold.html` to the local URL printed in the terminal. Later, use `git pull --ff-only` on the Study 05 branch to pick up new commits. The regular `npm run dev` still serves Study 04 at the root. Its terrain picker, operator desk and **03.1 · Paint** remain available.

## Pick a view

Drag to orbit freely. Right-drag or Shift-drag to pan, and scroll to move closer. On touchscreens, drag with one finger to orbit or two fingers to pan and pinch. Alt-click the rock to set a new pivot on the underlying terrain. The pivot stays still when the ridge moves. **Overhead** opens the whole map. **Reframe** or double-click restores the selected camera without disturbing playback.

## Listen to one phrase

The study opens paused on **Moraine**. Use **Play** or drag the time slider. **Open audio** measures a local recording in this browser. **Demo** restores Moraine. Only the synthesized demo is bundled. The stills show a separate recorded performance.

| Hold in Moraine | Compare | What to look for |
| --- | --- | --- |
| 8.75 s | Original → Fold → Spires | Choose **Signed lift** after each change. Gold rises, blue drops. Compare the tips of the ridge. |
| 8.75 s | Normals → Fine cut | Both use clay lighting. The first changes how light travels over the face. The second moves vertices. |
| 9.19 s | Grains → Together | The same attack runs down a fixed face, then down a moving one. |
| 9.5 s | Shore → Together → Shore | Watch the bank in **Valley**. A trail meets the water and opens two arcs. |

**Music** lets the track drive the surface. Set **Phrasing** to zero for the earlier quick response, then bring it up to one for longer changes in the shape and elevation band. Repeat the passage with the same camera. The field note shows the moving center of the band. **Manual** holds the shape while grains follow detected attacks. **Elevation** and **Half-width** narrow the affected rock. Drag to orbit, scroll to zoom and press **H** to expand the canvas.

## What drives the image

- [Fields](terrain/fold/fields.mjs) takes the eroded Alpine height from [Terrabanana](https://github.com/xikhar/terrabanana/tree/baceade1312bd01b35d8603d64c758dc02891444). Four floating-point channels hold the original height, the signed Fold and Spires changes, and the fine difference between the rock and its slightly blurred copy. The field fades before the water. This study uses the bundled depth and normal images. It does not import EXR files.
- [Analysis](terrain/fold/audio.mjs) reuses the project’s FFT, attack detection and per-track ranges. Bass raises the fold in a short sweep, mids mix in Spires, and high frequencies control fine displacement and normal strength. A strong attack launches grains. The timing comes from the sound. The paths were drawn for this Alpine valley.
- [Phrasing](terrain/fold/phrasing.mjs) follows rises in the bass and changes in the surrounding chord. A strong crest opens a longer rise and release. A track is measured before playback, so a gesture can start before the peak. The elevation slider sets the center around which this band moves.
- [Wind and rain](terrain/fold/weather.mjs) travel through the air above the saddle. Attack timing, bass weight and upper frequencies determine which routes catch light. The renderer projects points close to the rock into a 512 × 512 texture, then uses that light on the terrain and water. The texture is rebuilt at the current playback time, including when paused or scrubbing.
- [Motion](terrain/fold/performance.mjs) evaluates the camera, surface and particle positions at the playback time so scrubbing is repeatable. [Route sampling](terrain/fold/routes.mjs) adapts the [Pixel Rhythms particle routes](https://github.com/kprasad1221/pixel-rhythms-visual-music-skills/blob/caca3477c58659363f60fa834a94660d936db905/skills/choreograph-particle-routes/scripts/routes.mjs).
- [The shared shader](terrain/fold/common.glsl) places the surface and grains on the same displaced height. [The fragment shader](terrain/fold/land.fs) changes the light at a finer scale than the 640 × 640 mesh.

Run `npm run test:05` for the field and motion checks. `npm run build` builds both study pages.

---

# Audio Geology · Study 04 — Performing the Heightfield

**Which parts of a mountain get to catch the light?** Start in silence. Pick out a vein, polish the stone, then send its reflection downhill with a single strike.

[![Dry and wet views with the same silhouette, followed by their roughness map. Controlled synthetic ridge.](docs/terrain/surface.png)](docs/terrain/performing-the-heightfield.md)

[**Open the workshop and recording score**](docs/terrain/performing-the-heightfield.md) · [Run locally](#run-the-terrain-experiment) · [Three reusable Pixel Rhythms skills](https://github.com/kprasad1221/pixel-rhythms-visual-music-skills/tree/314044f5de978a64519fc673c817c69e17cc5202) · [Study 03.1 checkpoint](https://github.com/kprasad1221/audio-geology-3js/tree/4fff9eee8422bbdedb8bfbce85512e92dc9686f9)

**First minute**　Choose **Rocky Mountain** and tap **Routed** to switch to **Manual**. Choose **Inspect**, sweep **Black level**, then swap **Level → kernel** for **Kernel → level**. Return to **Perform**. Choose **Wet stone** and orbit the same rock. Finally choose **Afterimage** and press **Strike** once without playing audio. Watch what remains.

**Hold one chime**　Select **Snowline**, start **Demo** and leave **Routed** on. Wait for **Track ranges**. Tap **8.90**, **9.19** and **9.60** in **Inspect → Window**. Watch two disconnected slopes answer the same note. [Measured cue comparison](docs/terrain/performing-the-heightfield.md#hold-the-same-chime-as-study-031).

**At the controls**　Try **Snowline** for a traveling elevation band and **Pigment tide** for color guided by slope. Open **Audio routes** to reassign three musical gestures. **Routed** uses the music and **Manual** holds the slider bases. **Dry** bypasses the desk under the current light. **H / Esc** expands or restores the view. **S** saves the current canvas. **Save patch** keeps the settings for another take.

The renderer, maps, audio engine and three earlier response modes remain available under **03.1 · Paint**, or append `?classic` to the dev URL. Use that view for the older exercises below.

## Run the terrain experiment

These are the original Study 04 checkout instructions. If you have Study 05 open, use **04 · Operators** to visit the same instrument without switching branches.

Use Git, Node.js 22 or 24 and a hardware-accelerated browser with WebGL 2 and floating-point render targets. Clone with the submodule so the renderer, worker, materials and sample maps are present.

```sh
git clone --recurse-submodules --single-branch --branch study-04-performing-the-heightfield https://github.com/kprasad1221/audio-geology-3js.git audio-geology-terrain
cd audio-geology-terrain
npm ci
npm run dev
```

Open the local URL printed by Vite. GitHub’s source ZIP omits submodule contents.

If you already have a local copy, start from its root with your work saved. This also fetches Study 04 into a single-branch checkout.

```sh
git fetch origin study-04-performing-the-heightfield:refs/remotes/origin/study-04-performing-the-heightfield
git switch -c study-04-performing-the-heightfield origin/study-04-performing-the-heightfield
git merge --ff-only origin/study-04-performing-the-heightfield
git submodule update --init --recursive
npm ci
npm run dev
```

If the local branch already exists, use `git switch study-04-performing-the-heightfield` for the second command.

## Audio Geology · Study 03.1 — Spectral Geology

**Where does a high note land?** In the Alpine valley, warm light picks out the snow, blue light travels through cuts and bass moves the low ground. Drag to orbit. Press **H** to hide the controls and **Esc** to bring them back.

[![Spectral Geology in the Alpine valley](docs/terrain/spectral.jpg)](docs/terrain/spectral-geology.md)

[**See the three comparisons, source studies and playback notes**](docs/terrain/spectral-geology.md) · [Run locally](#run-the-terrain-experiment) · [Study 03 checkpoint](https://github.com/kprasad1221/audio-geology-3js/tree/2bd998e304c2689bfe56e2f79605fcc5df80bf82)

Play *Moraine*, wait for **Track ranges**, then pause on a chime. Open **Sound only** and switch between **Painted**, **Landforms** and **Spectral**. Follow the near snowline. Return to **Reactive** to compare **Alpenglow** and **Daylight** at the same moment. **Original** shows the undisplaced daylight terrain. For a still alpenglow comparison, set Relief to zero in Reactive.

## Study 03 · Painted Terrain

Where should a sound move the land? Paint bass into a valley, mids along a slope and high notes across a summit. Change the music and the same landscape responds differently.

This experimental branch combines Audio Geology [Study 02.2](https://github.com/kprasad1221/audio-geology-3js/tree/299344d0280ceaf665dc98fa11e67f24786225d1) with [Shikhar’s Terrabanana](https://github.com/xikhar/terrabanana/tree/baceade1312bd01b35d8603d64c758dc02891444). The four example landscapes, painting and audio analysis run locally **without an API key**. The original three studies still open from the root `index.html`.

[![The Alpine valley responding to the demo loop](docs/terrain/reactive.jpg)](docs/terrain/reactive.jpg)

**One paused note, three views** · [Original landscape](docs/terrain/original.jpg) · [Reactive landscape](docs/terrain/reactive.jpg) · [Sound contributions](docs/terrain/sound-only.jpg)

## A listening experiment

1. Press **Play**. *Moraine* is a 16-second loop composed for the test. The meters read its audio through the same analysers as an uploaded track.
2. Choose **Overhead** and **Sound only**, then **Clear**. The ground goes dark while the audio keeps playing.
3. Paint one amber **Bass** patch on dry ground and a separate violet **Highs** patch. Listen for the low notes and chimes. Watch which patch lights up. **Erase** removes a response. **Undo** takes back a stroke.
4. Select **Reactive** and **Reset view**. Pause, switch to **Original**, then back to **Reactive**. The camera and music stay at the same instant. Move **Relief** to zero for another comparison.
5. **Reset map** restores the altitude-based split. Switch landscapes to try a different shape. Edits are remembered per landscape until reload. **Audio file** loops a local recording. **Mic** requires permission on localhost or HTTPS. Pausing releases the microphone.

## What runs when

| Stage | What happens | Where |
| --- | --- | --- |
| Designing new land in [Terrabanana](https://xikhar.github.io/terrabanana/) | The painted layout describes land cover. Generate sends it to fal for one satellite image, then three requests for depth, surface normals and a water mask. | Optional [upstream generation](https://github.com/xikhar/terrabanana/blob/baceade1312bd01b35d8603d64c758dc02891444/src/fal/generate.js) requires a key. This experiment does not call it. |
| Selecting a sample | The source images already exist. Terrabanana’s worker combines depth and normals, erodes the surface and measures slopes, wear, deposition, flow and occlusion. | Local work at load time. |
| Importing custom terrain | Choose **Import terrain ZIP…** in the terrain menu. A Terrabanana map export supplies the 16-bit height and, if present, satellite colour and water. The study measures the shape without eroding it again. | Local import. The working grid is 1024 × 1024. |
| Painting a response | A separate RGB texture assigns weights for bass (30–150 Hz), mids (150 Hz–2.5 kHz) and highs (2.5–16 kHz). The brush footprint also appears on the 3D surface. | Updated on each edit. |
| Listening | The measured spectrum and its recent history displace the mesh. Lighting, slope, shadows and colour follow the modified surface. Water masks attenuate displacement at shorelines. | Local Web Audio and GPU work on each simulation step and rendered frame. |

### How a note becomes a ridge

**Spectral and Landforms** share a four-channel audio history, measured track ranges and terrain masks. [Study 03.1 notes](docs/terrain/spectral-geology.md) describe how they differ and credit Living Particles, Jellyfish Palace and Terrabanana.

**Painted** preserves the earlier route below.

[Signal](src/signal.js) turns 512 FFT bins into a 256 × 1 float texture. [The field](src/field.js) deposits it into a scrolling 256 × 256 height history at a target of 60 steps per second. [The audio adapter](terrain/sound.js) groups the eight Study 02 bands into three brush controls, with a second, longer FFT for bass and low mids.

[The terrain shader](terrain/relief.js) mixes 64% present band energy with 36% spectral history. Within each register, west to east selects frequency and low to high ground selects recent to older samples. This lets the trace of a note travel uphill. Pausing freezes the field. After a transition to silence, the history fades. The GPU writes three local contributions into RGB and the total height change into alpha, then adds that height to the base geometry. Erosion and ambient occlusion stay fixed. A sound leaves a temporary imprint.

The [terrain adapter](terrain/land.js) uses Shikhar’s code and sample data through a Git submodule pinned at [`baceade`](https://github.com/xikhar/terrabanana/tree/baceade1312bd01b35d8603d64c758dc02891444). No upstream files are modified. Changes to its shader structure require reviewing the integration in `terrain/relief.js`. The original project's code and assets remain under their respective owners’ terms.

### Verification

`npm run build` produces `terrain/dist`. Use `npm run preview` to check it. To run the optional audio and map checks, leave the dev server running and use a second terminal.

```sh
python -m pip install playwright numpy
python -m playwright install chromium
node --test tools/response.test.mjs
python tools/verify_terrain.py http://127.0.0.1:5173
```

Use the port that Vite printed. The [check](tools/verify_terrain.py) uploads 94 Hz, 700 Hz and 6 kHz WAVs plus silence, reads back the GPU texture, checks painting and undo, loads all four landscapes and imports a synthetic R16 ramp. It checks signal routing and displacement data. Frame rate depends on your GPU.

---

# Audio Geology 3JS · Study 02

A geological instrument for visual music.

Sound becomes a field with memory, and the field becomes geology. This is **Audio Geology**, a TouchDesigner terrain system by Pixel Rhythms Labs, rebuilt for the browser in three.js with no build step.

**Study 02** keeps the solved core from study 01 (spectrum → 256 × 1 row → feedback field) and adds a render layer around it: three studies that read the same field in different ways, and an interface that shares their material.

| Study | What you see |
|---|---|
| **Strata** · mineral daylight | A cut specimen. Height contours are fixed to the field; deposit laminations travel with the rows, one per 0.25 s; the cut faces continue the same strata. |
| **Currents** · cobalt observatory | Up to 4,096 ribbons that follow a slope direction derived from the field, over a dark supporting surface. |
| **Sediment** · spectral specimen | 16,384 GPU-displaced grains, thin history slices at real ages, survey rulers in real Hz and seconds. One register carries spectral colour. |

Switching study never touches the field, the audio position or the camera.

**Voices** (iteration 02.2) splits the spectrum into eight bands and follows each one as its own voice, with its own envelope, onsets, colour and motion. Each voice's record travels back with the ground, so different rhythms leave different spacings: a polyrhythm becomes visible as interleaved stripes.

## Run it

ES modules and the microphone need a local server:

```
npx http-server . -c-1
```

Then open http://127.0.0.1:8080. Study 01 is still on `main`.

### Currents comparison

Open [Currents with call and reply](http://127.0.0.1:8080/?study=currents&look=counterpoint&bpm=144) or choose **Currents** in the study rail. **Original**, **Palette**, and **Call + reply** switch in place while the track plays. Hold freezes the world for a closer comparison. BPM sets the gesture timing by hand. The built-in test runs at 120 BPM. The Bell Vault comparison uses 144.

![Original, Palette, and Call + reply on one Bell Vault frame at 5.75 seconds](docs/currents-counterpoint/bell-vault-5.75s.jpg)

| Look | What controls the ribbons |
|---|---|
| Original | The Study 02.2 cobalt material, silver directional highlights and existing eight-band voice colors. |
| Palette | Water and filament ramps sampled from the Stellar Tide Court Krea clip. Height colors the water, and voice activity and the lighting reveal filament highlights. |
| Call + reply | Every four beats a cyan-to-silver crest travels toward older rows. One beat later, a gold inlay crest travels toward newer rows on a second ribbon bed. The existing sub, bass and low-mid levels weight the call when it starts. The reply inherits 85% of that strength. |

**Fixed-passage check.** The comparison used the Bell Vault Daydream track from 5.00 through 10.00 seconds. Each pair of renders used the same field, camera, spectrum and source time. At 5.75 s both crests are visible on separate beds. By 6.37 s the silver crest has finished and the reply is ending. The palette alone makes the quiet ground darker and less varied than Original. The score makes the exchange legible, though it repeats on the chosen grid across changes in the arrangement.

**Portable source.** `src/shared/score.js`, `src/shared/palette.js` and `tools/sample_palette.py` match the [Living Particles source](https://github.com/kprasad1221/Living-Particles-3js/tree/c654ae403c5bece4822dd38024228c1fc468acd4). The sampler reproduced the checked-in palette byte for byte from the [sampling spec](palettes/sources/stellar-tide-court.take-a.spec.json) and its linked take. The two paths, their directions, the band weighting and the ribbon material were composed for Audio Geology. Pitch and beat recognition are outside these three modules.

## Signal → Filter → World

```
SIGNAL   source → spectrum → gain → lag → resample → Attention → 256 × 1 float row
VOICES   spectrum → 8 bands → envelope + onset per band → 8 × 256 record that moves with the rows
FILTER   H: canonical feedback field, 256 × 256 float, stepped at a fixed 60 Hz
         D: derived field (smoothed height, ∂h/∂u, ∂h/∂v, curvature), rebuilt once per frame
WORLD    the active study reads H and D
```

| TouchDesigner | Here |
|---|---|
| Audio File In + spectrum | Web Audio `AnalyserNode` (`src/audio.js`) |
| Math, Lag, Resample CHOPs | `cookSignal()` in `src/signal.js` |
| CHOP to TOP | a 256 × 1 float `DataTexture` |
| Feedback TOP → Translate → Convolve → Level → Composite | `src/field.js`, one fragment shader, two targets swapped every step |
| Analyse / Slope TOPs | the derived pass in `src/field.js` |
| Grid SOP + displacement, Instancing, Point sprites | `src/world/strata.js`, `currents.js`, `sediment.js` |
| Custom parameters | the instrument edge and Inspect (Tweakpane) |
| Timeline at a fixed cook rate | `src/clock.js` |

## Controls

| Control | What it does | Range · default |
|---|---|---|
| **Memory** | nominal half-life of the feedback decay: `decay = 2^(−1 / (60 · halfLife))` per step | 0.25–12 s · 2.88 s (exactly study 01's 0.996) |
| **Weathering** | kernel blend, identity → 3 × 3 gaussian | 0–1 · 0.75 |
| **Relief** | displacement height | 0–5 · 2.4 |
| **Detail** | render-only, per study: Strata contour contrast + fine normals; Currents ribbon count + width; Sediment grain size + dust | 0–1 · 0.5 |
| **Light** | key-light azimuth at a fixed elevation | 0–359° · 215° |
| **Attention** | weights a frequency range before the field, with ⅓-octave tapers; shown on both monitors | full range |
| **Voices** fader | how much the eight voices colour and move the world (render only) | 0–1 · 0.6 |
| **Voices** layout | where each voice lives: Register (its frequency columns), Elevation (low voices in basins, high on crests), Woven (scattered grains or ribbons, each one voice) | per study: Strata Elevation, Currents and Sediment Woven |
| **Play / Pause** | file and world together; the test signal pauses its own clock | |
| **Hold** | freezes the field while audio and the signal monitor continue; Release resumes with no catch-up burst | |
| **Restart** | source to the start, clears H, D and smoothing; keeps camera and settings | |
| **Clear memory** (Inspect) | clears the field and smoothing without seeking | |
| **Survey / Detail / Score** | camera bookmarks; Score lays the history axis horizontally | |
| **Perform** | hides explanatory labels; source and transport stay | |

Inspect shows the exact parameters, the live mapping of the active study, actual texture formats, a draw/triangle readout, a 60-second frame-time capture, and preset export/import.

## Voices

| Band | Hz | Analysis | Polyrhythm test voice |
|---|---|---|---|
| sub | 30–60 | 4096-point FFT, 11.7 Hz bins | 8 s swell |
| bass | 60–150 | 4096 | kick every beat (0.5 s) |
| low mid | 150–400 | 4096 | dotted eighths (0.375 s): 4 against 3 |
| mid | 400–1k | 4096 | three across two beats (0.333 s) |
| upper mid | 1–2.5k | 1024-point FFT, 46.9 Hz bins | clap on 2 and 4 (1 s) |
| presence | 2.5–5k | 1024 | five across four beats (0.4 s) |
| brilliance | 5–10k | 1024 | sixteenths (0.125 s) |
| air | 10–16k | 1024 | seven across four beats (0.286 s) |

Per voice, every 60 Hz step: an adaptive range (slow peak and floor, so a quiet hat and a loud kick both use 0..1), an envelope (attack 12 ms, release 0.24 s for sub down to 0.06 s for air), and an onset pulse when the rise beats 1.8 × its recent average. Rendering uses a presence curve, smoothstep(0.22, 0.92, level), so a voice colours the ground while it sounds and lets go between notes.

In the world, each voice has a palette colour, an onset glint, and one noise octave of motion whose spatial frequency rises with the band's audio frequency: 2 cycles across the field for sub up to 80 for air. Bass moves broad folds, air ripples fine grain. The two finest octaves are per pixel in Strata. **Memory ↔ now** (Inspect) blends between the record carried by the rows and the present moment everywhere.

The shelf's Voices score is drawn from the same record the world reads, over the same window as the Filter heat map.

## Timing

Study 01 cooked once per display frame, so on a 120 Hz screen the field evolved twice as fast and its history window was half as long. Study 02 steps the field at a fixed 60 Hz. At most 4 steps run per display frame; a slower frame drops the extra steps instead of bursting to catch up. The canonical field and the voice record after 360 steps are bit-identical at 30, 60 and 120 Hz displays (see `tools/`).

## Performance

Budgets, not measurements: the canonical field stays 256 × 256; Strata draws about 132 k triangles, Currents about 65 k at Detail 0.5, Sediment 16,384 points. A normal frame is 5–6 draw calls including the feedback, derived and preview passes. The drawing buffer is capped by a pixel budget (Light 1 MP, Balanced 2 MP, High 3.5 MP; Inspect → Render). Measure frame times on your own device with Inspect → **Measure 60 s**.

## Tools

`tools/` holds the headless checks used for this study (Python + Playwright, a fake clock, software WebGL): timing invariance, overload policy, study-switch continuity, transport states, and fixed-excerpt captures. See `tools/README.md`.

## Built with

- [three.js](https://threejs.org) 0.186.0
- [three-custom-shader-material](https://github.com/FarazzShaikh/THREE-CustomShaderMaterial) 6.4.0 (vanilla build)
- [Tweakpane](https://tweakpane.github.io/docs/) 4.0.5

All three load from jsDelivr through the import map in `index.html`.

## License

MIT. See [LICENSE](LICENSE).

---

Part of Audio Geology, a [Pixel Rhythms Labs](https://github.com/kprasad1221) project.
