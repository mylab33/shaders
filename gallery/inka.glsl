vec4 material(vec3 position, vec2 uv, float time) {
    float a = 6.28318530718 * u_phase;
    vec2 st = (uv - 0.5) * max(uScale, 0.001) + 0.5;
    vec2 grid = st * vec2(12.0, 13.0);

    float wave = 0.28 * sin(grid.y * 1.16)
               + 0.13 * sin(grid.y * 1.16 - a)
               + 0.055 * sin(grid.y * 2.32 + 0.7);
    vec2 g = grid + vec2(
        wave + 0.035 * sin(grid.x * 1.8 + grid.y),
        0.085 * sin(grid.x * 0.78) + 0.036 * sin(grid.y * 1.7 - grid.x)
    );
    g += 0.018 * vec2(sin(a + st.y * 8.0), cos(a + st.x * 7.0));

    vec2 id = floor(g);
    vec2 p = fract(g) - 0.5;
    vec2 q = abs(p);
    float r = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    float s = fract(sin(dot(id, vec2(73.3, 191.9)) + 2.8) * 19489.247);
    int kind = int(floor(r * 16.0));
    bool ochreGround = kind == 6 || kind == 11 || (kind == 4 && s > 0.45);

    vec3 clay = uPrimary * vec3(0.81, 0.42, 0.34);
    vec3 sand = uPrimary * vec3(1.14, 0.83, 0.48);
    vec3 cream = mix(uPrimary, vec3(0.74, 0.84, 0.83), 0.55);
    vec3 ink = uPrimary * vec3(0.19, 0.19, 0.22);
    vec3 ground = mix(clay * 0.82, clay * 1.18, s);
    if (ochreGround) ground = mix(sand, clay, 0.27);
    if (kind == 12 && s > 0.60) ground = mix(ink, clay, 0.18);

    float edge = max(q.x, q.y);
    float rim = 1.0 - smoothstep(0.015, 0.034, abs(edge - 0.465));
    vec3 color = mix(ground, mix(clay, sand, 0.70), rim * (0.36 + 0.48 * s));
    float d = 1.0;
    float extra = 0.0;
    vec3 dye = mix(sand, clay, 0.10);
    vec2 cell = fract(p * 2.0) - 0.5;

    if (kind == 0 || kind == 14) {
        vec2 b = q - vec2(0.342, 0.354);
        float box = length(max(b, 0.0)) + min(max(b.x, b.y), 0.0) - 0.039;
        d = min(abs(box) - 0.026, min(q.x, q.y) - 0.022);
        dye = cream;
    } else if (kind == 1 || kind == 9) {
        vec2 stitchGrid = (p + 0.5) * vec2(10.0, 8.0);
        vec2 h = floor(stitchGrid);
        float check = mod(h.x + h.y, 2.0);
        float top = -0.155 + 0.94 * q.x;
        float checkerMask = 1.0 - smoothstep(top - 0.02, top + 0.024, p.y);
        vec2 square = abs(fract(stitchGrid) - 0.5);
        float stitch = 1.0 - smoothstep(0.27, 0.48, max(square.x, square.y));
        vec3 checkerColor = mix(cream, ink, (0.63 + 0.32 * stitch) * check);
        color = mix(color, checkerColor, checkerMask * (1.0 - smoothstep(0.405, 0.459, edge)));
    } else if (kind == 2 || kind == 13) {
        vec2 weaveGrid = (p + 0.5) * vec2(7.0, 9.0);
        vec2 stitchDist = abs(fract(weaveGrid) - 0.5);
        float stripe = mod(floor(weaveGrid.x), 2.0);
        d = max(stitchDist.x - mix(0.23, 0.27, stripe),
                stitchDist.y * 0.37 - mix(0.116, 0.22, stripe));
        dye = mix(s > 0.72 ? cream : sand, mix(ink, clay, 0.25), stripe);
    } else if (kind == 3 || kind == 15) {
        float diag = abs(q.x - q.y + 0.025 * sin(p.y * 32.0));
        d = min(diag - 0.029, length(q - vec2(0.27, 0.08)) - 0.051);
        d = min(d, length(q - vec2(0.035, 0.29)) - 0.039);
        if (kind == 15) {
            vec2 t = abs(cell);
            d = max(abs(t.x - t.y) * 0.5 - 0.021, (max(t.x, t.y) - 0.36) * 0.5);
        }
    } else if (kind == 4 || kind == 12) {
        vec2 k = vec2(p.x, p.y * (s < 0.5 ? -1.0 : 1.0));
        vec2 l = vec2(k.x + k.y, k.y - k.x) * 0.70710678;
        float rod = max(abs(l.x) - 0.415, abs(l.y) - 0.063);
        float corner = max(abs(k.x - 0.29) - 0.060, abs(k.y + 0.27) - 0.056);
        d = min(abs(rod) - 0.018, abs(corner) - 0.016);
        dye = ochreGround ? clay : mix(sand, cream, step(0.66, s) * 0.8);
    } else if (kind == 5) {
        float x = 0.103 + 0.085 * (1.0 - smoothstep(0.00, 0.21, q.y));
        d = abs(q.x - x) - 0.030;
        d = min(d, abs(max(q.x - 0.368, q.y - 0.376)) - 0.020);
        d = min(d, length(q - vec2(0.275, 0.224)) - 0.047);
        dye = mix(sand, cream, 0.73);
    } else if (kind == 6) {
        float panel = max(abs(cell.x) - 0.405, abs(cell.y) - 0.36);
        d = panel * 0.5;
        dye = mix(sand, cream, step(0.64, s) * 0.55);
        extra = (1.0 - smoothstep(0.10, 0.18, length(cell))) *
                step(0.0, p.x * p.y * (s > 0.5 ? -1.0 : 1.0));
        color = mix(color, clay, 0.52);
    } else if (kind == 7 || kind == 10) {
        vec2 t = cell * vec2(p.y > 0.0 ? 1.0 : -1.0, p.x > 0.0 ? 1.0 : -1.0);
        float hook = min(max(abs(t.x + 0.29) - 0.073, abs(t.y + 0.03) - 0.25),
                         max(abs(t.x + 0.02) - 0.26, abs(t.y + 0.23) - 0.062));
        hook = min(hook, max(abs(t.x - 0.23) - 0.064, abs(t.y + 0.12) - 0.15));
        d = hook * 0.5;
        if (kind == 10) {
            float tick = length(t - vec2(0.22, 0.20)) - 0.09;
            d = min(d, tick * 0.5);
            dye = mix(sand, cream, step(0.0, p.x * p.y) * 0.76);
        }
    } else if (kind == 8) {
        vec2 t = vec2(fract(p.x * 4.0 + 0.5) - 0.5, p.y);
        d = abs(t.x) * 0.22 + abs(t.y) * 0.88 - 0.058;
        d = min(d, abs(q.y - (0.22 + 0.035 * cos(p.x * 32.0))) - 0.018);
        dye = mix(sand, cream, 1.0 - smoothstep(0.06, 0.17, q.y));
    } else {
        vec2 t = p - (p.y > 0.0 ? vec2(-0.19, 0.21) : vec2(0.19, -0.21));
        d = max(abs(abs(t.x) - (0.089 - t.y * 0.42)) - 0.028, abs(t.y) - 0.125);
        dye = mix(clay, cream, step(0.47, s) * 0.87);
    }

    float margin = 1.0 - smoothstep(0.399, 0.46, edge);
    float fiber = sin(g.x * 278.0 + 0.7 * sin(g.y * 92.0)) * sin(g.y * 231.0);
    float grain = fract(sin(dot(floor(g * 95.0), vec2(12.9898, 78.233))) * 43758.5453);
    float wear = 0.5 + 0.5 * sin(g.x * 14.0 + sin(g.y * 18.0)) * sin(g.y * 21.0 + g.x * 7.0);
    float printMask = (1.0 - smoothstep(-0.015, 0.024, d + 0.010 * (grain - 0.5))) * margin;
    color = mix(color, dye, printMask * (0.94 - 0.18 * wear));
    color = mix(color, clay * 0.78, extra * 0.81 * margin);
    color *= 1.0 + 0.055 * fiber + 0.105 * (grain - 0.5) + 0.045 * sin(g.y * 65.0);

    float fold = sin(st.x * 16.0 + 1.3 * sin(st.y * 6.0) + 0.20 * sin(a));
    float light = 1.0 + 0.065 * fold + 0.026 * cos(2.0 * a + st.y * 11.0 + st.x * 6.0);
    color = mix(color * light, uPrimary * vec3(0.86, 0.80, 0.69), 0.14 + 0.08 * wear);
    return vec4(clamp(color, 0.0, 1.0), 1.0);
}