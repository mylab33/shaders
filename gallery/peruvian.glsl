vec4 material(vec3 position, vec2 uv, float time) {
    // Stable UV space with tiling (periodic if host enables seamless tiling)
    float s = (uScale > 0.0) ? uScale : 1.0;
    vec2 t = fract(uv * s);

    // Stripe indexing
    float stripeCount = 40.0;
    float fx = t.x * stripeCount;
    float stripeId = floor(fx);
    float sx = fract(fx);

    // Hash for pseudo‑random variation
    float h = fract(sin(stripeId * 37.0) * 43758.5453);

    // Build a vibrant Peruvian‑inspired palette around uPrimary and uSecondary
    vec3 baseBright = mix(uPrimary, vec3(1.0), 0.25);
    vec3 c1 = mix(baseBright, vec3(0.93, 0.10, 0.25), 0.80); // pink‑red
    vec3 c2 = mix(baseBright, vec3(0.98, 0.70, 0.15), 0.80); // golden
    vec3 c3 = mix(baseBright, vec3(0.10, 0.40, 0.85), 0.70); // blue
    vec3 c4 = mix(baseBright, vec3(0.10, 0.60, 0.30), 0.70); // green
    vec3 c5 = mix(baseBright, vec3(0.80, 0.00, 0.70), 0.80); // magenta
    vec3 c6 = mix(baseBright, uSecondary,                 0.85); // user accent

    vec3 stripeCol =
        (h < 0.16) ? c1 :
        (h < 0.32) ? c2 :
        (h < 0.48) ? c3 :
        (h < 0.64) ? c4 :
        (h < 0.80) ? c5 : c6;

    vec3 col = stripeCol;

    // Dark separators between stripes (very thin edges)
    float edgeDist = min(sx, 1.0 - sx);
    float edgeMask = 1.0 - smoothstep(0.0, 0.010, edgeDist);
    col = mix(vec3(0.05, 0.02, 0.02), col, 1.0 - edgeMask);

    // Bright inner accent bands inside each stripe
    float bandA = 1.0 - smoothstep(0.0, 0.004, abs(sx - 0.25));
    float bandB = 1.0 - smoothstep(0.0, 0.004, abs(sx - 0.50));
    float bandC = 1.0 - smoothstep(0.0, 0.004, abs(sx - 0.75));
    float bandMask = clamp(max(bandA, max(bandB, bandC)), 0.0, 1.0);

    vec3 accentCol = mix(stripeCol, vec3(1.0, 0.9, 0.2), 0.7);
    col = mix(col, accentCol, bandMask * 0.8);

    // Horizontal fine threads to suggest woven texture
    float fy = fract(t.y * 50.0);
    float yDist = min(fy, 1.0 - fy);
    float hLine = 1.0 - smoothstep(0.0, 0.006, yDist);
    vec3 hAccent = mix(uSecondary, vec3(1.0), 0.3);
    col = mix(col, hAccent, hLine * 0.4);

    // Subtle weaving modulation
    float weave = sin(t.y * 120.0) * sin(t.x * stripeCount * 0.5);
    col *= 0.9 + 0.1 * weave;

    col = clamp(col, 0.0, 1.0);
    return vec4(col, 1.0);
}