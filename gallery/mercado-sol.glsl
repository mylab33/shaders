vec4 material(vec3 position, vec2 uv, float time) {
    const float TAU = 6.28318530718;
    float phase = TAU * u_phase;
    vec2 p = (uv - 0.5) * max(uScale, 0.001) + 0.5;

    // A slight bias and drape, shared by the stitches and the colorwork.
    float bias = 0.105 * (p.x - 0.5)
               + 0.016 * sin(TAU * (0.83 * p.x + 0.19 * p.y))
               + 0.004 * sin(TAU * (2.1 * p.x - p.y));
    vec2 st = vec2(p.x + 0.008 * sin(TAU * (0.7 * p.y + p.x)), p.y + bias);
    st += vec2(0.0007 * sin(phase + TAU * p.y),
               0.0011 * sin(phase + TAU * (0.7 * p.x - 0.3 * p.y)));
    vec2 grid = st * vec2(86.0, 106.0);
    grid.x += 0.06 * sin(0.47 * grid.y) + 0.045 * sin(0.73 * grid.x + grid.y);
    grid.y += 0.07 * sin(0.43 * grid.x + 0.34 * grid.y);
    vec2 id = floor(grid);
    vec2 f = fract(grid);

    vec3 h = fract(vec3(id.xyx) * vec3(0.1031, 0.1030, 0.0973));
    h += dot(h, h.yzx + 33.33);
    vec3 rnd = fract((h.xxy + h.yzz) * h.zyx);
    vec3 denim = uPrimary * vec3(0.165, 0.245, 0.505);
    vec3 yarn = denim * mix(vec3(0.68, 0.81, 0.98),
                           vec3(1.23, 1.21, 1.13), rnd.y);
    vec3 cream = vec3(0.78, 0.726, 0.597);
    vec3 mint = vec3(0.46, 0.62, 0.53);
    vec3 sage = vec3(0.30, 0.35, 0.265);

    float row = mod(id.y, 106.0);
    float x = mod(id.x + 2.0, 18.0);
    float y = row - 41.0;
    float band = abs(row - 50.5);

    if (y >= 0.0 && y < 20.0) {
        bool legs = (y < 7.0 && x >= 4.0 && x <= 5.0)
                 || (y < 6.0 && x >= 11.0 && x <= 12.0);
        bool body = y >= 5.0 && y <= 10.0 && x >= 3.0 && x <= 13.0;
        bool neck = y >= 8.0 && y <= 16.0 && x >= 3.0 && x <= 5.0;
        bool head = y >= 15.0 && y <= 17.0 && x >= 1.0 && x <= 5.0;
        bool ears = (x == 5.0 && y >= 17.0)
                 || (x == 3.0 && y == 18.0);
        bool tail = (x == 14.0 && y >= 8.0 && y <= 11.0)
                 || (x == 15.0 && y == 11.0);
        float rosette = abs(x - 10.0) + abs(y - 15.0);
        if (legs || body || neck || head || ears || tail) {
            yarn = mix(cream, mint, (body && rnd.x < 0.16) ? 0.24 : 0.0);
        } else if (rosette == 3.0 || (x == 10.0 && y == 15.0)) {
            yarn = mod(x, 2.0) == 0.0 ? mint : cream * 0.80;
        }
    } else if (band < 18.0) {
        float r = floor(band - 10.0);
        float diamond = abs(mod(id.x + 1.0, 8.0) - 3.5) + abs(r - 3.0);
        if (r == 0.0 || r == 7.0 || diamond >= 3.5) {
            yarn = mix(sage, mint, 0.22 * rnd.x);
        }
    } else if (band < 23.0) {
        float r = floor(band - 18.0);
        float tooth = abs(mod(id.x, 8.0) - 3.5);
        if (r >= 1.0 || tooth < 2.0) {
            yarn = mix(mint, cream, clamp(0.18 * r + 0.35 * rnd.z, 0.0, 1.0));
        }
        if (r == 4.0 && tooth > 2.0) yarn = denim;
    } else if (band < 43.0) {
        float r = floor(band - 23.0);
        float t = abs(mod(id.x + 1.0, 16.0) - 7.5);
        if (r < 7.0) {
            float slash = mod(id.x + ((mod(floor(id.x / 8.0), 2.0) < 1.0) ? r : -r), 8.0);
            if ((slash < 2.0 && r > 0.0) || (r == 3.0 && slash == 4.0)) {
                yarn = cream * 0.91;
            }
        } else {
            float d = t + abs(r - 13.0);
            if ((d >= 5.0 && d < 7.0) || (d >= 9.0 && d < 11.0)
                 || (d < 1.8) || (r == 18.0 && mod(id.x, 4.0) == 0.0)) {
                yarn = mix(cream, mint, 0.18 * rnd.z);
            }
        }
    }

    // Two rounded yarn legs form each stockinette V.
    vec2 q = f + vec2(0.09 * (rnd.x - 0.5), 0.05 * (rnd.z - 0.5));
    vec2 foot = vec2(0.50, 0.08);
    vec2 dl = vec2(0.16, 0.92) - foot;
    vec2 dr = vec2(0.84, 0.94) - foot;
    float tl = clamp(dot(q - foot, dl) / dot(dl, dl), 0.0, 1.0);
    float tr = clamp(dot(q - foot, dr) / dot(dr, dr), 0.0, 1.0);
    vec2 ol = q - foot - tl * dl;
    vec2 orr = q - foot - tr * dr;
    bool left = dot(ol, ol) < dot(orr, orr);
    vec2 offset = left ? ol : orr;
    float along = left ? tl : tr;
    float radius = 0.166 + 0.020 * rnd.y + 0.036 * sin(3.14159265 * along);
    float rho = length(offset) / radius;
    float strand = 1.0 - smoothstep(0.84, 1.13, rho);
    float loft = sqrt(max(0.0, 1.0 - rho * rho));
    float twist = TAU * (5.1 * offset.x + 1.72 * along + rnd.z);
    float ply = sin(twist + 0.30 * sin(2.0 * twist));
    float fibers = sin(TAU * (23.0 * offset.x + 3.9 * along + rnd.y) + 0.8 * ply);
    float fuzz = (1.0 - smoothstep(0.97, 1.35, rho))
               * smoothstep(0.73, 0.99, fibers) * 0.10;
    float sheen = 0.020 * cos(phase + TAU * (0.60 * p.x + 0.22 * p.y));
    float light = 0.64 + 0.36 * loft - 0.95 * offset.x
                + 0.064 * ply + 0.036 * fibers + sheen;
    float valley = exp(-12.0 * abs(f.x - 0.5));
    vec3 ground = denim * (0.28 + 0.14 * rnd.x)
                + yarn * (0.08 + 0.10 * valley);
    vec3 color = mix(ground, yarn * light, strand)
               + yarn * fuzz * (1.0 - 0.5 * strand);
    return vec4(color * (0.91 + 0.16 * rnd.z), 1.0);
}