vec4 material(vec3 position, vec2 uv, float time) {
    const float TAU = 6.28318530718;
    float cycle = TAU * u_phase;
    vec2 p = (uv - 0.5) * max(uScale, 0.01) + 0.5;
    float y = fract(p.y);

    vec3 clay = mix(vec3(0.24, 0.073, 0.037), uPrimary, 0.66);
    vec3 brick = mix(clay, vec3(0.30, 0.081, 0.047), 0.57);
    vec3 ink = mix(vec3(0.022, 0.016, 0.014), clay, 0.09);
    vec3 ivory = vec3(0.77, 0.67, 0.49);
    vec3 ochre = vec3(0.74, 0.39, 0.052);
    vec3 color = clay;

    if (y >= 0.19 && y < 0.48) {
        float v = (y - 0.19) / 0.29;
        vec2 grid = vec2(p.x * 35.0, v * 9.0);
        grid.x += 0.5 * mod(floor(grid.y), 2.0);
        vec2 g = abs(fract(grid) - 0.5);
        float chip = 1.0 - smoothstep(0.22, 0.29, g.x + g.y);
        color = mix(ink, ivory * 0.87, chip);
        vec2 q = abs(vec2(fract(p.x * 5.0 - 0.12) - 0.5, (v - 0.5) * 0.55));
        float d = q.x + q.y;
        color = mix(color, ink, 1.0 - smoothstep(0.438, 0.454, d));
        color = mix(color, ochre, 1.0 - smoothstep(0.406, 0.420, d));
        color = mix(color, ivory, 1.0 - smoothstep(0.328, 0.342, d));
        float rings = abs(fract(d * 18.0 + 0.17) - 0.5);
        float line = 1.0 - smoothstep(0.26, 0.36, rings);
        color = mix(color, brick, line * (1.0 - smoothstep(0.301, 0.313, d)));
    } else if (y >= 0.61 && y < 0.85) {
        float v = (y - 0.61) / 0.24;
        float tx = p.x * 4.0;
        vec2 q = vec2(fract(tx), v);
        vec2 dust = fract(vec2(p.x * 104.0, v * 24.0)) - 0.5;
        color = mix(ivory, brick, 0.42 * (1.0 - smoothstep(0.11, 0.22, length(dust))));

        float body = (length((q - vec2(0.47, 0.47)) / vec2(0.235, 0.38)) - 1.0) * 0.235;
        float belly = (length((q - vec2(0.49, 0.15)) / vec2(0.117, 0.32)) - 1.0) * 0.117;
        float rump = (length((q - vec2(0.34, 0.17)) / vec2(0.13, 0.13)) - 1.0) * 0.13;
        float foot = (length((q - vec2(0.72, 0.17)) / vec2(0.14, 0.13)) - 1.0) * 0.13;
        float neck = (length((q - vec2(0.67, 0.45)) / vec2(0.093, 0.28)) - 1.0) * 0.093;
        float head = (length((q - vec2(0.78, 0.64)) / vec2(0.175, 0.21)) - 1.0) * 0.175;
        float earL = (length((q - vec2(0.665, 0.79)) / vec2(0.057, 0.122)) - 1.0) * 0.057;
        float earR = (length((q - vec2(0.898, 0.797)) / vec2(0.050, 0.121)) - 1.0) * 0.050;
        vec2 tailUV = (q - vec2(0.168, 0.385)) * vec2(1.0, 0.59);
        float tail = max(abs(length(tailUV) - 0.088) - 0.035,
                         min(tailUV.x - 0.037, tailUV.y - 0.006));
        tail = min(tail, length(tailUV - vec2(0.090, 0.020)) - 0.036);
        tail = min(tail, length(tailUV - vec2(0.018, 0.086)) - 0.034);
        float cat = min(min(min(max(body, -belly), rump), min(foot, neck)),
                        min(min(head, min(earL, earR)), tail));

        vec3 fur = mix(ochre, brick, mod(floor(tx), 2.0));
        vec2 spot = vec2(q.x * 8.0, q.y * 6.0);
        spot.x += 0.47 * mod(floor(spot.y), 2.0);
        vec2 sp = fract(spot) - 0.5;
        float fleck = fract(dot(floor(spot), vec2(0.317, 0.613)));
        float spots = 1.0 - smoothstep(0.18 + 0.13 * fleck, 0.25 + 0.13 * fleck, length(sp));
        fur = mix(fur, mix(ink, ochre, 0.38 * step(0.64, fleck)),
                  spots * smoothstep(0.01, 0.04, -cat)
                  * (1.0 - smoothstep(-0.02, 0.012, head)));

        float eyes = length(vec2(abs(q.x - 0.782) - 0.066, (q.y - 0.66) * 0.75));
        fur = mix(fur, ink, 1.0 - smoothstep(0.034, 0.043, eyes));
        fur = mix(fur, ivory, 1.0 - smoothstep(0.020, 0.027, eyes));
        fur = mix(fur, ink, 1.0 - smoothstep(0.010, 0.016, eyes));
        float muzzle = length((q - vec2(0.79, 0.526)) * vec2(1.0, 1.65));
        fur = mix(fur, ink, 1.0 - smoothstep(0.036, 0.046, muzzle));
        fur = mix(fur, ivory, 1.0 - smoothstep(0.015, 0.022, muzzle));
        float toes = abs(fract((q.x + 0.13 * pow(clamp(q.y, 0.0, 1.0), 2.0)) * 29.0) - 0.5);
        float paws = (1.0 - smoothstep(0.07, 0.14, toes))
                   * (1.0 - smoothstep(0.16, 0.235, q.y))
                   * smoothstep(0.10, 0.15, abs(q.x - 0.49));
        fur = mix(fur, ink, paws * 0.9);
        color = mix(color, ink, 1.0 - smoothstep(0.004, 0.015, cat));
        color = mix(color, fur, 1.0 - smoothstep(-0.021, -0.012, cat));
    } else if ((y >= 0.13 && y < 0.19) || (y >= 0.48 && y < 0.54)) {
        float v = (y - (y < 0.19 ? 0.13 : 0.48)) / 0.06;
        float cell = p.x * 15.0;
        vec2 q = vec2(fract(cell), v);
        float stripe = smoothstep(0.38, 0.56, abs(sin(TAU * p.x * 60.0)));
        float crosshatch = 1.0 - smoothstep(0.055, 0.12,
                         min(abs(q.x - q.y), abs(q.x + q.y - 1.0)));
        color = mix(mix(ivory, ink, stripe), mix(ivory, brick, crosshatch),
                    mod(floor(cell), 2.0));
        color = mix(color, ink, 1.0 - smoothstep(0.09, 0.16, min(v, 1.0 - v)));
    } else if (y >= 0.54 && y < 0.61) {
        float v = (y - 0.54) / 0.07;
        float tri = 1.0 - abs(2.0 * fract(p.x * 32.0) - 1.0);
        color = mix(ink, ivory, smoothstep(v - 0.05, v + 0.05, tri));
        color = mix(color, ink, 1.0 - smoothstep(0.09, 0.15, min(v, 1.0 - v)));
    } else {
        float v = y < 0.13 ? y / 0.13 : (y - 0.85) / 0.15;
        float zig = abs(2.0 * fract(p.x * 22.0) - 1.0);
        float band = v - (0.34 + 0.32 * zig);
        color = mix(clay, brick, 0.55);
        color = mix(color, ivory, 1.0 - smoothstep(0.18, 0.22, abs(band)));
        color = mix(color, ochre, 1.0 - smoothstep(0.09, 0.13, abs(band)));
        float edge = min(v, 1.0 - v);
        color = mix(color, ink, 1.0 - smoothstep(0.075, 0.12, edge));
    }

    vec2 grainCell = floor(p * vec2(670.0, 530.0));
    vec3 h = fract(vec3(grainCell.xyx) * 0.1031);
    h += dot(h, h.yzx + 33.33);
    float grain = fract((h.x + h.y) * h.z);
    color *= 0.91 + 0.17 * grain;

    float sweep = 0.5 + 0.34 * sin(cycle);
    float ridge = p.x + 0.19 * (p.y - 0.5) - sweep;
    float softGlint = exp(-28.0 * ridge * ridge);
    float sharpGlint = exp(-290.0 * ridge * ridge);
    float polish = 0.74 + 0.20 * cos(2.0 * cycle - 0.7);
    color *= 0.83 + 0.16 * softGlint;
    color += vec3(0.36, 0.34, 0.29) * polish
           * (0.14 * softGlint + 0.29 * sharpGlint) * (0.84 + 0.16 * grain);

    return vec4(clamp(color, 0.0, 1.0), 1.0);
}