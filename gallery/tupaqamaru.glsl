vec4 material(vec3 position, vec2 uv, float time) {
    float phase = 6.28318530718 * u_phase;
    vec2 p = vec2(uv.x, 1.0 - uv.y);
    p *= clamp(uScale, 0.25, 5.0);
    p.x += 0.0013 * sin(phase + 7.0 * p.y)
         + 0.0005 * cos(2.0 * phase - 13.0 * p.y);
    p.y += 0.0009 * cos(phase + 8.0 * p.x);
    p.x += 0.006 * sin(4.0 * p.y + 0.7) + 0.002 * sin(17.0 * p.y);
    p.y += 0.002 * sin(11.0 * p.x + 2.0 * p.y);

    vec2 grid = p * vec2(174.0, 244.0);
    grid.y += 0.19 * sin(13.0 * p.x + 17.0 * p.y)
            + 0.09 * sin(82.0 * p.x - 23.0 * p.y);
    vec2 cell = floor(grid);
    vec2 f = fract(grid);
    vec2 q = (cell + 0.5) / vec2(174.0, 244.0);
    float grain = fract(sin(dot(mod(cell, 521.0), vec2(127.1, 311.7))) * 43758.5453);
    float slub = fract(sin(dot(mod(floor(cell / vec2(1.0, 5.0)), 509.0),
                              vec2(47.3, 159.7))) * 21347.351);
    float x = fract(q.x);
    float y = fract(q.y);
    x += 0.012 * (y - 0.5);
    float parity = mod(cell.x + cell.y, 2.0);

    vec3 cream = max(uPrimary, vec3(0.0)) * vec3(1.18, 1.10, 0.93);
    vec3 ink = cream * vec3(0.105, 0.101, 0.098) + vec3(0.010, 0.008, 0.007);
    vec3 rust = vec3(0.415, 0.052, 0.020);
    vec3 blue = vec3(0.039, 0.080, 0.120);
    vec3 gold = vec3(0.52, 0.224, 0.042);
    vec3 wool = cream;
    float paleTie = 0.0;

    bool left = x >= 0.065 && x < 0.351;
    bool center = x >= 0.418 && x < 0.713;
    if (left || center) {
        float s = left ? (x - 0.065) / 0.286 : (x - 0.418) / 0.295;
        float a = 0.0;
        float b = 1.0;
        int motif = 0;
        bool reverse = false;
        if (left) {
            if (y < 0.179)      { a = 0.0;   b = 0.179; motif = 0; reverse = true; }
            else if (y < 0.345) { a = 0.179; b = 0.345; motif = 1; }
            else if (y < 0.577) { a = 0.345; b = 0.577; motif = 2; reverse = true; }
            else if (y < 0.765) { a = 0.577; b = 0.765; motif = 3; }
            else if (y < 0.948) { a = 0.765; b = 0.948; motif = 4; reverse = true; }
            else                { a = 0.948; b = 1.0;   motif = 0; }
        } else {
            if (y < 0.047)      { a = 0.0;   b = 0.047; motif = 0; reverse = true; }
            else if (y < 0.411) { a = 0.047; b = 0.411; motif = 3; }
            else if (y < 0.613) { a = 0.411; b = 0.613; motif = 4; reverse = true; }
            else if (y < 0.803) { a = 0.613; b = 0.803; motif = 1; }
            else                { a = 0.803; b = 1.0;   motif = 2; reverse = true; }
        }
        float t = (y - a) / (b - a);
        float ax = abs(s - 0.5);
        float ay = abs(t - 0.5);
        float mark = 0.0;
        if (motif == 0) {
            vec2 h = vec2(fract(s * 3.0) - 0.5, fract(t * 2.0) - 0.5);
            h.x *= h.y < 0.0 ? -1.0 : 1.0;
            float box = max(abs(h.x), abs(h.y) * 1.25);
            float hook = (1.0 - smoothstep(0.033, 0.069, abs(box - 0.30)))
                       * (1.0 - step(0.22, h.x) * step(0.035, h.y));
            float inner = (1.0 - smoothstep(0.042, 0.083, abs(h.y - 0.047)))
                        * step(-0.15, h.x) * step(h.x, 0.21);
            mark = max(hook, inner);
        } else if (motif == 1) {
            float axis = ax - (0.045 + 0.48 * (t - 0.24));
            float span = max(0.0, 0.153 - 0.14 * abs(t - 0.63));
            float wing = (1.0 - smoothstep(span - 0.015, span + 0.009, abs(axis)))
                       * smoothstep(0.18, 0.34, t) * (1.0 - smoothstep(0.83, 0.95, t));
            float comb = abs(fract(12.0 * axis + 6.0 * t) - 0.5);
            wing *= max(smoothstep(0.16, 0.29, comb), smoothstep(span - 0.038, span - 0.009, abs(axis)));
            float cross = (1.0 - smoothstep(0.010, 0.027, abs(ax - 0.72 * abs(t - 0.32))))
                        * step(t, 0.60);
            float eye = 1.0 - smoothstep(0.019, 0.036,
                          abs(abs(ax - 0.084) + 0.68 * abs(t - 0.65) - 0.057));
            mark = max(max(wing, cross), eye);
        } else if (motif == 2) {
            vec2 r = vec2(left ? 1.0 - s : s, t);
            vec2 body = (r - vec2(0.48, 0.58)) / vec2(0.286, 0.131);
            vec2 hump = (r - vec2(0.46, 0.505)) / vec2(0.16, 0.112);
            float d = min(length(body) - 1.0, length(hump) - 1.0);
            float neck = max(abs(r.x - (0.72 + 0.18 * (0.53 - r.y))) - 0.072,
                             max(0.26 - r.y, r.y - 0.64));
            float head = max(abs(r.x - 0.80) - 0.113, abs(r.y - 0.273) - 0.055);
            float ear = max(abs(r.x - (0.753 - 0.23 * (0.26 - r.y))) - 0.022,
                            abs(r.y - 0.205) - 0.066);
            float legs = max(min(abs(r.x - (0.27 + 0.19 * (r.y - 0.65))),
                                 abs(r.x - (0.64 - 0.23 * (r.y - 0.65)))) - 0.048,
                             abs(r.y - 0.735) - 0.145);
            float tail = max(abs(r.x - (0.225 - 0.52 * (r.y - 0.52))) - 0.023,
                             abs(r.y - 0.56) - 0.102);
            mark = max(1.0 - smoothstep(-0.045, 0.07, d),
                       1.0 - smoothstep(-0.010, 0.013, min(min(neck, head), min(min(ear, legs), tail))));
            float star = abs(r.x - 0.20) + 0.66 * abs(r.y - 0.22);
            mark = max(mark, 0.62 * (1.0 - smoothstep(0.014, 0.028, abs(star - 0.077))));
        } else if (motif == 3) {
            float v = center ? fract(t * 2.0) : t;
            float d = abs(v - 0.5);
            float diagonal = ax - 0.78 * d;
            float crossed = (1.0 - smoothstep(0.063, 0.083, abs(diagonal)))
                          * (1.0 - smoothstep(0.36, 0.43, d));
            float ribs = smoothstep(0.11, 0.28, abs(fract(15.0 * diagonal + 7.0 * d) - 0.5));
            crossed *= max(ribs, smoothstep(0.045, 0.064, abs(diagonal)));
            float cap = abs(ax - 0.31) + 0.68 * abs(d - 0.40);
            float rings = 1.0 - smoothstep(0.014, 0.028, abs(cap - 0.054));
            float small = 1.0 - smoothstep(0.011, 0.023,
                          abs(abs(ax - 0.366) + 0.65 * abs(d - 0.105) - 0.057));
            mark = max(max(crossed, rings), small);
        } else {
            float diamond = ax + 0.69 * ay;
            float pair = (1.0 - smoothstep(0.054, 0.074, abs(diamond - 0.292)));
            float slant = ax - 0.64 * ay;
            float hatch = smoothstep(0.12, 0.29, abs(fract(23.0 * slant) - 0.5));
            float corners = smoothstep(0.40, 0.46, diamond) * hatch;
            float tips = 1.0 - smoothstep(0.016, 0.033,
                         abs(abs(ax - 0.249) + 0.82 * abs(ay - 0.392) - 0.063));
            mark = max(max(pair * mix(0.46, 1.0, hatch), corners), tips);
        }
        float pick = smoothstep(0.34, 0.66, mark);
        float panelEdge = 1.0 - smoothstep(0.001, 0.006, min(y - a, b - y));
        float pale = reverse ? 1.0 - pick : pick;
        pale = mix(pale, 0.84, panelEdge * 0.80);
        wool = mix(ink, cream, pale);
        paleTie = (1.0 - pale) * 0.36;
    } else if ((x >= 0.756 && x < 0.969) || x < 0.024 || x >= 0.985) {
        float s = x >= 0.756 && x < 0.969 ? (x - 0.756) / 0.213 :
                  (x < 0.024 ? x / 0.024 : (x - 0.985) / 0.015) * 0.25 + 0.35;
        float row = floor(y * 5.92 + 0.76);
        float v = fract(y * 5.92 + 0.76);
        float k = mod(row, 2.0);
        float z = mix(s, 1.0 - s, k);
        vec3 dye = mix(blue, rust, k);
        float diag = z - (0.11 + 0.77 * v);
        float rails = 1.0 - smoothstep(0.016, 0.035, abs(abs(diag) - 0.173));
        float band = 1.0 - smoothstep(0.100, 0.126, abs(diag));
        float lozenge = abs(diag) + 0.88 * abs(fract(v * 4.0 + 0.1) - 0.5) * 0.39;
        band *= smoothstep(0.083, 0.108, lozenge);
        float tri = smoothstep(0.27, 0.32, abs(diag)) * (1.0 - smoothstep(0.45, 0.49, abs(v - 0.5)));
        float chain = smoothstep(0.15, 0.31,
                      abs(fract(10.0 * z + 7.0 * v) - 0.5));
        float m = max(max(rails * 0.85, band), tri * mix(0.44, 0.95, chain));
        wool = mix(cream, dye, m);
        wool = mix(wool, ink, (1.0 - smoothstep(0.010, 0.032, min(v, 1.0 - v))) * 0.67);
        paleTie = m * 0.22;
    } else {
        float edge;
        bool broad = x >= 0.351 && x < 0.418;
        if (broad) edge = min(x - 0.351, 0.418 - x);
        else if (x < 0.065) edge = min(x - 0.024, 0.065 - x);
        else if (x < 0.756) edge = min(x - 0.713, 0.756 - x);
        else edge = min(x - 0.969, 0.985 - x);
        if (broad) {
            wool = mix(ink, rust, 0.78 + 0.15 * slub);
            wool = mix(wool, ink, 0.55 * (1.0 - smoothstep(0.001, 0.007, edge)));
        } else {
            wool = mix(ink, rust, smoothstep(0.004, 0.010, edge));
            wool = mix(wool, gold, 1.0 - smoothstep(0.001, 0.004, abs(edge - 0.004)));
        }
        paleTie = 0.09;
    }

    float warpX = abs(f.x - 0.50 + 0.045 * sin(6.2831853 * f.y));
    float weftY = abs(f.y - 0.50 + 0.075 * (f.x - 0.5));
    float warp = 1.0 - smoothstep(0.16, 0.48, warpX);
    float weft = 1.0 - smoothstep(0.12, 0.40, weftY);
    float cover = max(warp * mix(1.0, 0.77, parity), weft * mix(0.69, 1.0, parity));
    float fleck = (1.0 - smoothstep(0.055, 0.27, warpX))
                * (1.0 - smoothstep(0.16, 0.44, abs(f.y - 0.49)))
                * mix(0.28, 1.0, smoothstep(0.38, 0.85, grain));
    wool = mix(wool, cream * 0.77, paleTie * fleck);
    float filament = sin(6.2831853 * (3.0 * f.x + 0.30 * f.y + 0.13 * slub));
    float light = 0.65 + 0.35 * cover + 0.12 * (grain - 0.5) + 0.15 * (slub - 0.5);
    light += cover * (0.047 * filament + 0.075 * (0.5 - mix(f.x, f.y, parity)));
    light *= 0.97 + 0.038 * sin(19.0 * p.x + 8.0 * p.y)
                  + 0.027 * cos(phase + 5.0 * p.y - 3.0 * p.x)
                  + 0.012 * sin(2.0 * phase - 9.0 * p.x);
    return vec4(max(wool * light, vec3(0.0)), 1.0);
}