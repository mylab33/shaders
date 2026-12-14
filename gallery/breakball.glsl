vec4 material(vec3 position, vec2 uv, float time) {
    const float tau = 6.28318530718;
    vec2 p = (uv - 0.5) * clamp(uScale / 1.1, 0.25, 4.0) + 0.5;
    p.y = 1.0 - p.y;

    vec3 red = mix(uPrimary, vec3(1.0), 0.16) * vec3(1.0, 0.12, 0.085);
    vec3 frame = mix(uPrimary, vec3(1.0), 0.32) * vec3(1.0, 0.18, 0.13);
    vec3 oxide = uPrimary * vec3(0.28, 0.055, 0.035);
    vec3 iron = red * vec3(0.13, 0.38, 0.42);

    vec2 grid = p * vec2(115.0, 83.0);
    vec2 cell = floor(grid);
    vec2 f = fract(grid);
    f = f * f * (3.0 - 2.0 * f);
    vec4 seeds = vec4(dot(cell, vec2(127.1, 311.7)))
               + vec4(0.0, 127.1, 311.7, 438.8);
    vec4 n = fract(sin(mod(seeds, tau)) * 43758.5453);
    float wear = mix(mix(n.x, n.y, f.x), mix(n.z, n.w, f.x), f.y);
    float grit = fract(sin(mod(dot(floor(p * vec2(1130.0, 840.0)),
                                   vec2(71.7, 183.3)), tau)) * 39123.17);
    float fade = clamp(0.61 - 0.88 * p.y
                     + 0.22 * sin(p.x * 46.0 + 1.5 * sin(p.y * 12.0))
                     + 0.24 * (wear - 0.5), 0.0, 0.72);
    float row = p.y * 33.7 + 0.18 + 0.022 * sin(p.x * 23.0);
    float r = fract(row);
    float rowTone = fract(sin(mod(floor(row) * 64.17, tau)) * 7531.29);
    float seam = smoothstep(0.64, 0.69, r) * (1.0 - smoothstep(0.94, 0.99, r));
    float lip = max(0.0, 1.0 - abs(r - 0.625) / 0.047);
    float fold = max(0.0, 1.0 - abs(r - 0.855) / 0.040);
    float scoring = (0.5 + 0.5 * cos(p.x * 2720.0 + 1.2 * wear))
                  * smoothstep(0.06, 0.19, r) * (1.0 - smoothstep(0.49, 0.58, r));
    vec3 col = mix(red, frame * 0.71, fade);
    col *= (0.80 + 0.24 * rowTone + 0.16 * wear + 0.13 * grit - 0.15 * scoring)
         * (1.0 - 0.79 * seam);
    col += frame * (0.70 * lip + 0.27 * fold);
    col = mix(col, oxide * 0.62, 0.23 * smoothstep(0.63, 0.91, wear) * (0.4 + 0.6 * seam));

    float bay = p.x < 0.5 ? (p.x - 0.024) * 17.55 : (p.x - 0.512) * 17.25;
    float bx = fract(bay) - 0.5;
    float t = mix((p.y + 0.065) / 0.19, (p.y - 0.806) / 0.204, step(0.5, p.y));
    float span = smoothstep(-0.015, 0.019, t) * (1.0 - smoothstep(0.995, 1.026, t));
    float diag = min(abs(bx - (t - 0.5)), abs(bx + (t - 0.5)));
    float brace = span * (1.0 - smoothstep(0.054, 0.075, diag));
    col *= 1.0 - 0.44 * span * (1.0 - smoothstep(0.075, 0.15, diag));
    vec3 braceColor = mix(frame, iron, 0.88 * smoothstep(0.49, 0.84, wear));
    col = mix(col, braceColor * (0.66 + 0.35 * grit + 0.28 * smoothstep(0.025, 0.061, diag)), brace);
    col = mix(col, iron * 0.65,
              1.0 - smoothstep(0.074, 0.10, length(vec2(bx, (t - 0.5) * 2.55))));

    float postX = (fract(bay + 0.5) - 0.5) / 17.4;
    float postW = 0.0060 + 0.0013 * sin(floor(bay + 0.5) * 2.37);
    if (abs(p.x - 0.5) < 0.030) {
        postX = p.x - (p.x < 0.5 ? 0.489 : 0.508);
        postW = 0.0083;
    }
    float post = 1.0 - smoothstep(postW - 0.001, postW + 0.0006, abs(postX));
    col *= 1.0 - 0.63 * (1.0 - smoothstep(postW * 0.88, postW + 0.006, abs(postX - 0.0045)));
    float crossbar = postX / postW;
    vec3 postColor = mix(frame, red * 1.16, 0.54 - 0.47 * fade);
    postColor *= (1.01 - 0.32 * crossbar) * (0.79 + 0.25 * wear + 0.17 * grit);
    postColor += frame * 0.31 * (1.0 - smoothstep(0.03, 0.28, abs(crossbar + 0.78)));
    postColor = mix(postColor, oxide, 0.74 * smoothstep(0.63, 0.89, wear + (grit - 0.5) * 0.13));
    col = mix(col, postColor, post);
    col *= 1.0 - 0.69 * (1.0 - smoothstep(0.0016, 0.0039, abs(p.x - 0.499)));

    vec2 panel = abs(p - vec2(0.760, 0.757)) - vec2(0.112, 0.222);
    col *= 1.0 - 0.53 * (1.0 - smoothstep(0.0022, 0.0059, abs(max(panel.x, panel.y))))
         * (1.0 - 0.81 * post);
    vec2 latch = abs(p - vec2(0.658, 0.662)) - vec2(0.018, 0.014);
    col = mix(col, mix(iron, frame * 0.72, smoothstep(0.25, 0.69, wear)),
              1.0 - smoothstep(-0.001, 0.0013, max(latch.x, latch.y)));
    vec2 pull = abs(p - vec2(0.665, 0.805)) - vec2(0.004, 0.022);
    col = mix(col, mix(iron * 0.55, frame * 0.34, grit),
              1.0 - smoothstep(0.0010, 0.0023, abs(max(pull.x, pull.y))));

    const float boardX = 0.164;
    const float boardY = 0.181;
    const float brickW = 0.084;
    const float brickH = 0.037;
    const float ballR = 0.0085;
    const float paddleY = 0.855;
    const float contactY = paddleY - 0.007 - ballR;
    const float leftWall = 0.105;
    const float rightWall = 0.895;

    vec2 clock = vec2(cos(tau * u_phase), sin(tau * u_phase));
    vec2 clock2 = vec2(clock.x * clock.x - clock.y * clock.y, 2.0 * clock.x * clock.y);
    float phase = fract(atan(-clock2.y, -clock2.x) / tau + 0.5);
    uint variant = uint(clamp(dot(uPrimary, vec3(0.27, 0.57, 0.16)), 0.0, 1.0) * 1023.0)
                 + 2048u * uint(clamp(uScale, 0.0, 8.0) * 127.0);
    variant = (variant ^ (variant >> 16u)) * 0x85ebca6bu;
    variant ^= variant >> 13u;
    uint game = clock.y < 0.0 ? 1u : 0u;
    bool win = ((variant & 1u) ^ game) != 0u;
    bool multi = (((variant >> 7u) & 1u) ^ game) != 0u;
    uint seed = variant ^ ((game + 1u) * 0x9e3779b9u);
    int rounds = multi ? 40 : 48;
    int stop = win ? rounds : rounds - 5 - int((seed >> 11u) & 7u);
    float slot = float(stop) * (phase - 0.048) / 0.792
               + 0.19 * clock2.y + 0.11 * (2.0 * clock2.x * clock2.y);
    float rebuild = smoothstep(0.935, 0.980, phase);

    vec2 board = (p - vec2(boardX, boardY)) / vec2(brickW, brickH);
    if (board.x >= 0.0 && board.x < 8.0 && board.y >= 0.0 && board.y < 6.0) {
        ivec2 tile = ivec2(floor(board));
        int tier = 5 - tile.y;
        uint key = ((uint(tier) + 17u) * 0x9e3779b9u) ^ seed;
        key = (key ^ (key >> 16u)) * 0x85ebca6bu;
        key ^= key >> 13u;
        int mask = int(key & 7u);
        int offset = int((key >> 4u) & 7u);
        int stride = 1 + 2 * int((key >> 8u) & 3u);
        int order = ((8 + (tile.x ^ mask) - offset) * stride) % 8;
        int strike = 8 * tier + order;
        int turn = strike;
        if (multi) {
            if (strike >= 28) turn = strike - 8;
            else if (strike >= 12) turn = 12 + (strike - 12) / 2;
        }
        uint h = ((uint(strike) + 31u) * 0x9e3779b9u) ^ seed;
        h = (h ^ (h >> 16u)) * 0x85ebca6bu;
        h ^= h >> 13u;
        float hit = float(turn) + mix(0.34, 0.66, float(h & 255u) / 255.0);
        float broken = turn < stop ? smoothstep(hit, hit + 0.17, slot) : 0.0;
        float intact = 1.0 - broken * (1.0 - rebuild);

        vec2 b = fract(board);
        float edge = min(min(b.x, 1.0 - b.x), min(b.y, 1.0 - b.y));
        float gap = smoothstep(0.018, 0.043, edge);
        float plateShadow = smoothstep(0.016, 0.062,
            min(min(b.x - 0.022, 1.022 - b.x), min(b.y + 0.025, 0.975 - b.y)));
        col *= 1.0 - 0.48 * intact * plateShadow;

        float base = mix(0.77, 0.59, fade);
        float metal = base * (0.80 + 0.24 * rowTone + 0.16 * wear + 0.13 * grit - 0.15 * scoring)
                         * (1.0 - 0.76 * seam);
        metal += 0.87 * (0.70 * lip + 0.27 * fold);
        metal = mix(metal, 0.20, 0.32 * smoothstep(0.63, 0.91, wear) * (0.4 + 0.6 * seam));
        float ribX = abs(b.x - 0.5);
        float ribY = abs(b.y - 0.5);
        float ribD = abs(ribX - 0.87 * ribY);
        float ribSpan = smoothstep(0.050, 0.097, edge);
        metal *= 1.0 - 0.44 * ribSpan * (1.0 - smoothstep(0.056, 0.105, ribD));
        float ribMetal = mix(0.88, 0.27, 0.83 * smoothstep(0.49, 0.84, wear));
        ribMetal *= 0.64 + 0.29 * grit + 0.29 * smoothstep(0.012, 0.043, ribD);
        metal = mix(metal, ribMetal, ribSpan * (1.0 - smoothstep(0.037, 0.056, ribD)));
        float rivet = length((abs(b - 0.5) - vec2(0.385, 0.34)) * vec2(1.0, 0.54));
        metal = mix(metal, 0.27 + 0.29 * grit, 1.0 - smoothstep(0.016, 0.028, rivet));
        float rim = 1.0 - smoothstep(0.048, 0.101, edge);
        float rimLight = step(min(b.x, b.y), min(1.0 - b.x, 1.0 - b.y));
        metal = mix(metal, mix(0.28, 0.96, rimLight) * (0.81 + 0.22 * wear), 0.72 * rim);
        float flash = turn < stop ? smoothstep(hit - 0.04, hit, slot)
                    * (1.0 - smoothstep(hit, hit + 0.16, slot)) : 0.0;
        vec3 white = vec3(metal) * vec3(0.98, 0.99, 1.0);
        col = mix(col, mix(white, mix(white, vec3(1.0), 0.46), flash), gap * intact);
    }

    bool playing = slot >= 0.0 && slot < float(stop);
    int i = int(floor(clamp(slot, 0.0, float(stop) - 0.001)));
    float s = playing ? fract(slot) : 0.0;
    bool paired = playing && multi && i >= 12 && i < 20;
    bool miss = playing && !win && i == stop - 1;
    float paddle = 0.5;
    float fromX = 0.5;
    float endX = 0.5;
    float dropX = 0.5;
    if (playing) {
        uint a = ((uint(i) + 73u) * 0x9e3779b9u) ^ seed;
        uint b = ((uint(i) + 74u) * 0x9e3779b9u) ^ seed;
        a = (a ^ (a >> 16u)) * 0x85ebca6bu;
        b = (b ^ (b >> 16u)) * 0x85ebca6bu;
        a ^= a >> 13u;
        b ^= b >> 13u;
        fromX = i == 0 ? 0.5 : mix(0.146, 0.854, float(a & 1023u) / 1023.0);
        endX = i == stop - 1 ? 0.5 : mix(0.146, 0.854, float(b & 1023u) / 1023.0);
        dropX = (b & 2048u) == 0u ? 0.17 : 0.83;
        paddle = mix(fromX, endX, smoothstep(0.08, 0.95, s));
    }

    vec2 padUV = p - vec2(paddle, paddleY);
    vec2 q = abs(padUV) - vec2(0.041, 0.003);
    float padD = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.004;
    vec2 sq = abs(padUV - vec2(0.003, 0.004)) - vec2(0.042, 0.004);
    float padShadow = length(max(sq, 0.0)) + min(max(sq.x, sq.y), 0.0) - 0.005;
    col *= 1.0 - 0.49 * (1.0 - smoothstep(0.0, 0.007, padShadow));
    float padWhite = mix(0.70, 0.98, 1.0 - smoothstep(-0.007, 0.006, padUV.y));
    col = mix(col, vec3(padWhite), 1.0 - smoothstep(-0.0006, 0.0011, padD));

    for (int lane = 0; lane < 2; ++lane) {
        if (lane == 1 && !paired) break;
        vec2 ball = vec2(paddle, contactY);
        float visibility = 1.0;
        if (playing) {
            int strike = i;
            if (multi) {
                if (i >= 20) strike = i + 8;
                else if (i >= 12) strike = 12 + 2 * (i - 12) + lane;
            }
            int tier = strike / 8;
            uint key = ((uint(tier) + 17u) * 0x9e3779b9u) ^ seed;
            key = (key ^ (key >> 16u)) * 0x85ebca6bu;
            key ^= key >> 13u;
            int mask = int(key & 7u);
            int offset = int((key >> 4u) & 7u);
            int stride = 1 + 2 * int((key >> 8u) & 3u);
            int target = ((stride * (strike % 8) + offset) % 8) ^ mask;
            uint h = ((uint(strike) + 31u) * 0x9e3779b9u) ^ seed;
            h = (h ^ (h >> 16u)) * 0x85ebca6bu;
            h ^= h >> 13u;
            float split = mix(0.34, 0.66, float(h & 255u) / 255.0);
            float hitX = boardX + (float(target) + mix(0.19, 0.81, float((h >> 8u) & 255u) / 255.0)) * brickW;
            float hitY = boardY + float(6 - tier) * brickH + ballR;
            bool outbound = s < split;
            float travel = outbound ? s / split : (1.0 - s) / (1.0 - split);
            float anchor = outbound ? fromX : (miss ? dropX : endX);
            uint route = (h >> 22u) & 15u;
            float routeX = hitX;
            if ((outbound && route < 4u) || (!outbound && route >= 4u && route < 8u)) {
                float wall = anchor + hitX < 1.0 ? leftWall : rightWall;
                routeX = 2.0 * wall - hitX;
            }
            float x = mix(anchor, routeX, travel);
            x = leftWall + abs(x - leftWall);
            x = rightWall - abs(x - rightWall);
            float bottom = miss && !outbound ? 1.055 : contactY;
            ball = vec2(x, mix(bottom, hitY, travel));
            if (lane == 1) {
                if (i == 12) visibility *= smoothstep(0.025, 0.16, s);
                if (i == 19) visibility *= 1.0 - smoothstep(0.86, 1.0, s);
            }
        } else if (slot >= float(stop)) {
            if (!win) visibility = rebuild;
        }
        vec2 bp = p - ball;
        float bd = length(bp);
        col *= 1.0 - 0.43 * visibility * (1.0 - smoothstep(ballR * 0.70, ballR * 1.75,
                             length(bp - vec2(0.0035, 0.0045))));
        if (bd < ballR + 0.0011) {
            vec2 sphere = bp / ballR;
            vec3 normal = vec3(sphere, sqrt(max(0.0, 1.0 - dot(sphere, sphere))));
            float light = max(0.0, dot(normal, vec3(-0.43, -0.49, 0.758)));
            float shine = pow(max(0.0, dot(normal, vec3(-0.24, -0.27, 0.932))), 22.0);
            float white = min(1.0, 0.72 + 0.27 * light + 0.16 * shine);
            col = mix(col, vec3(white), visibility
                      * (1.0 - smoothstep(ballR - 0.0006, ballR + 0.0011, bd)));
        }
    }

    float result = smoothstep(0.08, 0.68, slot - float(stop))
                 * (1.0 - smoothstep(0.918, 0.950, phase));
    if (result > 0.0) {
        vec2 badge = p - vec2(0.5, 0.515);
        float d = length(badge);
        vec3 badgeColor = mix(iron * 0.58, frame, smoothstep(0.043, 0.049, d));
        col = mix(col, badgeColor, 0.95 * result * (1.0 - smoothstep(0.049, 0.051, d)));
        float mark;
        if (win) {
            vec2 a = badge - vec2(-0.021, 0.001);
            vec2 b = badge - vec2(-0.006, 0.016);
            vec2 ab = vec2(0.015, 0.015);
            vec2 bc = vec2(0.030, -0.035);
            mark = min(length(a - ab * clamp(dot(a, ab) / dot(ab, ab), 0.0, 1.0)),
                       length(b - bc * clamp(dot(b, bc) / dot(bc, bc), 0.0, 1.0)));
        } else {
            vec2 x = abs(badge);
            mark = length(vec2(x.x - x.y, max(x.x + x.y - 0.040, 0.0))) * 0.70710678;
        }
        col = mix(col, vec3(0.97), result * (1.0 - smoothstep(0.0039, 0.0056, mark)));
    }

    return vec4(clamp(col, 0.0, 1.0), 1.0);
}