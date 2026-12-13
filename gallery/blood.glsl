vec4 material(vec3 position, vec2 uv, float time) {
    const float tau = 6.28318530718;
    float cycle = tau * u_phase;
    vec2 orbit = vec2(cos(cycle), sin(cycle));
    vec2 p = (uv - 0.5) * max(uScale, 0.01) + 0.5;
    vec2 flow = vec2(p.x + 0.23 * p.y,
                     p.y - 0.075 * sin(tau * p.x));

    float ribbons = 0.5 + 0.5 * cos(6.0 * tau * flow.y + 0.6 * sin(9.0 * flow.x));
    vec3 plasma = uPrimary * vec3(0.55, 0.065, 0.095);
    vec3 color = plasma * (0.62 + 0.38 * ribbons);
    color += vec3(0.11, 0.012, 0.024) * pow(ribbons, 7.0);

    vec2 lattice = (flow - orbit * vec2(0.045, 0.033)) * vec2(7.0, 9.0);
    lattice.x += 0.5 * mod(floor(lattice.y), 2.0);
    vec2 id = floor(lattice);
    float seed = fract(sin(dot(id, vec2(41.73, 87.19))) * 4375.63);
    float localCycle = cycle + tau * seed;
    vec2 center = vec2(0.5, 0.5 + 0.14 * (seed - 0.5));
    center += vec2(0.085 * cos(localCycle), 0.12 * sin(localCycle));

    vec2 cell = fract(lattice) - center;
    float angle = 0.58 * (seed - 0.5) + 0.16 * sin(localCycle);
    float c = cos(angle);
    float s = sin(angle);
    vec2 disk = mat2(c, s, -s, c) * cell / vec2(0.37, 0.25);
    float r = length(disk);
    float body = 1.0 - smoothstep(0.89, 1.01, r);
    float rimOffset = r - 0.65;
    float rim = exp(-16.0 * rimOffset * rimOffset);
    float light = clamp(0.56 - 0.38 * disk.y - 0.17 * disk.x, 0.0, 1.0);
    vec3 bubble = vec3(0.29, 0.012, 0.025)
                + rim * vec3(0.60, 0.09, 0.075) * light;

    return vec4(mix(color, bubble, body), 1.0);
}