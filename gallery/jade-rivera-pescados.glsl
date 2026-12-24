vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = vec2(uv.x, 1.0 - uv.y) * vec2(714.0, 1024.0);
    float x = p.x;
    float y = p.y;
    float a = 6.28318530718 * u_phase;
    float cs = cos(a);
    float sn = sin(a);
    float scale = max(uScale, 0.08);

    float n[5];
    for (int i = 0; i < 5; ++i) {
        vec2 q;
        if (i == 0) q = p * 0.018;
        else if (i == 1) q = p * 0.046 + 2.7;
        else if (i == 2) q = p * 0.14;
        else if (i == 3) q = p * (1.0 + 0.65 * scale);
        else q = vec2(x * 0.038, (y + 0.0014 * (x - 365.0) * (x - 365.0)) * 0.25);
        vec2 b = floor(q);
        vec2 f = fract(q);
        f = f * f * (3.0 - 2.0 * f);
        vec4 h = fract(vec4(b.x, b.x + 1.0, b.x, b.x + 1.0) * 0.1031
                     + vec4(b.y, b.y, b.y + 1.0, b.y + 1.0) * 0.11369);
        h = fract(h * (h * (h * 159.47 + 17.17) + 53.31));
        n[i] = mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
    }

    vec3 paper = uPrimary * vec3(1.43, 1.28, 1.13);
    vec3 ink = mix(vec3(0.085, 0.063, 0.045), paper, 0.11);
    vec3 bone = mix(paper, vec3(0.88, 0.79, 0.67), 0.23);
    vec3 ochre = vec3(0.72, 0.53, 0.215);
    float wash = 0.57 * n[0] + 0.29 * n[1] + 0.14 * n[2];
    float tooth = n[3] - 0.5;
    float dots = smoothstep(0.68, 0.9, n[3]);
    vec3 c = paper * (0.97 + 0.09 * wash);
    c *= 1.0 - 0.09 * smoothstep(0.3, 0.74, length((uv - 0.5) * vec2(0.94, 1.0)));

    float neckW = 173.0 - 9.0 * sin(clamp((y - 736.0) / 171.0, 0.0, 1.0) * 3.14159265);
    float nx = x - 360.0;
    float neck = max(abs(nx) - neckW, max(735.0 - y, y - (980.0 - 0.00262 * nx * nx)));
    float bands = 0.5 + 0.5 * sin(x * 0.103 + 3.4 * wash + y * 0.016);
    vec3 nc = mix(bone * 0.82, ochre, 0.19 + 0.31 * bands);
    float jawX = (x - 369.0) / 277.0;
    float jawY = 498.0 + 330.0 * sqrt(max(0.0, 1.0 - jawX * jawX));
    nc *= 1.0 - (0.19 + 0.28 * dots) * (1.0 - smoothstep(0.0, 29.0, y - jawY));
    float seam = min(abs(x - 255.0 - 0.016 * (y - 800.0)), abs(x - 466.0));
    nc = mix(nc, ink, 0.59 * (1.0 - smoothstep(0.15, 1.25, seam)));
    nc = mix(nc, ink, 0.70 * (1.0 - smoothstep(0.1, 1.6, abs(neck))));
    c = mix(c, nc, 1.0 - smoothstep(-0.4, 1.0, neck));

    for (int j = 0; j < 2; ++j) {
        float s = j == 0 ? -1.0 : 1.0;
        vec2 q = vec2(s * (x - (j == 0 ? 77.0 : 657.0)), y - (j == 0 ? 6.0 : -6.0));
        float e1 = (length(vec2((q.x - (q.y - 416.0) * 0.08) / 24.0, (q.y - 432.0) / 72.0)) - 1.0) * 24.0;
        float e2 = (length(vec2((q.x + (q.y - 510.0) * 0.06) / 32.0, (q.y - 514.0) / 76.0)) - 1.0) * 32.0;
        for (int k = 0; k < 2; ++k) {
            float d = k == 0 ? e1 : e2;
            vec3 ec = mix(bone, ochre, 0.48 + 0.37 * wash);
            float inset = k == 0
                ? (length(vec2((q.x - 4.0) / 8.0, (q.y - 421.0) / 31.0)) - 1.0) * 8.0
                : (length(vec2((q.x - 4.0) / 9.0, (q.y - 526.0) / 24.0)) - 1.0) * 9.0;
            ec = mix(ec, ink, (1.0 - smoothstep(0.0, 1.0, inset)) *
                (k == 0 ? 0.15 + 0.57 * dots : 0.82));
            ec = mix(ec, ink, (0.55 + 0.36 * dots) *
                (1.0 - smoothstep(0.0, 1.4, abs(d))));
            c = mix(c, ec, 1.0 - smoothstep(-0.35, 1.0, d));
        }
    }

    vec2 faceUV = (p - vec2(369.0, 498.0)) / vec2(277.0, 330.0);
    float faceR = length(faceUV);
    float face = (faceR - 1.0) * 277.0;
    float stripe = 0.5 + 0.5 * sin(0.066 * x - 0.021 * y + 7.0 * n[0]);
    float glaze = smoothstep(0.26, 0.74, wash + 0.15 * stripe);
    float lx = (x - 345.0 + 21.0 * sin(y * 0.025)) / 111.0;
    float light = exp(-lx * lx) * smoothstep(415.0, 605.0, y);
    float angular = smoothstep(0.47, 0.56, sin(0.082 * x + 0.064 * y) * 0.25 + wash);
    vec3 fc = mix(bone * 0.96, ochre, 0.29 + 0.51 * glaze - 0.23 * light);
    fc = mix(fc, bone, 0.18 * angular * (0.35 + 0.65 * light));
    fc *= 1.0 - 0.22 * smoothstep(0.8, 1.01, faceR);
    fc = mix(fc, ink, 0.61 * (1.0 - smoothstep(0.25, 1.8, abs(face))));
    c = mix(c, fc, 1.0 - smoothstep(-0.3, 1.25, face));

    float hx = (x - 369.0) / 299.0;
    float outer = (length(vec2(hx, (y - 297.0) / 235.0)) - 1.0) * 235.0;
    float hairline = 297.0 + 171.0 * pow(abs(hx + 0.055), 3.35);
    float hair = max(outer, y - hairline);
    float arc = y + 0.00142 * (x - 374.0) * (x - 374.0) + 3.8 * n[0];
    float stroke = smoothstep(0.12, 0.85, n[4]) *
                   (0.36 + 0.64 * pow(0.5 + 0.5 * sin(0.32 * arc), 5.0));
    vec3 hc = mix(vec3(0.135, 0.112, 0.097), vec3(0.295, 0.253, 0.217), wash);
    hc = mix(hc, vec3(0.40, 0.401, 0.435), 0.47 * stroke);
    float hs = sin(0.17 * arc);
    hc += vec3(0.112, 0.042, 0.013) * smoothstep(0.6, 0.87, n[0]) * (0.4 + 0.6 * hs * hs);
    hc += vec3(0.056, 0.032, 0.015) * exp(-abs(outer + 11.0) * 0.17);
    c = mix(c, hc, 1.0 - smoothstep(-0.5, 1.35, hair));

    float ny = (y - 435.0) / 87.0;
    float cx = 370.0 + 6.0 * exp(-ny * ny);
    float dx = x - cx;
    float nw = 14.0 + 9.2 * smoothstep(423.0, 614.0, y);
    float nose = max(abs(dx) - nw, max(419.0 + (15.5 / 196.0) * dx * dx - y,
                                      y - (722.0 - 0.025 * dx * dx)));
    float thread = abs(x - (363.0 + 14.0 * pow(clamp((y - 300.0) / 120.0, 0.0, 1.0), 3.0)));
    float threadMask = smoothstep(296.0, 302.0, y) * (1.0 - smoothstep(417.0, 425.0, y));
    c = mix(c, ink, 0.46 * threadMask * (1.0 - smoothstep(0.05, 1.25, thread)));
    float shadowX = (dx - 16.0) / 22.0;
    c *= 1.0 - 0.14 * exp(-shadowX * shadowX) *
         smoothstep(418.0, 501.0, y) * (1.0 - smoothstep(709.0, 730.0, y));
    vec3 noseColor = mix(bone, ochre, 0.49 + 0.14 * wash);
    float rib = max(abs(dx + 1.4) - (5.0 + 0.018 * clamp(y - 423.0, 0.0, 181.0)), y - 605.0);
    noseColor = mix(noseColor, bone * (0.93 + 0.08 * wash), 1.0 - smoothstep(-1.0, 0.6, rib));
    noseColor = mix(noseColor, ink, 0.53 * (1.0 - smoothstep(0.08, 1.32, abs(rib))));
    float scallop = 651.0 - 18.0 * pow(0.5 + 0.5 * cos((dx + 12.0) * 0.36), 3.0);
    float marking = max(scallop - y, y - (672.0 + 0.39 * dx));
    noseColor = mix(noseColor, bone * 0.96, smoothstep(667.0, 680.0, y));
    noseColor = mix(noseColor, ink * 0.72, 1.0 - smoothstep(-0.45, 0.95, marking));
    noseColor = mix(noseColor, ink, 0.64 * (1.0 - smoothstep(0.15, 1.45, abs(nose))));

    float mx = x - 365.0;
    float mouth = max(701.5 + 0.0106 * mx * mx - y,
                      max(y - (777.0 - 0.0072 * mx * mx), abs(mx) - 65.0));
    float split = y - (745.0 + 0.00062 * mx * mx + 0.8 * sin(mx * 0.08));
    c = mix(c, ink, (0.21 + 0.46 * dots) * exp(-abs(mouth - 5.0) * 0.072) *
                   smoothstep(748.0, 762.0, y) * smoothstep(-0.5, 3.0, mouth));
    vec3 lip = mix(mix(bone, ochre, 0.65), bone * (0.91 + 0.09 * wash), smoothstep(-0.5, 1.2, split));
    lip = mix(lip, ink, max(0.81 * (1.0 - smoothstep(0.03, 1.60, abs(split))),
                          0.68 * (1.0 - smoothstep(0.12, 1.4, abs(mouth)))));
    c = mix(c, lip, 1.0 - smoothstep(-0.35, 1.0, mouth));
    c = mix(c, noseColor, 1.0 - smoothstep(-0.35, 1.05, nose));

    const vec2 leftFish[28] = vec2[28](
        vec2(190,203), vec2(204,208), vec2(221,226), vec2(241,255),
        vec2(260,291), vec2(277,333), vec2(287,370), vec2(291,409),
        vec2(288,449), vec2(278,487), vec2(262,523), vec2(241,561),
        vec2(246,580), vec2(231,622), vec2(218,611), vec2(200,628),
        vec2(238,669), vec2(225,673), vec2(205,667), vec2(189,656),
        vec2(168,670), vec2(150,674), vec2(140,669), vec2(180,624),
        vec2(144,579), vec2(115,527), vec2(95,440), vec2(94,377));
    const vec2 rightFish[28] = vec2[28](
        vec2(501,109), vec2(522,115), vec2(546,127), vec2(572,117),
        vec2(601,102), vec2(598,115), vec2(583,135), vec2(565,151),
        vec2(565,163), vec2(586,198), vec2(606,240), vec2(620,284),
        vec2(631,337), vec2(632,377), vec2(625,412), vec2(610,447),
        vec2(586,484), vec2(553,522), vec2(552,534), vec2(543,528),
        vec2(534,535), vec2(509,509), vec2(488,482), vec2(471,450),
        vec2(460,415), vec2(457,372), vec2(480,278), vec2(535,154));

    for (int j = 0; j < 2; ++j) {
        bool left = j == 0;
        // Inverse rotation about each fish's fixed center, in image pixels.
        vec2 pivot = left ? vec2(198.0, 437.0) : vec2(547.0, 319.0);
        vec2 d = p - pivot;
        float ss = left ? sn : -sn;
        vec2 fp = pivot + vec2(cs * d.x + ss * d.y, -ss * d.x + cs * d.y);
        vec2 lo = left ? vec2(61.0, 200.0) : vec2(454.0, 99.0);
        vec2 hi = left ? vec2(294.0, 677.0) : vec2(667.0, 539.0);
        if (any(lessThan(fp, lo)) || any(greaterThan(fp, hi))) continue;

        float fx = fp.x;
        float fy = fp.y;
        float fn[3];
        for (int i = 0; i < 3; ++i) {
            vec2 nq = i == 0 ? fp * 0.018 : (i == 1 ? fp * 0.046 + 2.7 : fp * (1.0 + 0.65 * scale));
            vec2 b = floor(nq);
            vec2 f = fract(nq);
            f = f * f * (3.0 - 2.0 * f);
            vec4 h = fract(vec4(b.x, b.x + 1.0, b.x, b.x + 1.0) * 0.1031
                         + vec4(b.y, b.y, b.y + 1.0, b.y + 1.0) * 0.11369);
            h = fract(h * (h * (h * 159.47 + 17.17) + 53.31));
            fn[i] = mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
        }
        float fw = 0.62 * fn[0] + 0.30 * fn[1] + 0.08 * fn[2];
        float fDots = smoothstep(0.68, 0.90, fn[2]);

        for (int k = 0; k < 2; ++k) {
            if (left && k == 1) break;
            vec2 finCenter = left ? vec2(99.0, 452.0) : (k == 0 ? vec2(629.0, 311.0) : vec2(625.0, 402.0));
            vec2 tangent = left ? vec2(0.49, -0.872) : (k == 0 ? vec2(0.15, -0.989) : vec2(0.66, -0.751));
            vec2 fq = fp - finCenter;
            vec2 axes = !left && k == 0 ? vec2(63.0, 15.0) : vec2(54.0, 13.0);
            vec2 fqLocal = vec2(dot(fq, tangent), dot(fq, vec2(-tangent.y, tangent.x)));
            float fdFin = (length(fqLocal / axes) - 1.0) * 14.0;
            vec3 finColor = mix(bone * (0.79 + 0.24 * fw), ink,
                                0.75 * (1.0 - smoothstep(0.15, 1.5, abs(fdFin))));
            c = mix(c, finColor, 1.0 - smoothstep(-0.4, 1.0, fdFin));
        }

        float edge = 1.0e5;
        bool inside = false;
        vec2 v = left ? leftFish[27] : rightFish[27];
        for (int i = 0; i < 28; ++i) {
            vec2 w = left ? leftFish[i] : rightFish[i];
            vec2 e = w - v;
            vec2 r = fp - v;
            vec2 nearest = r - e * clamp(dot(r, e) / dot(e, e), 0.0, 1.0);
            edge = min(edge, dot(nearest, nearest));
            if ((v.y > fy) != (w.y > fy)) {
                if (fx < v.x + r.y * e.x / e.y) inside = !inside;
            }
            v = w;
        }
        float fd = sqrt(edge) * (inside ? -1.0 : 1.0);
        if (fd >= 1.2) continue;

        vec2 q = fp - (left ? vec2(191.0, 383.0) : vec2(542.0, 388.0));
        float width = left ? 94.0 : 83.0;
        float by = fy - (left ? 440.0 : 350.0);
        float belly = left ? fx - (126.0 + 0.0017 * by * by)
                           : (499.0 + 0.0009 * by * by) - fx;
        vec3 fish = bone * (0.97 + 0.10 * fw - 0.13 * exp(-abs(fd) * 0.08));
        fish = mix(fish, paper * 0.80, 0.31 * (1.0 - smoothstep(-6.0, 37.0, belly)) * (0.55 + fw));
        float contour = (1.0 - smoothstep(0.12, 1.6, abs(belly))) * smoothstep(6.0, 18.0, -fd);
        fish = mix(fish, ink, 0.29 * contour);
        float gill = (length(vec2(q.x / (width + 11.0), (q.y + 14.0) / 91.0)) - 1.0) * 65.0;
        float gillMask = left ? smoothstep(13.0, 35.0, q.y) : 1.0 - smoothstep(-54.0, -27.0, q.y);
        fish = mix(fish, ink, gillMask * (0.58 * (1.0 - smoothstep(0.0, 1.3, abs(gill))) +
                   0.47 * fDots * exp(-abs(gill - 6.0) * 0.14)));
        float finY = left ? fy - 474.0 : fy - 306.0;
        float finX = left ? fx - 252.0 + finY * 0.72 : fx - 589.0 - finY * 0.20;
        float fin = (length(vec2(finX / (left ? 14.0 : 12.0), finY / 28.0)) - 1.0) * 12.0;
        float finGate = left ? smoothstep(1.0, 8.0, -fd) : 1.0 - smoothstep(18.0, 26.0, finY);
        fish = mix(fish, ink, finGate * (0.62 * (1.0 - smoothstep(0.12, 1.6, abs(fin))) +
                   0.28 * fDots * (1.0 - smoothstep(-7.0, 0.0, fin))));
        float hatchArea = left
            ? max(1.0 - smoothstep(11.0, 22.0, abs(fy - 667.0)), 1.0 - smoothstep(12.0, 23.0, abs(fy - 223.0)))
            : 1.0 - smoothstep(15.0, 30.0, abs(fy - 514.0));
        float hatch = smoothstep(0.23, 0.94, sin(fx * 2.74 + fy * 0.92));
        fish = mix(fish, ink, hatchArea * hatch * 0.54 * exp(-abs(fd + 3.8) * 0.24));

        float ex = q.x / width;
        float ey = q.y + (left ? 0.027 : -0.073) * q.x;
        float lid = (length(vec2(q.x / (width + 1.0), (ey + 0.8) / 42.0)) - 1.0) * 39.0;
        vec3 lidColor = bone * (0.935 + 0.12 * fw + 0.04 * sin(ey * 0.13));
        fish = mix(fish, lidColor, 1.0 - smoothstep(-1.0, 1.1, lid));
        fish = mix(fish, ink, 0.49 * (1.0 - smoothstep(0.05, 1.25, abs(lid))));
        float lens = 1.0 - ex * ex;
        float opening = max(32.0 * (abs(ex) - 1.0), max(-ey - 27.0 * lens, ey - 20.0 * lens));
        if (opening < 1.52) {
            vec3 eye = mix(bone, vec3(0.79, 0.79, 0.78), 0.43) * (0.92 + 0.10 * fw);
            vec2 ip = q - vec2(left ? 2.0 : -2.0, 1.0);
            float iris = (length(ip / vec2(left ? 54.0 : 46.0, 40.0)) - 1.0) * 42.0;
            vec3 blue = mix(vec3(0.066, 0.148, 0.244), vec3(0.21, 0.35, 0.48), fw);
            float rust = smoothstep(-7.0, 14.0, ip.y + 8.0 * fn[1] + 3.0 * sin(ip.x * 0.16));
            vec3 irisColor = mix(blue, vec3(0.52, 0.225, 0.146), rust * 0.91);
            irisColor *= 0.80 + 0.20 * smoothstep(0.0, 9.0, -iris);
            eye = mix(eye, irisColor, 1.0 - smoothstep(-0.4, 1.1, iris));
            vec2 pupilSize = left ? vec2(21.0, 11.0) : vec2(17.0, 9.0);
            float pupil = (length((ip - vec2(0.0, -5.0)) / pupilSize) - 1.0) * 11.0;
            eye = mix(eye, ink * 0.64, 1.0 - smoothstep(-0.6, 0.9, pupil));
            vec2 g = ip - vec2(left ? -46.0 : -39.0, -2.0);
            float glint = (length(g / vec2(8.5, 5.1)) - 1.0) * 5.1;
            vec2 r = ip - vec2(30.0, -5.0);
            float glint2 = max(abs(r.y - 0.16 * r.x) - (4.8 + 0.19 * r.x), abs(r.x) - 11.0);
            float glints = (1.0 - smoothstep(-0.2, 0.8, min(glint, glint2))) *
                           (1.0 - smoothstep(0.4, 1.6, iris));
            eye = mix(eye, vec3(0.88, 0.87, 0.83), glints * 0.94);
            eye *= 0.77 + 0.23 * smoothstep(0.0, 5.0, -opening);
            fish = mix(fish, eye, 1.0 - smoothstep(-0.45, 0.85, opening));
            fish = mix(fish, ink, 0.83 * (1.0 - smoothstep(0.10, 1.52, abs(opening))));
        }
        fish = mix(fish, ink, 0.70 * (1.0 - smoothstep(0.18, 1.5, abs(fd))));
        c = mix(c, fish, 1.0 - smoothstep(-0.30, 1.20, fd));
    }

    c *= 1.0 + 0.092 * tooth + 0.042 * (n[2] - 0.5);
    c *= 1.0 - 0.23 * exp(-max(y - 13.0 - 0.017 * x, 0.0) / 15.0);
    float frame = min(x - (7.5 - 0.0024 * y), y - (13.0 + 0.017 * x));
    vec3 wood = mix(vec3(0.117, 0.071, 0.026), vec3(0.38, 0.255, 0.102),
                    0.34 + 0.28 * sin(frame * 0.87) + 0.24 * wash);
    c = mix(c, wood, 1.0 - smoothstep(-0.7, 0.85, frame));
    return vec4(clamp(c, 0.0, 1.0), 1.0);
}