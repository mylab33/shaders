vec4 material(vec3 position, vec2 uv, float time) {
    float phase = 6.28318530718 * u_phase;
    float cs = cos(phase);
    float sn = sin(phase);
    vec2 p = (uv - 0.5) * (2.48 * clamp(uScale, 0.25, 8.0));
    vec2 orbit = vec2(cs*p.x - sn*p.y, sn*p.x + cs*p.y);

    float strokeS = sin(3.0 * phase);
    float strokeC = cos(3.0 * phase);
    float glide = sin(2.0 * phase);

    vec3 blue = mix(vec3(0.125, 0.260, 0.335), uPrimary, 0.18);
    vec3 slate = mix(vec3(0.060, 0.115, 0.112), uPrimary, 0.13);
    vec3 sand = mix(vec3(0.49, 0.34, 0.22), uPrimary, 0.15);
    vec3 gold = mix(vec3(0.61, 0.49, 0.23), uPrimary, 0.12);
    vec3 ink = vec3(0.073, 0.090, 0.081);

    const vec2 outline[43] = vec2[43](
        vec2(-0.74, 0.90), vec2(-0.61, 0.62), vec2(-0.80, 0.32),
        vec2(-0.48, 0.42), vec2(-0.17, 0.52), vec2(0.02, 0.57),
        vec2(0.13, 0.56), vec2(0.22, 0.49), vec2(0.26, 0.43),
        vec2(0.24, 0.41), vec2(0.21, 0.42), vec2(0.12, 0.50),
        vec2(0.08, 0.49), vec2(-0.025, 0.28), vec2(0.022, 0.16),
        vec2(0.060, 0.145), vec2(0.082, 0.17), vec2(0.047, 0.275),
        vec2(0.065, 0.30), vec2(0.091, 0.292), vec2(0.287, -0.174),
        vec2(0.361, -0.187), vec2(0.643, 0.29), vec2(0.678, 0.365),
        vec2(0.666, 0.397), vec2(0.635, 0.398), vec2(0.555, 0.276),
        vec2(0.524, 0.253), vec2(0.511, 0.277), vec2(0.546, 0.355),
        vec2(0.702, 0.602), vec2(0.707, 0.643), vec2(0.665, 0.665),
        vec2(0.610, 0.641), vec2(0.563, 0.590), vec2(0.486, 0.714),
        vec2(0.380, 0.804), vec2(0.218, 0.860), vec2(0.031, 0.844),
        vec2(-0.246, 0.923), vec2(-0.295, 0.907), vec2(-0.178, 0.825),
        vec2(-0.353, 0.775)
    );

    vec3 rgb = uPrimary;
    float alpha = 0.0;
    for (int fish = 0; fish < 2; ++fish) {
        vec2 q = fish == 0 ? orbit : -orbit;
        if (q.x < -0.82 || q.x > 0.72 || q.y < -0.23 || q.y > 0.99) continue;

        float tail = 1.0 - smoothstep(-0.77, 0.19, q.x);
        float lag = 1.7 * tail + 0.62 * float(fish);
        float kick = strokeS * cos(lag) - strokeC * sin(lag);
        q.y -= 0.009 * glide + 0.046 * tail * tail * kick;
        if (q.x < -0.81 || q.x > 0.72 || q.y < -0.20 || q.y > 0.94) continue;

        float d2 = 4.0;
        bool inside = false;
        vec2 a = outline[42];
        for (int i = 0; i < 43; ++i) {
            vec2 b = outline[i];
            vec2 e = b - a;
            vec2 w = q - a;
            vec2 v = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
            d2 = min(d2, dot(v, v));
            if ((a.y > q.y) != (b.y > q.y)) {
                if (q.x < a.x + (q.y - a.y) * e.x / e.y) inside = !inside;
            }
            a = b;
        }
        float sd = sqrt(d2) * (inside ? -1.0 : 1.0);
        float cover = 1.0 - smoothstep(-0.003, 0.004, sd);
        if (cover <= 0.0) continue;

        vec3 c = fish == 0 ? blue : slate;
        if (q.y > 0.407) {
            vec2 s = vec2(-0.485, 0.557);
            float best = 4.0;
            float across = 0.0;
            for (int j = 1; j <= 14; ++j) {
                float t = float(j) / 14.0;
                float k = 1.0 - t;
                vec2 b = k*k*k*vec2(-0.485, 0.557)
                       + 3.0*k*k*t*vec2(-0.03, 0.670)
                       + 3.0*k*t*t*vec2(0.355, 0.973)
                       + t*t*t*vec2(0.468, 0.420);
                vec2 e = b - s;
                vec2 w = q - s;
                vec2 v = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
                float dd = dot(v, v);
                if (dd < best) {
                    best = dd;
                    across = sign(e.x*w.y - e.y*w.x);
                }
                s = b;
            }
            float distanceToRibbon = sqrt(best);
            float ribbon = (1.0 - smoothstep(0.085, 0.091, distanceToRibbon))
                         * smoothstep(-0.494, -0.487, q.x)
                         * smoothstep(0.416, 0.422, q.y);
            float r = across * distanceToRibbon / 0.089;
            vec3 band = mix(sand, gold, smoothstep(-0.63, -0.59, r));
            band = mix(band, sand, smoothstep(0.02, 0.06, r));
            band = mix(band, mix(ink, sand, 0.32),
                       smoothstep(0.35, 0.39, r) * (1.0 - smoothstep(0.68, 0.72, r)));
            c = mix(c, band, ribbon);
        }

        for (int j = 0; j < 3; ++j) {
            float n = float(j);
            vec2 w = q - vec2(0.392 + 0.010*n, 0.302 + 0.041*n);
            w.y += 0.13*w.x;
            float d = length(vec2(w.x - clamp(w.x, -0.076, 0.076), w.y));
            c = mix(c, sand, 1.0 - smoothstep(0.011, 0.016, d));
        }
        for (int j = 0; j < 2; ++j) {
            vec2 center = vec2(0.261, 0.177) + float(j)*vec2(0.176, 0.014);
            float d = length((q - center)*vec2(1.0, 0.96));
            vec3 eye = mix(sand, fish == 0 ? ink : gold, smoothstep(0.012, 0.017, d));
            eye = mix(eye, fish == 0 ? gold : ink, smoothstep(0.026, 0.030, d));
            eye = mix(eye, fish == 0 ? ink : gold, smoothstep(0.045, 0.049, d));
            eye = mix(eye, sand, smoothstep(0.062, 0.066, d));
            c = mix(c, eye, 1.0 - smoothstep(0.067, 0.071, d));
        }
        for (int j = 0; j < 5; ++j) {
            float n = float(j);
            vec2 w = (q - vec2(0.335 + 0.004*n, 0.044 - 0.045*n))
                   / vec2(0.067 - 0.010*n, 0.024 - 0.003*n);
            float leaf = 1.0 - smoothstep(0.86, 1.06, abs(w.x) + w.y*w.y);
            c = mix(c, mix(sand, ink, 0.23), leaf);
            c = mix(c, ink, leaf * (1.0 - smoothstep(0.15, 0.36, length(w - vec2(0.28, 0.0)))) * 0.57);
        }

        for (int j = 0; j < 2; ++j) {
            vec2 g = q * (j == 0 ? 118.0 : 241.0) + float(j)*19.1;
            vec2 id = floor(g);
            vec3 h = fract(vec3(id.x, id.y, id.x) * vec3(0.1031, 0.1030, 0.0973));
            h += dot(h, h.yzx + 33.33);
            h = fract((h.xxy + h.yzz) * h.zyx);
            vec2 f = fract(g) - (0.24 + 0.52*h.xy);
            float grain = 1.0 - smoothstep(0.08, 0.14 + 0.12*h.z, length(f));
            vec3 chip = h.z < 0.48 ? ink : mix(sand, uPrimary, 0.55);
            c = mix(c, chip, grain * (j == 0 ? 0.48 : 0.26));
        }
        c = mix(c, sand, 0.42 * smoothstep(-0.009, -0.001, sd));

        float combined = cover + alpha * (1.0 - cover);
        rgb = (c * cover + rgb * alpha * (1.0 - cover)) / max(combined, 0.00001);
        alpha = combined;
    }
    return vec4(rgb, alpha);
}