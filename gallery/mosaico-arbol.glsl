vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = uv;
    float cycle = 6.28318530718 * u_phase;
    float wind = 0.70 * sin(cycle) + 0.30 * sin(2.0 * cycle + 0.65);
    float detail = clamp(uScale / 8.0, 0.45, 2.5);

    vec3 sky = mix(vec3(0.035, 0.36, 0.52), vec3(0.005, 0.024, 0.064),
                   smoothstep(0.46, 1.08, p.y));
    sky += vec3(0.013, 0.11, 0.16) *
           exp(-9.0 * dot(p - vec2(0.59, 0.73), p - vec2(0.59, 0.73)));
    vec3 col = mix(uPrimary, sky, 0.84);

    float hill = 0.417 + 0.225 * smoothstep(0.51, 1.02, p.x)
               + 0.020 * sin(9.0 * p.x + 0.6)
               + 0.007 * sin(31.0 * p.x + 1.4)
               + 0.004 * sin(72.0 * p.x);
    float planes = sin(35.0 * p.x + 23.0 * p.y)
                 * sin(42.0 * p.y - 19.0 * p.x);
    vec3 hillColor = mix(vec3(0.055, 0.091, 0.023), vec3(0.23, 0.26, 0.073),
                         smoothstep(-0.87, 0.9, planes));
    float crest = smoothstep(hill - 0.11, hill, p.y) * smoothstep(0.67, 0.99, p.x);
    hillColor = mix(hillColor, vec3(0.31, 0.23, 0.105), 0.65 * crest);
    col = mix(col, hillColor, 1.0 - smoothstep(hill - 0.003, hill + 0.002, p.y));

    float grove = 0.353 + 0.047 * sin(8.3 * p.x + 1.1)
                + 0.018 * sin(39.0 * p.x + 0.5)
                + 0.007 * sin(93.0 * p.x)
                + 0.044 * smoothstep(0.62, 1.0, p.x);
    float groveLight = 0.50 + 0.30 * sin(35.0 * p.x + 16.0 * p.y)
                            + 0.20 * sin(87.0 * p.x - 66.0 * p.y);
    vec3 groveColor = mix(vec3(0.028, 0.058, 0.013), vec3(0.18, 0.23, 0.044),
                          groveLight * smoothstep(0.25, 0.46, p.y));
    col = mix(col, groveColor, 1.0 - smoothstep(grove - 0.003, grove + 0.002, p.y));

    float meadow = 0.246 + 0.014 * sin(10.0 * p.x - 1.0) + 0.005 * sin(32.0 * p.x);
    float lawn = 0.5 + 0.5 * sin(25.0 * p.y + 3.8 * p.x + 0.7 * sin(8.0 * p.x));
    vec3 grass = mix(vec3(0.077, 0.125, 0.018), vec3(0.246, 0.305, 0.037),
                     0.78 * lawn + 0.20 * (1.0 - p.y));
    for (int j = 0; j < 2; ++j) {
        float f = float(j);
        vec2 g = p * vec2(17.0 + 21.0 * f, 46.0 + 49.0 * f) * sqrt(detail);
        g.x += 3.0 * g.y / (46.0 + 49.0 * f);
        g += vec2(0.37, 0.19) * f;
        vec2 id = floor(g);
        vec3 h = fract(vec3(id.x, id.y, id.x) * vec3(0.1031, 0.1030, 0.0973));
        h += dot(h, h.yzx + 33.33);
        h = fract((h.xxy + h.yzz) * h.zyx);
        vec2 q = (fract(g) - mix(vec2(0.36), vec2(0.64), h.xy)) * vec2(1.9, 3.3);
        q.y += 0.26 * q.x;
        float dab = 1.0 - smoothstep(0.24, 1.0, dot(q, q));
        grass *= 1.0 + (h.z - 0.48) * dab * (0.30 - 0.11 * f);
    }
    vec2 sh = p - vec2(0.265, 0.166);
    sh.y += 0.16 * sh.x + 0.006 * sin(47.0 * p.x) + 0.003 * sin(93.0 * p.x + wind);
    float shadow = 1.0 - smoothstep(0.31, 1.12, dot(sh / vec2(0.285, 0.046), sh / vec2(0.285, 0.046)));
    float bankShade = 1.0 - smoothstep(0.015, 0.050,
                      abs(p.y - 0.216 + 0.050 * sin(6.4 * p.x + 0.2)));
    grass *= 1.0 - 0.82 * max(shadow, 0.73 * bankShade);
    col = mix(col, grass, 1.0 - smoothstep(meadow - 0.003, meadow + 0.003, p.y));

    // Tronc et ramifications, avec des touches claires dans le sens du bois.
    const vec4 branches[17] = vec4[17](
        vec4(0.474,0.133,0.459,0.265), vec4(0.459,0.265,0.483,0.402),
        vec4(0.460,0.238,0.405,0.401), vec4(0.478,0.364,0.584,0.533),
        vec4(0.484,0.395,0.458,0.563), vec4(0.405,0.401,0.313,0.549),
        vec4(0.419,0.366,0.393,0.586), vec4(0.456,0.548,0.341,0.738),
        vec4(0.458,0.547,0.463,0.768), vec4(0.582,0.531,0.735,0.694),
        vec4(0.530,0.455,0.695,0.437), vec4(0.583,0.533,0.629,0.591),
        vec4(0.313,0.549,0.245,0.676), vec4(0.341,0.735,0.281,0.869),
        vec4(0.391,0.580,0.350,0.686), vec4(0.711,0.667,0.854,0.780),
        vec4(0.720,0.679,0.750,0.834)
    );
    const float widths[17] = float[17](
        0.023, 0.015, 0.015, 0.010, 0.010, 0.007, 0.006, 0.006, 0.005,
        0.005, 0.005, 0.004, 0.004, 0.003, 0.003, 0.003, 0.002
    );
    vec2 tree = p;
    tree.x -= 0.014 * wind * smoothstep(0.29, 0.93, p.y);
    for (int i = 0; i < 17; ++i) {
        vec4 b = branches[i];
        vec2 v = b.zw - b.xy;
        vec2 d = tree - b.xy;
        float t = clamp(dot(d, v) / dot(v, v), 0.0, 1.0);
        float side = dot(d, vec2(v.y, -v.x)) * inversesqrt(dot(v, v));
        float r = widths[i] * mix(1.0, 0.30, t);
        float edge = length(d - v * t) + r * 0.10 * sin(109.0 * p.y + float(i));
        float barkMask = 1.0 - smoothstep(r * 0.77, r + 0.0014, edge);
        float striation = sin(side * 920.0 * detail + 1.7 * sin(83.0 * t + float(i)));
        float barkLight = clamp(0.56 - 0.34 * side / r + 0.17 * striation, 0.0, 1.0);
        vec3 bark = mix(vec3(0.082, 0.073, 0.037), vec3(0.53, 0.49, 0.27), barkLight);
        col = mix(col, bark, barkMask);
    }

    // Du feuillage en masses profondes, puis des touches fines et lumineuses.
    const vec4 crowns[9] = vec4[9](
        vec4(0.304,0.782,0.102,0.147), vec4(0.383,0.695,0.109,0.155),
        vec4(0.494,0.572,0.126,0.128), vec4(0.305,0.524,0.135,0.132),
        vec4(0.548,0.453,0.184,0.090), vec4(0.420,0.427,0.117,0.089),
        vec4(0.653,0.565,0.114,0.100), vec4(0.749,0.715,0.100,0.117),
        vec4(0.803,0.761,0.084,0.055)
    );
    for (int layer = 0; layer < 3; ++layer) {
        float l = float(layer);
        vec2 grid = vec2(32.0 + 22.0 * l, 39.0 + 29.0 * l) * sqrt(detail);
        vec2 g = tree * grid + vec2(5.37, 3.83) * l;
        vec2 cell = floor(g);
        float marks = 0.0;
        vec3 inks = vec3(0.0);
        for (int yy = -1; yy <= 1; ++yy) {
            for (int xx = -1; xx <= 1; ++xx) {
                vec2 id = cell + vec2(float(xx), float(yy));
                vec3 h = fract(vec3(id.x, id.y, id.x) * vec3(0.1031, 0.1030, 0.0973));
                h += dot(h, h.yzx + 33.33);
                h = fract((h.xxy + h.yzz) * h.zyx);
                vec2 seed = id + 0.12 + 0.76 * h.xy;
                vec2 center = (seed - vec2(5.37, 3.83) * l) / grid;
                float envelope = 0.0;
                for (int k = 0; k < 9; ++k) {
                    vec4 c = crowns[k];
                    vec2 d = (center - c.xy) / c.zw;
                    envelope = max(envelope, 1.0 - smoothstep(0.15, 1.40, dot(d, d)));
                }
                float lace = 0.76 + 0.24 * sin(45.0 * center.x + 29.0 * center.y)
                                          * sin(52.0 * center.y - 19.0 * center.x);
                float presence = smoothstep(h.z * 0.78, h.z * 0.78 + 0.19, envelope * lace);
                vec2 q = g - seed;
                q.x += (0.52 - 1.23 * h.y) * q.y;
                q *= mix(vec2(1.44, 1.02), vec2(3.43, 1.19), l * 0.5);
                q /= 0.72 + 0.39 * h.x;
                float stroke = (1.0 - smoothstep(0.16, 0.99, dot(q, q))) * presence;
                float sun = smoothstep(-0.7, 0.76, sin(16.0 * center.x + 10.0 * center.y)
                            + 0.48 * sin(27.0 * center.y - 6.0 * center.x))
                            * smoothstep(0.37, 0.66, center.y);
                float glint = 0.5 + 0.5 * sin(2.0 * cycle + 28.0 * center.x + 19.0 * center.y);
                float light = clamp(0.12 + 0.42 * h.x + 0.39 * sun + 0.07 * glint, 0.0, 1.0);
                vec3 deep = mix(vec3(0.017, 0.032, 0.009), vec3(0.072, 0.113, 0.020), l * 0.5);
                vec3 gold = mix(vec3(0.28, 0.34, 0.046), vec3(0.70, 0.74, 0.19), l * 0.5);
                inks += mix(deep, gold, light * light) * stroke;
                marks += stroke;
            }
        }
        col = mix(col, inks / max(marks, 0.0001), 1.0 - exp(-2.0 * marks));
    }

    // Petite silhouette bleue à droite du tronc.
    vec2 figure = p - vec2(0.601, 0.177);
    vec2 feet = (figure - vec2(0.006, -0.033)) / vec2(0.022, 0.006);
    col *= 1.0 - 0.44 * (1.0 - smoothstep(0.04, 1.0, dot(feet, feet)));
    vec2 legs = vec2(figure.x - 0.12 * figure.y, figure.y + 0.019) / vec2(0.008, 0.021);
    col = mix(col, vec3(0.018, 0.024, 0.022), 1.0 - smoothstep(0.55, 1.05, dot(legs, legs)));
    vec2 shirt = (figure - vec2(-0.002, 0.013)) / vec2(0.010, 0.024);
    vec3 blue = mix(vec3(0.023, 0.092, 0.12), vec3(0.12, 0.32, 0.39),
                    smoothstep(-0.55, 0.85, -shirt.x + 0.3 * shirt.y));
    col = mix(col, blue, 1.0 - smoothstep(0.58, 1.10, dot(shirt, shirt)));
    vec2 head = (figure - vec2(-0.005, 0.040)) / vec2(0.007, 0.010);
    vec3 skin = mix(vec3(0.28, 0.18, 0.082), vec3(0.041, 0.034, 0.020),
                    smoothstep(0.08, 0.68, head.y + 0.26 * head.x));
    col = mix(col, skin, 1.0 - smoothstep(0.56, 1.06, dot(head, head)));

    vec2 grain = floor(p * vec2(440.0, 510.0) * sqrt(detail));
    vec3 h = fract(vec3(grain.x, grain.y, grain.x) * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    float tooth = fract((h.x + h.y) * h.z);
    col = mix(col, col * (0.83 + 0.34 * uPrimary), 0.32);
    col *= 1.0 + 0.058 * (tooth - 0.5);
    return vec4(clamp(col, 0.0, 1.0), 1.0);
}