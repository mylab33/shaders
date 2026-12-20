vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = vec2(uv.x, 1.0 - uv.y);
    vec3 ink = vec3(0.038, 0.025, 0.021);
    vec3 colors[17] = vec3[17](
        vec3(0.56, 0.36, 0.065),
        vec3(0.18, 0.19, 0.087),
        vec3(0.40, 0.046, 0.053),
        vec3(0.56, 0.23, 0.105),
        vec3(0.088, 0.17, 0.29),
        vec3(0.24, 0.33, 0.40),
        vec3(0.39, 0.37, 0.27),
        vec3(0.50, 0.20, 0.18),
        vec3(0.30, 0.105, 0.039),
        vec3(0.125, 0.106, 0.132),
        vec3(0.66, 0.51, 0.31),
        vec3(0.25, 0.048, 0.048),
        vec3(0.68, 0.41, 0.073),
        vec3(0.065, 0.30, 0.27),
        vec3(0.28, 0.13, 0.31),
        vec3(0.31, 0.39, 0.20),
        vec3(0.65, 0.25, 0.20)
    );
    int bodies[25] = int[25](
        0, 1, 12, 9, 9,
        2, 3, 2, 6, 11,
        4, 11, 1, 0, 0,
        7, 13, 12, 2, 5,
        15, 14, 4, 16, 10
    );
    int hats[25] = int[25](
        9, 0, 2, 10, 10,
        6, 2, 8, 11, 3,
        7, 1, 0, 4, 4,
        8, 12, 2, 5, 11,
        11, 4, 8, 0, 0
    );
    int topColors[5] = int[5](1, 3, 5, 11, 3);
    float rows[5] = float[5](0.071, 0.250, 0.431, 0.614, 0.793);

    float cycle = cos(6.28318530718 * u_phase);
    float exchange = 1.0 - smoothstep(-0.55, 0.55, cycle);

    vec2 thread = p * vec2(530.0, 665.0);
    vec2 fiber = floor(thread);
    float grain = fract(sin(dot(fiber, vec2(41.73, 67.21))) * 4317.13);
    float edgeJitter = 0.0010 * (grain - 0.5);
    float x = p.x + 0.0014 * sin(81.0 * p.y)
                  + 0.0008 * sin(203.0 * p.y);
    float y = p.y + 0.0012 * sin(67.0 * p.x)
                  + 0.0007 * sin(191.0 * p.x) + edgeJitter;

    float topCell = x * 4.0 + 0.5;
    int topIndex = int(clamp(floor(topCell), 0.0, 4.0));
    vec3 col = mix(uPrimary, colors[topColors[topIndex]], 0.82);
    float topSeam = min(fract(topCell), 1.0 - fract(topCell));
    col = mix(ink, col, smoothstep(0.009, 0.017, topSeam));

    for (int r = 0; r < 5; ++r) {
        float stagger = ((r % 2) == 0) ? 0.0 : 0.5;
        float cell = x * 4.0 + stagger;
        float local = fract(cell) - 0.5;
        float dx = local * 0.25;
        int j = int(clamp(floor(cell), 0.0, 4.0));
        float shoulder = rows[r] + 0.046 + 0.053 * pow(2.0 * abs(local), 2.5);
        float fill = smoothstep(-0.0022, 0.0022, y - shoulder);
        if (fill > 0.0) {
            int i = r * 5 + j;
            vec3 dye = mix(colors[bodies[i]], colors[hats[i]], exchange);
            vec3 cloth = mix(uPrimary, dye, 0.90);
            float seamDist = min(0.125 - abs(dx), abs(y - shoulder));
            cloth = mix(ink, cloth, smoothstep(0.0017, 0.0042, seamDist));
            col = mix(col, cloth, fill);
        }
    }

    for (int r = 0; r < 5; ++r) {
        float dy = y - rows[r];
        if (dy > -0.032 && dy < 0.133) {
            float stagger = ((r % 2) == 0) ? 0.0 : 0.5;
            float cell = x * 4.0 + stagger;
            float dx = (fract(cell) - 0.5) * 0.25;
            int j = int(clamp(floor(cell), 0.0, 4.0));
            float lean = (((j + r) % 3) == 0) ? -0.040 : 0.034;
            dx += lean * dy;
            int i = r * 5 + j;
            vec3 dye = mix(colors[hats[i]], colors[bodies[i]], exchange);
            vec3 hat = mix(uPrimary, dye, 0.93);

            float t = clamp((dy - 0.030) / 0.091, 0.0, 1.0);
            float braid = abs(abs(dx + 0.003 * t) - (0.021 + 0.019 * t))
                        - (0.019 * (1.0 - t) + 0.002);
            float braidEnd = 0.112 + 0.012 * step(0.0, dx);
            float braidShape = max(braid, max(0.024 - dy, dy - braidEnd));
            col = mix(col, ink, 1.0 - smoothstep(-0.0014, 0.0014, braidShape));

            float bendX = clamp(abs(dx) / 0.079, 0.0, 1.0);
            float bend = 0.009 * bendX * bendX;
            float brim = length(vec2(dx / 0.077, (dy - 0.030 + bend) / 0.022));
            col = mix(col, ink, 1.0 - smoothstep(0.98, 1.06, brim));
            col = mix(col, hat, 1.0 - smoothstep(0.83, 0.92, brim));

            vec2 a = abs(vec2((dx + 0.002) / 0.034, (dy - 0.004) / 0.027));
            float crown = pow(a.x * a.x * a.x + a.y * a.y * a.y, 1.0 / 3.0);
            float band = smoothstep(0.010, 0.018, dy + 0.10 * dx);
            col = mix(col, ink, 1.0 - smoothstep(0.98, 1.06, crown));
            col = mix(col, mix(hat * 1.08, ink, band),
                      1.0 - smoothstep(0.77, 0.88, crown));
        }
    }

    float edge = min(p.y, 1.0 - p.y);
    float border = 1.0 - smoothstep(0.024, 0.027, edge + edgeJitter);
    vec3 binding = mix(uPrimary, colors[11], 0.84);
    float stripe = smoothstep(0.005, 0.008, edge)
                 * (1.0 - smoothstep(0.012, 0.015, edge));
    binding = mix(binding, colors[7], 0.76 * stripe);
    binding = mix(binding, ink, smoothstep(0.019, 0.023, edge));
    col = mix(col, binding, border);

    float warp = cos(6.28318530718 * thread.x);
    float weft = cos(6.28318530718 * thread.y);
    float alternating = 1.0 - 2.0 * mod(fiber.x + fiber.y, 2.0);
    float nap = 0.037 * (warp + weft) + 0.033 * alternating * (warp - weft);
    col *= 0.975 + nap + 0.17 * (grain - 0.5);
    col += vec3(0.007) * max(0.0, warp * weft);
    return vec4(clamp(col, 0.0, 1.0), 1.0);
}