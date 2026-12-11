
# Voxen Alphabet Exchange v1 (VXA)

An autonomous package is a ZIP, extension .vxa.zip for one glyph or .zip
for an alphabet. All paths are relative, UTF-8, with no traversal.

## Package layout

- manifest.json: format voxen-alphabet, version 1, coordinate system
  glTF Y-up, unit meter, font details, settings and glyph list.
- materials/surface.glsl: reusable GLSL ES 3.0 material function (not a full fragment shader).
- materials/parameters.json: palette, speed, animation, face colors, uniforms.
- glyphs/U0041.glb ...: independent binary glTF 2.0 meshes with PBR fallback.
- fonts/source.woff, source.ttf or source.otf: original font bytes (when available),
  included by ShaderLab to allow deterministic re-generation.

Glyph IDs use U plus uppercase hexadecimal Unicode code point, at least four
digits, e.g. U0041 and U00E9. Each GLB contains one independently manipulable
mesh with the glyph identifier in its name.

## GLSL material ABI

Shader source MUST export:

    vec4 material(vec3 position, vec2 uv, float time);

It MUST NOT include #version, a main() function, sampler dependencies,
gl_FragCoord, or custom uniform declarations. The host injects:

    uniform vec3 uPrimary;
    uniform vec3 uSecondary;
    uniform float uScale;

position is local object-space position in meters; uv is interpolated
from glyph geometry, time is seconds, and RGBA is linear / straight alpha.
Palette uniforms use linear RGB at runtime (hex colors in JSON are sRGB).
The same function is applied to all glyphs and all faces; host may multiply
by a per-face tint. uScale is dimensionless. Playback uses the temporal contract below.

The GLSL contract targets WebGL2 GLSL ES 3.0; Quest 3 native Vulkan shaders
need a translation/validation layer, and GLSL-to-SPIR-V compatibility is
not assumed. A host must enforce bounds for untrusted procedural shaders.

## GLB fallback and quality

GLBs are valid standalone glTF 2.0 containing actual triangle geometry
and standard glTF PBR materials (front/back/side groups). The procedural
shader is not embedded as a glTF extension. A viewer ignoring VXA still renders
the mesh with flat fallback colors.

Voxen importer roadmap: read manifest; create one scene object per GLB; preserve
local transform, collision/animation state and persistence as ordinary voxen;
translate/compile the single material function into its native rendering pipeline.
No existing Voxen import support is implied by this format specification.

The editable base color is supplied through uPrimary (settings.baseColor). Preview lighting is not part of the exported material.


## Stateless time contract (voxen-time/v1)

materials/parameters.json contains temporal metadata. The host provides
float u_time and float u_phase in addition to the material uniforms.
The material time argument equals u_time. No feedback textures, frame counters,
delta time, history or persistent simulation state are part of this contract.

ShaderLab loops its preview whenever Speed is above zero. At zero, the preview
holds the current frame and the timeline can still seek. New exports use
Dynamic for positive speeds and None for zero, with loop enabled.

Voxen playback starts paused at zero. For animation None both time inputs are zero.
Otherwise advance the global timeline by elapsed seconds * speed, multiplied by
0.35 for Slow or 1 for Dynamic. Loop wraps at duration; non-loop playback stops
at duration. Seeking evaluates the material immediately without simulating frames.
Speed is applied by the host once.

Letter offset in cycles is phaseSpread multiplied by: zero for Synchronized;
glyph index / glyph count for Sequential; or uint32(codepoint * 2654435761) /
4294967296 for Random. Index and count refer to manifest glyph order.
Add offset * duration to global playback, then wrap (loop) or clamp (non-loop).
u_time is the result in seconds and u_phase is u_time / duration.
In loop mode u_phase is in [0,1); in non-loop mode it may reach 1.

Use sin/cos(2*pi*u_phase) and integer harmonics for seamless temporal motion.
Wrapping time alone does not guarantee continuity: imported and hand-written
shaders may still have a visible seam. Spatial seamlessness is independent.
Parameters and source are exported; GLB fallback remains static. Voxen must
implement voxen-time/v1 to reproduce the animation and per-letter phase.
