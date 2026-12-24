vec4 material(vec3 position, vec2 uv, float time) {
    float angle = 6.28318530718 * u_phase;
    vec2 p = (uv - 0.5) * clamp(uScale / 0.6, 0.3, 4.0);
    float x = p.x + 0.5;
    float y = p.y + 0.5;

    float fold = 9.5 * y + 4.3 * x + 0.9 * sin(5.1 * x - 3.0 * y)
               + 0.22 * sin(angle + 2.8 * x) + 0.07 * cos(2.0 * angle - 4.0 * y);
    float warp = 0.055 * sin(5.5 * x + 1.8 * y) + 0.025 * sin(fold);
    float s = x + 0.040 * sin(6.0 * y - 2.0 * x)
                + 0.006 * sin(angle + 4.0 * y);
    float t = (y - 0.32 * x + warp) * 1.66 + 0.12;
    float band = fract(t);
    float aa = 0.0035;

    vec3 ink = vec3(0.18, 0.145, 0.18);
    vec3 red = vec3(0.69, 0.145, 0.095);
    vec3 rust = vec3(0.77, 0.25, 0.075);
    vec3 orange = vec3(0.91, 0.43, 0.10);
    vec3 gold = vec3(0.91, 0.63, 0.18);
    vec3 green = vec3(0.25, 0.34, 0.27);
    vec3 sand = vec3(0.80, 0.57, 0.36);
    vec3 violet = vec3(0.31, 0.22, 0.31);
    vec3 blush = vec3(0.86, 0.70, 0.73);
    vec3 wine = vec3(0.54, 0.27, 0.29);

    vec3 stripe = ink;
    stripe = mix(stripe, rust, smoothstep(0.015-aa, 0.015+aa, band));
    stripe = mix(stripe, red, smoothstep(0.052-aa, 0.052+aa, band));
    stripe = mix(stripe, gold, smoothstep(0.136-aa, 0.136+aa, band));
    stripe = mix(stripe, green, smoothstep(0.149-aa, 0.149+aa, band));
    stripe = mix(stripe, rust, smoothstep(0.192-aa, 0.192+aa, band));
    stripe = mix(stripe, ink, smoothstep(0.206-aa, 0.206+aa, band));
    stripe = mix(stripe, gold, smoothstep(0.231-aa, 0.231+aa, band));
    stripe = mix(stripe, orange, smoothstep(0.245-aa, 0.245+aa, band));
    stripe = mix(stripe, red, smoothstep(0.302-aa, 0.302+aa, band));
    stripe = mix(stripe, ink, smoothstep(0.324-aa, 0.324+aa, band));
    stripe = mix(stripe, sand, smoothstep(0.810-aa, 0.810+aa, band));
    stripe = mix(stripe, rust, smoothstep(0.845-aa, 0.845+aa, band));
    stripe = mix(stripe, gold, smoothstep(0.880-aa, 0.880+aa, band));
    stripe = mix(stripe, red, smoothstep(0.895-aa, 0.895+aa, band));
    stripe = mix(stripe, ink, smoothstep(0.931-aa, 0.931+aa, band));
    stripe = mix(stripe, rust, smoothstep(0.969-aa, 0.969+aa, band));
    stripe = mix(stripe, ink, smoothstep(0.991-aa, 0.995, band));

    vec3 yarns[8] = vec3[8](violet, blush, wine, orange, ink, rust, green, gold);
    float rows = clamp((band - 0.342) / 0.114, 0.0, 3.999);
    float row = floor(rows);
    float zig = 1.0 - abs(2.0 * fract(rows) - 1.0);
    float tile = 7.8 * s + 0.48 * row - 0.58 * zig
               + 0.05 * sin(24.0 * s + 13.0 * t);
    float col = floor(tile);
    float shift = 3.0 * row + 2.0 * floor(t);
    int a = int(mod(3.0 * col + shift, 8.0));
    int b = int(mod(3.0 * col + shift + 3.0, 8.0));
    int c = int(mod(3.0 * col + shift - 3.0, 8.0));
    float f = fract(tile);
    vec3 motif = mix(yarns[c], yarns[a], smoothstep(-0.023, 0.023, f));
    motif = mix(motif, yarns[b], smoothstep(0.977, 1.023, f));
    float panel = smoothstep(0.336, 0.345, band) *
                  (1.0 - smoothstep(0.793, 0.803, band));
    vec3 dye = mix(stripe, motif, panel);

    vec2 cloth = vec2(s, t * 0.68);
    vec2 thread = cloth * vec2(168.0, 184.0);
    float interlace = cos(3.14159265 * (floor(thread.x) + floor(thread.y)));
    float weave = mix(cos(6.2831853 * thread.x), cos(6.2831853 * thread.y),
                      0.5 + 0.5 * interlace);

    vec2 fiber = floor(cloth * vec2(257.0, 311.0));
    vec3 h = fract(vec3(fiber.xyx) * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    float grain = fract((h.x + h.y) * h.z);
    float mottling = sin(37.0 * s + 4.0 * sin(16.0 * t)) *
                     sin(29.0 * t + 3.0 * sin(21.0 * s));
    float abrasion = smoothstep(0.27, 0.92, mottling) *
                     (0.24 + 0.76 * smoothstep(0.46, 0.94, grain));
    vec3 rgb = mix(uPrimary, dye * dye, 0.97 - 0.22 * abrasion);
    float relief = sin(fold) * 0.71 + sin(2.0 * fold + 0.8) * 0.29;
    float shade = 0.91 + 0.33 * relief - 0.19 * smoothstep(0.35, 0.91, -relief);
    float sheen = 0.050 * smoothstep(0.28, 0.87, relief) * (0.38 + 0.62 * grain);
    rgb = rgb * shade * (0.96 + 0.046 * weave + 0.088 * grain);
    rgb += mix(uPrimary, vec3(1.0, 0.74, 0.51), 0.32) * sheen;
    return vec4(max(rgb, vec3(0.0)), 1.0);
}