// ---------- RENDERER: WebGL2 deferred 2D (normal-mapped terrain, soft SDF shadows, bloom, refraction, reflections) ----------
// World units are pixels of the 16px tile grid. One frame:
//   G-buffer (background, parallax art, terrain, sprites) -> lights (additive, ray-marched soft shadows)
//   -> combine + fog -> particles -> bloom -> final (acid refraction, floor reflections, shockwaves, grading)
let VW = 320, VH = 180;
const R = (() => {
  const cv = document.getElementById('screen');
  let gl = null, W = 0, H = 0, oW = 0, oH = 0, hdr = true, ready = false;
  const P = {}, T = {}, F = {};
  const VS = `#version 300 es
  in vec2 a; out vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }`;
  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 uv;
  uniform vec2 uCam, uView; uniform float uT;
  uniform sampler2D tNoise, tSdf, tRock, tAcc, tAmb, tMat; uniform vec2 uWorld;
  #define N(p) texture(tNoise,(p))
  float sdf(vec2 w){ return texture(tSdf, w/uWorld).r; }
  float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
  vec2 wpos(){ return uCam+vec2(uv.x,1.-uv.y)*uView; }
  `;
  const GOUT = `layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;`;

  // ---- backgrounds. every zone paints its own depth stack
  const BG = HEAD + GOUT + `
  uniform int uZ0,uZ1; uniform float uZf; uniform float uAlarm;
  const vec2 HZ=vec2(0.);
  float ridge(float x,float f,float s){ return N(vec2(x*f,s)).r*.65+N(vec2(x*f*2.7,s+.37)).r*.25+N(vec2(x*f*7.,s+.71)).b*.1; }
  vec3 stars(vec2 p,float d){ vec2 c=floor(p/6.),f=fract(p/6.)-.5; float r=h21(c); vec2 o=vec2(h21(c+7.),h21(c+13.))-.5; float tw=.55+.45*sin(uT*(1.+r*3.)+r*40.);
    float s=smoothstep(.16*r*r+.05,.0,length(f-o*.7))*step(d,r)*tw; return s*mix(vec3(.7,.8,1.),vec3(1.,.8,.9),h21(c+3.)); }
  vec4 planet(vec2 p,vec2 c,float r,vec3 a,vec3 b,vec2 L){ vec2 q=(p-c)/r; float d=length(q); float z=sqrt(max(0.,1.-d*d)); vec3 n=vec3(q,z);
    float band=N(vec2(q.x*.12+q.y*.02+uT*.0012,q.y*.55+N(q*.2).r*.12)).r; float sh=clamp(dot(n,normalize(vec3(L,.55))),0.,1.);
    vec3 col=mix(a,b,smoothstep(.3,.7,band))*(sh*1.25+.03); col+=pow(1.-z,3.)*vec3(1.,.5,.8)*sh*1.4;
    float m=smoothstep(1.,.985,d); float halo=exp(-max(0.,d-1.)*7.)*(1.-m)*clamp(dot(normalize(q+1e-4),L)+.45,0.,1.); return vec4(col*m+halo*vec3(.9,.35,.6)*.55,m); }
  vec3 surface(vec2 s,vec2 cam){ float hy=(s.y+cam.y*.1)/180.; 
    vec3 c=mix(vec3(.025,.01,.09),vec3(.17,.05,.33),smoothstep(.0,.45,hy)); c=mix(c,vec3(.78,.2,.45),smoothstep(.35,.85,hy)); c=mix(c,vec3(1.,.62,.36),smoothstep(.75,1.15,hy));
    float neb=N(s*.0016+vec2(cam.x*.00002,.0)).r*N(s*.004+.3).b; c+=vec3(.55,.2,.7)*smoothstep(.2,.45,neb)*.45*smoothstep(.75,.2,hy);
    c+=stars(s+cam*.02,.86)*smoothstep(.75,.15,hy);
    vec2 pc=vec2(uView.x*.77-cam.x*.028,uView.y*.29-cam.y*.05); vec2 L=normalize(vec2(-.6,.75));
    vec2 q=s-pc; float ca=.955,sa=-.296; vec2 rq=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y); float rr=length(vec2(rq.x,rq.y*4.6)); float ring=smoothstep(38.,41.,rr)*smoothstep(66.,60.,rr)*(.45+.55*N(vec2(rr*.021,.2)).a);
    vec4 pl=planet(s,pc,30.,vec3(.95,.45,.4),vec3(.5,.16,.42),L); float front=step(0.,rq.y);
    c+=ring*(1.-front)*vec3(1.,.72,.62)*.75; c=mix(c,vec3(0.),pl.a)+pl.rgb; c=mix(c,vec3(1.,.78,.66)*(.4+.6*smoothstep(-40.,20.,-q.x)),ring*front*.85);
    vec4 mo=planet(s,vec2(uView.x*.22-cam.x*.04,uView.y*.2),6.5,vec3(.9,.85,1.),vec3(.6,.55,.8),L); c=mix(c,vec3(0.),mo.a)+mo.rgb;
    float sun=exp(-length((s-vec2(uView.x*.38-cam.x*.03,uView.y*.86-cam.y*.16))*vec2(.9,1.5))/70.); c+=vec3(1.,.55,.3)*sun*.75;
    for(int i=0;i<4;i++){ float f=float(i); float par=.06+f*.085; float x=s.x+cam.x*par; float base=uView.y*.9-cam.y*(.16+par*.7)+f*13.+36.; float hgt=(64.-f*9.)*ridge(x,.0011+f*.0006,f*.23+.1);
      if(i>1){ float sp=N(vec2(x*.0035,f*.41)).b; hgt+=smoothstep(.62,.66,sp)*42.*(1.-abs(fract(x*.055)-.5)*1.3); }
      float y=base-hgt; float m=smoothstep(0.,.9,s.y-y); vec3 mc=mix(vec3(.62,.2,.42),vec3(.07,.025,.12),f/3.); mc=mix(mc,vec3(1.,.5,.36),(1.-f/3.)*.45*smoothstep(0.,60.,s.y-y));
      mc+=vec3(1.,.5,.35)*smoothstep(3.,0.,s.y-y)*(.35-f*.08); c=mix(c,mc,m); }
    return c; }
  // cave stack: three parallax curtains of rock with glowing gas between them
  vec3 cavern(vec2 s,vec2 cam,vec3 deep,vec3 fog,vec3 glow,float sc){ vec3 c=deep;
    vec2 w=s+cam*.18; float g=N(w*.0013*sc+vec2(uT*.0015,0.)).r; c+=fog*smoothstep(.3,.8,g)*1.1; c+=fog*exp(-abs(s.y-uView.y*.45)/uView.y*2.6)*.7;
    for(int i=0;i<3;i++){ float f=float(i); float par=.28+f*.2; vec2 p=s+cam*par; float n=N(p*(.0021+f*.0007)*sc+f*.37).r*.72+N(p*.009*sc+f*.21).b*.28; float col=N(vec2(p.x*.004*sc+f*.3,.5)).r; n+=(col-.5)*.35;
      float m=smoothstep(.5+f*.012,.515+f*.012,n); float rim=smoothstep(.56,.5,n)*m; vec3 rc=mix(fog*.55+deep,deep*.55,f/2.); c=mix(c,rc+rim*fog*.5,m);
      vec2 cell=floor(p/22.); float r=h21(cell+f*17.); vec2 o=(vec2(h21(cell+3.),h21(cell+9.))-.5)*18.; float d=length(fract(p/22.)*22.-11.-o); c+=glow*step(.8,r)*(exp(-d*1.6)*.8+exp(-d*.35)*.13)*(.6+.4*sin(uT*1.4+r*50.))*(1.-m*.5)*(.5+f*.3); }
    return c; }
  vec3 crystal(vec2 s,vec2 cam){ vec3 c=cavern(s,cam,vec3(.035,.012,.085),vec3(.2,.07,.4),vec3(1.,.5,.95),1.);
    for(int i=0;i<2;i++){ float f=float(i); vec2 p=s+cam*(.22+f*.22); float a=.35-f*.7; p=vec2(p.x+p.y*a,p.y); float id=floor(p.x/46.); float x=fract(p.x/46.)-.5; float hh=h21(vec2(id,f)); float up=step(.5,h21(vec2(id,f+4.)));
      float L=uView.y*(.25+hh*.5); float y=up>.5?p.y-cam.y*(.22+f*.22):uView.y-(p.y-cam.y*(.22+f*.22)); float w=.16+.2*hh; float tip=clamp((L-y)/30.,0.,1.); float m=smoothstep(w*tip+.012,w*tip,abs(x))*step(y,L);
      float facet=step(0.,x+.05)*.5+.5; vec3 cc=mix(vec3(.22,.08,.5),vec3(.75,.3,.85),facet*tip*.6)*(.35+.3*f+.35*smoothstep(.0,1.,y/L)); c=mix(c,cc,m*.8); c+=vec3(.9,.5,1.)*m*smoothstep(.03,.0,abs(abs(x)-w*tip))*.35; }
    return c; }
  vec3 frost(vec2 s,vec2 cam){ float wy=s.y+cam.y; float under=smoothstep(27.*16.,31.*16.,wy-6.*sin(s.x*.03));
    vec3 sky=mix(vec3(.01,.02,.08),vec3(.05,.16,.32),clamp(s.y/uView.y,0.,1.)); sky+=stars(s+cam*.03,.8)*1.2;
    float a=0.; for(int i=0;i<3;i++){ float f=float(i); float x=s.x+cam.x*(.05+f*.03); float cx=N(vec2(x*.0016+uT*.004,f*.3)).r; float y0=uView.y*(.1+cx*.55+f*.06); float d=s.y-y0; float ray=.45+.55*N(vec2(x*.018+uT*.012,f*.2)).a; a=exp(-max(0.,-d)*.045)*exp(-max(0.,d)*.18)*ray; sky+=mix(vec3(.1,1.,.62),vec3(.65,.25,1.),clamp(-d/50.+f*.15,0.,1.))*a*.62; }
    vec4 mo=planet(s,vec2(uView.x*.2-cam.x*.02+40.,uView.y*.22),13.,vec3(.85,.95,1.),vec3(.55,.7,.9),normalize(vec2(.6,-.5))); sky=mix(sky,vec3(0.),mo.a)+mo.rgb*vec3(.7,.9,1.);
    for(int i=0;i<3;i++){ float f=float(i); float par=.08+f*.1; float x=s.x+cam.x*par; float n=N(vec2(x*(.0018+f*.0006),f*.29+.05)).r; float tri=abs(fract(x*.011+f*.3)-.5)*2.; float y=uView.y*(.86+f*.1)-(n*70.+tri*34.)*(1.-f*.2)-cam.y*par*.5+30.; float m=smoothstep(0.,.9,s.y-y); vec3 mc=mix(vec3(.2,.36,.55),vec3(.03,.07,.15),f/2.); float snow=smoothstep(16.,0.,s.y-y-N(vec2(x*.03,s.y*.03)).r*16.); mc=mix(mc,mc*1.6+vec3(.12,.2,.28),snow); sky=mix(sky,mc,m); }
    vec3 ice=cavern(s,cam,vec3(.012,.04,.085),vec3(.06,.25,.38),vec3(.6,.95,1.),.8); return mix(sky,ice,under); }
  vec3 mall(vec2 s,vec2 cam){ vec2 p=s+cam*.45; vec3 c=vec3(.022,.018,.05); vec2 cell=vec2(floor(p.x/74.),floor(p.y/58.)); vec2 f=vec2(fract(p.x/74.)*74.,fract(p.y/58.)*58.); float r=h21(cell),r2=h21(cell+5.);
    vec3 neon=.55+.45*cos(6.283*(r*1.3+vec3(.0,.33,.6))); float fl=step(.12,fract(sin(floor(uT*9.+r*40.))*43.7))*step(.25,r2)+step(r2,.25);
    float shop=step(8.,f.x)*step(f.x,66.)*step(18.,f.y)*step(f.y,54.); float lit=step(.38,r2); vec3 inside=mix(vec3(.05,.04,.09),neon*.3+.05,lit)*(.6+.6*smoothstep(54.,18.,f.y)); float shelf=step(.78,fract(f.y/9.))*.5+step(.6,N(vec2(f.x*.021+r,floor(f.y/9.)*.13)).a)*.5; inside*=1.-shelf*.55; c=mix(c,inside,shop);
    c+=vec3(.05,.045,.09)*step(f.x,3.)*.9; float sg=step(14.,f.x)*step(f.x,60.)*step(6.,f.y)*step(f.y,14.); float txt=step(.42,N(vec2(floor(f.x/2.5)*.137+r,floor(f.y/2.)*.31+r2)).a); c+=neon*sg*(.12+txt*.85*lit*fl); c+=neon*lit*fl*exp(-max(0.,abs(f.x-37.)-23.)*.12)*exp(-abs(f.y-10.)*.09)*.22;
    vec2 q=s+cam*.25; float beam=smoothstep(.92,.98,sin(q.x*.05+.3)); c=mix(c,vec3(.012,.01,.03),beam*.8); float win=step(s.y+cam.y*.45,-999.); c+=vec3(.12,.05,.2)*exp(-s.y/uView.y*2.)*.5;
    float dust=N(q*.003+uT*.002).r; return c*(.75+.5*dust); }
  vec3 hive(vec2 s,vec2 cam){ vec3 c=vec3(.05,.008,.02); float pul=.6+.4*sin(uT*1.6); for(int i=0;i<3;i++){ float f=float(i); vec2 p=s+cam*(.2+f*.2); p.x+=sin(p.y*.02+f)*10.; float wv=N(p*.002+f*.2).r*26.; float a=abs(sin((p.x+wv)*(.032-f*.006))); float m=smoothstep(.55+f*.05,.95,a); vec3 rc=mix(vec3(.3,.05,.1),vec3(.055,.008,.022),f/2.); c=mix(c+vec3(.4,.07,.08)*.10*(1.-f*.3),rc*(.5+a*.7),m);
      float v=N(p*.006+f*.4).g; c+=vec3(1.,.25,.2)*smoothstep(.05,.0,v)*.5*pul*(1.-m*.4)*(.3+.2*f); }
    c+=vec3(1.,.35,.1)*exp(-(uView.y-s.y)/uView.y*4.)*.13*pul; return c; }
  vec3 shaft(vec2 s,vec2 cam){ vec3 c=cavern(s,cam,vec3(.03,.018,.03),vec3(.2,.1,.07),vec3(1.,.6,.25),1.2); return c+vec3(1.,.35,.08)*exp(-(uView.y-s.y)/uView.y*3.)*(.08+uAlarm*.5); }
  vec3 zone(int z,vec2 s,vec2 cam){ if(z==0) return surface(s,cam); if(z==1) return cavern(s,cam,vec3(.008,.025,.06),vec3(.04,.17,.3),vec3(.35,1.,1.),1.); if(z==2) return crystal(s,cam);
    if(z==3) return cavern(s,cam,vec3(.012,.035,.018),vec3(.1,.27,.06),vec3(.8,1.,.3),.9)+vec3(.35,.7,.08)*exp(-(uView.y-s.y)/uView.y*3.5)*.25; if(z==4) return frost(s,cam); if(z==5) return mall(s,cam); if(z==6) return hive(s,cam); return shaft(s,cam); }
  void main(){ vec2 s=vec2(uv.x,1.-uv.y)*uView; vec3 c=zone(uZ1,s,uCam); if(uZf>0.) c=mix(c,zone(uZ0,s,uCam),uZf);
    c=mix(c,c*vec3(1.6,.45,.4)+vec3(.12,.01,.0),uAlarm*.5); o0=vec4(c,0.); o1=vec4(.5,.5,0.,1.); o2=vec4(0.); }`;

  // ---- terrain: rock, ice, metal, flesh; grass and snow grow out of the distance field
  const TERR = HEAD + GOUT + `
  uniform float uAlarm;
  float rockH(vec2 w,float d,vec4 m){ float e=smoothstep(0.,13.,-d); float v=N(w*.0052).g,f=N(w*.011+.3).r,g=N(w*.035).b; float r=e*7.+v*5.+f*3.5+g*1.1;
    if(m.x>.01){ float i=e*8.+smoothstep(.0,.3,N(w*vec2(.004,.0022)+.1).g)*2.4+f*1.2; r=mix(r,i,m.x); }
    if(m.y>.01){ vec2 q=fract(w/32.)*32.; float b=min(min(q.x,32.-q.x),min(q.y,32.-q.y)); vec2 q2=fract(w/32.+vec2(0.,.0))*32.; float riv=smoothstep(1.6,.6,length(abs(q2-16.)-12.)); float k=e*3.+smoothstep(0.,1.6,b)*2.4+riv*1.1+g*.35; r=mix(r,k,m.y); }
    if(m.z>.01){ float t=sin(w.x*.09+N(w*.004).r*9.)*sin(w.y*.075+N(w*.0045+.4).r*9.); r=mix(r,e*9.+abs(t)*4.5+f*2.,m.z); } return r; }
  void main(){ vec2 w=wpos(); vec4 m=texture(tMat,w/uWorld); vec4 rc=texture(tRock,w/uWorld),ac=texture(tAcc,w/uWorld);
    vec2 e=vec2(2.,0.); float d0=sdf(w); vec2 g=vec2(sdf(w+e.xy)-sdf(w-e.xy),sdf(w+e.yx)-sdf(w-e.yx)); float gl=length(g)+1e-4; vec2 gn=g/gl;
    float up=smoothstep(.55,.9,-gn.y); float wob=(N(w*.012).r-.5)*7.+(N(w*.045).b-.5)*2.6; wob*=mix(1.,.12,up)*(1.-m.y*.96); float d=d0+wob*smoothstep(-24.,-2.,d0+4.);
    // ---- back wall behind the play space (parallax .82, with holes to the deep background)
    vec2 bw=w-uCam*.18-vec2(31.,17.); float outd=m.w; float hole=N(bw*.0024).r*.7+N(bw*.0085).b*.3+(smoothstep(8.,60.,d0)-.5)*.2; float wall=(1.-outd)*smoothstep(.545,.525,hole);
    float eps=1.2; float bh=N(bw*.006).g*5.+N(bw*.015).r*5.; vec2 bn=vec2(bh-(N((bw+vec2(eps,0.))*.006).g*5.+N((bw+vec2(eps,0.))*.015).r*5.),bh-(N((bw+vec2(0.,eps))*.006).g*5.+N((bw+vec2(0.,eps))*.015).r*5.))/eps;
    vec3 wc=rc.rgb*(.55+.75*N(bw*.01).r)*(.75+.25*smoothstep(.0,.2,N(bw*.006).g)); float edge=smoothstep(.495,.545,hole); wc*=1.-edge*.55; if(m.y>.01){ vec2 q=fract(bw/vec2(40.,24.)); float ln=min(min(q.x,1.-q.x)*40.,min(q.y,1.-q.y)*24.); wc=mix(wc,rc.rgb*.36*(.5+.5*smoothstep(0.,1.2,ln)),m.y); wall*=1.-m.y*.985; }
    float ao=smoothstep(-2.,26.,d0); 
    vec4 A=vec4(wc*(.35+.65*ao),1.)*wall; vec2 bnn=clamp(bn*.55,-1.,1.)*.5+.5; vec4 B=vec4(bnn,0.,1.)*wall; vec4 C=vec4(0.);
    // contact shade on whatever is behind the rock edge
    A.a=max(A.a,0.); 
    // ---- grass / fringe growing from floors, hanging moss from ceilings
    if(d>-.5&&d<11.){ float wind=sin(uT*1.6+w.x*.045)*1.3+sin(uT*.7+w.x*.013)*1.2; vec2 b=w-gn*d; float hU=step(.75,-gn.y),hD=step(.75,gn.y); float amt=ac.a; float len=0.; float lean=wind*d*.13;
      float bx=w.x+lean; float n1=N(vec2(bx*.071,.13)).a,n2=N(vec2(bx*.163,.57)).a; float blade=max(n1*n1*11.,n2*n2*7.); float patchy=smoothstep(.35,.62,N(vec2(w.x*.0035,b.y*.01)).r); len=blade*patchy*amt*hU; float mo=N(vec2((w.x+wind*d*.06)*.055,.83)).a; len=max(len,mo*mo*mo*12.*amt*hD*smoothstep(.45,.6,N(vec2(w.x*.005,.7)).r));
      float gA=smoothstep(0.,1.4,len-d); if(gA>0.){ float k=clamp(d/max(len,1.),0.,1.); vec3 gc=mix(rc.rgb*.5+ac.rgb*.12,ac.rgb*.75,k*k); A=mix(A,vec4(gc,1.),gA); B=mix(B,vec4(.5+wind*.05,.2,0.,1.),gA); C=mix(C,vec4(ac.rgb*k*k*k*.9,.6),gA); } }
    // ---- solid ground
    float sol=smoothstep(.5,-.5,d); if(sol>0.){ float D=max(0.,-d); float h=rockH(w,d,m); vec2 ex=vec2(1.1,0.); vec2 w1=w+ex.xy,w2=w+ex.yx; float hx=rockH(w1,d+gn.x*1.1*gl*.25,m),hy=rockH(w2,d+gn.y*1.1*gl*.25,m); vec2 n=vec2(h-hx,h-hy)/1.1; n+=gn*smoothstep(8.,0.,D)*.9; n=clamp(n*.5,-1.,1.);
      float v=N(w*.0052).g; vec3 c=rc.rgb*(1.05+1.15*N(w*.011+.3).r); float ck=mix(.86,.4,smoothstep(.42,.68,N(w*.0023+.55).r)); c*=ck+(1.-ck)*smoothstep(.0,.11,v); float strata=N(vec2(w.x*.0009,w.y*.012+N(w*.003).r*.25)).r; c*=.8+.4*smoothstep(.4,.6,strata); c=mix(c,ac.rgb*.55,smoothstep(.62,.75,N(w*.0065+.6).b)*.16);
      vec3 em=vec3(0.); float spec=.12;
      if(m.x>.01){ vec3 ic=mix(vec3(.16,.42,.62),vec3(.55,.85,1.),smoothstep(20.,0.,D))*(.55+.6*N(w*vec2(.004,.0022)+.1).r); ic+=smoothstep(.03,.0,N(w*vec2(.004,.0022)+.1).g)*vec3(.35,.5,.55); float sn=up*smoothstep(6.5+N(w*.03).r*5.,2.,D); ic=mix(ic,vec3(.86,.94,1.),sn); c=mix(c,ic,m.x); em+=vec3(.05,.2,.3)*m.x*smoothstep(16.,0.,D)*.35; spec=mix(spec,.85,m.x*(1.-sn)); }
      if(m.y>.01){ float id=h21(floor(w/32.)); vec3 mc=rc.rgb*(.75+.4*id)*(.9+.2*N(w*vec2(.004,.05)).a); float hz=step(.5,fract((w.x+w.y)/12.))*step(.9,id); mc=mix(mc,mix(vec3(.02),vec3(.85,.6,.1),hz)*.5,step(.93,id)*.8); float rust=smoothstep(.55,.75,N(w*.008+.2).r); mc=mix(mc,mc*vec3(1.1,.7,.5),rust*.4); c=mix(c,mc,m.y); spec=mix(spec,.7,m.y); float strip=smoothstep(1.6,.6,abs(D-3.2))*up; em+=ac.rgb*strip*m.y*(1.1+.25*sin(uT*2.+w.x*.02)); }
      if(m.z>.01){ float pul=.55+.45*sin(uT*2.2-D*.12+w.x*.01); float ve=smoothstep(.055,.0,N(w*.0042+.15).g)*smoothstep(.35,.6,N(w*.003+.2).r); c=mix(c,rc.rgb*(.7+.5*N(w*.008).r),m.z*.7); em+=vec3(1.,.22,.12)*ve*pul*m.z*smoothstep(46.,4.,D)*.8; spec=mix(spec,.75,m.z); }
      float cr=texture(tAmb,w/uWorld).a; if(cr>.01){ float k=N(w*.0052).g; float fac=smoothstep(.62,.66,N(w*.0031+.21).r); em+=ac.rgb*fac*smoothstep(.02,.16,k)*(.16+.1*sin(uT*1.1+w.x*.03))*cr*smoothstep(44.,6.,D); c=mix(c,ac.rgb*.5+.1,fac*cr*.6); spec=mix(spec,.8,fac*cr); }
      // moss lip on floors
      float lip=up*smoothstep(4.5+N(w*.05).a*4.,1.5,D)*ac.a*(1.-m.x)*(1.-m.y); c=mix(c,ac.rgb*.5,lip*.85); em+=ac.rgb*lip*smoothstep(3.,0.,D)*.28;
      float rim=smoothstep(2.6,0.,D); c+=rc.rgb*rim*.5; float core=smoothstep(12.,58.,D); c=mix(c,rc.rgb*.02+vec3(.004,.003,.008),core); em*=1.-core;
      A=mix(A,vec4(c,1.),sol); B=mix(B,vec4(n*(1.-core)*.5+.5,spec*(1.-core),1.),sol); C=mix(C,vec4(em,1.),sol); }
    o0=A; o1=B; o2=C; }`;

  // ---- sprites (atlas quads; normals are inflated from blurred alpha so flat art takes light)
  const SVS = `#version 300 es
  layout(location=0) in vec2 p; layout(location=1) in vec2 t; layout(location=2) in vec4 c; layout(location=3) in vec3 k; uniform vec2 uCam,uView; out vec2 v; out vec4 vc; out vec3 vk; out float wy;
  void main(){ v=t; vc=c; vk=k; wy=p.y; vec2 q=(p-uCam)/uView*2.-1.; gl_Position=vec4(q.x,-q.y,0.,1.); }`;
  const SFS = `#version 300 es
  precision highp float; in vec2 v; in vec4 vc; in vec3 vk; in float wy; uniform float uClip; uniform sampler2D tA,tG; ${GOUT}
  void main(){ if(vk.z>1.5&&wy>uClip) discard; float lit=min(vk.z,1.); vec4 a=texture(tA,v); vec4 g=texture(tG,v); float al=a.a*vc.a; if(max(al,max(g.r,max(g.g,g.b)))<.004) discard; vec2 e=vec2(5./2048.,0.); 
    vec2 gr=vec2(textureLod(tA,v+e.xy,2.2).a-textureLod(tA,v-e.xy,2.2).a,textureLod(tA,v+e.yx,2.2).a-textureLod(tA,v-e.yx,2.2).a); gr+=.35*vec2(dot(textureLod(tA,v-e.xy*.5,1.).rgb-textureLod(tA,v+e.xy*.5,1.).rgb,vec3(.33)),dot(textureLod(tA,v-e.yx*.5,1.).rgb-textureLod(tA,v+e.yx*.5,1.).rgb,vec3(.33)))*-1.;
    vec2 dx=dFdx(v),dy=-dFdy(v); vec2 n=-vec2(dot(gr,dx),dot(gr,dy))/max(length(dx),1e-6); n=clamp(n*1.25,-1.,1.);
    vec3 col=mix(a.rgb*vc.rgb,vec3(a.a),vk.y*.8); o0=vec4(col*vc.a,al*lit); o1=vec4((n*.5+.5)*al,.35*al,al); o2=vec4(g.rgb*vk.x*vc.a+vk.y*vec3(.34)*al,al); }`;

  // ---- lights: instanced quads, soft shadows marched through the distance field
  const LVS = `#version 300 es
  layout(location=0) in vec2 a; layout(location=1) in vec4 l; layout(location=2) in vec4 c; uniform vec2 uCam,uView; out vec2 w; flat out vec4 vl,vlc;
  void main(){ w=l.xy+a*l.z; vl=l; vlc=c; vec2 q=(w-uCam)/uView*2.-1.; gl_Position=vec4(q.x,-q.y,0.,1.); }`;
  const LFS = `#version 300 es
  precision highp float; precision highp sampler2D; in vec2 w; flat in vec4 vl,vlc; uniform sampler2D tN,tSdf,tC; uniform vec2 uWorld,uRes,uCam,uView; uniform float uScale; out vec4 o;
  float sd(vec2 p){ return texture(tSdf,p/uWorld).r; }
  float shadow(vec2 a,vec2 b,float j){ vec2 dir=b-a; float D=length(dir); if(D<4.) return 1.; dir/=D; float t=2.+j*2.,r=1.; for(int i=0;i<16;i++){ float s=sd(a+dir*t); if(s<.3){ return r*(1.-smoothstep(2.,21.,D-t)); } r=min(r,(s+.6)/(.6+7.*(D-t)/D)); t+=max(s*.92,1.6); if(t>=D) break; } return clamp(r,0.,1.); }
  void main(){ vec2 d=vl.xy-w; float L=length(d); float at=1.-L/vl.z; if(at<=0.) discard; at=at*at*(1.+.6*at); vec2 uv=gl_FragCoord.xy/uRes; vec4 n=texture(tN,uv); vec2 nn=n.xy*2.-1.; float nz=sqrt(max(.05,1.-dot(nn,nn)*.8));
    vec3 l=normalize(vec3(d,16.+vl.z*.16)); float nl=clamp(dot(vec3(nn,nz),l),0.,1.); vec3 hv=normalize(l+vec3(0.,0.,1.)); float sp=pow(clamp(dot(normalize(vec3(nn,nz)),hv),0.,1.),26.)*n.z; float s=1.; if(vl.w>.5) s=shadow(vl.xy,w,fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5));
    o=vec4(vlc.rgb*vlc.a*at*s*(nl*1.15+sp*1.3)*uScale,1.); }`;

  const CMB = HEAD + `uniform sampler2D t0,t1,t2,tL; uniform float uScale,uAlarm,uDark; out vec4 o;
  void main(){ vec2 w=wpos(); vec4 a=texture(t0,uv),e=texture(t2,uv); vec3 L=texture(tL,uv).rgb/uScale; vec4 am=texture(tAmb,w/uWorld); float d=sdf(w); vec3 amb=am.rgb*uDark; amb=mix(amb,vec3(.42,.12,.09),uAlarm*(.35+.2*sin(uT*5.)));
    vec3 E=amb+L; float em=max(E.r,max(E.g,E.b)); E*=1.32*(1.-exp(-em*.95))/max(em,1e-3); vec3 lit=a.rgb*E; vec3 Lq=L/(1.+.5*max(L.r,max(L.g,L.b))); vec3 c=mix(a.rgb,lit,clamp(a.a,0.,1.)); 
    // unlit deep background still catches a little light, and picks up shade next to rock
    float outd=texture(tMat,w/uWorld).w; float air=(1.-e.a)*(1.-outd*.9); c+=a.rgb*Lq*(1.-a.a)*.6*(1.-outd); c*=mix(1.,.45+.55*smoothstep(-2.,30.,d),(1.-a.a)*air*.8); c+=e.rgb;
    float n=N(w*.0042+vec2(uT*.006,-uT*.004)).r*N(w*.011-vec2(uT*.004,uT*.009)+.3).r; c+=Lq*air*smoothstep(.12,.42,n)*.17; o=vec4(c,1.); }`;

  // ---- particles, beams, glows, smoke, foreground silhouettes
  const PVS = SVS;
  const PFS = `#version 300 es
  precision highp float; in vec2 v; in vec4 vc; in vec3 vk; uniform sampler2D tA; out vec4 o;
  void main(){ float a; int k=int(vk.y+.5); vec2 q=v*2.-1.; float r=length(q);
    if(k==0){ a=smoothstep(1.,0.,r); a*=a; } else if(k==1){ a=smoothstep(1.,.35,r); } else if(k==2){ a=smoothstep(.16,.0,abs(r-.82)); } else if(k==3){ a=pow(max(0.,1.-abs(q.y)),2.)*smoothstep(1.,.2,abs(q.x)); a+=.0; }
    else if(k==4){ vec4 t=textureLod(tA,v,vk.z); o=vec4(vc.rgb*t.a*vc.a,t.a*vc.a); return; } else if(k==5){ a=max(0.,1.-abs(q.x)*abs(q.y)*14.-r*.9); a*=a; } else { a=step(max(abs(q.x),abs(q.y)),1.); }
    o=vec4(vc.rgb*a*vc.a,a*vc.a*vk.x); }`;

  const DOWN = `#version 300 es
  precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 px; uniform float uThr; out vec4 o;
  vec3 s(vec2 p){ vec3 c=min(texture(t,p).rgb,vec3(6.)); if(uThr>0.){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(uThr,uThr+.7,l); } return c; }
  void main(){ o=vec4((s(uv)*4.+s(uv+px)+s(uv-px)+s(uv+vec2(px.x,-px.y))+s(uv-vec2(px.x,-px.y)))/8.,1.); }`;
  const UP = `#version 300 es
  precision highp float; in vec2 uv; uniform sampler2D t; uniform vec2 px; uniform float uMul; out vec4 o;
  void main(){ vec3 c=texture(t,uv+vec2(-px.x*2.,0.)).rgb+texture(t,uv+vec2(px.x*2.,0.)).rgb+texture(t,uv+vec2(0.,px.y*2.)).rgb+texture(t,uv+vec2(0.,-px.y*2.)).rgb; c+=2.*(texture(t,uv+px).rgb+texture(t,uv-px).rgb+texture(t,uv+vec2(px.x,-px.y)).rgb+texture(t,uv-vec2(px.x,-px.y)).rgb); o=vec4(c/12.*uMul,1.); }`;

  const FIN = HEAD + `uniform sampler2D tS,tB,t1; uniform vec4 uPool[6]; uniform vec4 uPoolC[6]; uniform int uPools; uniform vec4 uWave[4]; uniform vec4 uFlash; uniform float uAb,uHaze,uSat,uCine,uFade,uDpr; uniform vec3 uGrade; uniform vec4 uRip[8]; out vec4 o;
  vec2 toUv(vec2 w){ vec2 q=(w-uCam)/uView; return vec2(q.x,1.-q.y); }
  float surf(float x,float y0,float t){ float h=sin(x*.09+t*1.9)*.9+sin(x*.21-t*2.7)*.5+(texture(tNoise,vec2(x*.004+t*.02,.3)).r-.5)*3.; for(int i=0;i<8;i++){ float a=uRip[i].z; if(a>.01&&abs(uRip[i].y-y0)<30.){ float d=abs(x-uRip[i].x); float ag=uRip[i].w; h+=a*4.5*cos((d-ag*70.)*.22)*exp(-d*.035)*exp(-abs(d-ag*70.)*.03); } } return h; }
  vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
  void main(){ vec2 w=wpos(); vec2 u=uv; vec3 tint=vec3(1.),add=vec3(0.); float refl=0.; vec2 ru=uv;
    for(int i=0;i<4;i++){ if(uWave[i].z>0.){ vec2 d=w-uWave[i].xy; float r=length(d); float R0=uWave[i].w; float b=smoothstep(16.,0.,abs(r-R0)); w-=d/max(r,1.)*b*uWave[i].z*9.; } }
    if(uHaze>0.){ w.x+=sin(w.y*.16+uT*7.)*uHaze*(.4+.6*N(w*.006+uT*.02).r); w.y+=sin(w.x*.1+uT*5.)*uHaze*.4; }
    bool wet=false; if(uCine<.5){ for(int i=0;i<uPools;i++){ vec4 p=uPool[i]; if(w.x>p.x&&w.x<=p.y&&w.y>p.z-8.&&w.y<p.w&&!wet){ float y0=p.z+3.+surf(w.x,p.z,uT); float dep=w.y-y0; if(dep>0.){ wet=true; vec3 col=uPoolC[i].rgb; 
            float n=N(w*.009+vec2(uT*.02,uT*.012)).r-.5; float n2=N(w*.02-vec2(uT*.03,0.)).b-.5; vec2 o2=vec2(n*7.+n2*3.,n*4.); if(sdf(w)<0.) o2*=.2; float mir=smoothstep(26.,0.,dep)*.4; ru=toUv(vec2(w.x+n*8.,y0-dep*1.2)); refl=mir; w+=o2*smoothstep(0.,12.,dep);
            tint=mix(vec3(1.),col*1.15+.12,.62+.3*smoothstep(0.,90.,dep)); float ca=pow(1.-abs(N(w*.013+uT*.018).g-N(w*.013-uT*.014+.4).g),14.); add=col*(.10+ca*.32*exp(-dep*.018))+col*smoothstep(1.7,0.,dep)*1.5+(col+.35)*smoothstep(.8,.0,dep)*.8; add*=.75; } } }
      float d0=sdf(w); if(d0<0.&&d0>-15.&&refl==0.){ vec4 m=texture(tMat,w/uWorld); float sh=max(m.x*.55,m.y*.85); float dU=sdf(w+vec2(0.,-3.))-sdf(w+vec2(0.,3.)); if(sh>.05&&dU>4.2){ float D=-d0; float nn=(N(vec2(w.x*.03,w.y*.006)).a-.5); ru=toUv(vec2(w.x+nn*D*.55,w.y-2.*D)); refl=sh*smoothstep(15.,0.,D)*.62*smoothstep(0.,1.2,D); } } }
    u=toUv(w); u=clamp(u,.001,.999); vec3 c; if(uAb>.001){ vec2 a=(uv-.5)*uAb; c=vec3(texture(tS,u+a).r,texture(tS,u).g,texture(tS,u-a).b); } else c=texture(tS,u).rgb;
    if(refl>0.&&ru.y<1.&&ru.y>0.) c=c*(1.-refl*.35)+texture(tS,ru).rgb*refl; c=c*tint+add; c+=texture(tB,u).rgb*.62;
    c*=uGrade; float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,uSat); c=aces(c*1.02); vec2 q=uv-.5; c*=1.-dot(q,q)*.62; c+=(h21(uv*uView*3.+fract(uT)*61.)-.5)*.022; c=mix(c,uFlash.rgb,uFlash.a); c*=uFade; o=vec4(c,1.); }`;

  // ---- deep-space scene for title, intro and ending
  const SPACE = HEAD + `uniform float uMode,uK,uBeat; out vec4 o;
  float fb(vec2 p){ return N(p).r*.55+N(p*2.3+.2).r*.28+N(p*5.1+.5).b*.17; }
  vec3 st(vec2 p,float s,float th,float str){ vec2 g=p/s; vec2 c=floor(g),f=fract(g)-.5; float r=h21(c); vec2 q=(f-(vec2(h21(c+1.),h21(c+2.))-.5)*.7)*vec2(1./(1.+str),1.); float d=length(q); float tw=.6+.4*sin(uT*(1.+3.*r)+r*50.); return step(th,r)*(exp(-d*d*(700.-r*400.))+exp(-d*11.)*.05*step(str,.5))*tw*mix(vec3(.65,.8,1.),vec3(1.,.78,.7),h21(c+4.)); }
  void main(){ vec2 s=vec2(uv.x,1.-uv.y)*uView; vec2 c0=s-uView*.5; vec3 c=vec3(.006,.004,.018); float dr=uT*(uMode>1.5?26.:1.6);
    vec2 np=(s+vec2(dr*.35,0.))*.0011; float n=fb(np+fb(np*1.7)*.22); float n2=fb(np*1.4+.4); c+=vec3(.42,.07,.38)*pow(smoothstep(.38,.75,n),1.6)*1.1; c+=vec3(.05,.2,.42)*pow(smoothstep(.4,.78,n2),1.5)*1.1; c+=vec3(1.,.45,.3)*pow(smoothstep(.55,.8,n*n2*2.2),2.)*.5; c*=.55+.9*fb(np*3.);
    float str=uMode>1.5?5.:0.; c+=st(s+vec2(dr*.6,0.),9.,.8,str)*.6; c+=st(s+vec2(dr*1.2,3.),17.,.82,str)*1.; c+=st(s+vec2(dr*2.4,9.),37.,.8,str)*1.7;
    if(uMode<2.5){ float k=uMode>1.5?uK:0.; vec2 pc=uMode>1.5?vec2(uView.x*.24-k*26.,uView.y*.56):vec2(uView.x*.5+min(uView.x*.29,95.),uView.y+min(uView.x,uView.y*1.5)*.16); float r=uMode>1.5?62.-k*8.:min(uView.x,uView.y*1.78)*.43; vec2 q=(s-pc)/r; float d=length(q); vec3 L=normalize(vec3(-.62,-.72,.42));
      if(d<1.){ float z=sqrt(1.-d*d); vec3 nn=vec3(q,z); vec2 sp=vec2(atan(nn.x,nn.z)*.16+uT*.0022,nn.y*.27); float t=fb(sp+vec2(fb(sp*2.)*.14,0.)); float cl=fb(sp*1.8+vec2(uT*.0018,.3)); vec3 land=mix(vec3(.22,.05,.26),vec3(.85,.3,.38),smoothstep(.38,.62,t)); land=mix(land,vec3(1.,.66,.42),smoothstep(.6,.74,t)); float sea=smoothstep(.42,.38,t); land=mix(land,vec3(.1,.35,.25),sea*.8); float e=.02; float bump=fb(sp+vec2(e,0.))-t; float df=clamp(dot(nn,L)+bump*1.6,0.,1.);
        vec3 pcx=land*df*1.5; pcx+=vec3(.5,1.,.4)*sea*smoothstep(.2,.0,df)*.25; pcx=mix(pcx,vec3(1.,.8,.86)*df*1.05,smoothstep(.54,.8,cl)*.55); float lights=step(.72,N(sp*9.).a)*smoothstep(.12,.0,df)*smoothstep(.5,.6,t); pcx+=vec3(1.,.55,.25)*lights*.5; pcx+=vec3(1.,.36,.66)*pow(1.-z,3.4)*(df*1.1+.1);
        if(uMode>1.5&&k<1.){ float cr=smoothstep(.05,.0,abs(N(q*.33).g-.02)-.01-k*.05)*smoothstep(0.,.3,k); pcx+=vec3(3.,1.4,.4)*cr*(1.+sin(uT*30.)*.4)+vec3(2.,.8,.3)*k*k*k; } if(uMode<1.5||k<1.) c=pcx*smoothstep(1.,.992,d)+c*(1.-smoothstep(1.,.992,d)); }
      if(uMode<1.5||k<1.){ float at=exp(-max(0.,d-1.)*11.)*step(.985,d); float li=clamp(dot(normalize(q),normalize(L.xy))*.8+.35,0.,1.); c+=vec3(1.,.36,.62)*at*li*1.1; }
      if(uMode>1.5&&k>=1.){ float a=uK-1.; float R1=a*170.; float dd=length(s-pc); c+=vec3(2.6,1.5,.8)*smoothstep(26.+a*20.,0.,abs(dd-R1*.75))*exp(-a*1.1); vec2 e=(s-pc)*mat2(.95,-.3,.3,.95); float rg=length(e*vec2(1.,3.6)); c+=vec3(1.4,1.9,2.6)*smoothstep(9.+a*6.,0.,abs(rg-R1*1.5))*exp(-a*.9); float fbk=N((s-pc)*.006/(1.+a*.7)).r; c+=vec3(3.,1.2,.4)*exp(-dd/(16.+a*52.))*smoothstep(.2,.7,fbk+.25)*2.6*exp(-a*.8); c+=vec3(6.)*exp(-a*7.); } }
    if(uMode>2.5){ vec2 q=c0-vec2(0.,-12.); float a=atan(q.y,q.x),r=length(q)+1.; float id=floor(a*22.); float h=h21(vec2(id,3.)); float z=fract(h+uT*(.35+h*.5)); float b=smoothstep(.5,.0,abs(fract(a*22.)-.5)-.05)*smoothstep(.08,.0,abs(fract(r/260.-z)-.0)); c=c*.7+mix(vec3(.4,.8,1.),vec3(1.,.4,.8),step(.6,h))*b*r*.012*(1.+uBeat*.8); c+=vec3(.5,.2,.6)*exp(-r*.018)*.5; }
    o=vec4(c,1.); }`;

  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function prog(name, vs, fs) {
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); if (vs === VS) gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); P[name] = { p, a, b, u: {} };
  }
  function checkPrograms() {
    for (const n in P) { const o = P[n]; if (!gl.getProgramParameter(o.p, gl.LINK_STATUS)) throw new Error(n + ': ' + (gl.getShaderInfoLog(o.a) || '') + (gl.getShaderInfoLog(o.b) || '') + gl.getProgramInfoLog(o.p)); }
  }
  const U = (o, n) => (n in o.u ? o.u[n] : (o.u[n] = gl.getUniformLocation(o.p, n)));
  let cur = null, unit = 0;
  const use = n => { cur = P[n]; gl.useProgram(cur.p); unit = 0; };
  const f1 = (n, v) => gl.uniform1f(U(cur, n), v), f2 = (n, a, b) => gl.uniform2f(U(cur, n), a, b), i1 = (n, v) => gl.uniform1i(U(cur, n), v), f3 = (n, v) => gl.uniform3f(U(cur, n), v[0], v[1], v[2]), v4 = (n, a) => gl.uniform4fv(U(cur, n), a);
  const tx = (n, t) => { const l = U(cur, n); if (!l) return; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, unit++); };
  function tex(w, h, ifmt, fmt, type, data, o = {}) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, w, h, 0, fmt, type, data);
    const wr = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wr); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wr);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, o.near ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, o.mip ? gl.LINEAR_MIPMAP_LINEAR : o.near ? gl.NEAREST : gl.LINEAR); if (o.mip && data) gl.generateMipmap(gl.TEXTURE_2D); return t;
  }
  function fbo(name, w, h, fmts) {
    if (F[name]) { F[name].t.forEach(t => gl.deleteTexture(t)); gl.deleteFramebuffer(F[name].f); }
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const t = fmts.map((h16, i) => { const q = h16 && hdr ? tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, null) : tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, q, 0); return q; });
    gl.drawBuffers(fmts.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); F[name] = { f, t, w, h };
  }
  const bind = n => { const f = n ? F[n] : null; gl.bindFramebuffer(gl.FRAMEBUFFER, f ? f.f : null); gl.viewport(0, 0, f ? f.w : cv.width, f ? f.h : cv.height); };

  // tileable noise: R fbm, G cracks (voronoi edge distance), B second fbm, A fine value noise
  function noiseTex() {
    const S = 512, d = new Uint8Array(S * S * 4); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const lat = Array.from({ length: 2 }, () => Float32Array.from({ length: 65536 }, rnd));
    const vn = (L, x, y, p) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = (i, j) => L[((i % p + p) % p) + ((j % p + p) % p) * 256]; return (a(xi, yi) * (1 - sx) + a(xi + 1, yi) * sx) * (1 - sy) + (a(xi, yi + 1) * (1 - sx) + a(xi + 1, yi + 1) * sx) * sy; };
    const K = 14, pts = Array.from({ length: K * K }, () => [rnd(), rnd()]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S; let a = 0, b = 0, am = .5; for (let o = 0; o < 5; o++) { const p = 5 << o; a += am * vn(lat[0], u * p, v * p, p); b += am * vn(lat[1], u * p, v * p, p); am *= .5; }
      const cx = Math.floor(u * K), cy = Math.floor(v * K); let f1 = 9, f2 = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = pts[((cx + i + K) % K) + ((cy + j + K) % K) * K], dx = cx + i + q[0] - u * K, dy = cy + j + q[1] - v * K, D = Math.sqrt(dx * dx + dy * dy); if (D < f1) { f2 = f1; f1 = D; } else if (D < f2) f2 = D; }
      const o = (y * S + x) * 4; d[o] = Math.max(0, Math.min(255, (a / .97 - .5) * 1.75 * 255 + 128)); d[o + 1] = Math.min(255, (f2 - f1) * 255); d[o + 2] = Math.max(0, Math.min(255, (b / .97 - .5) * 1.75 * 255 + 128)); d[o + 3] = vn(lat[1], u * 128, v * 128, 128) * 255;
    }
    return tex(S, S, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, d, { repeat: true, mip: true });
  }

  // geometry buffers
  const SF = 11; let sprA = new Float32Array(6000 * 6 * SF), sprN = 0, parA = new Float32Array(6000 * 6 * SF), parN = 0, ligA = new Float32Array(512 * 8), ligN = 0, sBuf, sVao, lBuf, lVao, qVao;
  function setupGeom() {
    qVao = gl.createVertexArray(); gl.bindVertexArray(qVao); const q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    sVao = gl.createVertexArray(); gl.bindVertexArray(sVao); sBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sBuf); gl.bufferData(gl.ARRAY_BUFFER, sprA.byteLength, gl.DYNAMIC_DRAW);
    [[0, 2, 0], [1, 2, 2], [2, 4, 4], [3, 3, 8]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, SF * 4, o * 4); });
    lVao = gl.createVertexArray(); gl.bindVertexArray(lVao); const c = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, c); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    lBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lBuf); gl.bufferData(gl.ARRAY_BUFFER, ligA.byteLength, gl.DYNAMIC_DRAW); [[1, 0], [2, 4]].forEach(([l, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, o * 4); gl.vertexAttribDivisor(l, 1); });
  }
  function init() {
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false }); if (!gl) return false;
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')); gl.getExtension('OES_texture_float_linear');
    prog('bg', VS, BG); prog('ter', VS, TERR); prog('spr', SVS, SFS); prog('lig', LVS, LFS); prog('cmb', VS, CMB); prog('par', PVS, PFS); prog('down', VS, DOWN); prog('up', VS, UP); prog('fin', VS, FIN); prog('space', VS, SPACE); prog('flat', SVS, FLAT); checkPrograms();
    setupGeom(); T.noise = noiseTex(); ready = true;
    cv.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 300); });
    return true;
  }
  let sizeKey = '';
  function resize(outW, outH, w, h) {
    const key = [w, h, outW, outH].join(); if (key === sizeKey || !ready) return; sizeKey = key; W = w; H = h; oW = outW; oH = outH; cv.width = outW; cv.height = outH;
    fbo('g', W, H, [0, 0, 0]); fbo('l', W, H, [1]); fbo('s', W, H, [1]); let bw = W, bh = H; for (let i = 0; i < 5; i++) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); fbo('b' + i, bw, bh, [1]); }
  }
  // ---- static world textures
  function world(w, h, sdfData, sw, shh, maps) {
    T.ww = w; T.wh = h; const h16 = new Float32Array(sdfData); [T.sdf, T.rock, T.acc, T.amb, T.mat].forEach(t => t && gl.deleteTexture(t)); T.sdf = tex(sw, shh, gl.R16F, gl.RED, gl.FLOAT, h16);
    ['rock', 'acc', 'amb', 'mat'].forEach((n, i) => T[n] = tex(maps[i].w, maps[i].h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, maps[i].d));
  }
  function patchSdf(x, y, w, h, data) { gl.bindTexture(gl.TEXTURE_2D, T.sdf); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RED, gl.FLOAT, data); }
  function atlas(a, g) { const up = c => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D); [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); return t; }; T.a = up(a); T.gl = up(g); }

  function put(A, n, x, y, u, v, r, g, b, a, k0, k1, k2) { let i = n * SF; A[i++] = x; A[i++] = y; A[i++] = u; A[i++] = v; A[i++] = r; A[i++] = g; A[i++] = b; A[i++] = a; A[i++] = k0; A[i++] = k1; A[i] = k2; }
  function quad(A, n, c, uv, col, k) { // c: 4 corners tl,tr,br,bl
    const [r, g, b, a] = col, t = [[0, uv[0], uv[1]], [1, uv[2], uv[1]], [2, uv[2], uv[3]], [0, uv[0], uv[1]], [2, uv[2], uv[3]], [3, uv[0], uv[3]]];
    for (let i = 0; i < 6; i++) { const q = t[i], p = q[0] * 2; put(A, n + i, c[p], c[p + 1], q[1], q[2], r, g, b, a, k[0], k[1], k[2]); }
  }
  const C4 = new Float32Array(8);
  // textured sprite. o: rot, sx, sy, a, tint[3], em, flash, lit, skew
  function sprite(s, x, y, o) {
    if (!s || sprN + 6 > sprA.length / SF) return; const sx = o.sx == null ? 1 : o.sx, sy = o.sy == null ? 1 : o.sy, ro = o.rot || 0, cs = Math.cos(ro), sn = Math.sin(ro), sk = o.skew || 0, x0 = -s.ox * sx, y0 = -s.oy * sy, x1 = (s.w - s.ox) * sx, y1 = (s.h - s.oy) * sy;
    const P0 = (i, a, b) => { a += sk * -b; C4[i] = x + a * cs - b * sn; C4[i + 1] = y + a * sn + b * cs; }; P0(0, x0, y0); P0(2, x1, y0); P0(4, x1, y1); P0(6, x0, y1); const t = o.tint; COL[0] = t ? t[0] : 1; COL[1] = t ? t[1] : 1; COL[2] = t ? t[2] : 1; COL[3] = o.a == null ? 1 : o.a; K3[0] = o.em == null ? 1 : o.em; K3[1] = o.flash || 0; K3[2] = o.lit == null ? 1 : o.lit; quad(sprA, sprN, C4, s.uv, COL, K3); sprN += 6;
  }
  const COL = [1, 1, 1, 1], K3 = [0, 0, 0], FULL = [0, 0, 1, 1];
  // particle quad. kind: 0 glow 1 disc 2 ring 3 beam 5 star 6 box ; add: 0 additive .. 1 alpha
  function part(x, y, rx, ry, rot, r, g, b, a, kind, cover) {
    if (parN + 6 > parA.length / SF) return; const cs = Math.cos(rot), sn = Math.sin(rot); C4[0] = x - rx * cs + ry * sn; C4[1] = y - rx * sn - ry * cs; C4[2] = x + rx * cs + ry * sn; C4[3] = y + rx * sn - ry * cs; C4[4] = x + rx * cs - ry * sn; C4[5] = y + rx * sn + ry * cs; C4[6] = x - rx * cs - ry * sn; C4[7] = y - rx * sn + ry * cs; COL[0] = r; COL[1] = g; COL[2] = b; COL[3] = a; K3[0] = cover || 0; K3[1] = kind; K3[2] = 0; quad(parA, parN, C4, FULL, COL, K3); parN += 6;
  }
  function silhouette(s, x, y, sc, flip, col, a, blur) { if (parN + 6 > parA.length / SF) return; const w = s.w * sc, h = s.h * sc, x0 = x - s.ox * sc * flip, y0 = y - s.oy * sc; C4[0] = x0; C4[1] = y0; C4[2] = x0 + w * flip; C4[3] = y0; C4[4] = x0 + w * flip; C4[5] = y0 + h; C4[6] = x0; C4[7] = y0 + h; K3[0] = 1; K3[1] = 4; K3[2] = blur; COL[0] = col[0]; COL[1] = col[1]; COL[2] = col[2]; COL[3] = a; quad(parA, parN, C4, s.uv, COL, K3); parN += 6; }
  function light(x, y, r, c, i, shadow) { if (ligN >= 510 || x < cam.x - r || x > cam.x + VW + r || y < cam.y - r || y > cam.y + VH + r) return; const o = ligN * 8; ligA[o] = x; ligA[o + 1] = y; ligA[o + 2] = r; ligA[o + 3] = shadow && opt.shadows ? 1 : 0; ligA[o + 4] = c[0]; ligA[o + 5] = c[1]; ligA[o + 6] = c[2]; ligA[o + 7] = i; ligN++; }

  const opt = { shadows: true, bloom: true };
  const view = { cx: 0, cy: 0 };
  const common = t => { f2('uCam', view.cx, view.cy); f2('uView', VW, VH); f1('uT', t); f2('uWorld', T.ww || 1, T.wh || 1); tx('tNoise', T.noise); tx('tSdf', T.sdf); tx('tRock', T.rock); tx('tAcc', T.acc); tx('tAmb', T.amb); tx('tMat', T.mat); };
  const tri = () => { gl.bindVertexArray(qVao); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function flushSpr(A, n) { if (!n) return; gl.bindVertexArray(sVao); gl.bindBuffer(gl.ARRAY_BUFFER, sBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, A, 0, n * SF); gl.drawArrays(gl.TRIANGLES, 0, n); }
  let bgN = 0;
  const markBg = () => { bgN = sprN; };          // sprites pushed before this call are parallax art, behind the terrain
  function begin(cx, cy) { view.cx = cx; view.cy = cy; sprN = parN = ligN = bgN = 0; }
  function end(o) { // o: t,z0,z1,zf,alarm,dark,pools,waves,flash,ab,haze,sat,grade,rip,fade
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    bind('g'); use('bg'); common(o.t); i1('uZ0', o.z0); i1('uZ1', o.z1); f1('uZf', o.zf); f1('uAlarm', o.alarm); tri();
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const spr = (from, n) => { if (n <= from) return; use('spr'); f1('uClip', R.clipY); f2('uCam', view.cx, view.cy); f2('uView', VW, VH); tx('tA', T.a); tx('tG', T.gl); flushSpr(sprA.subarray(from * SF), n - from); };
    spr(0, bgN); use('ter'); common(o.t); f1('uAlarm', o.alarm); tri(); spr(bgN, sprN);
    // lights
    bind('l'); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); const sc = hdr ? 1 : .3;
    if (ligN) { gl.blendFunc(gl.ONE, gl.ONE); use('lig'); f2('uCam', view.cx, view.cy); f2('uView', VW, VH); f2('uWorld', T.ww, T.wh); f2('uRes', W, H); f1('uScale', sc); tx('tN', F.g.t[1]); tx('tSdf', T.sdf); gl.bindVertexArray(lVao); gl.bindBuffer(gl.ARRAY_BUFFER, lBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ligA, 0, ligN * 8); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, ligN); }
    gl.disable(gl.BLEND); bind('s'); use('cmb'); common(o.t); f1('uScale', sc); f1('uAlarm', o.alarm); f1('uDark', o.dark); tx('t0', F.g.t[0]); tx('t2', F.g.t[2]); tx('tL', F.l.t[0]); tri();
    particles(); post(o, 0);
  }
  function particles() { if (!parN) return; gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('par'); f2('uCam', view.cx, view.cy); f2('uView', VW, VH); tx('tA', T.a); flushSpr(parA, parN); gl.disable(gl.BLEND); }
  function space(o) { // cinematic: mode 1 orbit, 2 planet blowing up, 3 hyperspace; sprites drawn flat-lit on top
    gl.disable(gl.BLEND); bind('g'); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); bind('s'); use('space'); common(o.t); f1('uMode', o.mode); f1('uK', o.k || 0); f1('uBeat', o.beat || 0); tri();
    if (o.under) { particles(); parN = 0; o.under(); }
    if (sprN) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use('flat'); f2('uCam', view.cx, view.cy); f2('uView', VW, VH); tx('tA', T.a); tx('tG', T.gl); flushSpr(sprA, sprN); gl.disable(gl.BLEND); }
    particles(); post(o, 1);
  }
  function post(o, cine) {
    gl.disable(gl.BLEND); const n = 5; let src = F.s; for (let i = 0; i < n; i++) { bind('b' + i); use('down'); f1('uThr', i ? 0 : .8); f2('px', .5 / F['b' + i].w * 1.4, .5 / F['b' + i].h * 1.4); tx('t', src.t[0]); tri(); src = F['b' + i]; }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = n - 2; i >= 0; i--) { bind('b' + i); use('up'); f1('uMul', .82); f2('px', .5 / F['b' + (i + 1)].w, .5 / F['b' + (i + 1)].h); tx('t', F['b' + (i + 1)].t[0]); tri(); } gl.disable(gl.BLEND);
    bind(null); use('fin'); common(o.t); tx('tS', F.s.t[0]); tx('tB', F.b0.t[0]); f1('uCine', cine); f1('uAb', o.ab || 0); f1('uHaze', o.haze || 0); f1('uSat', o.sat == null ? 1.08 : o.sat); f3('uGrade', o.grade || [1, 1, 1]); f1('uFade', o.fade == null ? 1 : o.fade); v4('uFlash', o.flash || [0, 0, 0, 0]);
    const w = new Float32Array(16); (o.waves || []).slice(-4).forEach((q, i) => w.set([q.x, q.y, q.k, q.r], i * 4)); v4('uWave', w); const pa = new Float32Array(24), pc = new Float32Array(24), ps = (o.pools || []).slice(0, 6); ps.forEach((q, i) => { pa.set([q.x0, q.x1, q.y0, q.y1], i * 4); pc.set([...q.col, 1], i * 4); }); v4('uPool', pa); v4('uPoolC', pc); i1('uPools', ps.length); const rp = new Float32Array(32); (o.rip || []).slice(-8).forEach((q, i) => rp.set([q.x, q.y, q.a, q.t], i * 4)); v4('uRip', rp); tri();
  }
  const FLAT = `#version 300 es
  precision highp float; in vec2 v; in vec4 vc; in vec3 vk; uniform sampler2D tA,tG; out vec4 o; void main(){ vec4 a=texture(tA,v); vec3 g=texture(tG,v).rgb; o=vec4(mix(a.rgb*vc.rgb,vec3(a.a),vk.y)*vc.a+g*vk.x*vc.a,a.a*vc.a); }`;
  return { clipY: 1e9, init, resize, world, patchSdf, atlas, begin, end, space, sprite, part, silhouette, light, markBg, opt, get gl() { return gl; }, stats: () => ({ sprN, parN, ligN, W, H, hdr }) };
})();
