# ShaderLab Alphabet Studio

Browser editor to create artistic 2D/3D alphabets for Voxen / Meta Quest 3.

Live: https://mylab33.github.io/shaders/

## Fonts from lettering photos

Open **Fonts** and choose a tightly framed PNG, JPEG or WebP up to 20 MB.
**Convert photo with OpenAI** sends the image directly from the browser using
your API key. Choose a vision model available to your account under OpenAI
settings. Check the detected letters before using **Generate missing letters**.
This sends vector samples for additional paid requests. Edit the target
characters to limit generation to the letters you need.

Select a glyph to adjust its proportions or baseline. Type a preview, then
download the OTF before reloading. The working outlines stay in this tab.
To use the font in 3D, open or create an editable scene in **Scenes**, return
to **Fonts** and choose **Add text to scene**. This adds the font file and
a text object to that scene. The source photo stays out of the scene.

## Workflow

Alphabet → Texture → Extrusion → Refine → Export. Always includes A–Z, a–z
and 0–9. Optional accents, punctuation and custom Unicode characters.
Font outlines are parsed from TTF / OTF / WOFF via OpenType and extruded
using Three.js. Built-in Roboto/Inter fonts are loaded from CDN.

Texture generation uses OpenAI BYOK directly in the browser (no backend);
a reference image can be supplied. A shared portable GLSL material function
is compiled with WebGL2. No effects or animation by default.

The preview uses OrbitControls; characters are selected in an alphabet grid.
Extrusion modes: Flat, Linear, Bevel, Inflated, Twist and Outline.
Independent GLB export has PBR fallback materials. The VXA ZIP package includes
the GLB, shader, parameters, and font file. Import VXA to resume editing.
See the VXA v1 specification in docs/voxen-alphabet-v1.md.

## Scene editor

Open **Scenes** and use the current alphabet or import a VXA ZIP. Add an object
and choose its shape (1 m cube or cylinder Ø 1 m × 2 m).
Set dimensions in meters and fit shader alphabet text across the full width and
height of the object. Shapes default to wireframe guides that disappear during
playback. Enable **Show solid shape in playback** for visible volumes and GLB
export. For font text, **Shadow · Ombrage** offsets the back face by depth
times the tangent of each tilt angle (−80° to 80°). A shader covers the
front while the side and back colors control the shadow.
Self-contained GLB models are available. Scene settings provide a non-positional
global sound with volume and loop controls. Local sound is an object property,
not a separate object. Only assets referenced by objects or the global sound
are persisted or included in the scene ZIP.
Under step 5 (Sound), attach a local audio file to a shape or model and choose
whether it loops (on by default). Local and global volume sliders range from
1 to 10 (5 is normal gain, 10 is double gain). Positional sound follows the entire object transform,
is embedded in the scene ZIP and defaults to looping during the object cue.
With Loop off, it plays once when the emitter passes within 4 m of the camera.
Spatial attenuation starts at 4 m and increases as distance grows.
Bounce, Dance, and Flow are deterministic local animations, separate from
timeline motion. Object properties and scene settings save automatically when a
field edit is completed; navigate directly between the six object tabs. In Timeline movement, choose a time and edit XYZ position,
rotation or interpolation to create or update a keyframe automatically. Signed coordinates use the regular keyboard on mobile, so values such as -10
can be entered directly. Add keyframe captures an unchanged pose. Click a diamond
on the track to edit that keyframe. Playback repeats the entire scene and all
sound cues until paused. Double-tap the 3D preview to enter or exit fullscreen;
on mobile it uses landscape orientation. Scene fullscreen always uses the
passenger view, starts loop playback from the beginning, and stops playback and resets the
timeline when leaving fullscreen. It returns to the previous view mode on exit. Scrub or play to preview the motion;
return the playhead to 0 to use the initial-transform gizmo.
Prompt edits propose changes to the selected object for review before applying.
Static hosting saves the current scene locally in IndexedDB.

The portable `.scene.zip` contains `manifest.json` (`shaderlab-scene` v2) and
the assets under `assets/<id>.<extension>`. Positions are in meters in glTF's
Y-up space. The passenger camera starts facing negative Z. Rotations are XYZ
Euler angles in degrees. Object start and end are timeline seconds. An absent
end limit is encoded as null, and audio always ends when its file finishes.
Text entrance scales from 60% to its authored scale. Shape dimensions,
local animation, and keyframes are part of the v2 scene schema. The runtime currently
ships in ShaderLab's browser preview.

### Shape morphs

In **Scenes → Objects**, add two **Solid shape** objects. Set their dimensions,
positions and colors, then select the starting object. Under **Motion → Shape
morph**, choose the destination, set the start and end in scene seconds and
choose Linear or Ease in/out. **Create morph** previews the midpoint. Scrub
the timeline to inspect the transition or return to 0 s in the paused editor
to move either endpoint. **Remove morph** keeps both objects.

During playback one solid volume replaces the pair, including wireframe guides.
It follows the first object's motion until the transition and the second
object's motion afterwards. Its lifetime runs from the first cue's start to
the second cue's end. Audio cues remain independent. Each box or cylinder
can belong to one pair. Particle effects and imported models are excluded.
Scene ZIP preserves the editable pair. GLB exports animated mesh weights and
uses the optional KHR_animation_pointer extension for color changes. Players
without that extension keep the starting color.

### Text morphs

Import two fonts in **Scenes → Files**, then add a text object for each font
in **Objects**. Set each word under **Text** and its dimensions under **Motion**.
Select the starting text and open **Motion → Text morph**. Choose the destination
by its text and font, set the interval, then click **Create morph**. Scrub the
timeline to preview the result. The same font can also be used at both ends.

Letters are paired from left to right. Extra letters, accents and holes grow
or contract as the outlines change. The transition uses filled contours, face
colors and fitted depth. The preview shows the original shaders and extrusion
profiles before and after the transition. GLB uses filled contours throughout
and samples the triangulation at 21 stages while the vertices move continuously.
The editable scene ZIP keeps both original fonts and text settings. VXA
alphabets and particle emitters cannot be paired as font text.

## Audio and shared scenes

In **Audio**, select an MP4 video (up to 256 MB) or audio file (up to
32 MB), then press **Split sounds**. The browser decodes the audio track,
converts it to 48 kHz mono WAV, reduces noise with RNNoise and detects
quiet gaps in the cleaned recording. Files stay local. The limit is five
minutes and the browser must support the audio codec of the selected file.

Tap the waveform or use the sound list to preview a clip, download its WAV
or use it as the global scene sound. **Download all (.zip)** saves numbered
WAVs. **Full recording** offers both the converted and cleaned WAV.

Noise reduction is tuned for speech and can suppress sound effects.
Uncheck **Reduce noise before splitting** to skip it. With this option off,
PCM and floating-point WAVs retain their original samples, channels and
sample rate. Source metadata and cue points are excluded from clips.
RNNoise uses @jitsi/rnnoise-wasm 0.2.1 (licenses in src/rnnoise).

Raise the silence threshold to ignore noise or lower it to catch quieter
sounds. The minimum pause starts at 160 ms. Shorten it to split closer
sounds or lengthen it to keep a phrase together. Sounds that overlap
without a quiet gap stay together.

Static hosting keeps drafts in IndexedDB. In **Scene settings → Scene with AI**,
choose creation or editing, describe the scene and review the proposed JSON
before applying it. OpenAI receives the direction, scene properties and available
font and model names. Asset bytes, audio and shader sources stay out of the
request. Import fonts first for text. Creating replaces the local draft after
confirmation or creates a separate project in the shared studio.

The default Docker target serves the static site (`ghcr.io/mylab33/shaders:latest`). Build the shared studio
with `docker build --target studio -t shaderlab-studio .`. CI publishes
`ghcr.io/mylab33/shaders:studio-<full commit SHA>`. The current main build also gets
`ghcr.io/mylab33/shaders:studio-latest`. Set STUDIO_ORIGIN to
the exact browser origin, mount writable storage at /data, and run an
authenticating proxy in the same pod. The server listens on 127.0.0.1:8080
and trusts X-Forwarded-User from that proxy. Keep the 5 GiB volume backed up.
The library accepts archives up to 193 MiB with a total limit of 4800 MiB.

### Live shared projects

In Scenes, use the Scene dropdown above the preview to open a shared
scene. New scenes and ZIP imports from **Files** create separate projects
visible to everyone in the studio. Edits save automatically. The refresh
button updates the list.
Use Copy link to invite other studio users. Open the editing status to see
who is connected. Passenger view is beside the timeline.

One browser tab edits at a time. Viewers can navigate the preview, play
the timeline and request control. The editor can pass control after
saving, decline or release it. An idle connection expires after 30 seconds.
Use Take control when no editor is active. Each participant controls
their own camera and playback. During a drag, viewers at time zero see transient transforms over
WebSocket. Committed changes, participants and control changes are signalled
through that same connection. HTTPS handles durable revisions and file transfer.
If disconnected, the editor pauses shared edits until it reconnects. If control is lost with pending
changes, download the unsaved ZIP before leaving.

The single-process server stores the latest project revision and its
assets under /data/projects. Assets are reused across edits. There is
no automatic revision history. Keep ZIP backups for milestones.
Session ownership is in memory and resets on restart. Keep one replica
and one server process. Existing snapshots remain stored on the server.

### Install on mobile

Open the studio and tap Install. Chrome on Android can install it from the
browser menu. In iPhone Safari use Share → Add to Home Screen → Open as Web App.
A standalone window may require a new sign-in. The authenticated studio
needs connectivity. Its service worker only caches icons, the smoke texture
and the audio processing module. Navigation, project files and login responses
are excluded from the cache.

## Develop and test

    python3 -m pip install -r requirements.txt
    python3 -m unittest discover -s tests

    python3 -m http.server 8080
    npm test
    npm run check
    docker build -t shaderlab .
    docker run --rm -p 8080:80 shaderlab

Existing GitHub Actions builds and publishes an OCI image and also runs
Node tests and JavaScript static syntax checks.

## Limitations

Three.js, OpenType and JSZip load from public CDNs at runtime; the first
load needs connectivity. The user's OpenAI key is exposed to browser
JavaScript, so use a restricted key. CORS policies apply.
GLB exports a standard PBR fallback; portable GLSL resides in the VXA ZIP
package, not a glTF extension. The native Voxen importer is future work.
GLSL ES 3.0 WebGL2 is not directly equivalent to Vulkan GLSL.

## Standalone texture mode
**Materials → Texture** supports a base shader and two additional layers.
Select a layer before importing, generating or editing GLSL. Layers share
color and time controls. Each has opacity and upper layers offer Normal,
Add, Multiply and Screen. Use `texture(iChannel0, uv)` to read the raw base
or `texture(iChannel1, uv)` in layer 3 to read layer 2. Sampling evaluates
the earlier shader again at that UV. No feedback or external textures are
available. The local draft keeps editable layers and GLSL export combines them
into one material.

## Unified sessions
Texture → Refine → Alphabet → Extrusion → Export Full. Sessions are stored in browser IndexedDB; each page load starts a new session. The full VXA ZIP contains the font, all glyph GLBs, shared GLSL and material parameters. API credentials are not stored in session records.

External shader import supports single-pass GLSL main() and Shadertoy mainImage() via UV coordinates and virtual 1024×1024 resolution. Mouse inputs are zero. External textures, multipass feedback and unsupported uniforms are rejected.

### Procedural materials in scene GLBs

Scene export embeds GLSL in the optional material extension `VOXEN_procedural_material`.
Version 1 stores the `material(vec3 position, vec2 uv, float time)` source, linear RGB
arrays `primary`, `secondary`, `tint`, UV scale, playback speed, duration in
seconds and per-glyph phase offset in seconds. The clock is zero at speed zero,
otherwise `(elapsed * speed + offset) % duration`. Ordinary glTF viewers use
the PBR base color. ShaderLab restores the material on import. In Objects → Text
→ Embedded shaders, editing a source updates its uses within that object and
the next GLB export. Source changes are saved with the scene.

### Snow and Smoke

In Scenes → Objects, select an object and open Effect. Choose Snow or Smoke,
then adjust color, size in meters, density (particle count), speed and local
offset. Choose None to detach the effect. For an independent emitter, click Add object and choose
Snow emitter or Smoke emitter.
The saved scene and scene ZIP keep these settings and the generated seed.

Scene GLBs store emitters as nodes with the optional
`VOXEN_particle_effect` extension (version 1). Color is sRGB, size is in
meters, and seed is an unsigned 32-bit integer. Smoke references one embedded
PNG image per file. Snow is generated analytically. Viewers without this
extension can display the rest of the scene. ShaderLab and Voxen reproduce
the particle positions and animate them relative to their parent.
