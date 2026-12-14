vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = uv * vec2(9.4, 7.65) * (max(uScale, 0.01) / 1.1);

    float n[6];
    vec2 relief = vec2(0.0);
    vec2 q = p * 1.45 + vec2(27.8, 53.2);
    for (int i = 0; i < 6; ++i) {
        vec2 id = floor(q);
        vec2 f = fract(q);
        vec4 a = id.x + vec4(0.0, 1.0, 0.0, 1.0);
        vec4 b = id.y + vec4(0.0, 0.0, 1.0, 1.0);
        vec4 h = fract(sin(a * 127.1 + b * 311.7) * 43758.5453);
        vec2 s = f * f * (3.0 - 2.0 * f);
        n[i] = mix(mix(h.x, h.y, s.x), mix(h.z, h.w, s.x), s.y);
        if (i >= 2) {
            vec2 g = vec2(mix(h.y - h.x, h.w - h.z, s.y),
                          mix(h.z - h.x, h.w - h.y, s.x));
            relief += g * (6.0 * f * (1.0 - f)) * (0.42 - 0.063 * float(i));
        }
        q = mat2(0.96, 0.28, -0.28, 0.96) * q * 2.63 + vec2(13.2, 7.1);
    }

    vec2 w = p + vec2(n[0] - 0.5, n[1] - 0.5) * vec2(0.15, 0.105);
    float iy = floor(w.y);
    vec4 rows = iy + vec4(-1.0, 0.0, 1.0, 2.0);
    vec4 rh = fract(sin(rows * 87.17 + 19.0) * 27183.13);
    vec4 yb = rows + (rh - 0.5) * 0.43
             + 0.068 * sin(w.x * 0.86 + rows * 1.81)
             + 0.021 * sin(w.x * 2.23 - rows * 3.34);
    float row = iy;
    float loY = yb.y;
    float hiY = yb.z;
    if (w.y < yb.y) {
        row -= 1.0;
        loY = yb.x;
        hiY = yb.y;
    } else if (w.y >= yb.z) {
        row += 1.0;
        loY = yb.z;
        hiY = yb.w;
    }

    float yc = (w.y - loY) / (hiY - loY);
    float stagger = fract(sin(row * 49.37 + 7.1) * 11627.91);
    float width = mix(0.86, 1.20, fract(sin(row * 67.19 + 43.1) * 24931.43));
    float x = w.x / width + stagger;
    float ix = floor(x);
    vec4 cols = ix + vec4(-1.0, 0.0, 1.0, 2.0);
    vec4 ch = fract(sin(cols * 123.21 + row * 47.73 + 5.7) * 35831.39);
    vec4 lean = fract(sin(cols * 71.29 - row * 91.57 + 17.7) * 15419.67);
    vec4 xb = cols + (ch - 0.5) * 0.67 + (lean - 0.5) * (yc - 0.5) * 0.34;

    float col = ix;
    float loX = xb.y;
    float hiX = xb.z;
    if (x < xb.y) {
        col -= 1.0;
        loX = xb.x;
        hiX = xb.y;
    } else if (x >= xb.z) {
        col += 1.0;
        loX = xb.z;
        hiX = xb.w;
    }

    float seed = col * 63.71 + row * 137.23;
    vec4 r = fract(sin(seed + vec4(9.1, 31.4, 56.3, 89.2)) * 32451.87);
    float subStone = 0.0;
    if (r.x < 0.15) {
        float thin = mix(0.13, 0.34, r.y);
        float cut = mix(loY, hiY, r.z < 0.5 ? thin : 1.0 - thin);
        cut += ((x - loX) / (hiX - loX) - 0.5) * (r.w - 0.5) * 0.15;
        if (w.y < cut) {
            hiY = cut;
            subStone = 1.0;
        } else {
            loY = cut;
            subStone = 2.0;
        }
    } else if (r.x > 0.89 && (hiX - loX) * width > 1.06) {
        float cut = mix(loX, hiX, mix(0.32, 0.68, r.y)) + (yc - 0.5) * (r.z - 0.5) * 0.18;
        if (x < cut) {
            hiX = cut;
            subStone = 3.0;
        } else {
            loX = cut;
            subStone = 4.0;
        }
    }

    vec4 tint = fract(sin(seed + subStone * 41.31 + vec4(14.1, 37.2, 73.9, 111.7)) * 41271.71);
    vec2 nearLow = vec2((x - loX) * width, w.y - loY);
    vec2 nearHigh = vec2((hiX - x) * width, hiY - w.y);
    vec2 e = min(nearLow, nearHigh);
    float rounding = mix(0.032, 0.103, tint.w);
    vec2 corner = vec2(rounding) - e;
    float d = rounding - length(max(corner, vec2(0.0))) - min(max(corner.x, corner.y), 0.0);
    float chips = smoothstep(0.56, 0.93, n[2] * 0.67 + n[3] * 0.33);
    d += (n[2] - 0.5) * 0.049 + (n[3] - 0.5) * 0.025;
    d -= chips * (0.030 + 0.064 * tint.z);

    float joint = mix(0.024, 0.056, tint.y);
    float edge = d - joint;
    float stoneMask = smoothstep(-0.009, 0.010, edge);
    float bevel = 1.0 - smoothstep(0.005, mix(0.035, 0.089, tint.w), edge);
    vec2 edgeSign = vec2(nearLow.x < nearHigh.x ? -1.0 : 1.0,
                         nearLow.y < nearHigh.y ? -1.0 : 1.0);
    vec2 outward;
    if (max(corner.x, corner.y) > 0.0) {
        vec2 cornerDir = max(corner, vec2(0.0));
        outward = edgeSign * cornerDir / max(length(cornerDir), 0.00001);
    } else {
        outward = e.x < e.y ? vec2(edgeSign.x, 0.0) : vec2(0.0, edgeSign.y);
    }
    vec2 lightDir = vec2(-0.42, 0.91);
    float edgeLight = dot(outward, lightDir);

    // Both members of a pair use the same exchange curve.
    float rowOffset = step(0.5, stagger);
    float pairCol = col - mod(col - rowOffset, 2.0);
    float mateCol = 2.0 * pairCol + 1.0 - col;
    float pairKey = fract(sin(pairCol * 29.71 + row * 71.17 + 3.2) * 23751.61);
    float mateSeed = mateCol * 63.71 + row * 137.23;
    float ownSeed = seed;

    // Split stones exchange with their sibling rather than borrowing a whole stone's tint.
    if (subStone > 0.0) {
        float sibling = subStone <= 2.0 ? 3.0 - subStone : 7.0 - subStone;
        ownSeed = seed + subStone * 41.31;
        mateSeed = seed + sibling * 41.31;
        pairKey = r.y;
    }

    vec3 own = fract(sin(ownSeed + vec3(14.1, 37.2, 73.9)) * 41271.71);
    vec3 mate = fract(sin(mateSeed + vec3(14.1, 37.2, 73.9)) * 41271.71);
    vec3 cool = vec3(0.70, 0.68, 0.65);
    vec3 warm = vec3(1.30, 0.94, 0.73);
    vec3 clay = vec3(1.41, 0.65, 0.43);
    vec3 ownColor = mix(mix(cool, warm, own.x), clay, smoothstep(0.955, 0.995, own.z))
                  * mix(0.29, 0.65, own.y);
    vec3 mateColor = mix(mix(cool, warm, mate.x), clay, smoothstep(0.955, 0.995, mate.z))
                   * mix(0.29, 0.65, mate.y);

    float phase = 6.28318530718 * u_phase;
    float cycle = 0.5 - 0.5 * cos(phase);
    cycle += (pairKey - 0.5) * 0.86 * cycle * sin(phase);
    float exchange = smoothstep(0.16, 0.84, cycle);
    vec3 stoneTint = mix(ownColor, mateColor, exchange);

    float mottling = 0.72 * n[0] + 0.28 * n[1];
    float grain = 0.20 * n[3] + 0.41 * n[4] + 0.39 * n[5];
    float grit = smoothstep(0.74, 0.92, n[5]) * smoothstep(0.27, 0.75, n[4]);
    float pores = 1.0 - smoothstep(0.09, 0.32, n[4] * 0.57 + n[5] * 0.43);
    float mineral = smoothstep(0.57, 0.86, n[1] * 0.60 + n[2] * 0.40);
    vec3 stone = uPrimary * stoneTint;
    stone *= 0.72 + 0.46 * mottling + 0.40 * (grain - 0.5)
           + 0.36 * grit - 0.27 * pores + dot(relief, lightDir) * 0.36;
    stone = mix(stone, uPrimary * vec3(0.72, 0.55, 0.43), mineral * 0.43);
    stone *= 1.0 + bevel * (0.28 * edgeLight - 0.13);
    stone += uPrimary * vec3(0.13, 0.088, 0.062)
           * bevel * max(edgeLight, 0.0) * (0.45 + n[4] * 0.55);

    vec3 mortar = uPrimary * vec3(0.73, 0.48, 0.34);
    mortar *= 0.82 + 0.24 * n[1] + 0.33 * (grain - 0.5)
            + 0.32 * grit - 0.17 * pores + 0.11 * dot(relief, lightDir);
    float contact = smoothstep(-0.060, -0.004, edge);
    mortar *= 1.0 - contact * (0.15 - 0.10 * edgeLight);
    return vec4(max(mix(mortar, stone, stoneMask), vec3(0.0)), 1.0);
}