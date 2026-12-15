vec4 material(vec3 position, vec2 uv, float time) {
    const float TAU = 6.28318530718;
    float scale = uScale > 0.0 ? uScale : 1.0;
    vec2 t = fract(uv * scale);

    float fx = t.x * 42.0;
    float stripe = floor(fx);
    float sx = fract(fx);
    int index = int(mod(stripe, 8.0));

    vec3 base = mix(uPrimary, vec3(1.0), 0.18);
    vec3 colors[8];
    colors[0] = mix(base, vec3(0.97, 0.06, 0.22), 0.88);
    colors[1] = mix(base, vec3(1.00, 0.68, 0.08), 0.88);
    colors[2] = mix(base, vec3(0.07, 0.28, 0.92), 0.86);
    colors[3] = mix(base, vec3(0.06, 0.73, 0.42), 0.84);
    colors[4] = mix(base, vec3(0.86, 0.04, 0.66), 0.88);
    colors[5] = mix(base, vec3(0.05, 0.78, 0.91), 0.84);
    colors[6] = mix(base, vec3(1.00, 0.32, 0.07), 0.87);
    colors[7] = mix(base, mix(vec3(0.38, 0.13, 0.78), uSecondary, 0.38), 0.86);

    float angle = TAU * u_phase;
    float offset = TAU * fract(stripe * 0.381966);
    float a = angle + offset + 0.38 * sin(TAU * t.y);
    float b = 2.0 * angle - offset + 0.28 * cos(TAU * 2.0 * t.y);
    float alternate = smoothstep(-0.30, 0.30, sin(a));
    float variation = smoothstep(0.28, 0.75, cos(b));

    vec3 col = mix(colors[index], colors[(index + 3) % 8], alternate);
    col = mix(col, colors[(index + 5) % 8], variation * 0.82);

    float bandDistance = min(abs(sx - 0.50), min(abs(sx - 0.25), abs(sx - 0.75)));
    float band = 1.0 - smoothstep(0.003, 0.015, bandDistance);
    float glint = 0.48 + 0.18 * cos(angle + offset - TAU * t.y);
    col = mix(col, mix(base, vec3(1.0, 0.85, 0.24), 0.86), band * glint);

    float fy = fract(t.y * 50.0);
    float thread = 1.0 - smoothstep(0.0, 0.025, min(fy, 1.0 - fy));
    col = mix(col, mix(uSecondary, vec3(1.0), 0.28), thread * 0.35);
    float weave = sin(TAU * 19.0 * t.y) * sin(TAU * 3.0 * t.x);
    col *= 0.91 + 0.09 * weave;

    float edge = smoothstep(0.0, 0.014, min(sx, 1.0 - sx));
    col = mix(uPrimary * 0.12, col, edge);
    return vec4(clamp(col, 0.0, 1.0), 1.0);
}