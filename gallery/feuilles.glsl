vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = uv * max(uScale, 0.01);
    float cycle = 6.28318530718 * u_phase;
    vec2 sway = vec2(sin(cycle), cos(cycle));
    vec2 shimmer = vec2(cos(2.0 * cycle), sin(2.0 * cycle));

    float soilNoise = sin(dot(p, vec2(79.0, 113.0))) *
                      sin(dot(p, vec2(-137.0, 53.0)));
    float soilGrain = fract(sin(dot(floor(p * 520.0), vec2(127.1, 311.7))) * 4375.8545);
    vec3 base = max(uPrimary, vec3(0.0));
    vec3 soil = base * vec3(0.048, 0.075, 0.029) + vec3(0.013, 0.016, 0.007);
    vec3 col = soil * (0.72 + 0.22 * soilNoise + 0.32 * soilGrain);

    for (int layer = 0; layer < 2; ++layer) {
        bool broad = layer == 1;
        vec2 q = p * (broad ? 11.5 : 30.0) +
                 (broad ? vec2(8.27, 4.63) : vec2(19.43, 7.18));
        vec2 cell = floor(q);
        vec2 f = fract(q);
        float stalk = 0.0;
        float topRank = -1.0;
        float lowerRank = -1.0;
        float topAlpha = 0.0;
        float lowerAlpha = 0.0;
        vec3 topColor = vec3(0.0);
        vec3 lowerColor = vec3(0.0);

        for (int j = -1; j <= 1; ++j) {
            for (int i = -1; i <= 1; ++i) {
                vec2 off = vec2(float(i), float(j));
                vec2 id = cell + off;
                vec3 h = fract(sin(vec3(
                    dot(id, vec2(127.1, 311.7)),
                    dot(id, vec2(269.5, 183.3)),
                    dot(id, vec2(113.5, 271.9))
                )) * 4375.8545);
                float kind = fract(dot(h, vec3(7.13, 13.79, 21.31)));
                vec2 d = f - off - (0.16 + 0.68 * h.xy);
                if (dot(d, d) > 1.42) continue;

                float wind = dot(sway, vec2(cos(6.2831853 * h.y), sin(6.2831853 * h.y)));
                float a = 6.2831853 * h.z + 0.070 * wind;
                vec2 axis = vec2(cos(a), sin(a));
                vec2 v = vec2(dot(d, axis), dot(d, vec2(-axis.y, axis.x)));
                v.y -= 0.035 * wind;

                if (!broad) {
                    float curve = (kind - 0.5) * v.x * v.x;
                    float stem = (1.0 - smoothstep(0.014, 0.043, abs(v.y - curve))) *
                                 smoothstep(-1.10, -0.83, v.x) *
                                 (1.0 - smoothstep(-0.23, -0.02, v.x));
                    stalk = max(stalk, stem * (0.35 + 0.65 * h.x));
                }

                float scale = broad ? mix(0.40, 0.83, kind) : mix(0.65, 1.32, kind);
                vec2 l = v / (scale * (broad ? vec2(1.0, 0.91) : vec2(0.64, 0.34)));
                if (dot(l, l) > 1.52) continue;

                float r = length(l);
                float edge;
                float veins;
                float fold;
                if (broad) {
                    float t = atan(l.y, l.x + 0.00001);
                    float lobes = 5.0 + floor(h.x * 3.0);
                    float fan = t * lobes + 0.28 * sin(3.0 * t + 7.0 * h.y);
                    float rib = cos(fan);
                    float scallop = cos(3.0 * fan + 0.8 * sin(5.0 * t));
                    float rim = 0.89 + 0.128 * rib + 0.025 * scallop + 0.066 * cos(t);
                    edge = rim - r;
                    float mainRibs = pow(max(rib, 0.0), 30.0);
                    float branchRibs = pow(max(cos(35.0 * r + 4.0 * rib), 0.0), 11.0);
                    veins = (0.62 * mainRibs + 0.16 * branchRibs) *
                            (1.0 - smoothstep(0.64, 1.02, r));
                    fold = 0.87 + 0.10 * sin(fan - 0.7) * r +
                           0.15 * sin(2.9 * l.x - 2.0 * l.y);
                } else {
                    float y = l.y - 0.13 * (1.0 - l.x * l.x);
                    float width = max(0.0, 1.0 - l.x * l.x);
                    edge = 0.96 * width - abs(y) + 0.021 * cos(35.0 * l.x);
                    edge = min(edge, 1.0 - abs(l.x));
                    float midrib = 1.0 - smoothstep(0.012, 0.061, abs(y));
                    float branches = pow(max(cos(21.0 * l.x - 13.0 * abs(y)), 0.0), 9.0);
                    veins = (0.60 * midrib + 0.24 * branches) * width;
                    fold = 0.87 + 0.17 * sin(2.8 * y + 0.32) + 0.12 * width;
                }

                float aa = broad ? 0.023 : 0.051;
                float alpha = smoothstep(-aa, aa, edge);
                if (alpha <= 0.0) continue;

                float rank = h.y + 0.20 * kind;
                if (rank <= lowerRank) continue;

                float mottling = sin(dot(l, vec2(16.0, 21.0)) + 7.0 * h.x) *
                                 sin(dot(l, vec2(26.0, -12.0)));
                float grain = sin(dot(l, vec2(83.0, -131.0))) *
                              sin(dot(l, vec2(143.0, 76.0)));
                vec3 leaf = mix(vec3(0.036, 0.142, 0.009),
                                vec3(0.255, 0.474, 0.065), h.x);
                leaf = mix(leaf, vec3(0.092, 0.263, 0.038), 0.34 * h.z);
                leaf *= fold * (0.79 + 0.23 * smoothstep(0.0, 0.16, edge)) *
                        (1.0 + 0.10 * mottling + 0.047 * grain);
                leaf += veins * vec3(0.071, 0.096, 0.030);

                vec2 light = vec2(-0.29, 0.32) + 0.042 * shimmer;
                vec2 shine = (l - light) * vec2(1.8, 2.9);
                float wet = exp(-dot(shine, shine) * 1.5) *
                            (0.43 + 0.27 * mottling + 0.16 * grain);
                leaf += wet * mix(vec3(0.065, 0.103, 0.060),
                                  vec3(0.35, 0.44, 0.32), h.z);

                vec2 dropUV = l * (broad ? 8.0 : 5.0) + h.xy * 3.7;
                vec2 dropCell = floor(dropUV);
                float dh = fract(sin(dot(dropCell + 13.0 * h.xy, vec2(93.7, 217.3))) * 4375.8545);
                vec2 drop = fract(dropUV) - vec2(0.32 + 0.34 * dh, 0.33 + 0.34 * fract(dh * 17.1));
                float dr = mix(0.095, 0.25, fract(dh * 8.7));
                float bead = (1.0 - smoothstep(dr - 0.035, dr + 0.025, length(drop))) *
                             step(0.69, dh) * smoothstep(0.03, 0.20, edge);
                float glint = 1.0 - smoothstep(0.013, 0.085, length(drop - dr * vec2(-0.36, 0.42)));
                leaf = leaf * (1.0 - 0.18 * bead) +
                       bead * (0.032 + 0.57 * glint) * vec3(0.83, 1.0, 0.88);

                if (rank > topRank) {
                    lowerRank = topRank;
                    lowerAlpha = topAlpha;
                    lowerColor = topColor;
                    topRank = rank;
                    topAlpha = alpha;
                    topColor = leaf;
                } else {
                    lowerRank = rank;
                    lowerAlpha = alpha;
                    lowerColor = leaf;
                }
            }
        }

        col = mix(col, vec3(0.115, 0.171, 0.023), stalk * 0.75);
        col = mix(col, lowerColor, lowerAlpha);
        col = mix(col, topColor, topAlpha);
    }

    return vec4(col, 1.0);
}