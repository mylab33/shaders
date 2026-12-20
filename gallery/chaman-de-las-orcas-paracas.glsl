vec4 material(vec3 position, vec2 uv, float time) {
    float phase = 6.28318530718 * u_phase;
    float sway = sin(phase);
    float glint = 0.5 + 0.5 * cos(2.0 * phase);
    vec2 p = (uv - vec2(0.5)) / max(uScale, 0.01);
    p.x *= 0.84;
    p.x -= 0.004 * sway * (p.y + 0.5);
    p.y += 0.5;

    vec3 ink = uPrimary * vec3(.080,.065,.071);
    vec3 gold = uPrimary * vec3(.88,.53,.065);
    vec3 ochre = uPrimary * vec3(.79,.31,.095);
    vec3 red = uPrimary * vec3(.49,.073,.095);
    vec3 blue = uPrimary * vec3(.105,.17,.35);
    vec3 cream = mix(uPrimary, vec3(.91,.83,.64), .45);
    vec3 slate = mix(ink, blue, .52);
    vec4 acc = vec4(0.0);

    for (int layer = 0; layer < 16; ++layer) {
        vec2 q = p;
        vec2 v[14];
        int n = 0;
        float trim = .005;
        vec3 col = ink;
        vec3 edge = gold;

        if (layer == 0) {
            q.x = abs(q.x);
            n = 14;
            v[0]=vec2(.205,.690); v[1]=vec2(.294,.727);
            v[2]=vec2(.303,.854); v[3]=vec2(.268,.879);
            v[4]=vec2(.244,.886); v[5]=vec2(.249,.909);
            v[6]=vec2(.325,.920); v[7]=vec2(.392,.903);
            v[8]=vec2(.361,.865); v[9]=vec2(.385,.744);
            v[10]=vec2(.371,.619); v[11]=vec2(.314,.581);
            v[12]=vec2(.247,.596); v[13]=vec2(.193,.640);
            col = p.x < 0.0 ? blue : red;
            if (mod(floor(q.y * 37.0) + floor(q.x * 23.0), 4.0) < 2.0 && q.y < .853) col = gold;
            float eye = length((q-vec2(.324,.888))*vec2(1.0,1.2));
            if (eye < .019) col = eye < .008 ? ink : cream;
        } else if (layer == 1) {
            q.x = abs(q.x);
            n = 13;
            v[0]=vec2(.299,.603); v[1]=vec2(.346,.577);
            v[2]=vec2(.341,.536); v[3]=vec2(.393,.488);
            v[4]=vec2(.349,.479); v[5]=vec2(.373,.434);
            v[6]=vec2(.357,.381); v[7]=vec2(.366,.270);
            v[8]=vec2(.331,.158); v[9]=vec2(.279,.110);
            v[10]=vec2(.304,.271); v[11]=vec2(.300,.416);
            v[12]=vec2(.252,.522);
            col = p.x < 0.0 ? slate : ochre;
            if (mod(floor(q.y * 34.0), 4.0) == 0.0) col = red;
            if (q.x > .333 && q.y < .461) col = gold;
            float eye = length(q - vec2(.306,.549));
            if (eye < .016) col = eye < .007 ? ink : cream;
        } else if (layer == 2) {
            q.x = abs(q.x);
            n = 11;
            v[0]=vec2(.235,.145); v[1]=vec2(.286,.162);
            v[2]=vec2(.336,.145); v[3]=vec2(.383,.162);
            v[4]=vec2(.363,.108); v[5]=vec2(.377,.061);
            v[6]=vec2(.296,.073); v[7]=vec2(.252,.054);
            v[8]=vec2(.258,.093); v[9]=vec2(.217,.109);
            v[10]=vec2(.243,.119);
            col = ink;
            if (q.y > .121 && q.x < .310) col = mod(floor(q.x * 105.0), 2.0) == 0.0 ? gold : red;
            float eye = length((q-vec2(.320,.112))*vec2(1.0,1.12));
            if (eye < .019) col = eye < .008 ? ink : cream;
        } else if (layer == 3) {
            q.x = abs(q.x);
            n = 9;
            v[0]=vec2(.022,.269); v[1]=vec2(.117,.271);
            v[2]=vec2(.120,.192); v[3]=vec2(.101,.120);
            v[4]=vec2(.108,.060); v[5]=vec2(.089,.040);
            v[6]=vec2(.011,.041); v[7]=vec2(.014,.074);
            v[8]=vec2(.043,.143);
            col = ochre;
            if (abs(q.y-.098) < .003 || abs(q.y-.110) < .003) col = ink;
            if (q.x < .026 && q.y < .072) col = cream;
        } else if (layer == 4) {
            q.x = abs(q.x);
            n = 12;
            v[0]=vec2(.123,.519); v[1]=vec2(.189,.510);
            v[2]=vec2(.224,.465); v[3]=vec2(.244,.385);
            v[4]=vec2(.274,.397); v[5]=vec2(.291,.382);
            v[6]=vec2(.288,.355); v[7]=vec2(.256,.328);
            v[8]=vec2(.217,.331); v[9]=vec2(.190,.360);
            v[10]=vec2(.166,.433); v[11]=vec2(.117,.459);
            col = ochre;
            if (abs(q.y-(.378+.16*(q.x-.205))) < .003 && q.x < .242) col = ink;
            if (abs(q.y-(.391+.16*(q.x-.205))) < .003 && q.x < .237) col = ink;
            if (q.x > .268 && mod(floor((q.y-q.x*.2)*153.0), 2.0) == 0.0) col = cream;
        } else if (layer == 5) {
            n = 8;
            v[0]=vec2(-.147,.537); v[1]=vec2(.147,.537);
            v[2]=vec2(.174,.454); v[3]=vec2(.154,.306);
            v[4]=vec2(.192,.245); v[5]=vec2(-.192,.245);
            v[6]=vec2(-.154,.306); v[7]=vec2(-.174,.454);
            col = ink;
            if (q.y < .307) col = q.y > .288 ? slate :
                (mod(floor((q.x+.20)*31.0),2.0) == 0.0 ? red : gold);
            if (q.y > .307 && q.y < .363 && mod(q.x+.025,.064) < .019) col = gold;
            float cord = abs(abs(q.x)-(.013+.95*(q.y-.482)));
            if (q.y > .482) col = mix(col,gold,1.0-smoothstep(.0018,.0038,cord));
        } else if (layer == 6) {
            q.x = abs(q.x);
            n = 14;
            v[0]=vec2(.042,.905); v[1]=vec2(.092,.890);
            v[2]=vec2(.188,.843); v[3]=vec2(.240,.796);
            v[4]=vec2(.253,.775); v[5]=vec2(.251,.710);
            v[6]=vec2(.206,.656); v[7]=vec2(.150,.631);
            v[8]=vec2(.108,.683); v[9]=vec2(.145,.718);
            v[10]=vec2(.178,.749); v[11]=vec2(.176,.780);
            v[12]=vec2(.127,.821); v[13]=vec2(.056,.865);
            vec2 d = vec2(q.x-.036,(q.y-.779)*1.45);
            float r = length(d);
            col = p.x < 0.0 ? blue : red;
            if (r > .100 && q.x > .049) col = gold;
            if (r > .116 && r < .164 && q.x > .063) {
                col = mod(floor((d.y+.22)*27.0),5.0) == 1.0 ? cream : ink;
            }
            if (r > .174 && q.x > .12) col = p.x < 0.0 ? red : cream;
            if (q.y > .788 && q.x < .116 && abs(q.y-(.891-.49*q.x)) < .006) col = gold;
        } else if (layer == 7) {
            n = 12;
            v[0]=vec2(-.139,.715); v[1]=vec2(-.094,.737);
            v[2]=vec2(.0,.699); v[3]=vec2(.094,.737);
            v[4]=vec2(.139,.715); v[5]=vec2(.147,.607);
            v[6]=vec2(.172,.557); v[7]=vec2(.102,.575);
            v[8]=vec2(.053,.536); v[9]=vec2(-.053,.536);
            v[10]=vec2(-.102,.575); v[11]=vec2(-.172,.557);
            col = q.x < 0.0 ? blue : red;
            if (abs(q.x) > .114) col = q.x < 0.0 ? red : cream;
            if (q.y < .598 && abs(q.x) < .049) col = gold;
            vec2 e = abs(vec2(abs(q.x)-.080,q.y-.642));
            if (e.x < .027 && e.y < .021) col = ink;
            if (e.x < .015 && e.y < .012 && e.x > .003) col = cream;
            vec2 m = vec2(q.x,q.y-.564);
            float mouth = length(m/vec2(.041,.011));
            float aperture = 1.0-smoothstep(.90,1.04,mouth);
            float cell = (m.x+.040)/.016;
            float toothX = abs(fract(cell)-.5);
            float upper = 1.0-mod(floor(cell),2.0);
            float toothY = mix(-m.y,m.y,upper);
            float tooth = (1.0-smoothstep(.30,.40,toothX))*smoothstep(-.0008,.0014,toothY);
            col = mix(col,mix(ink,cream,tooth),aperture);
        } else if (layer == 8) {
            n = 6;
            v[0]=vec2(.0,.696); v[1]=vec2(.032,.666);
            v[2]=vec2(.017,.637); v[3]=vec2(.029,.596);
            v[4]=vec2(-.029,.596); v[5]=vec2(-.017,.637);
            col = gold;
            edge = ochre;
            trim = .003;
        } else if (layer == 9) {
            n = 3;
            v[0]=vec2(-.308,.383); v[1]=vec2(-.250,.385);
            v[2]=vec2(-.283,.455);
            col = q.x < -.282 ? cream : slate;
            if (q.x < -.282) col = mix(col,vec3(.94,.88,.73),.19*glint);
            trim = .004;
        } else if (layer == 10) {
            n = 12;
            v[0]=vec2(-.296,.388); v[1]=vec2(-.274,.388);
            v[2]=vec2(-.275,.341); v[3]=vec2(-.261,.323);
            v[4]=vec2(-.242,.317); v[5]=vec2(-.254,.301);
            v[6]=vec2(-.279,.298); v[7]=vec2(-.292,.277);
            v[8]=vec2(-.300,.295); v[9]=vec2(-.318,.288);
            v[10]=vec2(-.311,.315); v[11]=vec2(-.295,.337);
            col = slate;
            if (q.y > .342) col = mod(floor(q.y*152.0),2.0) == 0.0 ? cream : ochre;
            if (length((q-vec2(-.273,.316))*vec2(1.0,1.55)) < .014) col = cream;
            if (length(q-vec2(-.262,.307)) < .0035) col = ink;
            trim = .003;
        } else if (layer == 11) {
            n = 5;
            v[0]=vec2(-.289,.369); v[1]=vec2(-.268,.375);
            v[2]=vec2(-.251,.362); v[3]=vec2(-.265,.347);
            v[4]=vec2(-.287,.350);
            col = ochre;
            if (q.x < -.279 && mod(floor(q.y*225.0),2.0) == 0.0) col = cream;
            trim = .0025;
        } else if (layer == 12) {
            q.x -= .009*sway*clamp((.361-q.y)*8.0,0.0,1.0);
            n = 6;
            v[0]=vec2(.269,.381); v[1]=vec2(.289,.368);
            v[2]=vec2(.288,.345); v[3]=vec2(.272,.292);
            v[4]=vec2(.265,.292); v[5]=vec2(.280,.366);
            col = gold;
            edge = ink;
            trim = .0025;
        } else if (layer == 13) {
            q.x -= .009*sway*clamp((.361-q.y)*8.0,0.0,1.0);
            n = 10;
            v[0]=vec2(.265,.304); v[1]=vec2(.279,.292);
            v[2]=vec2(.306,.282); v[3]=vec2(.309,.249);
            v[4]=vec2(.298,.222); v[5]=vec2(.280,.212);
            v[6]=vec2(.249,.216); v[7]=vec2(.229,.232);
            v[8]=vec2(.226,.265); v[9]=vec2(.238,.286);
            col = slate;
            if (q.y < .274) col = mix(ink,ochre,.47);
            vec2 e = vec2(abs(q.x-.268)-.018,q.y-.258);
            if (length(e*vec2(1.0,1.42)) < .007) col = cream;
            if (length(e*vec2(1.0,1.42)) < .003) col = ink;
            float mx = q.x-.268;
            float my = q.y-(.232+4.0*mx*mx);
            if (abs(mx) < .024 && abs(my) < .003) col = ink;
            if (abs(mx) < .022 && abs(my) < .007 &&
                abs(mod(mx+.0035+.30*my,.007)-.0035) < .00125) col = cream;
            trim = .004;
        } else if (layer == 14) {
            n = 5;
            v[0]=vec2(.263,.382); v[1]=vec2(.281,.389);
            v[2]=vec2(.293,.378); v[3]=vec2(.287,.361);
            v[4]=vec2(.267,.358);
            col = ochre;
            if (q.x > .279 && mod(floor((q.y-.4*q.x)*209.0),2.0) == 0.0) col = cream;
            trim = .0025;
        } else {
            n = 12;
            v[0]=vec2(-.030,.493); v[1]=vec2(.030,.493);
            v[2]=vec2(.030,.481); v[3]=vec2(.020,.477);
            v[4]=vec2(.021,.465); v[5]=vec2(.045,.445);
            v[6]=vec2(.046,.424); v[7]=vec2(.027,.407);
            v[8]=vec2(-.027,.407); v[9]=vec2(-.046,.424);
            v[10]=vec2(-.045,.445); v[11]=vec2(p.x < 0.0 ? -.021 : -.020,.465);
            col = mix(red,ochre,.57);
            float band = abs(q.y-(.435+2.7*q.x*q.x));
            col = mix(col,ochre,1.0-smoothstep(.004,.006,band));
            col = mix(col,gold,1.0-smoothstep(.0012,.0028,abs(band-.005)));
            float opening = length((q-vec2(0.0,.486))/vec2(.023,.0038));
            col = mix(col,ink,1.0-smoothstep(.78,1.15,opening));
            trim = .0032;
        }

        float dist2 = 2.0;
        bool inside = false;
        vec2 a = v[n-1];
        for (int j = 0; j < 14; ++j) {
            if (j >= n) break;
            vec2 b = v[j];
            vec2 ab = b-a;
            vec2 aq = q-a;
            vec2 delta = aq-ab*clamp(dot(aq,ab)/max(dot(ab,ab),1e-8),0.0,1.0);
            dist2 = min(dist2,dot(delta,delta));
            if ((a.y > q.y) != (b.y > q.y)) {
                if (q.x < a.x + (q.y-a.y)*ab.x/ab.y) inside = !inside;
            }
            a = b;
        }
        float sd = sqrt(dist2)*(inside ? -1.0 : 1.0);
        float alpha = 1.0-smoothstep(-.0017,.0017,sd);
        vec3 rgb = mix(col,edge,smoothstep(-trim-.0014,-trim+.0014,sd));
        acc = vec4(rgb*alpha,alpha)+acc*(1.0-alpha);
    }

    vec2 thread = p*vec2(287.0,370.0);
    float warp = cos(6.28318530718*thread.x);
    float weft = cos(6.28318530718*thread.y);
    float weave = .95 + .042*warp + .033*weft + .024*warp*weft
        + .016*sin(6.28318530718*(thread.y*.19+thread.x*.027));
    vec3 rgb = acc.rgb*(weave/max(acc.a,1e-6));
    return vec4(clamp(rgb,0.0,1.0),acc.a);
}