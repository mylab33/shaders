vec4 material(vec3 position, vec2 uv, float time) {
    float scale = max(uScale, 0.001);
    vec2 p = (uv - 0.5) * scale;
    vec2 q = vec2(0.8660254 * p.x + 0.5 * p.y,
                  -0.5 * p.x + 0.8660254 * p.y);

    float pane = 1.0 - smoothstep(0.12, 0.64, abs(q.x + 0.08));
    float reflection = (1.0 - smoothstep(0.025, 0.115, abs(q.x + 0.18)))
                     * (1.0 - smoothstep(0.33, 0.73, abs(q.y)));
    float fineReflection = (1.0 - smoothstep(0.003, 0.017, abs(q.x - 0.26)))
                         * (1.0 - smoothstep(0.20, 0.60, abs(q.y + 0.06)));

    float angle = 6.28318530718 * u_phase;
    vec2 starUV = vec2(0.5 - 0.35 * cos(angle),
                       0.5 + 0.32 * sin(angle) + 0.045 * cos(2.0 * angle));
    vec2 d = (uv - starUV) * scale;
    vec2 g = abs(vec2(0.8660254 * d.x + 0.5 * d.y,
                      -0.5 * d.x + 0.8660254 * d.y));
    float arms = (1.0 - smoothstep(0.003, 0.064, g.x * 0.55 + g.y * 3.4))
               + (1.0 - smoothstep(0.003, 0.052, g.x * 3.4 + g.y * 0.65));
    float glint = clamp(arms, 0.0, 1.0);
    float halo = 1.0 - smoothstep(0.006, 0.088, length(g));

    float edgeDistance = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
    float rim = (1.0 - smoothstep(0.004, 0.048, edgeDistance))
              * mix(0.38, 1.0, smoothstep(-0.48, 0.48, p.y - 0.28 * p.x));

    vec3 color = uPrimary * (0.74 + 0.23 * pane);
    float light = clamp(0.29 * reflection + 0.27 * fineReflection
                      + 0.28 * rim + 0.17 * halo + 0.86 * glint, 0.0, 1.0);
    color = mix(color, vec3(0.95, 0.98, 1.0), light);
    float alpha = clamp(0.38 + 0.14 * pane + 0.22 * reflection
                      + 0.14 * fineReflection + 0.24 * rim + 0.52 * glint, 0.0, 1.0);
    return vec4(color, alpha);
}