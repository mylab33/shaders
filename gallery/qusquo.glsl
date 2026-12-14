vec4 material(vec3 position, vec2 uv, float time) {
    const float TAU = 6.28318530718;
    float phase = TAU * u_phase;
    float scale = max(uScale, 0.05);
    float y = 1.0 - uv.y;

    float sway = 0.0015 * sin(phase + 5.0 * y)
               + 0.0006 * cos(2.0 * phase - 8.0 * y);
    float e1 = 0.142 + 0.033 * y + 0.004 * sin(7.0 * y) + sway;
    float e2 = 0.506 - 0.010 * y + 0.003 * sin(8.0 * y + 1.0) + sway;
    float e3 = 0.868 - 0.025 * y + 0.005 * sin(6.0 * y + 2.0) + sway;
    float x = uv.x;

    vec3 dyeTint;
    vec3 yarn;
    float leftEdge;
    float rightEdge;
    float registration;
    float offset;
    if (x < e1) {
        leftEdge = -0.209;
        rightEdge = e1;
        dyeTint = vec3(0.023, 0.245, 0.132);
        yarn = vec3(0.553, 0.607, 0.249);
        registration = 0.25;
        offset = 0.093;
    } else if (x < e2) {
        leftEdge = e1;
        rightEdge = e2;
        dyeTint = vec3(0.091, 0.145, 0.353);
        yarn = vec3(0.712, 0.702, 0.542);
        registration = 0.03;
        offset = 0.070;
    } else if (x < e3) {
        leftEdge = e2;
        rightEdge = e3;
        dyeTint = vec3(0.332, 0.125, 0.235);
        yarn = vec3(0.748, 0.689, 0.516);
        registration = 0.62;
        offset = 0.462;
    } else {
        leftEdge = e3;
        rightEdge = 1.202;
        dyeTint = vec3(0.221, 0.075, 0.025);
        yarn = vec3(0.671, 0.404, 0.050);
        registration = 0.18;
        offset = 0.100;
    }

    float localX = x - leftEdge;
    float panel = localX / (rightEdge - leftEdge);
    float bow = 0.0045 * sin(TAU * panel + 2.7 * y)
              + 0.0030 * sin(2.0 * TAU * panel - 2.2 * y)
              + 0.0012 * sin(phase + TAU * panel - 4.0 * y);
    vec2 cloth = vec2(localX, y + bow) * scale;
    float repeatX = 11.7 * cloth.x + registration;
    float row = fract(1.63 * cloth.y + offset);
    float cell = (floor(fract(repeatX) * 14.0) + 0.5) / 14.0;
    float peak = 1.0 - abs(2.0 * cell - 1.0);

    float lightYarn = 0.0;
    float ghost = 0.0;
    if (row < 0.147 || (row >= 0.658 && row < 0.817)) {
        float ky = row < 0.147 ? row / 0.147 : (row - 0.658) / 0.159;
        float stemA = abs(fract(repeatX - 0.25 + 0.5) - 0.5);
        float stemB = abs(fract(repeatX - 0.75 + 0.5) - 0.5);
        float a = min(max(stemA - 0.070, 0.32 - ky),
                      max(stemA - 0.252, abs(ky - 0.34) - 0.070));
        float b = min(max(stemB - 0.070, ky - 0.68),
                      max(stemB - 0.252, abs(ky - 0.66) - 0.070));
        float rule = min(ky - 0.112, 0.888 - ky);
        lightYarn = 1.0 - smoothstep(-0.010, 0.010, min(rule, min(a, b)));
    } else if (row < 0.337) {
        float t = (row - 0.147) / 0.190;
        float stair = floor(abs(t * 2.0 - 1.0) * 5.0) / 5.0;
        ghost = step(0.38 + 0.34 * stair, peak) * 0.075;
    } else if (row < 0.658) {
        float t = (row - 0.337) / 0.321;
        float center = 0.65 - 0.33 * peak;
        float zig = abs(t - center) - 0.067;
        float top = t - (0.047 + 0.165 * (1.0 - peak));
        float bottom = (0.948 - 0.165 * peak) - t;
        lightYarn = 1.0 - smoothstep(-0.005, 0.005, min(zig, min(top, bottom)));
    } else {
        float t = (row - 0.817) / 0.183;
        float cx = abs(fract(repeatX + 0.11) - 0.5);
        float dotShape = max(cx - 0.083, abs(t - 0.50) - 0.106);
        lightYarn = 1.0 - smoothstep(-0.008, 0.008, dotShape);
        ghost = (1.0 - step(0.335 - 0.21 * floor(abs(t - 0.5) * 8.0) / 4.0, cx)) * 0.044;
    }

    vec3 base = clamp(uPrimary, 0.0, 1.0);
    vec3 dye = dyeTint * (0.83 + 0.62 * dot(base, vec3(0.2126, 0.7152, 0.0722)))
             + 0.075 * base;
    vec3 color = mix(dye, yarn, clamp(lightYarn + ghost, 0.0, 1.0));

    vec2 thread = cloth * vec2(353.0, 558.0);
    thread.x += 0.19 * sin(69.0 * cloth.y + 0.8 * sin(23.0 * cloth.x));
    thread.y += 0.16 * sin(77.0 * cloth.x);
    vec2 index = floor(thread);
    vec2 fiber = cos(TAU * (fract(thread) - 0.5));
    float over = mod(index.x + index.y, 2.0);
    float twist = sin(TAU * (0.56 * thread.y + 0.19 * thread.x));
    float fleck = fract(52.9829189 * fract(dot(index, vec2(0.06711056, 0.00583715))));
    float slub = sin(124.0 * cloth.y + sin(28.0 * cloth.x))
               * sin(74.0 * cloth.x + 39.0 * cloth.y);
    float weave = 1.0 + 0.105 * mix(fiber.x, fiber.y, over)
                + 0.031 * twist + 0.083 * (fleck - 0.5) + 0.037 * slub;
    float folds = 0.96 + 0.085 * cos(TAU * panel + 2.0 * y)
                + 0.051 * sin(2.0 * TAU * panel - 2.8 * y + 0.16 * sin(phase))
                + 0.019 * cos(3.0 * TAU * panel + 5.0 * y - 2.0 * phase);
    float edgeShade = smoothstep(0.0, 0.018, localX)
                    * smoothstep(0.0, 0.012, rightEdge - x);
    return vec4(clamp(color * weave * folds * mix(0.55, 1.0, edgeShade), 0.0, 1.0), 1.0);
}