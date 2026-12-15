vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = vec2(uv.x, 1.0 - uv.y);
    float phase = 6.28318530718 * u_phase;
    float orbitX = sin(phase);
    float orbitY = cos(phase);
    float day = smoothstep(-0.28, 0.28, orbitY);
    float night = 1.0 - day;
    float twilight = 1.0 - smoothstep(0.0, 0.58, abs(orbitY));
    float sunVis = smoothstep(0.03, 0.34, orbitY);
    float moonVis = smoothstep(0.03, 0.34, -orbitY);

    vec3 base = clamp(uPrimary, 0.0, 1.0);
    vec3 paper = mix(vec3(0.40, 0.33, 0.23), base, 0.55);
    vec3 ink = vec3(0.105, 0.081, 0.064);
    vec3 blue = vec3(0.117, 0.237, 0.384);
    vec3 sage = vec3(0.191, 0.229, 0.148);
    vec3 red = vec3(0.453, 0.236, 0.159);
    vec3 cream = vec3(0.491, 0.424, 0.294);
    vec3 lightTint = mix(vec3(0.33, 0.44, 0.67), vec3(1.17, 1.09, 0.95), day);
    lightTint += twilight * vec3(0.14, 0.024, 0.0);
    float sweep = clamp(0.56 + 0.65 * (p.x - 0.5) * orbitX, 0.0, 1.0);
    vec3 sceneLight = lightTint * (0.86 + 0.22 * sweep);

    vec2 archCenter = vec2(0.168, 0.199);
    vec2 archScale = vec2(0.139, 0.145);
    vec2 orbit = 0.855 * archScale * vec2(orbitX, -orbitY);
    // Half a cycle apart on the same orbit, with the same direction of travel.
    vec2 sunCenter = archCenter + orbit;
    vec2 moonCenter = archCenter - orbit;
    float sunGlow = exp(-7.0 * length((p - sunCenter) * vec2(1.0, 1.25)));
    float moonGlow = exp(-10.0 * length((p - moonCenter) * vec2(1.0, 1.25)));
    vec3 c = mix(blue * 0.77, blue * 1.15, clamp(p.y * 3.4, 0.0, 1.0));
    c = mix(c, base * 0.48, 0.23);
    c += 0.013 * sin(91.0 * p.x + 74.0 * p.y) * sin(38.0 * p.y - 13.0 * p.x);
    float horizonGlow = exp(-9.0 * abs(p.y - 0.18));
    c += vec3(0.23, 0.085, 0.016) * twilight * horizonGlow;
    c += sunGlow * sunVis * vec3(0.24, 0.13, 0.04);
    c += moonGlow * moonVis * vec3(0.055, 0.105, 0.19);

    vec2 starGrid = p * vec2(83.0, 51.0);
    vec2 starId = floor(starGrid);
    float starHash = fract(sin(dot(starId, vec2(43.71, 91.37))) * 43758.5453);
    vec2 starOffset = vec2(0.25 + 0.5 * starHash, 0.25 + 0.5 * fract(starHash * 19.71));
    float star = (1.0 - smoothstep(0.035, 0.105, length(fract(starGrid) - starOffset))) * step(0.957, starHash);
    c += vec3(0.31, 0.43, 0.67) * star * night * (0.78 + 0.22 * cos(phase * 3.0 + starHash * 47.0));

    vec2 a = (p - archCenter) / archScale;
    float ar = length(a);
    float band = (ar - 0.758) * 32.0;
    vec3 bow = vec3(0.13, 0.18, 0.34);
    if (band > 1.0) bow = vec3(0.16, 0.30, 0.37);
    if (band > 2.0) bow = vec3(0.26, 0.37, 0.22);
    if (band > 3.0) bow = vec3(0.46, 0.39, 0.19);
    if (band > 4.0) bow = vec3(0.48, 0.29, 0.16);
    if (band > 5.0) bow = vec3(0.39, 0.16, 0.14);
    bow *= 0.90 + 0.10 * smoothstep(0.02, 0.16, abs(fract(band) - 0.5));
    bow = mix(bow, mix(bow, vec3(0.19, 0.23, 0.34), 0.61), night);
    float arch = smoothstep(0.75, 0.765, ar) * (1.0 - smoothstep(0.939, 0.952, ar));
    c = mix(c, bow + vec3(0.11, 0.08, 0.042) * sunGlow * sunVis,
            arch * (1.0 - smoothstep(-0.03, 0.03, a.y)));

    vec2 m = (p - sunCenter) / vec2(0.041, 0.052);
    float mr = length(m);
    float ma = atan(m.y, m.x + 0.00001);
    float ring = 1.0 - smoothstep(0.018, 0.053, min(abs(mr - 0.69), abs(mr - 0.89)));
    float rays = smoothstep(0.10, 0.32, cos(20.0 * ma)) * smoothstep(0.48, 0.54, mr);
    vec2 glyph = abs(fract(m * vec2(4.5, 4.0) + 0.5) - 0.5);
    float carving = max(ring, rays * 0.61);
    carving = max(carving, (1.0 - smoothstep(0.04, 0.15, abs(max(glyph.x, glyph.y) - 0.31))) * (1.0 - smoothstep(0.62, 0.69, mr)));
    float sunDisc = (1.0 - smoothstep(0.955, 1.02, mr)) * sunVis;
    vec3 sunPaint = mix(vec3(0.88, 0.62, 0.29), ink, carving * 0.53);
    c = mix(c, sunPaint, sunDisc);

    vec2 lm = (p - moonCenter) / vec2(0.039, 0.049);
    float lr = length(lm);
    float moonDisc = (1.0 - smoothstep(0.96, 1.02, lr)) * moonVis;
    float moonAngle = atan(lm.y, lm.x + 0.00001) * 0.15915494309;
    vec2 border = vec2(abs(fract(12.0 * moonAngle + 0.5) - 0.5),
                       (lr - 0.75) * 3.15);
    float diamonds = abs(abs(border.x) + abs(border.y) - 0.30);
    float borderCut = 1.0 - smoothstep(0.034, 0.092, diamonds);
    float rimCut = 1.0 - smoothstep(0.016, 0.047,
                                   min(abs(lr - 0.59), abs(lr - 0.90)));
    vec2 q = abs(lm);
    float major = max(q.x, q.y);
    float minor = min(q.x, q.y);
    float crossShape = min(max(major - 0.47, minor - 0.115),
                           min(max(major - 0.37, minor - 0.225), major - 0.29));
    float crossCut = 1.0 - smoothstep(0.012, 0.049, abs(crossShape));
    float centerCut = 1.0 - smoothstep(0.018, 0.048, abs(q.x + q.y - 0.133));
    float relief = max(max(rimCut, borderCut * 0.82), max(crossCut, centerCut) * 0.91);
    float silver = clamp(0.70 - 0.28 * lr - 0.20 * lm.y - 0.13 * lm.x, 0.0, 1.0);
    vec3 moonPaint = mix(vec3(0.40, 0.53, 0.72), vec3(0.94, 0.96, 1.0), silver);
    moonPaint = mix(moonPaint, vec3(0.20, 0.29, 0.43), relief * 0.56);
    moonPaint += vec3(0.12, 0.14, 0.15) * smoothstep(0.90, 0.97, lr) *
                 clamp(0.50 - 0.38 * lm.x - 0.42 * lm.y, 0.0, 1.0);
    c = mix(c, moonPaint, moonDisc);
    float celestialAccent = sunDisc * 0.29 + moonDisc * 0.84;

    float ridge = 0.272 - 0.255 * p.x
                + 0.023 * sin(15.0 * p.x + 0.3)
                + 0.013 * sin(35.0 * p.x - 1.1)
                + 0.004 * sin(103.0 * p.x);
    float folds = sin(94.0 * p.x + 136.0 * p.y + 2.0 * sin(31.0 * p.x));
    vec3 mountain = mix(vec3(0.252, 0.206, 0.298), vec3(0.362, 0.299, 0.374), 0.5 + 0.5 * folds);
    mountain = mix(mountain, sage * 1.29, smoothstep(0.80, 0.99, p.x));
    float ridgeMask = smoothstep(-0.002, 0.004, p.y - ridge);
    c = mix(c, mountain, ridgeMask);
    float hill = ridge + 0.035 + 0.012 * sin(p.x * 43.0 - 0.7);
    hill = min(hill, 0.195 + 0.013 * sin(p.x * 51.0) + 0.010 * sin(p.x * 101.0) + 0.23 * smoothstep(0.19, 0.38, p.x));
    float hillMask = smoothstep(-0.003, 0.005, p.y - hill);
    c = mix(c, mix(sage, cream * 0.82, 0.35 + 0.17 * folds), hillMask);

    float horizon = 0.245 - 0.157 * p.x + 0.012 * sin(p.x * 28.0);
    float z = max(0.0, p.y - 0.125);
    float depth = 0.52 + 2.04 * z;
    float center = 0.556 - 0.021 * z;
    vec2 field = vec2((p.x - center) / depth, log(depth) / 2.04);
    float avenue = abs(field.x + 0.015 * field.y);
    float plaza = (1.0 - smoothstep(0.111, 0.117, avenue)) * smoothstep(0.327, 0.349, p.y);
    float crossRow = smoothstep(0.427, 0.445, p.y) * (1.0 - smoothstep(0.527, 0.548, p.y));
    plaza *= 1.0 - crossRow;

    vec2 city = field;
    city.x += (field.x < 0.0 ? -0.16 : 0.14) * field.y;
    vec2 block = city * vec2(27.0, 37.0);
    vec2 bi = floor(block);
    vec2 b = fract(block);
    float bh = fract(sin(dot(bi, vec2(127.1, 311.7))) * 43758.5453);
    float bj = fract(sin(dot(bi + 17.0, vec2(269.5, 183.3))) * 43758.5453);
    vec3 street = mix(vec3(0.274, 0.245, 0.202), sage, bh * bh * 0.70);
    vec3 cityCol = street * (0.90 + 0.10 * sin(b.y * 35.0 + b.x * 3.0));
    float houseX = b.x + (b.y - 0.5) * (bj - 0.5) * 0.22;
    float outer = smoothstep(0.044, 0.063, houseX) * (1.0 - smoothstep(0.923, 0.947, houseX));
    float split = 0.55 + 0.095 * bh;
    float bottom = 0.85 + 0.085 * bj;
    vec3 plaster = mix(cream * 0.95, vec3(0.342, 0.357, 0.371), smoothstep(0.25, 0.90, bj));
    plaster = mix(plaster, vec3(0.485, 0.335, 0.271), 0.29 * bh);
    float wx = abs(fract(houseX * (3.0 + floor(bh * 4.0))) - 0.5);
    float wy = (b.y - split) / max(bottom - split, 0.01);
    float windows = (1.0 - smoothstep(0.10, 0.20, wx)) * smoothstep(0.19, 0.31, wy) * (1.0 - smoothstep(0.70, 0.79, wy));
    float door = (1.0 - smoothstep(0.052, 0.074, abs(houseX - 0.52))) * smoothstep(0.47, 0.61, wy) * step(0.68, bh);
    vec3 wall = mix(plaster, ink * vec3(0.82, 0.91, 1.02), max(windows, door) * 0.75);
    wall *= 0.83 + 0.17 * smoothstep(0.02, 0.25, wy);

    float ridgeY = 0.32 + 0.12 * (bj - 0.5);
    float hip = min(houseX - 0.06, 0.94 - houseX);
    float roofTop = 0.105 + 0.24 * max(0.0, 0.24 - hip);
    float roofMask = smoothstep(roofTop - 0.013, roofTop + 0.018, b.y) * (1.0 - smoothstep(split - 0.012, split + 0.012, b.y));
    vec3 roof = mix(red * 0.76, vec3(0.56, 0.319, 0.227), bh);
    roof *= mix(1.09, 0.78, smoothstep(ridgeY - 0.025, ridgeY + 0.02, b.y));
    roof *= 0.96 + 0.039 * sin(96.0 * b.y + 2.0 * sin(64.0 * houseX));
    roof += vec3(0.085, 0.057, 0.035) * (1.0 - smoothstep(0.008, 0.031, abs(b.y - ridgeY)));
    roof *= 1.0 + 0.19 * day * orbitX * (2.0 * houseX - 1.0);
    float wallMask = outer * smoothstep(split - 0.02, split + 0.02, b.y) * (1.0 - smoothstep(bottom, bottom + 0.022, b.y));
    cityCol = mix(cityCol, wall, wallMask);
    cityCol = mix(cityCol, roof, outer * roofMask);
    float garden = step(0.89, bh) * (1.0 - smoothstep(0.24, 0.47, length(b - vec2(0.44, 0.51))));
    cityCol = mix(cityCol, sage * (0.63 + 0.24 * sin(47.0 * b.x) * sin(69.0 * b.y)), garden);
    float cityMask = smoothstep(-0.006, 0.023, p.y - horizon);
    c = mix(c, cityCol, cityMask);
    celestialAccent *= (1.0 - ridgeMask) * (1.0 - hillMask) * (1.0 - cityMask);
    float lamps = windows * wallMask * (1.0 - outer * roofMask) * (1.0 - garden);
    lamps *= cityMask * (1.0 - plaza) * smoothstep(0.42, 0.60, bj) * night;

    vec2 market = vec2(field.x * 89.0, field.y * 110.0);
    vec2 mi = floor(market);
    float h = fract(sin(dot(mi, vec2(91.7, 147.1))) * 43758.5453);
    float j = fract(sin(dot(mi, vec2(217.3, 63.9))) * 43758.5453);
    vec2 g = fract(market) - vec2(0.28 + h * 0.36, 0.29 + j * 0.35);
    vec2 shadowOffset = vec2(-0.17 * orbitX, 0.12 + 0.045 * twilight);
    float shadow = 1.0 - smoothstep(0.75, 1.1, length((g - shadowOffset) * vec2(4.0, 8.0)));
    float head = 1.0 - smoothstep(0.047, 0.088, length(g + vec2(0.0, 0.158)));
    float body = 1.0 - smoothstep(0.68, 1.03, length(g * vec2(9.0 - 3.0 * j, 6.2)));
    float feet = (1.0 - smoothstep(0.023, 0.055, abs(abs(g.x) - 0.055))) * smoothstep(0.048, 0.101, g.y) * (1.0 - smoothstep(0.21, 0.26, g.y));
    vec3 sand = mix(vec3(0.465, 0.407, 0.248), cream * 1.07, 0.48 + 0.24 * sin(23.0 * p.x + 48.0 * p.y));
    sand = mix(sand, ink, shadow * step(0.38, h) * (0.09 + 0.24 * day));
    vec3 cloth = mix(ink, mix(red * 0.63, vec3(0.13, 0.19, 0.25), j), 0.70);
    sand = mix(sand, cloth, max(body, max(head, feet)) * step(0.38, h) * 0.88);
    c = mix(c, sand, plaza);

    for (int i = 0; i < 2; ++i) {
        float k = float(i);
        vec2 d = (p - vec2(0.555 - 0.018 * k, 0.410 + 0.296 * k)) / (0.72 + 0.44 * k);
        float basin = length((d - vec2(0.0, 0.018)) / vec2(0.034, 0.020));
        vec3 stone = vec3(0.345, 0.338, 0.320);
        vec3 pool = mix(vec3(0.208, 0.248, 0.260), stone, smoothstep(0.64, 0.92, basin));
        pool *= 0.84 + 0.16 * smoothstep(0.012, 0.039, d.y);
        c = mix(c, pool, 1.0 - smoothstep(0.94, 1.05, basin));
        float tiers = length((d - vec2(0.0, 0.001)) / vec2(0.014, 0.009));
        float shaft = (1.0 - smoothstep(0.002, 0.005, abs(d.x))) * smoothstep(-0.031, -0.023, d.y) * (1.0 - smoothstep(0.012, 0.021, d.y));
        float bowl = 1.0 - smoothstep(0.85, 1.1, length((d + vec2(0.0, 0.016)) / vec2(0.009, 0.004)));
        c = mix(c, stone * (1.05 + 0.13 * smoothstep(-0.01, 0.01, d.x) * orbitX),
                max(max(shaft, bowl), 1.0 - smoothstep(0.90, 1.07, tiers)));
    }

    vec2 church = (p - vec2(0.433, 0.904)) / vec2(0.113, 0.118);
    float cx = abs(church.x);
    float pediment = -0.80 + 0.33 * cx + 0.072 * sin(church.x * 13.0);
    float cathedral = (1.0 - smoothstep(0.98, 1.03, cx)) * smoothstep(pediment - 0.02, pediment + 0.03, church.y);
    float bay = abs(fract(church.x * 2.55 + 0.5) - 0.5);
    float mortar = smoothstep(0.39, 0.49, abs(fract(church.y * 11.0) - 0.5));
    vec3 facade = mix(vec3(0.238, 0.238, 0.250), vec3(0.389, 0.380, 0.374), smoothstep(0.19, 0.28, bay));
    facade *= 1.0 - mortar * 0.15;
    float vault = length(vec2(bay * 4.8, max(0.0, -church.y + 0.032) * 8.0));
    float arcade = (1.0 - smoothstep(0.84, 1.04, vault)) * (1.0 - smoothstep(0.45, 0.48, church.y));
    facade = mix(facade, ink * 0.85, arcade * 0.79);
    float roofEdge = -0.052 + 0.065 * cos(church.x * 16.02);
    float shingles = sin(38.0 * church.y + 3.1 * cos(church.x * 16.02));
    vec3 churchRoof = red * (0.89 + 0.14 * shingles + 0.13 * cos(church.x * 16.02));
    c = mix(c, mix(facade, churchRoof, 1.0 - smoothstep(roofEdge - 0.018, roofEdge + 0.025, church.y)), cathedral);

    vec2 label = p - vec2(0.651, 0.909);
    float card = smoothstep(-0.002, 0.002, label.x) * (1.0 - smoothstep(0.174, 0.177, label.x))
               * smoothstep(-0.002, 0.002, label.y + label.x * 0.061);
    vec2 script = vec2(label.x * 104.0, (label.y + label.x * 0.061) * 71.0);
    float lh = fract(sin(dot(floor(script), vec2(145.4, 79.6))) * 43758.5453);
    vec2 st = fract(script);
    float linework = max((1.0 - smoothstep(0.06, 0.14, abs(st.x - 0.34 - 0.30 * lh))),
                         (1.0 - smoothstep(0.04, 0.12, abs(st.y - 0.37 - 0.27 * lh))) * step(0.44, lh));
    linework *= step(0.21, st.y) * step(st.y, 0.83) * step(0.13, st.x) * step(st.x, 0.85) * step(0.15, lh);
    c = mix(c, mix(vec3(0.50, 0.48, 0.42), ink, linework * 0.80), card * 0.93);
    lamps *= (1.0 - cathedral) * (1.0 - card);

    float scale = max(abs(uScale), 0.15);
    vec2 tiles = p * vec2(34.0, 22.0) * scale + vec2(0.63, 0.79);
    tiles += 0.022 * sin(tiles.yx * 0.77) + 0.011 * sin(tiles.yx * 2.41);
    vec2 id = floor(tiles);
    vec2 f = fract(tiles);
    vec2 edge = min(f, 1.0 - f);
    float seam = min(edge.x, edge.y);
    float tileHash = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453);
    vec2 specks = floor(p * vec2(1570.0, 995.0));
    float grain = fract(sin(dot(specks, vec2(31.17, 127.7))) * 43758.5453);
    float stain = 0.5 + 0.5 * sin(p.x * 175.0 + sin(p.y * 93.0) * 3.1) * sin(p.y * 134.0 - p.x * 102.0);
    c = mix(c, paper, (0.22 + 0.095 * stain) * (1.0 - 0.56 * celestialAccent));
    c *= 0.90 + 0.16 * tileHash + 0.086 * (grain - 0.5);
    c = mix(c, paper * 0.73, smoothstep(0.955, 0.998, grain) * (0.15 + 0.25 * stain));
    vec2 shine = vec2(0.5 + 0.23 * orbitX, 0.24 + 0.09 * (1.0 - abs(orbitY)));
    vec2 delta = f - shine;
    float glaze = exp(-4.6 * dot(delta, delta));
    c += paper * glaze * (0.012 + 0.033 * day);
    float lip = smoothstep(0.019, 0.037, min(f.x, f.y)) * (1.0 - smoothstep(0.039, 0.088, min(f.x, f.y)));
    c += paper * lip * 0.061;
    c *= mix(sceneLight, vec3(1.0), clamp(celestialAccent, 0.0, 1.0));
    c += lamps * vec3(0.62, 0.30, 0.075);
    vec3 grout = mix(ink, paper * 0.65, 0.49 + 0.16 * grain) * sceneLight;
    c = mix(grout, c, smoothstep(0.008, 0.034, seam));
    return vec4(clamp(c, 0.0, 1.0), 1.0);
}