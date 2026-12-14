vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = (uv - 0.5) * max(uScale, 0.01) + 0.5;
    vec2 t = vec2(p.x, 1.0 - p.y);
    vec4 noiseField = vec4(0.0);
    for (int i = 0; i < 4; ++i) {
        vec2 f = i == 0 ? vec2(26.0, 22.0) :
                 i == 1 ? vec2(116.0, 88.0) :
                 i == 2 ? vec2(740.0, 190.0) : vec2(810.0, 850.0);
        vec2 z = t * f + float(i) * 19.7;
        vec2 b = floor(z);
        vec2 w = fract(z);
        w = w * w * (3.0 - 2.0 * w);
        vec4 h = fract(sin(vec4(dot(b, vec2(127.1, 311.7))) +
                    vec4(0.0, 127.1, 311.7, 438.8)) * 4375.8545);
        noiseField[i] = mix(mix(h.x, h.y, w.x), mix(h.z, h.w, w.x), w.y);
    }
    float tooth = dot(noiseField - 0.5, vec4(0.19, 0.24, 0.16, 0.19));

    // Keep the original layout fixed at its starting pose.
    t += vec2(
        0.012 * sin(19.0 * t.y + 3.0 * t.x) +
        0.004 * sin(34.0 * t.y - 4.0 * t.x),
        0.017 * sin(17.0 * t.x + 2.8 * t.y) +
        0.004 * sin(31.0 * t.x - 5.0 * t.y)
    );

    vec3 paper = uPrimary * vec3(1.12, 1.01, 0.24);
    vec3 charcoal = vec3(0.022, 0.028, 0.023);
    vec3 olive = vec3(0.145, 0.161, 0.068);
    vec3 slate = vec3(0.185, 0.196, 0.165);
    float seam = 0.717 + 0.019 * (t.x - 0.5) + 0.0027 * sin(t.x * 23.0);
    vec3 col;

    if (t.y < seam) {
        vec2 g = vec2(t.x * 12.65 + 0.14, t.y * 13.95 + 0.04);
        g += vec2(0.12 * sin(t.y * 15.0) + 0.10 * sin(g.y * 2.43),
                  -0.15 * sin(t.x * 4.2) + 0.10 * sin(g.x * 1.6 + g.y * 0.42));
        g += vec2(tooth * 0.085, tooth * 0.073);
        vec2 id = floor(g);
        vec2 a = fract(g) - 0.5;
        float r = fract(sin(dot(id, vec2(32.47, 91.13))) * 4738.17);
        float s = fract(sin(dot(id, vec2(71.17, 21.81))) * 2749.31);
        float split = step(4.0, id.x) * step(id.x, 7.0) *
                      step(3.0, id.y) * step(id.y, 6.0) * step(0.37, s);

        // Only the grid and its dividers use the animated coordinates.
        float phase = 6.28318530718 * fract(u_phase);
        float cp = cos(phase);
        float sp = sin(phase);
        vec2 k = vec2(21.0 * t.y + 3.0 * t.x, 19.0 * t.x + 2.8 * t.y);
        vec2 wave = vec2(0.075, 0.092) * (sin(k) * cp - cos(k) * sp);
        wave *= smoothstep(0.0, 0.035, seam - t.y);
        vec2 gLine = g + wave;
        vec2 lineId = floor(gLine);
        vec2 q = fract(gLine) - 0.5;
        float lr = fract(sin(dot(lineId, vec2(32.47, 91.13))) * 4738.17);
        float ls = fract(sin(dot(lineId, vec2(71.17, 21.81))) * 2749.31);
        float edge = max(abs(q.x) + 0.014 * sin(q.y * 10.0 + lr * 70.0),
                         abs(q.y) + 0.014 * sin(q.x * 13.0 + ls * 50.0));
        float grout = smoothstep(0.425 + tooth * 0.04, 0.483, edge);
        float lineSplit = step(4.0, lineId.x) * step(lineId.x, 7.0) *
                          step(3.0, lineId.y) * step(lineId.y, 6.0) * step(0.37, ls);
        float divider = mix(abs(q.x + 0.04 * sin(q.y * 5.0)), abs(q.y), step(0.69, ls));
        grout = max(grout, lineSplit * (1.0 - smoothstep(0.013, 0.058, divider)) * 0.91);

        if (split > 0.5) {
            if (s < 0.69) a.x = (a.x < 0.0 ? a.x + 0.24 : a.x - 0.24) * 1.8;
            else a.y = (a.y < 0.0 ? a.y + 0.24 : a.y - 0.24) * 1.8;
            r = fract(r + step(0.0, a.x) * 0.31);
        }
        a -= vec2((s - 0.5) * 0.13, (r - 0.5) * 0.10);
        a.x += (s - 0.5) * a.y * 0.36 + tooth * 0.09;
        a.y += tooth * 0.04;
        float kind = floor(r * 9.0);
        float shape = 1.0;
        float line = 1.0;
        if (kind < 1.0) {
            float v = a.y + 0.11;
            shape = max(abs(a.x) - (0.28 - 0.40 * v - 0.11 * sin(4.0 * v)),
                        max(-v - 0.11, v - 0.43));
            float y = a.y + 0.023 * sin(a.x * 13.0 + 6.0 * s);
            line = abs(y + 0.22 - 0.78 * a.x * a.x);
            line = min(line, abs(y + 0.13 - 0.85 * a.x * a.x));
        } else if (kind < 2.0) {
            vec2 b = a / vec2(0.30, 0.36);
            shape = (length(b) - 1.0) * 0.29;
            float bend = 0.65 + 0.35 * sqrt(max(0.0, 1.0 - b.y * b.y));
            float x = a.x + 0.032 * sin(a.y * 14.0 + 6.0 * s);
            line = abs(sin(5.0 * x / bend * 3.14159 + a.y * (s - 0.5) * 4.5)) * 0.075;
        } else if (kind < 3.0) {
            shape = max(abs(a.x) - 0.31, abs(a.y) - 0.33);
            vec2 bars = abs(sin((a + 0.029 * sin(a.yx * 15.0 + 6.0 * s))
                                * vec2(17.0, 16.0))) * 0.093;
            line = min(bars.x, bars.y);
        } else if (kind < 4.0) {
            float bend = 0.11 * sin(a.y * 5.5 + s * 6.0);
            float v = a.x + bend;
            shape = max(abs(v) - (0.25 - 0.06 * cos(a.y * 10.0)), abs(a.y) - 0.40);
            float stripe = s < 0.5 ? v + 0.027 * sin(14.0 * a.y)
                                   : a.y + a.x * a.x * 0.7 + 0.027 * sin(14.0 * a.x);
            line = abs(sin(stripe * 36.0)) * 0.059;
        } else if (kind < 5.0) {
            shape = max(abs(a.x) - 0.24 + a.y * 0.13, abs(a.y) - 0.38);
            vec2 b = a * vec2(8.7, 7.2);
            b.x += 0.5 * mod(floor(b.y), 2.0);
            line = (length((fract(b) - 0.5) * vec2(1.0, 0.8)) - 0.25) * 0.15;
        } else if (kind < 6.0) {
            float stem = a.x + 0.26 * a.y + 0.075 * sin(a.y * 7.0);
            shape = max(abs(stem) - 0.018, abs(a.y) - 0.39);
            for (int j = 0; j < 4; ++j) {
                float f = float(j);
                float sg = mod(f, 2.0) * 2.0 - 1.0;
                vec2 b = vec2((stem - sg * 0.083) * sg, a.y + 0.27 - f * 0.162);
                vec2 c = vec2(b.x - b.y, b.x + b.y);
                float leaf = (length(c / vec2(0.205, 0.060)) - 1.0) * 0.054;
                shape = min(shape, leaf);
                line = min(line, max(abs(c.y) - 0.006, abs(c.x) - 0.16));
            }
        } else if (kind < 7.0) {
            float head = (length((a - vec2(0.02, -0.19)) / vec2(0.129, 0.164)) - 1.0) * 0.115;
            float body = max(abs(a.x + 0.035) - (0.073 + 0.48 * a.y),
                             max(0.005 - a.y, a.y - 0.37));
            shape = min(head, body);
            line = min(length(vec2(abs(a.x - 0.017) - 0.052, (a.y + 0.213) * 1.7)) - 0.022,
                       max(abs(a.y - 0.24 - abs(a.x) * 0.42) - 0.012, abs(a.x) - 0.18));
        } else if (kind < 8.0) {
            float bowl = max((length((a + vec2(0.0, 0.21)) / vec2(0.28, 0.28)) - 1.0) * 0.26,
                             -a.y - 0.24);
            float stem = max(abs(a.x) - 0.022, abs(a.y - 0.21) - 0.14);
            float foot = max(abs(a.x) - 0.16, abs(a.y - 0.34) - 0.019);
            shape = min(bowl, min(stem, foot));
            line = abs(a.y + 0.14 + a.x * a.x + 0.023 * sin(a.x * 13.0));
        } else {
            float canopy = abs(a.y + 0.28 - 2.4 * a.x * a.x) - 0.023;
            shape = min(max(canopy, abs(a.x) - 0.28),
                        max(abs(a.x) - (0.27 - a.y * 0.18), abs(a.y - 0.13) - 0.24));
            line = abs(sin(a.x * 34.0 + a.y * 3.0 + 0.88 * sin(a.y * 14.0))) * 0.071;
        }
        float fill = 1.0 - smoothstep(-0.027, 0.019, shape + tooth * 0.13);
        float rim = (1.0 - smoothstep(0.007, 0.032, abs(shape + tooth * 0.065))) * fill;
        float strokes = (1.0 - smoothstep(0.006, 0.027, line + tooth * 0.025)) * fill;
        vec2 fadeUV = (t - vec2(0.53, 0.39)) * vec2(6.0, 5.6);
        float fade = exp(-dot(fadeUV, fadeUV));
        vec3 tile = paper * (0.72 + s * 0.43 + tooth);
        tile = mix(tile, slate * 1.75, fade * smoothstep(0.41, 0.72, noiseField.x) * 0.61);
        vec3 gridInk = mix(charcoal, slate * 0.75, fade * 0.44 + noiseField.y * 0.12);
        tile = mix(tile, gridInk, grout);
        tile = mix(tile, mix(olive, slate, r * 0.65) * (0.65 + noiseField.y * 0.86),
                   fill * (0.60 + s * 0.32));
        tile = mix(tile, charcoal, clamp(rim * 0.76 + strokes * 0.71, 0.0, 0.92));
        float scuff = smoothstep(0.58, 0.83, noiseField.y * 0.54 + noiseField.z * 0.46);
        col = mix(tile, paper * 1.18, scuff * (0.54 + fill * 0.18) * (1.0 - grout * (1.0 - fill)));
    } else {
        vec2 b = vec2(t.x, (t.y - seam) / (1.0 - seam));
        b += vec2(tooth * 0.025, tooth * 0.045);
        col = paper * (0.91 + tooth);
        float wash = b.x * 15.0 + 0.34 * sin(b.y * 7.0 + b.x * 21.0);
        float bands = smoothstep(0.34, 0.48, abs(fract(wash) - 0.5));
        col = mix(col, olive, bands * smoothstep(0.27, 0.76, noiseField.x) * 0.72);
        for (int j = 0; j < 9; ++j) {
            float k = float(j);
            float r = fract(sin(k * 92.13 + 1.0) * 2351.7);
            float s = fract(sin(k * 47.33 + 2.0) * 3411.3);
            vec2 center = vec2(0.029 + k * 0.116, 0.29 + r * 0.43);
            vec2 a = (b - center) / vec2(0.037 + s * 0.048, 0.24 + r * 0.20);
            a.x += 0.36 * sin(a.y * 2.2 + k) + a.y * (s - 0.5) * 0.35;
            float d = r < 0.48 ? length(a) - 1.0 : max(abs(a.x), abs(a.y)) - 1.0;
            float inside = 1.0 - smoothstep(-0.08, 0.09, d);
            vec2 rib = s < 0.50 ? a.yx : a;
            float ribs = 1.0 - smoothstep(0.08, 0.40,
                abs(sin(rib.x * (12.0 + r * 15.0) + a.x * a.y +
                        1.05 * sin(rib.y * 4.8 + k))));
            vec3 pigment = mix(olive, slate, s) * (0.62 + noiseField.y * 0.91);
            pigment = mix(pigment, paper, ribs * (0.14 + r * 0.33));
            pigment = mix(pigment, charcoal, (1.0 - smoothstep(0.0, 0.15, abs(d))) * 0.70);
            col = mix(col, pigment, inside * (0.79 + 0.21 * noiseField.x));
        }
        vec2 frame = (b - vec2(0.478, 0.33)) / vec2(0.059, 0.32);
        float box = max(abs(frame.x + 0.12 * frame.y), abs(frame.y));
        vec2 dots = frame * vec2(3.3, 5.2);
        dots.x += 0.5 * mod(floor(dots.y), 2.0);
        float dotInk = 1.0 - smoothstep(0.19, 0.36, length(fract(dots) - 0.5) + tooth * 0.42);
        float dotPanel = 1.0 - smoothstep(0.91, 1.05, box);
        col = mix(col, mix(paper * (0.59 + noiseField.x * 0.39), olive, dotInk * 0.90), dotPanel);
        col = mix(col, charcoal, (1.0 - smoothstep(0.015, 0.15, abs(box - 0.93))) * 0.73);
        vec2 vents = (b - vec2(0.459, 0.863)) / vec2(0.117, 0.117);
        float ventBox = max(abs(vents.x + 0.07 * vents.y), abs(vents.y));
        float slat = smoothstep(0.11, 0.57,
            abs(sin(vents.x * 25.0 + 0.34 * vents.y + 1.1 * sin(4.6 * vents.y))));
        col = mix(col, mix(charcoal, olive * 1.48, slat), 1.0 - smoothstep(0.91, 1.04, ventBox));

        vec2 disk = (b - vec2(0.687, 0.565)) / vec2(0.054, 0.177);
        float circle = length(disk);
        float spoke = abs(sin(atan(disk.y, disk.x + 0.00001) * 9.0));
        vec3 diskColor = mix(paper * 0.75, charcoal, (1.0 - smoothstep(0.04, 0.23, spoke)) * 0.75);
        diskColor = mix(diskColor, olive * (0.52 + noiseField.z * 0.29), smoothstep(-0.06, 0.09, disk.y));
        col = mix(col, diskColor, 1.0 - smoothstep(0.92, 1.02, circle));
        float mast = max(abs(disk.x - 0.06 * disk.y) - 0.057, abs(disk.y + 0.24) - 1.64);
        col = mix(col, charcoal, max(1.0 - smoothstep(0.008, 0.093, abs(circle - 0.96)),
                                   1.0 - smoothstep(-0.01, 0.042, mast)) * 0.85);

        vec2 c = (b - vec2(0.809, 0.855)) * vec2(1.0, 0.285);
        float bike = 1.0;
        for (int j = 0; j < 2; ++j) {
            vec2 w = c - vec2(float(j) * 0.088 - 0.045, 0.0);
            float rr = length(w);
            float rays = abs(sin(atan(w.y, w.x + 0.000001) * 4.0)) * rr;
            bike = min(bike, abs(rr - 0.021) - 0.0019);
            bike = min(bike, max(rays - 0.0008, rr - 0.020));
        }
        for (int j = 0; j < 10; ++j) {
            vec2 A, B;
            float width = 0.002;
            if (j == 0) { A = vec2(-0.045, 0.0); B = vec2(-0.020, -0.036); }
            else if (j == 1) { A = vec2(-0.020, -0.036); B = vec2(0.030, -0.029); }
            else if (j == 2) { A = vec2(0.030, -0.029); B = vec2(0.043, 0.0); }
            else if (j == 3) { A = vec2(0.043, 0.0); B = vec2(0.002, -0.003); }
            else if (j == 4) { A = vec2(0.002, -0.003); B = vec2(-0.020, -0.036); }
            else if (j == 5) { A = vec2(-0.010, -0.077); B = vec2(0.028, -0.049); width = 0.011; }
            else if (j == 6) { A = vec2(-0.012, -0.073); B = vec2(-0.026, -0.040); width = 0.003; }
            else if (j == 7) { A = vec2(0.027, -0.047); B = vec2(0.002, -0.025); width = 0.006; }
            else if (j == 8) { A = vec2(0.002, -0.025); B = vec2(-0.004, -0.004); width = 0.005; }
            else { A = vec2(0.021, -0.042); B = vec2(0.048, -0.039); width = 0.004; }
            vec2 AB = B - A;
            float d = length(c - A - AB * clamp(dot(c - A, AB) / dot(AB, AB), 0.0, 1.0)) - width;
            if (j == 5) {
                float jersey = 1.0 - smoothstep(-0.001, 0.001, d);
                vec3 cloth = mix(charcoal, paper * 0.78, smoothstep(-0.25, 0.40, sin((c.x - c.y * 0.53) * 1150.0)));
                col = mix(col, cloth, jersey);
                d = abs(d) - 0.001;
            }
            bike = min(bike, d);
        }
        float head = length((c - vec2(-0.019, -0.087)) * vec2(1.0, 1.25)) - 0.008;
        col = mix(col, mix(charcoal, vec3(0.27, 0.15, 0.064), smoothstep(-0.003, 0.002, -head)),
                  1.0 - smoothstep(-0.001, 0.001, head));
        col = mix(col, charcoal, 1.0 - smoothstep(-0.0007, 0.0015, bike));
        col = mix(col, charcoal, (1.0 - smoothstep(0.0, 0.007, t.y - seam)) * 0.85);
    }

    float grit = smoothstep(0.57, 0.83, noiseField.z * 0.42 + noiseField.w * 0.58);
    float pits = 1.0 - smoothstep(0.16, 0.38, noiseField.y * 0.41 + noiseField.w * 0.59);
    col = mix(col, paper * 1.08, grit * 0.23);
    col = mix(col, charcoal, pits * 0.44);
    col *= 0.94 + 0.13 * noiseField.x + 0.11 * (noiseField.w - 0.5);
    return vec4(clamp(col, 0.0, 1.0), 1.0);
}