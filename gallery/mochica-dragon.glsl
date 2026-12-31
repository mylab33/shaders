vec3 slStackPosition; float slStackTime;
vec4 slLayer0_material(vec3 position, vec2 uv, float time) {
    float a = 6.28318530718 * u_phase;
    float zoom = clamp(0.95 + 0.22 * uScale, 0.78, 1.035);
    vec2 p = vec2(524.0, 441.0)
           + (vec2(uv.x, 1.0 - uv.y) - 0.5) * vec2(1024.0, 768.0) / zoom;
    p -= vec2(5.0 * sin(a), 7.0 * cos(a));
    float tail = 1.0 - smoothstep(85.0, 490.0, p.x);
    p.y -= tail * (19.0 * sin(a + 0.011 * p.x) + 5.0 * sin(2.0 * a - 0.021 * p.x));
    p.x -= tail * 6.0 * cos(a + 0.009 * p.y);
    float neck = smoothstep(585.0, 826.0, p.x);
    p.y -= neck * (12.0 * sin(a - 0.8) + 2.5 * sin(2.0 * a));
    p.x -= neck * 5.0 * cos(a - 0.8);

    if (p.x < 42.0 || p.x > 1005.0 || p.y < 214.0 || p.y > 665.0) {
        return vec4(0.0);
    }

    float aa = 1.15;
    vec3 base = uPrimary;
    vec3 shade = mix(base * 0.70, uSecondary, 0.23);
    vec3 ink = mix(base * 0.065, uSecondary * 0.12, 0.27);
    vec4 art = vec4(0.0);
    vec3 c;
    float cover;

    vec2 hip[3] = vec2[3](vec2(473,514),vec2(650,493),vec2(696,480));
    vec2 knee[3] = vec2[3](vec2(488,558),vec2(629,546),vec2(713,535));
    vec2 foot[3] = vec2[3](vec2(467,603),vec2(672,615),vec2(777,587));
    for (int i = 0; i < 3; ++i) {
        float ph = a + 2.09439510239 * float(i);
        vec2 h = hip[i];
        vec2 k = knee[i] + vec2(8.0 * sin(ph), 5.0 * cos(ph));
        vec2 f = foot[i] + vec2(17.0 * sin(ph), 10.0 * cos(ph) - 3.0 * sin(2.0 * ph));
        vec2 e = k - h;
        float t = clamp(dot(p-h,e)/dot(e,e),0.0,1.0);
        float d = length(p-h-e*t) - mix(22.0,16.0,t);
        vec2 axis = normalize(e);
        vec2 q = p - h;
        float along = dot(q,axis);
        float across = dot(q,vec2(axis.y,-axis.x));
        e = f-k;
        t = clamp(dot(p-k,e)/dot(e,e),0.0,1.0);
        float shin = length(p-k-e*t) - mix(16.0,9.2,t);
        if (shin < d) {
            axis = normalize(e);
            q = p-k;
            along = length(k-h) + dot(q,axis);
            across = dot(q,vec2(axis.y,-axis.x));
        }
        d = min(d,shin);
        float scales = 1.0-smoothstep(0.19,0.54,
            abs(sin(along*0.43+0.83*cos(across*0.39))));
        c = mix(shade,ink,max(0.90*scales,smoothstep(-3.8,-0.9,d)));
        cover = 1.0-smoothstep(-aa,aa,d);
        art = mix(art,vec4(c,1.0),cover);

        vec2 dir = normalize(vec2(1.0,(i == 2 ? -0.80 : -0.12)+0.20*sin(ph)));
        vec2 up = vec2(dir.y,-dir.x);
        float toe = 100.0;
        float claw = 100.0;
        for (int j = 0; j < 5; ++j) {
            float n = float(j)-1.5;
            vec2 b = f + up * (3.2*n);
            vec2 mid = f + dir * (22.0-3.5*abs(n)) + up * (7.5*n+3.0);
            vec2 hook = mid + dir * 12.0 + up * (4.0+1.8*n);
            vec2 tip = hook + dir * 9.0 - up * 6.5;
            if (j == 4) {
                mid = f-dir*8.0-up*13.0;
                hook = f-dir*9.0-up*24.0;
                tip = f-dir*4.0-up*34.0;
            }
            e = mid-b;
            t = clamp(dot(p-b,e)/max(dot(e,e),0.01),0.0,1.0);
            toe = min(toe,length(p-b-e*t)-mix(5.7,3.2,t));
            e = hook-mid;
            t = clamp(dot(p-mid,e)/dot(e,e),0.0,1.0);
            claw = min(claw,length(p-mid-e*t)-mix(3.3,1.7,t));
            e = tip-hook;
            t = clamp(dot(p-hook,e)/dot(e,e),0.0,1.0);
            claw = min(claw,length(p-hook-e*t)-mix(1.7,0.55,t));
        }
        c = mix(base,ink,max(smoothstep(-2.6,-0.5,toe),
            0.70*(1.0-smoothstep(0.18,0.53,abs(sin(dot(p-f,dir)*0.74))))));
        art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,toe));
        art = mix(art,vec4(ink,1.0),1.0-smoothstep(-aa,aa,claw));
    }

    vec2 spine[25] = vec2[25](
        vec2(134,553),vec2(111,542),vec2(91,519),vec2(78,488),vec2(74,450),
        vec2(80,418),vec2(98,393),vec2(124,371),vec2(154,354),vec2(181,353),
        vec2(208,364),vec2(231,391),vec2(246,426),vec2(263,469),vec2(279,511),
        vec2(304,539),vec2(338,555),vec2(372,552),vec2(411,528),vec2(451,488),
        vec2(498,474),vec2(558,484),vec2(625,478),vec2(707,442),vec2(787,383)
    );
    float width[25] = float[25](
        2.0,3.7,5.6,7.4,9.0,12.0,15.5,19.0,21.0,22.0,23.5,24.0,
        27.0,30.0,35.0,38.0,41.0,42.0,40.0,36.0,34.0,37.0,40.0,33.5,24.0
    );
    float body = 10000.0;
    float ridge = 10000.0;
    float v = 0.0;
    float s = 0.0;
    float arc = 0.0;
    for (int i = 0; i < 24; ++i) {
        vec2 e = spine[i+1]-spine[i];
        float len = length(e);
        vec2 axis = e/len;
        vec2 q = p-spine[i];
        float x = dot(q,axis);
        float y = dot(q,vec2(axis.y,-axis.x));
        float t = clamp(x/len,0.0,1.0);
        float w = mix(width[i],width[i+1],t);
        float d = length(q-e*t)-w;
        if (d < body) {
            body = d;
            v = y/w;
            s = arc+len*t;
        }
        if (i >= 5 && i != 19 && i != 20 && x > -34.0 && x < len+16.0 && y > 0.0 && y < 88.0) {
            int count = i >= 21 ? 3 : 2;
            float cell = len/float(count);
            for (int j = 0; j < 3; ++j) {
                if (j < count) {
                    float n = float(j);
                    float off = (n+0.51)*cell;
                    float h = 21.0+8.0*sin(0.63*float(i)+0.91*n)
                            +11.0*smoothstep(8.0,13.0,float(i))
                            -9.0*smoothstep(13.0,18.0,float(i));
                    float z = y-mix(width[i],width[i+1],off/len)+4.8;
                    float r = clamp(z/h,0.0,1.0);
                    float lean = (0.50*cell+3.0)*r*r+5.4*r;
                    float b = (0.53*cell+1.4)*pow(1.0-r,0.76)+0.48;
                    ridge = min(ridge,max(max(-z,z-h),abs(x-off+lean)-b));
                }
            }
        }
        arc += len;
    }
    c = mix(base,ink,smoothstep(-2.8,-0.7,ridge));
    art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,ridge));

    float zig = 1.0-abs(2.0*fract((s+10.0)/57.0)-1.0);
    float band = smoothstep(-0.052,0.052,v+0.24-0.89*zig)
               * (1.0-smoothstep(0.78,0.89,v));
    float stripe = -0.37+0.15*sin(s*0.112)+0.08*sin(s*0.237+0.4);
    float stripeInk = 1.0-smoothstep(0.035,0.098,abs(v-stripe));
    vec2 m = vec2((fract((s+3.0)/42.0)-0.5)*2.45,
                  (v+0.72+0.070*sin(s*0.29))*5.1);
    float ang = atan(m.y,m.x+0.0001);
    float curls = 1.0-smoothstep(0.067,0.168,
        abs(length(m)-0.61-0.17*cos(3.0*ang+0.8)-0.085*sin(5.0*ang)));
    curls *= smoothstep(-0.99,-0.92,v)*(1.0-smoothstep(-0.53,-0.43,v));
    c = mix(base,shade,0.30*(1.0-smoothstep(-0.93,-0.28,v)));
    c = mix(c,ink,max(smoothstep(-3.7,-0.8,body),max(band,max(0.91*stripeInk,0.88*curls))));
    c = mix(ink,c,smoothstep(125.0,160.0,s+7.0*v));
    art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,body));

    if (p.x > 387.0 && p.x < 636.0 && p.y > 345.0 && p.y < 597.0) {
        vec2 root = vec2(533,378);
        float flap = 0.15*sin(a+0.8)+0.032*sin(2.0*a+0.3);
        vec2 q = root + mat2(cos(flap),-sin(flap),sin(flap),cos(flap))*(p-root);
        vec2 wing[24] = vec2[24](
            vec2(411,391),vec2(464,389),vec2(486,386),vec2(519,375),
            vec2(535,376),vec2(550,387),vec2(574,414),vec2(603,445),
            vec2(585,448),vec2(581,472),vec2(582,506),vec2(595,542),
            vec2(591,553),vec2(582,558),vec2(572,555),vec2(561,561),
            vec2(548,559),vec2(540,553),vec2(530,555),vec2(519,550),
            vec2(512,542),vec2(502,543),vec2(478,528),vec2(432,497)
        );
        float wd = 10000.0;
        bool inside = false;
        for (int i = 0; i < 24; ++i) {
            vec2 b = wing[i];
            vec2 e = wing[(i+1)%24]-b;
            vec2 z = q-b;
            wd = min(wd,length(z-e*clamp(dot(z,e)/dot(e,e),0.0,1.0)));
            if ((z.y > 0.0) != (z.y > e.y)) {
                if ((z.x*e.y < e.x*z.y) == (e.y > 0.0)) inside = !inside;
            }
        }
        wd = inside ? -wd : wd;
        if (wd < aa) {
            vec2 seamA[7] = vec2[7](vec2(477,389),vec2(485,444),vec2(506,458),
                vec2(522,474),vec2(541,482),vec2(557,488),vec2(572,491));
            vec2 seamB[7] = vec2[7](vec2(436,499),vec2(461,517),vec2(485,535),
                vec2(511,544),vec2(534,555),vec2(555,560),vec2(574,557));
            float fan = 1000.0;
            for (int i = 0; i < 7; ++i) {
                vec2 b = seamA[i];
                vec2 e = seamB[i]-b;
                float t = clamp(dot(q-b,e)/dot(e,e),0.0,1.0);
                fan = min(fan,length(q-b-e*t-vec2(7.5*sin(3.14159265*t),0.0))-1.20);
            }
            float t = clamp((q.x-446.0)/137.0,0.0,1.0);
            float row = 448.0+49.0*sin(1.52*t)+3.1*cos(14.0*3.14159265*t);
            float row2 = row+36.0-6.0*t+2.0*sin(14.0*3.14159265*t);
            float seams = min(fan,min(abs(q.y-row),abs(q.y-row2))-1.28);
            float shoulder = 467.0-0.0066*(q.y-391.0)*(q.y-391.0);
            float panel = (1.0-smoothstep(shoulder-1.0,shoulder+1.0,q.x))
                        * (1.0-smoothstep(446.0,451.0,q.y));
            vec2 wh = q-vec2(570.0,435.0);
            float wAngle = atan(wh.y,wh.x+0.0001);
            float whorl = abs(length(wh)-7.1-1.2*wAngle)-1.18;
            seams = min(seams,max(whorl,length(wh)-11.0));
            c = mix(base,shade,0.45*smoothstep(450.0,562.0,q.y));
            c = mix(c,ink,max(max(panel,smoothstep(-3.6,-0.7,wd)),1.0-smoothstep(-aa,aa,seams)));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,wd));
        }
    }

    if (p.x > 708.0 && p.y < 529.0) {
        vec2 crest[9] = vec2[9](vec2(733,385),vec2(749,350),vec2(753,320),
            vec2(765,292),vec2(788,270),vec2(816,253),vec2(850,243),
            vec2(810,270),vec2(786,356));
        float crestD = 1000.0;
        for (int i = 0; i < 8; ++i) {
            vec2 b = crest[i];
            vec2 e = crest[i+1]-b;
            float t = clamp(dot(p-b,e)/dot(e,e),0.0,1.0);
            float w = i == 7 ? mix(4.0,18.0,t) : mix(2.3,13.5,smoothstep(244.0,356.0,b.y+e.y*t));
            crestD = min(crestD,length(p-b-e*t)-w);
        }
        vec2 quillA[12] = vec2[12](vec2(745,367),vec2(746,346),vec2(751,324),
            vec2(757,304),vec2(772,283),vec2(789,270),vec2(805,260),vec2(821,252),
            vec2(817,269),vec2(806,285),vec2(800,310),vec2(795,334));
        vec2 quillB[12] = vec2[12](vec2(724,331),vec2(728,307),vec2(738,286),
            vec2(747,265),vec2(769,249),vec2(787,242),vec2(808,235),vec2(842,239),
            vec2(840,254),vec2(827,277),vec2(822,298),vec2(816,318));
        float quill = 1000.0;
        for (int i = 0; i < 12; ++i) {
            vec2 b = quillA[i];
            vec2 e = quillB[i]+vec2(4.5*sin(a+0.28*float(i)),0.0)-b;
            float t = clamp(dot(p-b,e)/dot(e,e),0.0,1.0);
            vec2 bend = vec2(e.y,-e.x)*0.18*sin(3.14159265*t);
            quill = min(quill,length(p-b-e*t-bend)-mix(5.5,0.48,t));
        }
        c = mix(base,ink,smoothstep(-3.1,-0.5,quill));
        art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,quill));
        vec2 dots[13] = vec2[13](vec2(749,353),vec2(768,348),vec2(760,335),
            vec2(778,331),vec2(765,320),vec2(780,315),vec2(772,306),
            vec2(784,298),vec2(778,289),vec2(792,286),vec2(785,278),
            vec2(800,271),vec2(796,314));
        float spot = 1000.0;
        for (int i = 0; i < 13; ++i) {
            spot = min(spot,abs(length(p-dots[i])-2.4)-0.88);
        }
        c = mix(base,ink,max(smoothstep(-3.6,-0.65,crestD),1.0-smoothstep(-aa,aa,spot)));
        art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,crestD));

        vec2 hornA[4] = vec2[4](vec2(850,359),vec2(860,361),vec2(919,393),vec2(944,396));
        vec2 hornB[4] = vec2[4](vec2(841,303),vec2(889,317),vec2(923,352),vec2(947,357));
        for (int i = 0; i < 4; ++i) {
            float n = float(i);
            vec2 b = hornA[i];
            vec2 tip = hornB[i]+vec2(4.0*sin(a+0.7*n),2.5*cos(a+n));
            vec2 e = tip-b;
            float t = clamp(dot(p-b,e)/dot(e,e),0.0,1.0);
            float stem = length(p-b-e*t)-(i<2 ? 5.0 : 3.5);
            c = mix(base,ink,smoothstep(-2.8,-0.6,stem));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,stem));
            vec2 k = p-tip;
            float bead = length(k/vec2(1.0,1.04))-(i<2 ? 17.5 : 10.5);
            float bnd = k.y-(i==1 ? 0.44*k.x : -0.04*k.x)-2.0;
            float stripes = (1.0-smoothstep(2.7,3.6,abs(bnd)))*smoothstep(0.4,1.25,abs(bnd));
            stripes *= 1.0-smoothstep(-3.6,-1.1,bead);
            art = mix(art,vec4(mix(ink,base,stripes),1.0),1.0-smoothstep(-aa,aa,bead));
        }

        float beard = 1000.0;
        for (int i = 0; i < 8; ++i) {
            float n = float(i);
            vec2 b = vec2(790.0+13.6*n,438.0+7.8*n);
            vec2 dir = normalize(vec2(-1.0+0.074*n,0.44+0.080*n+0.18*sin(a+0.42*n)));
            vec2 q = p-b;
            vec2 k = vec2(dot(q,dir)-10.0,dot(q,vec2(-dir.y,dir.x)));
            beard = min(beard,(length(k/vec2(15.0-0.44*n,5.1))-1.0)*5.1);
        }
        c = mix(shade,ink,smoothstep(-2.7,-0.6,beard));
        art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,beard));

        if (p.x > 867.0) {
            vec2 curlA[4] = vec2[4](vec2(936,401),vec2(929,414),vec2(898,454),vec2(881,470));
            vec2 curlB[4] = vec2[4](vec2(977,409),vec2(969,432),vec2(954,462),vec2(940,497));
            float tendril = 1000.0;
            for (int i = 0; i < 4; ++i) {
                float n = float(i);
                vec2 b = curlA[i];
                vec2 center = curlB[i]+vec2(5.0*sin(a+0.88*n),5.4*cos(a+0.63*n));
                float r = i == 3 ? 15.0 : 10.0;
                float startAngle = i < 2 ? 1.57079633 : -1.57079633;
                vec2 start = center+vec2(0.0,i<2 ? r : -r);
                vec2 last = b;
                for (int j = 1; j <= 14; ++j) {
                    vec2 q;
                    if (j <= 4) {
                        float t = 0.25*float(j);
                        q = mix(b,start,t)+vec2(0.0,(i<2 ? 7.0 : -4.0)*sin(3.14159265*t));
                    } else {
                        float t = 0.10*float(j-4);
                        float angle = startAngle-5.7*t;
                        q = center+vec2(cos(angle),sin(angle))*mix(r,1.4,t);
                    }
                    vec2 e = q-last;
                    float t = clamp(dot(p-last,e)/max(dot(e,e),0.01),0.0,1.0);
                    float w = mix(i<2 ? 5.7 : 4.2,0.80,(float(j)-1.0+t)/14.0);
                    tendril = min(tendril,length(p-last-e*t)-w);
                    last = q;
                }
            }
            c = mix(base,ink,smoothstep(-2.35,-0.50,tendril));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,tendril));
        }

        if (p.y > 334.0 && p.y < 507.0 && p.x < 965.0) {
            vec2 face[27] = vec2[27](
                vec2(725,398),vec2(748,370),vec2(774,348),vec2(802,343),vec2(828,348),
                vec2(852,363),vec2(865,374),vec2(890,381),vec2(920,388),vec2(948,390),
                vec2(958,396),vec2(955,406),vec2(941,416),vec2(921,419),vec2(900,414),
                vec2(880,408),vec2(855,404),vec2(837,410),vec2(826,424),vec2(828,439),
                vec2(842,455),vec2(867,473),vec2(895,494),vec2(874,489),vec2(843,474),
                vec2(812,455),vec2(774,432)
            );
            float fd = 1000.0;
            bool inside = false;
            for (int i = 0; i < 27; ++i) {
                vec2 b = face[i];
                vec2 e = face[(i+1)%27]-b;
                vec2 q = p-b;
                fd = min(fd,length(q-e*clamp(dot(q,e)/dot(e,e),0.0,1.0)));
                if ((q.y>0.0) != (q.y>e.y)) {
                    if ((q.x*e.y < e.x*q.y) == (e.y>0.0)) inside = !inside;
                }
            }
            fd = inside ? -fd : fd;

            vec2 mp = p-vec2(854,426);
            mp.y -= 4.1*sin(a+1.1)*smoothstep(0.0,65.0,mp.x)*smoothstep(-8.0,31.0,mp.y);
            vec2 mouth[12] = vec2[12](
                vec2(-23,-5),vec2(-11,-13),vec2(6,-14),vec2(27,-9),vec2(53,2),
                vec2(71,1),vec2(60,11),vec2(52,29),vec2(40,56),vec2(17,39),
                vec2(-4,22),vec2(-19,9)
            );
            float md = 1000.0;
            inside = false;
            for (int i = 0; i < 12; ++i) {
                vec2 b = mouth[i];
                vec2 e = mouth[(i+1)%12]-b;
                vec2 q = mp-b;
                md = min(md,length(q-e*clamp(dot(q,e)/dot(e,e),0.0,1.0)));
                if ((q.y>0.0) != (q.y>e.y)) {
                    if ((q.x*e.y < e.x*q.y) == (e.y>0.0)) inside = !inside;
                }
            }
            md = inside ? -md : md;
            float bite = mp.y-0.44*mp.x+1.4*sin(0.12*mp.x);
            float gaps = smoothstep(0.27,0.58,abs(sin(0.33*(mp.x+0.55*mp.y))));
            float teeth = gaps*smoothstep(2.0,3.7,abs(bite))
                        *(1.0-smoothstep(-6.2,-2.8,md))
                        *(1.0-smoothstep(46.0,59.0,mp.x));
            c = mix(ink,base,0.91*teeth);
            c = mix(c,shade,0.83*(1.0-smoothstep(0.65,2.1,abs(md-1.1))));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,md-3.0));

            float dx = p.x-802.0;
            float h = p.y-(357.0+0.0092*dx*dx+0.10*dx);
            float bands = smoothstep(-1.0,1.0,h)*(1.0-smoothstep(4.8,6.7,h));
            bands = max(bands,smoothstep(9.0,11.0,h)*(1.0-smoothstep(24.5,27.0,h)));
            bands = max(bands,smoothstep(29.0,31.0,h)*(1.0-smoothstep(33.4,35.0,h)));
            bands *= 1.0-smoothstep(843.0,868.0,p.x);
            float hatch = (1.0-smoothstep(0.22,0.58,
                abs(sin((p.x-861.0)*0.49+0.58*sin(p.y*0.60)))))
                *smoothstep(861.0,872.0,p.x)*(1.0-smoothstep(928.0,937.0,p.x))
                *(1.0-smoothstep(401.0,408.0,p.y));
            vec2 nose = (p-vec2(944.0,398.8))/vec2(1.0,0.83);
            float noseD = min(abs(length(nose)-4.6)-1.07,length(nose-vec2(0.8,0.0))-1.30);
            float accent = 1.0-smoothstep(-aa,aa,noseD);
            c = mix(base,shade,0.26*smoothstep(399.0,475.0,p.y));
            c = mix(c,ink,max(smoothstep(-3.5,-0.65,fd),max(bands,max(0.92*hatch,accent))));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,fd));

            vec2 eye = p-vec2(847.0,366.5);
            eye = mat2(0.961,0.276,-0.276,0.961)*eye;
            float ed = (length(eye/vec2(14.0,20.0))-1.0)*14.0;
            float pupil = (length((eye-vec2(0.8,-0.3))/vec2(8.5,13.4))-1.0)*8.5;
            float glint = length(eye-vec2(-1.4,-5.2))-1.8;
            c = mix(base,ink,max(smoothstep(-3.4,-0.60,ed),1.0-smoothstep(-aa,aa,pupil)));
            c = mix(c,base,0.66*(1.0-smoothstep(-aa,aa,glint)));
            art = mix(art,vec4(c,1.0),1.0-smoothstep(-aa,aa,ed));
        }
    }

    return art.a > 0.0 ? vec4(art.rgb/art.a,art.a) : vec4(0.0);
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