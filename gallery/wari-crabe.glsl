vec3 slStackPosition; float slStackTime;
vec4 slLayer0_material(vec3 position, vec2 uv, float time) {
    float phase = 6.28318530718 * u_phase;
    float aa = 0.003;
    vec2 p = (uv - 0.5) * (2.17 / max(uScale, 0.001));
    p -= vec2(0.046 * sin(phase), 0.022 * cos(4.0 * phase));
    float tilt = 0.050 * sin(2.0 * phase);
    float ct = cos(tilt);
    float st = sin(tilt);
    p = mat2(ct, -st, st, ct) * p;

    vec2 joints[16] = vec2[16](
        vec2(0.20, 0.080), vec2(0.432, 0.233), vec2(0.423, 0.557), vec2(0.120, 0.731),
        vec2(0.248,-0.026), vec2(0.603, 0.180), vec2(0.591, 0.531), vec2(0.231, 0.757),
        vec2(0.360,-0.214), vec2(0.602,-0.106), vec2(0.761,-0.349), vec2(0.587,-0.609),
        vec2(0.283,-0.112), vec2(0.650, 0.035), vec2(0.889,-0.294), vec2(0.701,-0.707)
    );

    float legs = 3.0;
    for (int side = 0; side < 2; ++side) {
        float mirror = side == 0 ? -1.0 : 1.0;
        vec2 q = vec2(p.x * mirror, p.y);
        for (int leg = 0; leg < 4; ++leg) {
            bool upper = leg < 2;
            bool outer = leg == 1 || leg == 3;
            float offset = 0.78539816339 * float(2 * leg + side);
            float beat = 2.0 * phase + offset;
            float sweep = sin(beat);
            float lift = cos(beat);
            float flex = sin(3.0 * phase + 1.7 * offset);
            float direction = upper ? 1.0 : -1.0;
            vec2 stride = direction * vec2(0.036 * sweep + 0.013 * lift,
                                           0.073 * sweep + 0.016 * lift);
            vec2 a = joints[4 * leg];
            for (int joint = 0; joint < 3; ++joint) {
                float reach = float(joint + 1) / 3.0;
                vec2 b = joints[4 * leg + joint + 1];
                b += reach * stride
                   + reach * reach * flex * vec2(0.011, 0.018);
                vec2 axis = b - a;
                float len = max(length(axis), 0.001);
                vec2 tangent = axis / len;
                vec2 normal = vec2(-tangent.y, tangent.x);
                vec2 r = q - a;
                float along = dot(r, tangent);
                float t = clamp(along / len, 0.0, 1.0);
                float bend = joint == 2 ? (upper ? -0.032 : 0.019)
                                         : (joint == 0 ? 0.013 : -0.011);
                float crosswise = dot(r, normal) - bend * (4.0 * t * (1.0 - t));
                float start = joint == 0 ? 0.0 : 0.011;
                float end = joint == 2 ? len : len - 0.011;
                float width = mix(0.041, joint == 2 ? 0.008 : 0.037, t);
                if (outer) width *= 1.08;
                float cap = joint == 2 ? 0.007 : 0.010;
                float edge = length(vec2(max(max(start - along, along - end) + cap, 0.0),
                                         max(abs(crosswise) - width + cap, 0.0))) - cap;
                legs = min(legs, edge);
                a = b;
            }
        }
    }

    vec2 h = p - vec2(0.0, 0.276);
    float head = (length(h / vec2(0.282, 0.213)) - 1.0) * 0.213;
    float belly = max(abs(p.x) - (0.208 - 0.541 * p.y), p.y - 0.102);
    belly = max(belly, -p.y - 0.525 + 0.66 * p.x * p.x);
    float body = min(head, belly);

    vec2 arch = vec2(abs(p.x) - 0.081, p.y - 0.530);
    float curl = abs((length(arch / vec2(0.065, 0.044)) - 1.0) * 0.044) - 0.011;
    curl = max(curl, -arch.x - 0.022 - 0.19 * abs(arch.y));
    float crownX = abs(p.x);
    float tooth = length(vec2((fract(crownX * 45.0 + 0.5) - 0.5) / 45.0,
                              max(abs(p.y - 0.493) - 0.009, 0.0))) - 0.008;
    tooth = max(tooth, crownX - 0.079);
    body = min(body, min(curl, tooth));

    float beads = 3.0;
    vec2 beadsAt[7] = vec2[7](
        vec2(-0.434, -0.386), vec2(-0.334, -0.478), vec2(-0.202, -0.538),
        vec2(-0.048, -0.567), vec2(0.116, -0.568), vec2(0.264, -0.513),
        vec2(0.407, -0.416)
    );
    for (int i = 0; i < 7; ++i) {
        vec2 b = p - beadsAt[i];
        float dotShape = (length(b / vec2(0.058, 0.054)) - 1.0) * 0.054;
        body = max(body, -(dotShape - 0.021));
        beads = min(beads, dotShape);
    }

    float x = abs(p.x);
    vec2 e = vec2(x - 0.152, p.y - 0.250);
    float eye = (length(e / vec2(0.100, 0.092)) - 1.0) * 0.092;
    float cuts = min(abs(eye + 0.009) - 0.009, abs(eye + 0.047) - 0.008);
    vec2 smallEye = vec2(x - 0.127, p.y + 0.018);
    float socket = (length(smallEye / vec2(0.073, 0.070)) - 1.0) * 0.070;
    cuts = min(cuts, abs(socket + 0.013) - 0.013);
    float brow = abs(length(vec2(x, (p.y - 0.245) * 1.16)) - 0.267) - 0.005;
    brow = max(brow, max(0.343 - p.y, max(x - 0.234, 0.044 - x)));
    cuts = min(cuts, brow);
    vec2 seam = vec2(x - 0.038, p.y - 0.411);
    cuts = min(cuts, length(vec2(seam.x, max(abs(seam.y) - 0.050, 0.0))) - 0.008);

    float collar = length(vec2(max(x - 0.147, 0.0), p.y - 0.092)) - 0.012;
    float notch = max(abs(p.x) + 0.96 * (0.018 - p.y) - 0.075,
                      max(p.y - 0.096, 0.003 - p.y));
    cuts = min(cuts, min(collar, notch));

    vec2 m = vec2(p.x, p.y + 0.254 - 0.23 * p.x * p.x);
    vec2 box = abs(m) - vec2(0.156, 0.046);
    float rim = length(max(box, 0.0)) + min(max(box.x, box.y), 0.0);
    cuts = min(cuts, abs(rim - 0.019) - 0.013);
    float toothWave = abs(fract(p.x * 37.0 + 0.5) - 0.5) * 0.020;
    float gums = abs(abs(m.y + 0.003) - (0.026 + toothWave)) - 0.010;
    cuts = min(cuts, max(gums, x - 0.080));
    vec2 fang = vec2(x - 0.133 + 0.26 * m.y, m.y);
    float fangCut = length(vec2(fang.x, max(abs(fang.y) - 0.027, 0.0))) - 0.010;
    cuts = min(cuts, fangCut);
    float nose = length(vec2(p.x * 1.45, p.y + 0.125)) - 0.024;
    nose = min(nose, length(vec2((x - 0.043) * 0.94, p.y + 0.149)) - 0.019);
    cuts = min(cuts, nose);

    body = max(body, -cuts);
    float shape = min(min(body, beads), legs);
    float alpha = 1.0 - smoothstep(-aa, aa, shape);
    vec3 paint = mix(uPrimary, vec3(1.0), 0.98);
    return vec4(paint, alpha);
}
vec4 slSample0(vec2 uv){return slLayer0_material(slStackPosition,uv,slStackTime);}

vec4 material(vec3 position, vec2 uv, float time){
slStackPosition=position; slStackTime=time;
vec4 a=vec4(0.0),b; float alpha;
b=slLayer0_material(position,uv,time);
b.a=clamp(b.a,0.0,1.0)*0.89;
alpha=b.a+a.a*(1.0-b.a);
a=vec4((a.rgb*a.a*(1.0-b.a)+mix(b.rgb,b.rgb,a.a)*b.a)/max(alpha,0.000001),alpha);
return a;
}