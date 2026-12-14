vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = (uv - 0.5) * 2.02;
    float r = length(p);
    float a = atan(p.y, p.x + 0.000001);
    float pi = 3.14159265359;
    float scale = clamp(abs(uScale), 0.35, 4.0);

    vec2 g = p * vec2(109.0, 141.0) * scale;
    vec2 cell = floor(g);
    vec2 f = fract(g);
    f = f * f * (3.0 - 2.0 * f);
    vec4 h = fract(sin(vec4(dot(cell, vec2(127.1, 311.7))) +
                      vec4(0.0, 127.1, 311.7, 438.8)) * 4375.8545);
    float grain = mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
    float dust = fract(sin(dot(floor(p * 725.0 * scale), vec2(93.17, 47.23))) * 4138.713);
    float hammer = sin(p.x * 51.0 + sin(p.y * 43.0) * 2.3) *
                   sin(p.y * 48.0 + sin(p.x * 35.0) * 1.8);
    float scratches = pow(0.5 + 0.5 * sin(p.y * 456.0 * scale +
                       p.x * 119.0 * scale + 7.0 * sin(p.x * 22.0) + grain * 2.6), 22.0);
    scratches *= smoothstep(0.54, 0.88, grain);
    float pits = smoothstep(0.76, 0.94, grain);
    float wear = (grain - 0.5) * 0.14 + (dust - 0.5) * 0.055 +
                 hammer * 0.026 + scratches * 0.13 - pits * 0.13;

    float rr = r + 0.0018 * sin(a * 71.0) + 0.0022 * sin(a * 109.0) +
               0.0018 * (grain - 0.5);
    float alpha = 1.0 - smoothstep(0.990, 0.998, rr);
    if (alpha <= 0.0) return vec4(0.0);

    vec3 gold = uPrimary * vec3(1.34, 0.98, 0.63);
    vec3 highlight = uPrimary * vec3(1.62, 1.34, 0.97);
    vec3 dark = gold * vec3(0.38, 0.30, 0.23);
    float broad = clamp(0.79 + 0.27 * p.y - 0.09 * p.x +
                       0.13 * exp(-dot(p - vec2(-0.25, 0.55), p - vec2(-0.25, 0.55)) * 5.0),
                       0.48, 1.18);
    vec3 col = gold * (broad + wear);
    float inner = rr - 0.656 + 0.003 * sin(a * 17.0);
    float seam = exp(-abs(inner) * 330.0);
    col = mix(col, dark, seam * 0.78);
    col += highlight * exp(-abs(inner + 0.010) * 278.0) *
           (0.10 + 0.13 * max(0.0, sin(a)));
    col *= 1.0 - 0.27 * smoothstep(0.969, 1.0, rr);
    col += highlight * exp(-abs(rr - 0.980) * 182.0) *
           (0.04 + 0.15 * max(0.0, sin(a)));

    float sector = (a - pi * 0.5) * (12.0 / (2.0 * pi)) + 0.5;
    float sid = floor(sector);
    float motif = mod(sid, 12.0);
    float angle = pi * 0.5 + sid * (2.0 * pi / 12.0);
    vec2 radial = vec2(cos(angle), sin(angle));
    vec2 tangent = vec2(-radial.y, radial.x);
    vec2 tile = vec2(dot(p, tangent), dot(p, radial) - 0.821);
    float cuts = abs(fract(sector) - 0.5);
    float join = 1.0 - smoothstep(0.002, 0.009,
                 abs(cuts - 0.489 + 0.005 * sin(r * 73.0) + 0.005 * (grain - 0.5)));
    col = mix(col, dark, join * smoothstep(0.654, 0.670, r) * 0.56);

    for (int i = 0; i < 84; ++i) {
        vec2 q = p;
        vec2 size = vec2(0.03);
        vec2 lightDir = vec2(-0.38, 0.92);
        float type = 0.0;
        float relief = 0.85;
        float edge = 0.013;
        float rot = 0.0;

        if (i < 8) {
            if (r < 0.656) continue;
            q = tile;
            lightDir = vec2(dot(lightDir, tangent), dot(lightDir, radial));
            float k = float(i);
            if (motif == 0.0 || motif == 6.0) {
                if (i == 0) {
                    q -= vec2(0.0, -0.010);
                    size = vec2(0.091 - 0.028 * clamp(q.y * 5.0 + 0.42, 0.0, 1.0), 0.151);
                    type = 1.0;
                    relief = 0.65;
                } else if (i < 3) {
                    q -= vec2((k - 1.5) * 0.107, 0.074);
                    size = vec2(0.021, 0.013);
                    type = 5.0;
                    rot = (k - 1.5) * 0.8;
                } else continue;
            } else if (motif == 1.0 || motif == 5.0 || motif == 7.0 || motif == 11.0) {
                if (i == 0) {
                    q -= vec2(0.045, 0.059);
                    size = vec2(0.071, 0.064);
                    type = 3.0;
                    edge = 0.009;
                } else if (i < 4) {
                    q -= vec2(0.045, 0.059) + vec2((mod(k, 3.0) - 1.5) * 0.032,
                                                    i == 3 ? -0.025 : 0.013);
                    size = vec2(0.015);
                    type = 5.0;
                } else if (i == 4) {
                    q -= vec2(-0.110, -0.029);
                    size = vec2(0.029, 0.055);
                    type = 2.0;
                    rot = 0.48;
                } else if (i == 5) {
                    q -= vec2(0.055, -0.081);
                    size = vec2(0.031);
                } else continue;
            } else if (motif == 2.0 || motif == 4.0 || motif == 8.0 || motif == 10.0) {
                if (i < 4) {
                    q -= vec2(-0.073, -0.102 + k * 0.069);
                    size = vec2(0.092 - 0.011 * k, 0.027);
                    type = 2.0;
                    rot = -0.19;
                    relief = 0.70;
                } else if (i < 7) {
                    q -= vec2(0.061 + (k - 4.0) * 0.029, -0.087 + (k - 4.0) * 0.091);
                    size = vec2(0.026 + (k - 4.0) * 0.006, 0.027 + (k - 4.0) * 0.006);
                } else continue;
            } else {
                if (i == 0) {
                    q -= vec2(-0.055, 0.064);
                    size = vec2(0.060, 0.045);
                    type = 3.0;
                    rot = 0.22;
                } else if (i == 1 || i == 2) {
                    q -= vec2(0.061, -0.037 + (k - 1.0) * 0.102);
                    size = vec2(0.044, 0.041);
                } else if (i == 3) {
                    q -= vec2(-0.072, -0.078);
                    size = vec2(0.061, 0.049);
                    type = 2.0;
                    relief = 0.66;
                } else continue;
            }
        } else if (i < 12) {
            float s = mod(float(i), 2.0) * 2.0 - 1.0;
            q -= vec2(s * 0.342, i < 10 ? 0.320 : 0.337);
            size = i < 10 ? vec2(0.219, 0.172) : vec2(0.181, 0.140);
            rot = -s * 0.16;
            type = 1.0;
            edge = i < 10 ? 0.020 : 0.040;
            relief = i < 10 ? 0.70 : 1.28;
        } else if (i < 22) {
            float k = float(i - 12);
            float angleB = 0.70 + k * 0.193;
            q -= vec2(cos(angleB) * 0.545, sin(angleB) * 0.617);
            size = vec2(0.023 + 0.011 * sin(k * 0.349));
        } else if (i < 26) {
            if (i == 22) {
                q -= vec2(0.0, 0.378);
                size = vec2(0.048, 0.048);
                type = 2.0;
            } else if (i == 23) {
                q -= vec2(0.0, 0.047);
                size = vec2(0.114, 0.102);
                type = 1.0;
                relief = 0.66;
            } else {
                q -= vec2(i == 24 ? -0.050 : 0.050, 0.064);
                size = vec2(0.030);
            }
        } else if (i < 48) {
            float k = float((i - 26) / 2);
            float s = mod(float(i), 2.0) * 2.0 - 1.0;
            if (k < 8.0) {
                q -= vec2(s * (0.040 + k * 0.015), 0.177 + k * 0.042);
                size = k == 7.0 ? vec2(0.020) : vec2(0.019, 0.018);
                type = k == 7.0 ? 0.0 : 2.0;
                rot = -s * 0.33;
            } else {
                float j = k - 8.0;
                q -= vec2(s * (0.103 + 0.014 * sin(j * 1.38)), 0.121 - j * 0.046);
                size = vec2(0.021, 0.023);
                type = 2.0;
                rot = s * (0.43 - j * 0.32);
            }
        } else if (i < 58) {
            int j = (i - 48) / 2;
            float s = mod(float(i), 2.0) * 2.0 - 1.0;
            q -= vec2(s * 0.365, 0.041 + s * 0.018);
            if (j == 0) {
                size = vec2(0.088, 0.075);
                size.x *= 1.0 + 0.33 * clamp(q.y / 0.075, -1.0, 1.0);
                type = 3.0;
                edge = 0.010;
            } else if (j < 3) {
                q -= vec2(j == 1 ? -0.038 : 0.038, 0.016);
                size = vec2(0.023);
                edge = 0.008;
            } else if (j == 3) {
                q.y += 0.039;
                size = vec2(0.015);
            } else {
                q.y -= 0.018;
                size = vec2(0.011, 0.044);
                type = 0.0;
            }
        } else if (i < 62) {
            if (i == 58 || i == 59) {
                q -= vec2(0.0, -0.084);
                size = i == 58 ? vec2(0.103, 0.048) : vec2(0.065, 0.023);
                type = i == 58 ? 1.0 : 6.0;
            } else {
                q -= vec2(0.012, -0.260);
                rot = 0.046;
                size = i == 60 ? vec2(0.470, 0.148) : vec2(0.422, 0.106);
                type = i == 60 ? 1.0 : 6.0;
                edge = i == 60 ? 0.024 : 0.012;
                relief = i == 60 ? 1.13 : 0.96;
            }
        } else if (i < 77) {
            int j = i - 62;
            float x = 0.0;
            float y = 0.0;
            q -= vec2(0.012, -0.260);
            q = mat2(0.99894, -0.04598, 0.04598, 0.99894) * q;
            if (j < 6) {
                x = (float(j - 3 * (j / 3)) - 1.0) * 0.056;
                y = j < 3 ? 0.043 : -0.062;
                size = vec2(0.020, j < 3 ? 0.042 : 0.030);
                type = 2.0;
            } else if (j < 10) {
                x = mod(float(j), 2.0) < 0.5 ? -0.172 : 0.178;
                y = j < 8 ? 0.038 : -0.066;
                size = vec2(0.042, j < 8 ? 0.056 : 0.041);
                type = 4.0;
                if (j < 8) q.y = 2.0 * y - q.y;
            } else {
                float m = float(j - 10);
                x = (m < 3.0 ? -1.0 : 1.0) * (0.271 + mod(m, 3.0) * 0.049);
                y = mod(m, 2.0) < 0.5 ? 0.040 : -0.038;
                size = vec2(0.020, 0.035 - 0.019 * smoothstep(0.30, 0.39, abs(x)));
                type = 2.0;
            }
            q -= vec2(x, y);
            edge = 0.008;
            relief = 0.66;
        } else {
            float k = float(i - 80);
            q -= vec2(k * 0.112, -0.604 + 0.014 * k * k);
            size = vec2(0.075 - 0.013 * abs(k), 0.082 - 0.006 * abs(k));
            rot = k * 0.12;
            type = 4.0;
            edge = 0.014;
            relief = 0.62;
        }

        if (abs(q.x) > size.x + 0.15 || abs(q.y) > size.y + 0.15) continue;
        float c = cos(rot), sn = sin(rot);
        mat2 turn = mat2(c, -sn, sn, c);
        q = turn * q;
        lightDir = turn * lightDir;
        vec2 n = q / size;
        float d;
        float radius = min(size.x, size.y);
        if (type == 2.0) {
            float b = min(radius * 0.35, 0.009);
            vec2 v = abs(q) - size + b;
            d = length(max(v, 0.0)) + min(max(v.x, v.y), 0.0) - b;
        } else if (type == 4.0) {
            d = max(abs(n.x) + 0.49 * n.y - 0.52,
                    max(-n.y - 0.89, n.y - 0.93)) * radius;
        } else {
            vec2 n2 = n * n;
            float oval = length(n);
            if (type == 1.0 || type == 6.0)
                oval = mix(oval, sqrt(sqrt(dot(n2, n2))), 0.78);
            d = (oval - 1.0) * radius;
            if (type == 3.0) d = abs(d + 0.006) - 0.012;
        }

        d += (grain - 0.5) * 0.0024 + hammer * 0.0007;
        float facing = clamp(dot(n, lightDir), -1.0, 1.0);
        float cover = 1.0 - smoothstep(-0.0016, 0.0024, d);
        if (type == 5.0 || type == 6.0) {
            float wall = exp(-abs(d + 0.004) * 210.0);
            vec3 inset = gold * (broad * 0.66 + wear * 1.15);
            inset = mix(inset, dark, wall * (0.54 + 0.39 * facing));
            inset += highlight * wall * max(0.0, -facing) * 0.20;
            col = mix(col, inset, cover);
        } else {
            float shadow = exp(-max(d, 0.0) / (0.0033 + 0.0055 * max(0.0, -facing)));
            col = mix(col, dark, shadow * (0.36 - 0.23 * facing));
            float roll = 1.0 - smoothstep(0.0, edge, max(0.0, -d));
            float glaze = exp(-dot(n - lightDir * 0.43, n - lightDir * 0.43) * 3.2);
            float shade = broad + wear + relief * (0.033 + 0.15 * glaze +
                          roll * (0.37 * facing - 0.10));
            vec3 raised = gold * max(shade, 0.18);
            raised += highlight * relief * (0.18 * glaze +
                      0.22 * roll * max(0.0, facing)) * (0.85 + grain * 0.24);
            col = mix(col, raised, cover);
        }
    }
    return vec4(max(col, vec3(0.0)), alpha);
}