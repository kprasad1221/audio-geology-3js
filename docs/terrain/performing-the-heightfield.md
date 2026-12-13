# Performing the Heightfield

**Audio Geology · Study 04**　/　Pixel Rhythms Labs　/　12 December 2026

Start in silence with two neighboring rock faces. Can you let one catch the light while the dark seam between them stays open? Then let a note choose which face answers.

[Run locally](../../README.md#run-the-terrain-experiment) · [Previous study](spectral-geology.md) · [Three portable workshops](https://github.com/kprasad1221/pixel-rhythms-visual-music-skills/tree/314044f5de978a64519fc673c817c69e17cc5202)

## Hold the same chime as Study 03.1

Select **Snowline**. Keep **Routed** on. Start **Demo** and wait for **Track ranges**. The three buttons above Inspect hold real samples of *Moraine*. Try **8.90**, **9.19**, then **9.60** in **Inspect → Window**. Keep the camera fixed and follow the space between two spurs. Switch to **Perform** at 9.19 and press Play to hear the return.

![A thresholded synthetic double ridge at three moments in Moraine. Look at the dark notch at the top.](snowline.png)

At 48 kHz the center moves **0.474 → 0.550 → 0.462**. Half-width stays close to 0.089. The dark notch opens at the top of the test ridge and closes again. The detected log-band balance moves the selection, even though the ground stays fixed in the reference map. For a single-variable take, set the two other route sources to Off. The plate uses the default routes.

**Hold at (s)** also works on local tracks once measured. Seeking pauses playback, restores the spectral history from the measured track and clears visual memory. Press Play to continue there. Replay from an earlier cue to rebuild a trace. The microphone and live-range fallback have no measured timeline.

## First pass · use your hand

1. Start on **Rocky Mountain** in **04 · Operators**. Tap **Routed** to get **Manual**. This mutes modulation while the transport remains available. Choose **Overhead**, then **Inspect → Output**. Sweep **Black level** until two bright lines pull apart.
2. Switch **Level → kernel** to **Kernel → level** under Rocky Mountain. Hold everything else. Look at the saddle between two neighboring spurs. Then inspect **Edge I**, **First level**, **Kernel**, **Edge II** and **After floor**. The first level display follows its operator when the order changes.
3. Open **Sample a pixel**. Click on the small height map. A ring locates the sample on the terrain in Inspect. Arrow keys move one 512-grid cell and Shift moves eight. The values are normalized. Lift is a signed fraction of relief. Remove the ring before capture.
4. Press **Return** or **Perform**. Toggle **Dry** to bypass processing under the same light. Move the camera to grazing incidence. Find a difference worth keeping before assigning sound.

![Controlled operator-order comparison on an analytic ridge](order.png)

## A five-patch instrument

| Starting patch | Hand gesture | Starting musical routes | Fault to watch |
| --- | --- | --- | --- |
| Rocky Mountain | Trade level and kernel, then change sample spacing | Bass → radius, middle voices → black level, high attacks → emboss | Slender ridges break into glitter |
| Snowline | Move the elevation center and narrow the window | Log-band center → elevation, mids → width, treble → glow | The sweep reads as a uniform stripe |
| Wet stone | Orbit the same polished shelf while sweeping peak floor | Mid tail → floor, high light → emboss, bass → radius | The glint reads as painted white |
| Pigment tide | Change the signed offset and crossfade downhill into contour motion | Mids → offset, bass → center, high light → width | Color crosses banks or smears a landmark |
| Afterimage | Clear, then Strike once with playback stopped | Bass attacks → excitation, mid tail → speed, high light → radius | The next attack erases the previous phrase |

A patch change restores a complete starting point and clears visual memory. **Reset** reapplies the selected patch. Double-click a slider to restore its own starting value. The master **Mix** survives patch changes. Mix scales the displayed intervention. Inspection of intermediate fields remains possible at zero Mix.

### Stay on one vein

Keep the selection you found in Rocky Mountain. Set **Rise / cut**, **Emboss**, **Amber light**, **Pigment** and **03.1 response** to zero. Set **Wet polish** to one and **Excitation** to zero. Under **Audio routes**, route **Mids · weight → Excitation** at +100% and set both other sources to **Off**. Turn on **Routed**. Play **Demo**. Pause on a chord after **Track ranges** appears. Check **Roughness** and orbit in Perform. The selected location should stay put as the highlight moves. The source follows midrange energy. It does not identify chords.

Stay in this patch. Switch to Manual, keep excitation at zero and set **Trace mix** to 1, **Along contour** to 0, **Travel** to +22 px/s, **Half-life** to 1.7 s and **Diffusion** to 0.38. **Clear**, then **Strike** once. Watch the selected material travel. The point is to hear and see the same feature acquire a new behavior.

![Dry, wet and roughness comparison from the test mesh](surface.png)

## What the controls mean

**Contour** selects terrain using undisturbed elevation, half-width and a positive feather. Excitation writes the selected material. In Window only, the selection itself is the signal. Other sources still have diagnostic taps, but the edge stack is bypassed. The water mask and feathered shore protect writes.

**Rocky Mountain** takes elevation, wear, deposit, flow or signed fine relief. Edge I measures central differences. Black level, contrast and gamma decide which differences remain. A normalized nine-tap kernel redistributes weight across the axes. Radius moves the taps apart while horizontal bias redistributes weights. Wide spacing can alias. Edge II measures the absolute five-point Laplacian. Peak floor is a soft lower threshold. Diffuse edges bypasses Edge II in the output path. The order comparison swaps only the first level and kernel. These are interpretations of the TouchDesigner networks, with independent ranges.

**Surface** applies signed lift in relief units, wet darkening with reduced roughness and sky reflection, normal emboss, satellite pigment resampling after classification, additive amber light, and a blend of the original 03.1 response. Positive pigment travel follows downhill feature motion through backtraced sampling. A rotated gradient supplies the tangent. The pigment slider is inactive for ZIPs without satellite color. Original paint controls affect the 03.1 blend only. Try **03.1 · Paint** for the complete earlier instrument.

**Visual memory** holds a separate field on two alternating half-float targets. Each 60 Hz tick backtraces the donor, blends four neighbors, decays by half-life, then keeps the stronger of the received trace and local write. This can change total coverage. It is an artistic feedback system, with no mass conservation. Positive travel follows the downhill direction. At full Along contour the flow turns a quarter rotation. One grid cell is 1/512 of the terrain width.

- **Strike** stamps a full frame, opening Trace mix if zero. With the transport stopped it starts a bounded preview of approximately twelve half-lives. Turn excitation down to zero for a single isolated impulse. A positive drive continues to write on every active tick.
- **Freeze** holds the memory buffer while audio and other parameters can continue. Strike and **Step 1/60 s** can still write explicitly. Step leaves Freeze engaged. **Clear** resets both buffers, and active inputs can write again. Pause playback to hold ordinary simulation and sound history together. A fresh track, terrain or patch clears the memory.
- **Inspect** offers eleven views. Output shows the local write / trace mix before master gain. Lift ± includes the spectral blend. Roughness shows the final shading input, with darker values smoother. Numbers at a pin are sampled synchronously at a reduced rate during motion. Close the sampler when recording.

![Measured feedback field one second after a strike](memory.png)

**Audio routes** gives each of three connections a source, destination and signed depth. The routes use the current row of the existing 40-column analysis. They read enveloped voice energy, attacks, light, slow tails or an activity-weighted center of 32 log bands. The center estimates spectral balance, not fundamental pitch. Eight individual voice envelopes are selectable. The thumb holds a base value. Each modulation adds input × signed depth × full control span before clamping. A 10% move on a −1 to +1 control contributes up to 0.2. The number follows the effective result. Manual bypasses all three routes. For an isolated manual test also set **03.1 response** to zero.

## A short recording score

| Take | Camera and action | Review at normal speed |
| --- | --- | --- |
| 01 · Separation, 8 s | Overhead, static. Hold order A for 3 s, switch only the order, hold B for 5 s. Save both masks. | Which gap stays dark? Reject a comparison if the slider or camera changed. |
| 02 · Glaze, 12 s | Low oblique. Pause on one chord. Hold Dry, switch to Perform, then orbit with displacement and glow zero. | Which glint moves relative to its rock? Does the distant edge hold? |
| 03 · Wake, 10 s | Afterimage in Manual, transport stopped. Hold 2 s, Strike once, let the trace clear. Repeat at zero travel. | Distinguish spreading from downhill motion. Check protected shores. |
| 04 · Return, one 16 s phrase | Replay Moraine or a rights-cleared local track. Use the same cue twice, first with one route, then with a second. | Listen for onset, crest, release and one deliberate rest. Keep the simpler take if the second route obscures the first. |

**H** expands the view. **Esc** restores controls. **S** or **Still PNG** exports the current render canvas without DOM controls. Remove a probe ring if visible. Use a screen recorder for real-time video and check system audio. **Save patch** writes controls, routes and Mix plus reference metadata for terrain, playhead, camera, view, freeze and light. **Load patch** restores control values, routes and Mix only. Recreate the camera and playback and clear or pre-roll memory for a matching take. No media or paint pixels are embedded.

For each take keep the patch, recording, still, local track identifier and one sentence about a named ridge or a timed rest. A useful next comparison is a common excitation with two memory laws, continuous diffusion versus admission by peak survival.

## Lineage and code

| Pixel Rhythms Labs study | Idea carried forward |
| --- | --- |
| TOPs & PBR · Animating Materials | Filter and threshold the region that catches the light. |
| Depth as Terrain & Particle Field | Separate the immutable rest height from signed detail and displacement. Particle emission remains open. |
| Depth Field as a Control Surface | Sweep a narrow interval and inspect the gate. |
| TOP Displacement RGB Image | Pull a color sample along a slope, then turn across it. |
| Rocky Mountain Node | Compare the order of edge detection, shaping and neighbor sampling. |
| Kernels Journal | Give sample step, kernel spacing and energy shaping independent controls. |

[Shikhar’s Terrabanana](https://github.com/xikhar/terrabanana/tree/baceade1312bd01b35d8603d64c758dc02891444) remains pinned. [Spectral Geology](spectral-geology.md) credits Living Particles and Jellyfish Palace. [Operators](../../terrain/desk/operators.js) contains the GLSL, [engine](../../terrain/desk/engine.js) owns buffers, [patch](../../terrain/desk/patch.js) owns modulation and presets, and [panel](../../terrain/desk/panel.js) connects gestures to the existing player.

## Evidence and limits

All four plates use a deterministic synthetic 512² ridge and software OpenGL ES on Mesa. These are instrumented renders. The surface views use generated color and gradients, constant material means, an orthographic camera and the same display curve. The browser sky, close material tiles, final Three.js tone mapping, audio playback and Alpine erosion are outside this fixture.

- All 15 default routes moved over 960 readings of the 16-second demo at 48 kHz. At the three Snowline cues, 17.10% and then 20.34% of output-mask samples changed by more than 0.05 between adjacent frames. These fractions depend on the terrain.
- Swapping level and kernel changed **7.52%** of 262,144 post-window mask values by more than 0.05. The absolute difference panel uses 3× display gain. This measures sensitivity. It does not rank the images.
- Both Wet stone and Pigment tide changed rendered RGB at zero displacement. Their coverage masks matched the dry reference exactly. The Rocky Mountain patch moved 46 coverage pixels on this fixture.
- An Afterimage stamp dropped from a peak of 1 to 0.588 after 60 steps. Mean intensity rose from 0.054 to 0.068 as the field moved. A separate uniform one-second half-life check returned 0.490 and 0.240 at ticks 60 and 120 with half-float rounding.

Run `node --test tools/response.test.mjs tools/study04.test.mjs` for signal, preset and scheduling checks. On Linux with Mesa EGL, GLES 3 and NumPy, `python tools/check_operator_fields.py` compiles the assembled shaders and saves raw arrays in a temporary directory. For the remaining browser check use `python tools/verify_operators.py` with Playwright Chromium against the running dev server. Set AG_URL if needed. Also audition on the actual graphics hardware, particularly frame pacing with visual memory active.
