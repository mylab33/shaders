vec4 material(vec3 position, vec2 uv, float time) {
    const float tau = 6.28318530718;
    float phase = tau * u_phase;
    float cs = cos(phase);
    float sn = sin(phase);
    float scale = max(uScale, 0.01) / 1.6;
    vec2 p = uv * scale;

    float sway = 0.24 * sin(phase + p.y * 4.3)
               + 0.10 * cos(2.0 * phase - p.y * 8.1);
    float x = fract(p.x * 2.73 + (sway
              + 0.61 * sin(p.y * 8.2)
              + 0.23 * sin(p.y * 31.7 + p.x * 7.0)) / 375.0) * 375.0;
    float y = p.y * 922.0;
    float a = 0.0;
    float b = 375.0;
    float kind = 0.0;
    vec3 c0;
    vec3 c1;

    if (x < 7.0) {
        b = 7.0; c0 = vec3(0.32, 0.18, 0.12); c1 = vec3(0.69, 0.49, 0.28); kind = 1.0;
    } else if (x < 36.0) {
        a = 7.0; b = 36.0; c0 = vec3(0.19, 0.17, 0.32); c1 = vec3(0.32, 0.40, 0.56);
    } else if (x < 45.0) {
        a = 36.0; b = 45.0; c0 = vec3(0.67, 0.56, 0.47); c1 = vec3(0.53, 0.31, 0.16); kind = 1.0;
    } else if (x < 88.0) {
        a = 45.0; b = 88.0; c0 = vec3(0.48, 0.09, 0.13); c1 = vec3(0.72, 0.19, 0.23);
    } else if (x < 100.0) {
        a = 88.0; b = 100.0; c0 = vec3(0.28, 0.10, 0.09); c1 = vec3(0.76, 0.59, 0.36); kind = 1.0;
    } else if (x < 134.0) {
        a = 100.0; b = 134.0; c0 = vec3(0.43, 0.52, 0.47); c1 = vec3(0.26, 0.15, 0.13);
    } else if (x < 152.0) {
        a = 134.0; b = 152.0; c0 = vec3(0.57, 0.14, 0.11); c1 = vec3(0.87, 0.62, 0.37); kind = 1.0;
    } else if (x < 176.0) {
        a = 152.0; b = 176.0; c0 = vec3(0.53, 0.26, 0.43); c1 = vec3(0.27, 0.15, 0.33);
    } else if (x < 188.0) {
        a = 176.0; b = 188.0; c0 = vec3(0.27, 0.25, 0.32); c1 = vec3(0.94, 0.92, 0.88); kind = 2.0;
    } else if (x < 232.0) {
        a = 188.0; b = 232.0; c0 = vec3(0.65, 0.13, 0.16); c1 = vec3(0.82, 0.40, 0.12);
    } else if (x < 249.0) {
        a = 232.0; b = 249.0; c0 = vec3(0.38, 0.23, 0.12); c1 = vec3(0.77, 0.58, 0.31); kind = 1.0;
    } else if (x < 273.0) {
        a = 249.0; b = 273.0; c0 = vec3(0.23, 0.14, 0.30); c1 = vec3(0.80, 0.59, 0.28); kind = 3.0;
    } else if (x < 296.0) {
        a = 273.0; b = 296.0; c0 = vec3(0.67, 0.18, 0.18); c1 = vec3(0.89, 0.56, 0.26); kind = 4.0;
    } else if (x < 327.0) {
        a = 296.0; b = 327.0; c0 = vec3(0.70, 0.41, 0.36); c1 = vec3(0.32, 0.16, 0.14);
    } else if (x < 341.0) {
        a = 327.0; b = 341.0; c0 = vec3(0.30, 0.20, 0.19); c1 = vec3(0.96, 0.91, 0.89); kind = 2.0;
    } else {
        a = 341.0; c0 = vec3(0.66, 0.12, 0.29); c1 = vec3(0.79, 0.39, 0.51);
    }

    float f = (x - a) / (b - a);
    float edge = min(x - a, b - x);
    float t = smoothstep(0.0, 1.0, f);
    float relief = 0.0;

    if (kind == 1.0) {
        float cord = 0.5 + 0.5 * cos(tau * (y / 6.6 + 0.34 * f));
        float crown = sin(3.14159265 * f);
        t = mix(t, cord * crown, 0.69);
        relief = 0.18 * (cord * crown - 0.36);
    } else if (kind == 2.0 || kind == 3.0) {
        float offset = a > 300.0 ? 1.65 : 0.0;
        float wave = 0.20 * sin(tau * y / 191.0 + phase + offset)
                   + 0.055 * sin(tau * y / 103.0 + 2.0 * phase + offset);
        if (kind == 2.0) {
            float rowAngle = tau * y / 13.8 + offset;
            float rowCos = cos(rowAngle);
            float rowSin = sin(rowAngle);
            float dy = atan(rowSin * cs + rowCos * sn,
                            rowCos * cs - rowSin * sn) / tau;
            float dx = f - 0.5 - wave - 0.12 * dy;
            float eye = length(vec2(dx / 0.19, dy / 0.31));
            t = 1.0 - smoothstep(0.77, 1.10, eye);
            relief = 0.18 * t;
        } else {
            float pairAngle = tau * y / 76.0 + 0.9;
            float pairCos = cos(pairAngle);
            float pairSin = sin(pairAngle);
            float pair = atan(pairSin * cs + pairCos * sn,
                              pairCos * cs - pairSin * sn) / tau + 0.5;
            float v = fract(2.0 * pair);
            float gx = f - 0.5 - 0.84 * wave;
            if (pair >= 0.5) {
                gx = -gx;
                v = 1.0 - v;
            }

            float ring = length(vec2(gx / 0.205, (v - 0.30) / 0.155));
            float loopMark = 1.0 - smoothstep(0.18, 0.36, abs(ring - 1.0));
            float tailV = clamp(v, 0.30, 0.83);
            float curve = (tailV - 0.30) / 0.53;
            float tailX = -0.205 + 0.36 * curve * curve;
            float tail = length(vec2(gx - tailX, (v - tailV) * 1.35));
            float hook = 1.0 - smoothstep(0.034, 0.068, tail);
            t = max(loopMark, hook);
            relief = 0.19 * t;
        }
    } else if (kind == 4.0) {
        float warpKnot = 0.5 + 0.5 * cos(tau * (f * 2.7 + 0.26 * sin(y * 0.83)));
        float knot = 0.5 + 0.5 * cos(y * 0.92 + floor(f * 3.0) * 1.8);
        t = warpKnot * (0.43 + 0.57 * knot);
        relief = 0.16 * t;
    }

    vec2 cell = floor(vec2(x * 0.91, y * 0.39));
    vec3 hash = fract(vec3(cell.x, cell.y, cell.x) * 0.1031);
    hash += dot(hash, hash.yzx + 33.33);
    float fleck = fract((hash.x + hash.y) * hash.z) - 0.5;
    float row = y / 3.75 + 0.095 * sin(x * 1.43) + 0.09 * sin(x * 0.29 + y * 0.062);
    float weft = cos(tau * row);
    float warp = cos(tau * (x / 2.05 + 0.12 * sin(tau * row * 0.5)));
    float fiber = sin(tau * (y / 1.87 + x * 0.29 + fleck * 0.43));
    float nap = 0.97 + 0.075 * weft + 0.037 * warp + 0.024 * fiber + 0.13 * fleck;
    float seam = mix(0.72, 1.0, smoothstep(0.0, 2.8, edge));
    float sheen = 1.0 + 0.027 * sin(phase - p.y * 5.7 + p.x * 3.0)
                      + 0.012 * cos(2.0 * phase + p.y * 9.0);
    vec3 dye = mix(c0, c1, t);
    vec3 cloth = uPrimary * (pow(dye, vec3(2.2)) / 0.503);
    return vec4(clamp(cloth * seam * (nap + relief) * sheen, 0.0, 1.0), 1.0);
}