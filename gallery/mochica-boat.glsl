vec3 slStackPosition; float slStackTime;
vec4 slLayer0_material(vec3 position, vec2 uv, float time) {
    float phase = 6.28318530718 * u_phase;
    float s = sin(phase);
    float c = cos(phase);
    vec2 scene = vec2(.552 + (uv.x - .5) * .998, .021 + .759 * (1.0 - uv.y));
    vec2 p = scene - vec2(.007 * c, .012 * s);
    float tilt = .038 * sin(phase + .55);
    vec2 pivot = vec2(.529, .407);
    p = pivot + mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * (p - pivot);

    float aa = .00125;
    float grain = sin(601.0*p.x + 97.0*p.y) * sin(533.0*p.y - 53.0*p.x)
                + .43*sin(1271.0*p.x + 819.0*p.y);
    vec3 paper = uPrimary * vec3(1.02,.973,.895) * (.968 + .023*grain);
    vec3 shade = paper * vec3(.77,.74,.69);
    vec3 ink = mix(uPrimary * vec3(.12,.108,.092), uSecondary * .20, .28);
    ink *= 1.0 + .033*grain;
    vec3 water = mix(uPrimary * .16, uSecondary, .46);
    vec4 dst = vec4(0.0);
    float a;

    
    for (int i=0; i<4; ++i) {
        float k = float(i);
        vec2 q = scene - vec2(.517 + .024*sin(2.9*k) + .009*cos(phase+k),
                              .574 + .030*k + .004*sin(phase+1.2*k));
        float span = .323 - .048*k;
        float taper = 1.0-smoothstep(span*.62, span, abs(q.x));
        float wave = .0055*sin(19.0*q.x+1.4*k+.40*s)
                   + .0025*sin(37.0*q.x-1.7*k+.35*c);
        float broken = smoothstep(-.48,.20,cos(27.0*q.x+2.2*k+.34*c));
        a = (1.0-smoothstep(.0006,.0030,abs(q.y-wave))) * taper * broken
          * (.49-.058*k);
        dst = vec4(water*a,a) + dst*(1.0-a);
    }

    
    vec2 rope[15] = vec2[15](
        vec2(.644,.143),vec2(.670,.161),vec2(.704,.166),vec2(.744,.153),
        vec2(.790,.155),vec2(.828,.169),vec2(.852,.191),vec2(.864,.224),
        vec2(.866,.265),vec2(.853,.314),vec2(.831,.369),vec2(.821,.410),
        vec2(.830,.442),vec2(.851,.468),vec2(.884,.473)
    );
    vec2 r = p;
    r.x -= .005*sin(phase+8.0*p.y)*smoothstep(.67,.89,p.x);
    float dr = 1.0, along = 0.0, rt = 0.0, rc = 0.0;
    for (int i=0; i<14; ++i) {
        vec2 v=rope[i+1]-rope[i], w=r-rope[i];
        float l=length(v), t=clamp(dot(w,v)/dot(v,v),0.0,1.0);
        float d=length(w-v*t);
        if (d<dr) {
            dr=d;
            rt=along+t*l;
            rc=(v.x*w.y-v.y*w.x)/l;
        }
        along+=l;
    }
    float braid=1.0-smoothstep(.05,.15,abs(fract(rt*61.0+rc*55.0)-.5));
    a=1.0-smoothstep(.0055-aa,.0055+aa,dr);
    dst=vec4(mix(paper,ink,max(braid,smoothstep(.0031,.0048,dr)))*a,a)+dst*(1.0-a);

    
    if (p.x>.335 && p.x<.704 && p.y<.443) {
        vec2 poly[22]=vec2[22](
            vec2(.402,.149),vec2(.429,.157),vec2(.414,.200),vec2(.415,.221),
            vec2(.445,.203),vec2(.475,.219),vec2(.510,.231),vec2(.547,.225),
            vec2(.574,.202),vec2(.595,.181),vec2(.616,.131),vec2(.636,.121),
            vec2(.657,.140),vec2(.635,.189),vec2(.603,.255),vec2(.571,.263),
            vec2(.555,.298),vec2(.553,.319),vec2(.474,.310),vec2(.439,.275),
            vec2(.399,.250),vec2(.383,.204)
        );
        float d=1.0;
        bool inside=false;
        for (int i=0;i<22;++i) {
            vec2 u=poly[i], v=poly[(i+1)%22]-u, w=p-u;
            d=min(d,length(w-v*clamp(dot(w,v)/dot(v,v),0.0,1.0)));
            if ((u.y>p.y)!=(u.y+v.y>p.y)) {
                if (w.x<v.x*w.y/v.y) inside=!inside;
            }
        }
        d=inside ? -d : d;
        float cuffL=1.0-smoothstep(.013,.017,abs(p.y-.176-.52*(p.x-.409)));
        float cuffR=1.0-smoothstep(.014,.018,abs(p.y-.175-.63*(p.x-.630)));
        float belt=1.0-smoothstep(.005,.008,abs(p.y-.289-.12*(p.x-.48)+1.8*(p.x-.52)*(p.x-.52)));
        float marks=max(cuffL*(1.0-smoothstep(.020,.029,abs(p.x-.407))),
                        cuffR*(1.0-smoothstep(.023,.034,abs(p.x-.630))));
        marks=max(marks,max(belt,smoothstep(-.004,-.0015,d)));
        a=1.0-smoothstep(-aa,aa,d);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);

        float z=p.y-.304;
        float skirt=max(max(-z,p.y-.389-.16*(p.x-.52)),abs(p.x-.521-.29*z)-(.072+.23*z));
        float pleat=fract((p.x+.42*z)*21.0);
        marks=max(smoothstep(-.0035,-.0014,skirt),1.0-smoothstep(.43,.52,pleat));
        a=1.0-smoothstep(-aa,aa,skirt);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);

        for(int i=0;i<2;++i) {
            float k=float(i);
            vec2 b=p-vec2(.374+.004*k,.257+.026*k);
            b.y-=.14*(1.0-2.0*k)*b.x;
            float strip=max(abs(b.y)-.010,max(-b.x,b.x-.100));
            float tip=(length((b-vec2(-.003,-.003))/vec2(.024,.013))-1.0)*.013;
            float bd=min(strip,tip);
            float spot=length(vec2((fract((b.x-.013)*37.0)-.5)/37.0,b.y));
            marks=max(smoothstep(-.0035,-.0012,bd),1.0-smoothstep(.003,.005,spot));
            a=1.0-smoothstep(-aa,aa,bd);
            dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);
        }

        vec2 h=p-vec2(.544,.142);
        float dome=(length((h-vec2(-.003,-.023))/vec2(.043,.039))-1.0)*.038;
        float profile=max(max(-h.x-.035,h.x-(.044+.004*sin(275.0*h.y))),abs(h.y-.008)-.044);
        float neck=length((h-vec2(.014,.046))*vec2(1.0,1.65))-.026;
        float head=min(dome,min(profile,neck));
        float bands=0.0;
        for(int i=0;i<2;++i) {
            float side=2.0*float(i)-1.0;
            vec2 b=vec2(side*(h.x+.005)-.036,h.y+.063);
            b=mat2(.77,-.638,.638,.77)*b;
            float horn=max(abs(b.x)-.012,abs(b.y)-.025);
            head=min(head,horn);
            bands=max(bands,(1.0-smoothstep(.0013,.0030,abs(b.y+.008)))*
                            (1.0-smoothstep(.009,.012,abs(b.x))));
        }
        float cheek=(1.0-smoothstep(.008,.011,h.x-.11*h.y))*smoothstep(-.021,-.017,h.y);
        float eye=length((h-vec2(.018,-.008))*vec2(1.0,1.78));
        float eyeFill=1.0-smoothstep(.013,.016,eye);
        float pupil=1.0-smoothstep(.004,.006,length(h-vec2(.018,-.008)));
        float mouth=h.y-(.021-.26*(h.x-.025)+.004*sin(340.0*h.x));
        float muzzle=(1.0-smoothstep(.0016,.0032,abs(mouth)))*smoothstep(.009,.019,h.x);
        float throat=(1.0-smoothstep(.06,.17,abs(fract((h.y+.15*h.x)*103.0)-.5)))*
                     smoothstep(.028,.033,h.y)*smoothstep(.006,.020,h.x);
        float helmet=1.0-smoothstep(.0013,.0027,abs(h.y+.018+.11*h.x));
        marks=max(max(bands,helmet),max(muzzle,throat));
        marks=max(marks,max(smoothstep(-.0033,-.0013,head),mix(cheek,pupil,eyeFill)));
        a=1.0-smoothstep(-aa,aa,head);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);

        float chain=1.0, rings=1.0;
        for(int i=0;i<8;++i) {
            float t=float(i)/7.0;
            vec2 q=p-vec2(mix(.422,.608,t),.151+.094*sin(3.14159265*t));
            float d0=length(q*vec2(1.0,2.2));
            chain=min(chain,d0-.0155);
            rings=min(rings,abs(d0-.0108)-.0013);
        }
        vec2 pendant=p-vec2(.611,.305);
        float jewel=length((pendant+vec2(.22*pendant.y,0.0))*vec2(1.12,.90))-.018;
        float mount=max(abs(pendant.x+.35*pendant.y)-.007,abs(pendant.y+.024)-.009);
        chain=min(chain,min(jewel,mount));
        marks=max(smoothstep(-.003,-.001,chain),1.0-smoothstep(-aa,aa,rings));
        a=1.0-smoothstep(-aa,aa,chain);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);
    }

    if(p.x>.286 && p.x<.457 && p.y>.080 && p.y<.192) {
        vec2 q=p-vec2(.366,.130);
        q=mat2(.957,-.290,.290,.957)*q;
        float coil=1.0, marks=0.0;
        for(int i=0;i<3;++i) {
            float k=float(i);
            vec2 b=q/vec2(.066-.010*k,.028-.007*k);
            float d=abs(length(b)-1.0)*(.035-.008*k);
            float cut=max(d-.0041,q.x-(.054-.005*k));
            if(cut<coil) {
                coil=cut;
                float turns=abs(fract(atan(b.y,b.x)*2.864789+.48*k+37.0*d)-.5);
                marks=max(smoothstep(.002,.0033,d),1.0-smoothstep(.052,.140,turns));
            }
        }
        a=1.0-smoothstep(-aa,aa,coil);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);
    }
    for(int i=0;i<2;++i) {
        vec2 q=p-(i==0 ? vec2(.423,.149) : vec2(.642,.134));
        float d=length(vec2(q.x-.30*q.y,q.y)*vec2(1.12,.79))-.013;
        float finger=1.0-smoothstep(.05,.17,abs(fract((q.y+.38*q.x)*148.0)-.5));
        a=1.0-smoothstep(-aa,aa,d);
        dst=vec4(mix(paper,ink,max(smoothstep(-.003,-.001,d),.74*finger))*a,a)+dst*(1.0-a);
    }

    
    if(p.x>.218 && p.x<.803 && p.y>.210 && p.y<.591) {
        float x=p.x-.531;
        float u=x/(x<0.0 ? .300 : .247);
        float top=.426-(x<0.0 ? .143 : .173)*u*u+.006*u;
        float bot=.586-(x<0.0 ? .189 : .252)*u*u-.004*u;
        float edge=max(max((p.y-bot)/(1.0+2.5*abs(u)),(top-p.y)/(1.0+1.6*abs(u))),
                       max(.220-p.x,p.x-.801));
        float f=clamp((p.y-top)/max(.020,bot-top),0.0,1.0);
        float rail=.177+.019*cos(4.8*u);
        float z=clamp((f-rail)/(1.0-rail),0.0,1.0);
        float course=z*12.0+.085*sin(21.0*p.x+4.0*z)+.047*sin(78.0*p.x-8.0*z);
        float seams=(1.0-smoothstep(.075,.189,abs(fract(course+.5)-.5)))*
                    smoothstep(rail-.013,rail+.012,f);
        float ribs=min(abs(p.x-(.425-.093*z+.015*z*z)),abs(p.x-(.537+.018*z)));
        ribs=min(ribs,min(abs(p.x-(.633+.073*z-.012*z*z)),abs(p.x-(.278-.033*z))));
        float binding=(1.0-smoothstep(.006,.008,ribs))*smoothstep(rail-.033,rail,f);
        float bindingInk=max(1.0-smoothstep(.001,.002,ribs),max(smoothstep(.0044,.0060,ribs),.70*seams));
        float punchX=(fract((p.x-.008)*10.2)-.5)/10.2;
        float punchY=(p.y-top)-.014-.004*cos(4.0*u);
        float stud=(1.0-smoothstep(.0034,.0052,length(vec2(punchX*1.6+.4*punchY,punchY*.63))))*
                   (1.0-smoothstep(.83,.96,abs(u)));
        float wood=.5+.5*sin(232.0*z+12.0*sin(19.0*p.x)+2.0*sin(63.0*p.x));
        vec3 col=mix(paper,shade,.08+.15*z+.08*wood);
        col=mix(col,ink,max(seams*.91,smoothstep(-.004,-.0015,edge)));
        col=mix(col,mix(paper,ink,bindingInk),binding);
        col=mix(col,mix(ink,paper,stud),1.0-smoothstep(rail-.009,rail+.009,f));
        a=1.0-smoothstep(-aa,aa,edge);
        dst=vec4(col*a,a)+dst*(1.0-a);
    }

    
    for(int i=0;i<3;++i) {
        bool left=i==0;
        bool outer=i==2;
        vec2 origin=left ? vec2(.234,.277) : (outer ? vec2(.930,.430) : vec2(.778,.257));
        vec2 q=(p-origin)*(left ? vec2(-1.0,1.0) :
                            (outer ? vec2(-1.64,1.48) : vec2(1.47,1.34)));
        q.y-=(outer ? .48 : (left ? 0.0 : .23))*q.x;
        if(q.x<-.155 || q.x>.158 || abs(q.y)>.295) continue;
        float xx=clamp(q.x,0.0,.143);
        float upper=-.009-.65*xx-.17*xx*xx;
        float slope=left ? .14 : .37;
        float start=left ? .077 : .059;
        float lower=start-slope*xx+1.12*xx*xx;
        float cheek=(length((q-vec2(-.020,.034))/vec2(.061,.073))-1.0)*.060;
        float brow=abs(length((q-vec2(-.023,-.006))/vec2(.055,.069))-1.0)*.043-.0045;
        brow=max(brow,max(q.x-.025,q.y-.026));
        float gumU=max(abs(q.y-upper)/1.19-.010,max(-q.x-.012,q.x-.132));
        float gumL=max(abs(q.y-lower)-.009,max(-q.x-.002,q.x-.142));
        float mouth=max(max(upper-q.y,q.y-lower),max(-q.x-.005,q.x-(.137-.22*max(0.0,q.y))));
        float tooth=1.0, spines=1.0;
        for(int j=0;j<4;++j) {
            float k=float(j), b=.044+.024*k;
            float dy=q.y-(-.009-.65*b-.17*b*b+.008);
            float dy2=start-slope*b+1.12*b*b-.005-q.y;
            float t1=max(max(-dy,dy-.028),abs(q.x-b+.29*dy)-.011*(1.0-clamp(dy/.028,0.0,1.0)));
            float t2=max(max(-dy2,dy2-.019),abs(q.x-b-.008+.26*dy2)-.010*(1.0-clamp(dy2/.019,0.0,1.0)));
            tooth=min(tooth,min(t1,t2));
            vec2 w=q-vec2(.014+.026*k,-.035-.017*k);
            vec2 v=vec2(-.043+.003*k,-.055-.005*k);
            float t=clamp(dot(w,v)/dot(v,v),0.0,1.0);
            spines=min(spines,length(w-v*t)-mix(.011,.001,t));
        }
        float rings=length(q*vec2(1.0,1.04));
        float eye=rings-.034;
        float gum=min(gumU,gumL);
        float head=min(min(cheek,brow),min(min(gum,mouth),min(eye,spines)));
        float stripes=1.0-smoothstep(.065,.151,abs(fract((q.x+.66*q.y+.55*q.y*q.y)*107.0)-.5));
        float marks=max(smoothstep(-.0039,-.0015,head),stripes*(1.0-smoothstep(-aa,aa,cheek)));
        marks=mix(marks,1.0-.94*(1.0-smoothstep(-aa,aa,tooth)),1.0-smoothstep(-aa,aa,mouth));
        float jawLine=min(abs(q.y-upper+.0015),abs(q.y-lower-.0015));
        marks=mix(marks,max(smoothstep(-.003,-.001,gum),1.0-smoothstep(.001,.0026,jawLine)),
                  1.0-smoothstep(-aa,aa,gum));
        marks=max(marks,1.0-smoothstep(-aa,aa,spines));
        marks=mix(marks,max(1.0-smoothstep(.015,.018,rings),smoothstep(.030,.033,rings)),
                  1.0-smoothstep(-aa,aa,eye));
        if(outer) {
            vec2 b=q-vec2(-.050,.126);
            b.x+=.35*b.y;
            float body=(length(b/vec2(.064,.120))-1.0)*.064;
            float fold=1.0-smoothstep(.008,.012,abs(b.x-.011-.32*b.y-.016*cos(31.0*b.y)));
            a=1.0-smoothstep(-aa,aa,body);
            dst=vec4(mix(ink,paper,fold*.82)*a,a)+dst*(1.0-a);
        }
        a=1.0-smoothstep(-aa,aa,head);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);
    }

    
    for(int i=0;i<2;++i) {
        bool left=i==0;
        vec2 q=p-(left ? vec2(.263,.494) : vec2(.751,.477));
        q.x*=left ? -1.0 : 1.0;
        if(abs(q.x)>.192 || q.y<-.123 || q.y>.246) continue;
        vec2 w=q;
        if(!left) w.x=-w.x-.047;
        float wa=.055*sin(phase+(left ? .3 : 1.8));
        w=mat2(cos(wa),-sin(wa),sin(wa),cos(wa))*w;
        for(int j=11;j>=0;--j) {
            float k=float(j%6), row=float(j/6);
            vec2 b=vec2(.010+.008*k,.031+.056*row+.005*k);
            vec2 tip=vec2(.145-.012*k-.023*row,.060+.012*k+.078*row-.004*k*k/5.0);
            if(!left) tip.y+=.021;
            vec2 v=tip-b, g=w-b;
            float t=clamp(dot(g,v)/dot(v,v),0.0,1.0);
            float d=length(g-v*t)-mix(.018,.0055,t);
            float barb=1.0-smoothstep(.06,.18,abs(fract(t*7.0+length(g-v*t)*78.0)-.5));
            a=1.0-smoothstep(-aa,aa,d);
            dst=vec4(mix(paper,ink,max(smoothstep(-.0031,-.0010,d),barb*.17))*a,a)+dst*(1.0-a);
        }

        vec4 strokes[12]=vec4[12](
            vec4(.024,.096,.068,.148),vec4(.068,.148,.106,.146),vec4(.106,.146,.118,.158),
            vec4(-.023,.098,-.042,.156),vec4(-.042,.156,-.056,.213),vec4(-.056,.213,-.071,.224),
            vec4(-.034,.043,-.074,.073),vec4(-.074,.073,-.086,.034),vec4(-.086,.034,-.103,.008),
            vec4(-.103,.008,-.115,-.014),vec4(-.101,.008,-.123,.001),vec4(-.098,.009,-.115,.022)
        );
        float limb=1.0;
        for(int j=0;j<12;++j) {
            vec2 b=strokes[j].xy, e=strokes[j].zw;
            if(!left) {
                if(j<3) { b.x=-b.x; e.x=-e.x; b.y+=.026; e.y+=.026; }
                else if(j<6) { b.x=-b.x+.018; e.x=-e.x+.018; }
                else { b.x=-.66*b.x; e.x=-.66*e.x; b.y-=.014; e.y-=.014; }
            }
            vec2 v=e-b, g=q-b;
            float t=clamp(dot(g,v)/dot(v,v),0.0,1.0);
            float width=j<6 ? mix(.019,.010,t) : (j<9 ? mix(.012,.008,t) : mix(.0044,.0023,t));
            limb=min(limb,length(g-v*t)-width);
        }
        vec2 b=q;
        b.x+=.34*(q.y-.074);
        float dress=max(abs(b.x)-(.034-.16*(b.y-.042)),abs(b.y-.071)-.042);
        float body=(length((q-vec2(.003,.046))/vec2(.040,.056))-1.0)*.042;
        float head=(length((q-vec2(.006,-.003))/vec2(.034,.038))-1.0)*.035;
        float bx=clamp(q.x,.017,.107);
        float ridge=-.015-.82*(bx-.020)+2.35*(bx-.020)*(bx-.020);
        float bill=max(abs(q.y-ridge)-mix(.015,.004,(bx-.017)/.090),max(.016-q.x,q.x-.107));
        float crest=1.0;
        for(int j=0;j<3;++j) {
            float k=float(j);
            vec2 v=vec2(.063+.008*k,-.040-.007*k);
            vec2 g=q-vec2(.017,-.028-.008*k);
            float t=clamp(dot(g,v)/dot(v,v),0.0,1.0);
            crest=min(crest,length(g-v*t)-mix(.010,.001,t));
        }
        float eye=length((q-vec2(.003,-.021))*vec2(1.0,1.32));
        float eyePatch=smoothstep(.003,.005,eye)*(1.0-smoothstep(.008,.011,eye));
        float faceLine=(1.0-smoothstep(.0016,.0033,abs(q.y-ridge+.001)))*
                       smoothstep(.022,.036,q.x)*(1.0-smoothstep(.081,.104,q.x));
        float hem=max(1.0-smoothstep(.0013,.0027,abs(b.y-.100)),
                      1.0-smoothstep(.0013,.0027,abs(b.y-.105)));
        vec2 stitch=vec2((fract((b.x+.23*b.y)*77.0)-.5)/77.0,(fract(b.y*64.0)-.5)/64.0);
        float spot=1.0-smoothstep(.0018,.0035,length(stitch*vec2(1.55,.78)));
        float shape=min(min(min(body,head),min(bill,crest)),min(dress,limb));
        vec3 col=mix(ink,paper,max(eyePatch,faceLine));
        float bib=(1.0-smoothstep(-aa,aa,dress))*smoothstep(.014,.028,b.y);
        col=mix(col,mix(paper,ink,max(max(hem,spot*.93),smoothstep(-.003,-.001,dress))),bib);
        a=1.0-smoothstep(-aa,aa,shape);
        dst=vec4(col*a,a)+dst*(1.0-a);
    }

    
    if(scene.y>.548 && scene.y<.606) {
        float x=scene.x-.531;
        float y=.571+.003*s+.005*sin(19.0*x+.42*c)+.002*sin(41.0*x-.35*s);
        float taper=1.0-smoothstep(.121,.237,abs(x));
        float breaks=smoothstep(-.61,.12,cos(33.0*x+.48*s));
        a=.68*taper*breaks*(1.0-smoothstep(.0010,.0037,abs(scene.y-y)));
        vec3 crest=mix(water,uPrimary,.23);
        dst=vec4(crest*a,a)+dst*(1.0-a);
    }

    
    if(scene.x>.355 && scene.x<.645 && scene.y>.610 && scene.y<.746) {
        vec2 q=scene-vec2(.472+.018*sin(phase+.92),.674+.006*sin(2.0*phase+.60));
        q.y-=.20*q.x;
        float sway=.22*sin(2.0*phase+.78);
        vec2 t=q-vec2(.049,0.0);
        t=mat2(cos(sway),-sin(sway),sin(sway),cos(sway))*t;
        float f=max((length(q/vec2(.080,.041))-1.0)*.044,
                   -(length((q-vec2(-.087,-.001))*vec2(1.0,1.9))-.019));
        float tail=max(max(-t.x,t.x-.069+.40*t.y),
                       abs(t.y-.14*t.x)-(.009+.53*max(0.0,t.x)));
        float d=min(f,tail);
        float eye=length((q-vec2(-.049,-.015))*vec2(.91,1.15));
        float pupil=max(1.0-smoothstep(.0034,.0050,eye),
                        1.0-smoothstep(.0010,.0024,abs(eye-.010)));
        float gill=abs(length((q-vec2(-.066,-.001))*vec2(1.0,1.04))-.035)-.0015;
        float back=1.0-smoothstep(-.020,-.016,q.y+.20*q.x);
        float flankMark=max(abs(q.y+.001)-(.016-.23*max(0.0,q.x+.030)),max(-q.x-.030,q.x-.029));
        float ray=abs(fract((t.y-.14*t.x)/max(.014,t.x+.010)*3.9+.5)-.5);
        float marks=max(pupil,max(1.0-smoothstep(-aa,aa,min(gill,flankMark)),
                                 back*smoothstep(-.039,-.023,q.x)));
        marks=mix(marks,1.0-smoothstep(.069,.17,ray),smoothstep(.059,.080,q.x));
        marks=max(marks,smoothstep(-.0035,-.0012,d));
        a=1.0-smoothstep(-aa,aa,d);
        dst=vec4(mix(paper,ink,marks)*a,a)+dst*(1.0-a);
    }

    return dst.a>0.0 ? vec4(dst.rgb/dst.a,dst.a) : vec4(0.0);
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