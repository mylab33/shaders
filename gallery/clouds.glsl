vec4 material(vec3 position, vec2 uv, float time) {
    float a = 6.28318530718 * u_phase;
    vec2 orbit = vec2(cos(a), sin(a));
    vec2 twice = vec2(cos(2.0 * a), sin(2.0 * a));

    vec2 p = (uv - 0.5) * (1.22 * clamp(uScale, 1.5, 10.0));
    p += vec2(0.83, 0.51) * orbit + 0.12 * twice.yx;
    vec2 bend = vec2(
        sin(1.23 * p.y + 0.72 * orbit.x + 0.35 * twice.y),
        cos(1.37 * p.x - 0.64 * orbit.y + 0.29 * twice.x)
    );

    vec2 q = p + 0.39 * bend;
    mat2 stepMatrix = mat2(1.62, 1.18, -1.18, 1.62);
    mat2 jacobian = mat2(1.0);
    float density = 0.0;
    float coverage = 0.0;
    vec2 slope = vec2(0.0);
    float amplitude = 0.56;

    for (int i = 0; i < 5; ++i) {
        vec2 cell = floor(q);
        vec2 f = fract(q);
        vec2 h = f * f * (3.0 - 2.0 * f);
        vec2 dh = 6.0 * f * (1.0 - f);

        vec4 x = cell.x + vec4(0.0, 1.0, 0.0, 1.0);
        vec4 y = cell.y + vec4(0.0, 0.0, 1.0, 1.0);
        vec4 hx = fract(x * 0.1031);
        vec4 hy = fract(y * 0.1030);
        vec4 hz = fract(x * 0.0973);
        vec4 scramble = hx * (hy + 19.19) +
                        hy * (hz + 19.19) +
                        hz * (hx + 19.19);
        vec4 n = fract((hx + hy + 2.0 * scramble) * (hz + scramble));

        float value = mix(mix(n.x, n.y, h.x), mix(n.z, n.w, h.x), h.y);
        if (i == 0) {
            coverage = value;
        }
        density += amplitude * value;
        vec2 grad = dh * vec2(
            mix(n.y - n.x, n.w - n.z, h.y),
            mix(n.z - n.x, n.w - n.y, h.x)
        );
        slope += amplitude * (transpose(jacobian) * grad);

        q = stepMatrix * q + vec2(5.2, 8.7) +
            (0.09 + 0.03 * float(i)) * (orbit.yx + 0.4 * twice);
        jacobian = stepMatrix * jacobian;
        amplitude *= 0.47;
    }

    float separated = density - 0.085 * (1.0 - smoothstep(0.32, 0.59, coverage));
    float veil = 0.48 * smoothstep(0.445, 0.545, separated);
    float body = smoothstep(0.49, 0.575, separated);
    float crown = smoothstep(0.55, 0.75, separated);
    vec3 normal = normalize(vec3(-slope * 0.85, 1.0));
    float light = clamp(dot(normal, normalize(vec3(-0.57, 0.43, 0.86))), 0.0, 1.0);

    vec3 sky = uPrimary * mix(0.31, 0.53, smoothstep(0.0, 1.0, uv.y));
    vec3 haze = mix(sky, vec3(0.58, 0.72, 0.81), 0.57);
    vec3 cloud = mix(vec3(0.51, 0.62, 0.75), vec3(1.0, 0.984, 0.951),
                     clamp(0.24 + 0.54 * light + 0.25 * crown, 0.0, 1.0));
    return vec4(mix(mix(sky, haze, veil), cloud, body), 1.0);
}