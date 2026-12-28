vec4 material(vec3 position, vec2 uv, float time) {
    vec2 p = uv;
    float a = 6.28318530718 * u_phase;
    float breeze = sin(a);
    float flutter = sin(5.0 * a);
    float lightShift = cos(a);

    vec2 grainCell = floor(p * vec2(640.0, 480.0));
    float grain = fract(sin(dot(grainCell, vec2(41.71, 289.31))) * 4375.31) - 0.5;
    float brush = 0.56 * sin(171.0 * p.x + 37.0 * p.y + 2.0 * sin(46.0 * p.y))
                + 0.28 * sin(115.0 * p.y - 73.0 * p.x + sin(90.0 * p.x))
                + 0.16 * sin(313.0 * p.y + 27.0 * p.x);
    float tooth = 0.025 * brush + 0.030 * grain;
    float haze = smoothstep(-0.75, 0.85,
        sin(11.0 * p.x + 5.0 * p.y) * cos(13.0 * p.y - 3.5 * p.x)
        + 0.31 * sin(30.0 * p.x + 14.0 * p.y + 2.0 * sin(9.0 * p.y)));
    vec3 sky = mix(uPrimary * vec3(0.45, 0.69, 0.88), uPrimary * vec3(1.05, 1.07, 1.00), haze);
    vec3 water = mix(uPrimary * vec3(0.29, 0.52, 0.68), uPrimary * vec3(0.69, 0.89, 0.93), haze);
    float ripples = sin(156.0 * p.y + 4.0 * sin(9.0 * p.x) + 0.18 * breeze);
    water += vec3(0.019, 0.032, 0.035) * ripples * (0.55 + 0.45 * cos(13.0 * p.x));
    vec3 col = mix(water, sky, smoothstep(0.30, 0.48, p.y));

    float branchMid = 0.180 + 0.024 * sin(4.1 * p.x + 0.15) - 0.020 * p.x;
    float branchWidth = 0.046 + 0.020 * p.x;
    float by = (p.y - branchMid) / branchWidth;
    float bark = sin(16.0 * by + 3.0 * sin(13.0 * p.x) + 0.6 * brush);
    vec3 wood = mix(vec3(0.082, 0.033, 0.014), vec3(0.47, 0.265, 0.078),
                    smoothstep(-0.75, 0.91, by + 0.48 * p.x));
    wood *= 0.89 + 0.14 * bark + 0.09 * sin(28.0 * p.x + 3.0 * by);
    vec2 shadow = (p - vec2(0.487, 0.224)) / vec2(0.29, 0.047);
    wood *= 1.0 - 0.52 * exp(-2.0 * dot(shadow, shadow));
    col = mix(col, wood, 1.0 - smoothstep(0.95, 1.03, abs(by)));

    if (p.x < 0.25 || p.x > 0.79) {
        bool right = p.x > 0.79;
        vec2 f = vec2(right ? 1.0 - p.x : p.x, p.y);
        for (int i = 0; i < 6; ++i) {
            float k = float(i);
            vec2 root = vec2(-0.055 + 0.026 * k, -0.045 - 0.017 * mod(k, 3.0));
            vec2 tip = vec2(0.030 + 0.031 * k, (right ? 0.54 : 0.40) - 0.047 * k);
            tip.x += 0.009 * sin(a + 1.7 * k);
            vec2 d = tip - root;
            float t = clamp(dot(f - root, d) / dot(d, d), 0.0, 1.0);
            float sd = length(f - root - t * d);
            col = mix(col, vec3(0.10, 0.14, 0.043), 1.0 - smoothstep(0.0010, 0.0036, sd));
            vec2 axis = normalize(d);
            vec2 across = vec2(axis.y, -axis.x);
            for (int j = 0; j < 10; ++j) {
                float n = float(j);
                float along = 0.22 + n * 0.077;
                float flip = mod(n + k, 2.0) * 2.0 - 1.0;
                float len = (0.035 + 0.009 * sin(2.4 * n + k)) * (1.1 - 0.48 * along);
                vec2 ld = normalize(axis * (0.39 + 0.30 * along) + across * flip);
                vec2 v = f - (root + along * d + ld * (0.80 * len));
                vec2 lq = vec2(dot(v, ld) / len, dot(v, vec2(-ld.y, ld.x)) / (0.30 * len));
                float leaf = abs(lq.x) * 0.64 + 0.85 * abs(lq.y) + 0.36 * lq.x * lq.x;
                float shade = clamp(0.36 + 0.23 * sin(7.3 * n + 1.8 * k)
                                  + 0.19 * lq.y + 0.20 * along, 0.0, 1.0);
                vec3 green = mix(vec3(0.047, 0.100, 0.032), vec3(0.35, 0.47, 0.13), shade);
                green *= 0.95 + 0.13 * (1.0 - smoothstep(0.0, 0.16, abs(lq.y)));
                col = mix(col, green, 1.0 - smoothstep(0.89, 1.06, leaf));
            }
        }
    }

    // Jointed legs and curved antennae, painted behind the shell.
    const vec4 joints[19] = vec4[19](
        vec4(.360,.374,.341,.258), vec4(.341,.258,.322,.234),
        vec4(.524,.369,.510,.314), vec4(.510,.314,.444,.254),
        vec4(.444,.254,.365,.165), vec4(.365,.165,.346,.073),
        vec4(.346,.073,.337,.084), vec4(.555,.390,.577,.304),
        vec4(.577,.304,.582,.141), vec4(.582,.141,.597,.118),
        vec4(.595,.408,.640,.247), vec4(.640,.247,.627,.206),
        vec4(.627,.206,.561,.207), vec4(.647,.425,.688,.330),
        vec4(.688,.330,.638,.267), vec4(.707,.464,.749,.257),
        vec4(.749,.257,.707,.122), vec4(.707,.122,.643,.036),
        vec4(.731,.477,.821,.255)
    );
    for (int i = 0; i < 19; ++i) {
        vec2 b = joints[i].xy;
        vec2 d = joints[i].zw - b;
        float t = clamp(dot(p - b, d) / dot(d, d), 0.0, 1.0);
        vec2 v = p - b - t * d;
        float r = (i >= 15 ? 0.0064 : 0.0115) * (1.1 - 0.39 * t);
        float side = dot(v, normalize(vec2(-d.y, d.x))) / r;
        vec3 leg = mix(vec3(.062,.024,.021), vec3(.40,.215,.086),
                       0.80 * exp(-7.0 * (side - 0.35) * (side - 0.35)));
        if (i == 3 || i == 8 || i == 10) leg = mix(leg, vec3(.024,.026,.046), .55);
        col = mix(col, leg, 1.0 - smoothstep(r - .0016, r + .0016, length(v)));
    }

    vec2 v = p - vec2(.447,.412);
    vec2 shell = vec2(dot(v, vec2(.967,.255)), dot(v, vec2(-.255,.967))) / vec2(.216,.120);
    vec2 belly = (shell - vec2(-.03,-.38)) / vec2(1.02,.70);
    float bellyMask = 1.0 - smoothstep(.980, 1.020, length(belly));
    vec3 underside = mix(vec3(.062,.021,.022), vec3(.40,.106,.041),
                         smoothstep(-.96,-.25,belly.y) * (.80 + .20 * sin(22.0 * belly.x)));
    col = mix(col, underside, bellyMask);

    shell.y = (shell.y - .12) / 1.06;
    float bodyMask = 1.0 - smoothstep(.979, 1.018, length(shell));
    float blue = smoothstep(.32,.72,abs(shell.y + .17) + .13 * sin(5.9 * shell.x));
    vec3 wing = mix(vec3(.098,.34,.025), vec3(.013,.20,.38), blue);
    float spot = min(length((shell - vec2(-.68,-.04)) / vec2(.16,.48)),
        min(length((shell - vec2(-.21,.25)) / vec2(.21,.33)),
            length((shell - vec2(.43,.31)) / vec2(.20,.39))));
    wing = mix(wing, mix(vec3(.022,.018,.045), vec3(.053,.085,.15), smoothstep(-.2,.7,shell.y)),
               1.0 - smoothstep(.81,1.06,spot + .06 * brush));
    float wingLight = exp(-5.0 * pow(shell.y - .43 - .23 * shell.x, 2.0))
                    * smoothstep(-.93,-.40,shell.x) * (.85 + .10 * lightShift);
    wing *= (.35 + .65 * smoothstep(-.99,-.31,shell.y)) * (1.0 + .13 * brush);
    wing += vec3(.048,.15,.17) * wingLight;
    col = mix(col, wing, bodyMask);

    const vec4 plates[2] = vec4[2](vec4(.606,.501,.094,.107),vec4(.704,.480,.060,.064));
    for (int i = 0; i < 2; ++i) {
        vec2 dv = p - plates[i].xy;
        vec2 q = vec2(dot(dv,vec2(.91,-.414)), dot(dv,vec2(.414,.91))) / plates[i].zw;
        float e = length(q);
        float glintLine = q.y - .52 + .22 * q.x + .35 * q.x * q.x;
        float gloss = exp(-50.0 * glintLine * glintLine) * exp(-2.4 * q.x * q.x);
        float ref = sin(5.4 * q.y + 2.2 * q.x + .66 * brush);
        vec3 plate = mix(vec3(.024,.019,.041), vec3(.046,.30,.12), smoothstep(-.65,.85,ref));
        plate = mix(plate, vec3(.018,.13,.33), smoothstep(-.03,.55,q.y));
        plate += vec3(.065,.34,.47) * gloss * (.90 + .10 * lightShift);
        vec2 point = (q - vec2(.19,.19)) / vec2(.10,.08);
        plate += vec3(.65,.80,.75) * exp(-dot(point,point));
        if (i == 1) {
            vec2 eye = (q - vec2(.26,-.31)) / vec2(.29,.35);
            plate = mix(plate,vec3(.045,.021,.023),1.0-smoothstep(.84,1.05,length(eye)));
            vec2 shine = (eye - vec2(-.22,.35)) / vec2(.35,.33);
            plate += vec3(.71,.58,.46) * exp(-dot(shine,shine));
        }
        col = mix(col, plate, 1.0 - smoothstep(.977,1.023,e));
    }

    // Rider: ochre skin, terracotta shorts and a warm ivory shirt.
    const vec4 limbs[12] = vec4[12](
        vec4(.481,.655,.531,.653), vec4(.478,.742,.557,.685),
        vec4(.554,.687,.635,.627), vec4(.494,.803,.475,.764),
        vec4(.409,.632,.476,.644), vec4(.470,.636,.505,.639),
        vec4(.506,.632,.473,.563), vec4(.473,.567,.424,.493),
        vec4(.426,.491,.444,.454), vec4(.481,.748,.544,.699),
        vec4(.542,.699,.616,.643), vec4(.614,.646,.651,.608)
    );
    const vec2 widths[12] = vec2[12](
        vec2(.024,.018),vec2(.017,.013),vec2(.014,.007),vec2(.027,.021),
        vec2(.044,.036),vec2(.034,.025),vec2(.029,.019),vec2(.020,.012),
        vec2(.019,.012),vec2(.021,.015),vec2(.015,.009),vec2(.012,.004)
    );
    for (int i = 0; i < 12; ++i) {
        vec2 b = limbs[i].xy;
        vec2 d = limbs[i].zw - b;
        float t = clamp(dot(p - b,d) / dot(d,d),0.0,1.0);
        float r = mix(widths[i].x,widths[i].y,t);
        vec2 dv = p - b - t*d;
        float edge = length(dv);
        float crossLight = dot(dv,normalize(vec2(d.y,-d.x))) / r;
        float lit = clamp(.57 + .34 * crossLight + .11 * brush,0.0,1.0);
        vec3 paint = mix(vec3(.53,.19,.046),vec3(.97,.63,.20),lit);
        if (i < 4) paint *= vec3(.80,.73,.68);
        if (i == 4 || i == 5) {
            paint = mix(vec3(.24,.052,.026),vec3(.69,.23,.095),lit);
            paint *= .90 + .10 * sin(96.0 * p.x - 71.0 * p.y + 2.2 * crossLight);
        }
        col = mix(col,paint,1.0-smoothstep(r-.0016,r+.0016,edge));
    }

    vec2 shirtV = p - vec2(.445,.726);
    vec2 shirt = vec2(dot(shirtV,vec2(.85,-.527)),dot(shirtV,vec2(.527,.85))) / vec2(.059,.102);
    float shirtEdge = pow(abs(shirt.x + .12 * shirt.y * shirt.y), 2.5)
                    + pow(abs(shirt.y), 2.6);
    float folds = sin(16.0 * shirt.y + 4.0 * shirt.x + 1.5 * sin(5.0 * shirt.x - 3.0 * shirt.y));
    float fabric = clamp(.56 + .22 * shirt.x + .15 * folds + .11 * brush,0.0,1.0);
    vec3 cloth = mix(vec3(.28,.25,.21),vec3(.90,.85,.72),fabric);
    col = mix(col,cloth,1.0-smoothstep(.95,1.05,shirtEdge));
    vec2 sleeveV = p - vec2(.484,.765);
    vec2 sleeve = vec2(dot(sleeveV,vec2(.80,-.60)),dot(sleeveV,vec2(.60,.80))) / vec2(.045,.033);
    vec3 sleeveColor = mix(vec3(.42,.38,.32),vec3(.85,.80,.69),clamp(.57 + .36*sleeve.y + .10*brush,0.0,1.0));
    col = mix(col,sleeveColor,1.0-smoothstep(.96,1.04,length(sleeve)));

    vec2 h = p - vec2(.498,.835);
    vec2 face = vec2(dot(h,vec2(.94,-.342)),dot(h,vec2(.342,.94))) / vec2(.037,.050);
    float jaw = length(vec2(face.x*(1.0+.13*max(-face.y,0.0)),face.y));
    vec3 skin = mix(vec3(.44,.18,.071),vec3(.92,.57,.30),
                    clamp(.60 + .25 * face.x + .17 * face.y + .08 * brush,0.0,1.0));
    col = mix(col,skin,1.0-smoothstep(.96,1.04,jaw));
    vec2 nose = (p - vec2(.531,.826)) / vec2(.010,.009);
    col = mix(col,vec3(.79,.40,.186),1.0-smoothstep(.78,1.12,length(nose)));
    vec2 eyeQ = (p-vec2(.523,.842))/vec2(.007,.0026);
    col = mix(col,vec3(.19,.075,.034),1.0-smoothstep(.69,1.21,length(eyeQ)));
    vec2 mouth = (p-vec2(.526,.815))/vec2(.006,.0017);
    col = mix(col,vec3(.40,.13,.062),.75*(1.0-smoothstep(.65,1.25,length(mouth))));
    vec2 hair = (p - vec2(.482,.855)) / vec2(.047,.047);
    float fringe = -.49 + .52 * hair.x + .11 * sin(11.0 * hair.x);
    float hairMask = (1.0-smoothstep(.961,1.045,length(hair)))
                   * smoothstep(fringe-.08,fringe+.05,hair.y);
    float strands = sin(27.0 * hair.x + 4.1 * hair.y - 5.0 * hair.y * hair.y + 2.0 * sin(2.9 * hair.x));
    vec3 brown = mix(vec3(.093,.042,.019),vec3(.51,.28,.105),
                     clamp(.42+.31*hair.y+.17*strands+.08*brush,0.0,1.0));
    col = mix(col,brown,hairMask);
    vec2 ear = (p - vec2(.496,.832)) / vec2(.009,.013);
    col = mix(col,mix(vec3(.47,.20,.088),vec3(.79,.44,.22),clamp(.60+.26*ear.y,0.0,1.0)),
              1.0-smoothstep(.88,1.08,length(ear)));

    for (int i = 0; i < 2; ++i) {
        float n = float(i);
        vec2 center = i == 0 ? vec2(.205,.544) : vec2(.782,.676);
        center += vec2(.010 * sin(a + 2.2 * n), .009 * cos(a + 1.7 * n));
        vec2 q = p - center;
        q /= i == 0 ? .82 : 1.0;
        for (int j = 0; j < 4; ++j) {
            float fj = float(j);
            float side = j < 2 ? 1.0 : -1.0;
            float span = .033 * (j < 2 ? 1.0 : .70);
            vec2 axis = normalize(vec2(mod(fj,2.0)*.82-.48+.14*flutter,side));
            vec2 w = q - axis * span * .80;
            vec2 wq = vec2(dot(w,axis) / span,
                          dot(w,vec2(-axis.y,axis.x)) / (.008 + .002*cos(5.0*a+n)));
            float wm = 1.0-smoothstep(.84,1.07,length(wq));
            float veins = exp(-22.0 * abs(wq.y - .11 * sin(5.0*wq.x)));
            vec3 wingGold = mix(vec3(.73,.66,.23),vec3(.93,.84,.46),veins);
            col = mix(col,wingGold,wm*(.32+.26*veins));
        }
        float tailT = clamp((q.x+.084)/.099,0.0,1.0);
        float tailD = length(q-vec2(-.084+.099*tailT,.003*sin(3.14159265*tailT)));
        float tailR = mix(.0014,.0053,tailT);
        col = mix(col,vec3(.31,.13,.041)*( .81+.19*sin(410.0*q.x)),
                  1.0-smoothstep(tailR-.001,tailR+.001,tailD));
        vec2 head = (q-vec2(.018,-.001))/vec2(.010,.009);
        col = mix(col,vec3(.16,.096,.038),1.0-smoothstep(.86,1.14,length(head)));
        col += vec3(.57,.45,.19)*exp(-17.0*dot(head-vec2(.20,.33),head-vec2(.20,.33)));
    }

    col = max(col * (1.0 + 0.058 * brush) + vec3(tooth * .70), vec3(0.0));
    return vec4(col, 1.0);
}