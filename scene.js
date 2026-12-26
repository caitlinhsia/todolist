// The moving scenes behind the app, drawn by the graphics chip so there are no videos to download. Only the mountain's land is a picture.
// Each one shows time passing: the sun or moon sets, the clouds clear. The dial does the counting.
(root => {
  const SHARED = `precision highp float;uniform vec2 R;uniform float T,P,K,G,N,D,W,C;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// H at the four corners around p, worked out together, then blended.
float V(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 x=fract(vec2(i.x,i.x+1.)*123.34).xyxy,y=fract(vec2(i.y,i.y+1.)*456.21).xxyy,d=x*(x+45.32)+y*(y+45.32),h=fract((x+d)*(y+d));h.xy=mix(h.xz,h.yw,f.x);return mix(h.x,h.y,f.y);}
float F(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*V(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
// Every F is costly, so each scene works one out only where it can be seen.
// W is 1 while the page is light, in the daytime.
// Night and early morning, 0 to 1: N and D. The moon has a clean edge and faint grey seas; a few small stars keep away from it and from the horizon.
float moon(float d,float r){return smoothstep(r+1.1/R.y,r-1.1/R.y,d);}
vec3 face(vec2 s,float r){vec2 m=s/r;return vec3(1.75,1.72,1.62)*(.70+.30*smoothstep(.30,.62,F(m*1.15+5.3)))*(1.-.22*dot(m,m));}
float stars(vec2 p,float up,float d){float k=min(22.,R.y*.036);p*=k;vec2 i=floor(p),f=fract(p)-.5;float h=H(i+.7);vec2 o=(vec2(H(i+3.1),H(i+8.6))-.5)*.7;
 return step(.80,h)*smoothstep(1.25*k/R.y+.004,0.,length(f-o))*(.45+.55*H(i+5.))*(.82+.18*sin(T*.9+h*60.))*smoothstep(.10,.34,up)*smoothstep(.10,.30,d);}
// Drifting clouds on a high, flat layer, so they crowd together towards the horizon. up: height above it. s: the sun, from here.
// Returns how much light each bit of cloud catches, and how thick it is.
vec2 clouds(float x,float up,vec2 s,float cover,float speed){float k=1./(up+.10);vec2 u=vec2(x*k*.62-T*speed,k*.85+T*speed*.18);
 vec2 w=vec2(F(u*1.3+4.),F(u*1.3+9.))-.5;float n=F(u+w*.9);if(n+.08<cover)return vec2(0.);n+=.16*(F(u*4.3+w)-.5);if(n<=cover)return vec2(0.);
 float toward=F(u+w*.9+vec2(.16*clamp(s.x*6.,-1.,1.),-.22));float a=smoothstep(cover,cover+.24,n);
 return vec2(clamp(.52+(n-toward)*2.3+.28*(1.-a),0.,1.),a*smoothstep(.0,.05,up));}
// Settles a scene behind words: quieter colour, deepening gently towards the top, and melting into the page at the foot. sun: how far away it is.
vec3 settle(vec3 c,vec3 page,float y,float sun){c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,mix(mix(.95,1.,N),1.12,W));
 c=mix(c,page,mix(mix(mix(.80,.70,K),mix(.12,.22,K),N),.46,W)*smoothstep(mix(.42,.16,K),mix(1.02,.90,K),y)*(1.-.85*exp(-sun*sun*mix(170.,190.,K))));
 return mix(c,page,smoothstep(mix(.20,.50,K),0.,y));}
// The finished moment: up, then away. G runs 0 to 1.
float beam(){return G>0.?sin(3.1416*pow(G,.7)):0.;}
vec3 film(vec3 c){return pow((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),vec3(.4545));}
`;
  // Worked out once for each picture, not at every point of it.
  const FLAT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', KOI = 'varying vec4 k0,k1,k2,k3,k4,k5;\n', PLACED = {
    // Where koi k is at time t: a slow wandering loop that stays inside the window. Each k0 to k5 is where it is, then which way it is heading.
    pond: KOI + `attribute vec2 a;
vec2 at(float k,float t,float A){float a=t*(.085+.022*H(vec2(k,3.)))*(mod(k,2.)<.5?1.:-1.)+k*2.3;return vec2(A*.5,.44)+vec2(cos(a)*(.20+.13*H(vec2(k,6.)))+.05*sin(a*2.3+k),sin(a+.5*sin(a*.7+k))*(.18+.13*H(vec2(k,8.))));}
vec4 swim(float k){float A=R.x/R.y;vec2 o=at(k,T,A);return vec4(o,normalize(at(k,T+.4,A)-o));}
void main(){k0=swim(0.);k1=swim(1.);k2=swim(2.);k3=swim(3.);k4=swim(4.);k5=swim(5.);gl_Position=vec4(a,0.,1.);}`
  };
  const DRAW = {
    sea: `void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,wide=step(1.,as),x=(q.x-.5)*as,L=K*smoothstep(2.5,4.,as),hz=mix(mix(.72,.52,wide),.62,K);
 float sx=mix(mix(.135,.23*as,wide),mix(mix(.34,.415,wide),.35,L)*as,K),r=mix(mix(.018,.026,wide),.034,K),sy=mix(hz+mix(mix(.070,.23,wide),.06,K),hz-r*1.3,P);
 float low=smoothstep(.0,1.,P),dusk=smoothstep(.82,1.,P);
 vec3 zen=mix(vec3(.045,.135,.33),vec3(.030,.045,.15),low),mid=mix(vec3(.21,.40,.62),vec3(.24,.15,.30),low),hor=mix(vec3(.36,.52,.62),vec3(.74,.30,.17),low);hor=mix(hor,vec3(.42,.13,.15),dusk);
 vec3 sun=mix(vec3(1.,.90,.76),vec3(1.,.50,.24),smoothstep(0.,.9,P)),c;
 float day=D*(1.-.8*low);zen=mix(mix(zen,vec3(.075,.165,.36),day),vec3(.004,.014,.042),N);mid=mix(mix(mid,vec3(.36,.38,.54),day),vec3(.012,.046,.112),N);hor=mix(mix(hor,vec3(.86,.47,.33),day),vec3(.062,.150,.255),N);
 sun=mix(mix(sun,vec3(1.,.74,.52),day),mix(vec3(.80,.88,1.),vec3(1.,.82,.62),low*.8),N);
 zen=mix(zen,mix(mix(vec3(.07,.25,.54),vec3(.15,.27,.52),D),vec3(.24,.22,.46),low),W);mid=mix(mid,mix(mix(vec3(.26,.50,.74),vec3(.48,.50,.68),D),vec3(.62,.36,.42),low),W);hor=mix(hor,mix(mix(vec3(.62,.76,.84),vec3(.98,.62,.46),D),vec3(1.0,.46,.24),low),W);
 vec3 page=mix(vec3(.039,.129,.216),vec3(.910,.937,.949),W);
 float up=max(q.y-hz,0.);vec2 s=vec2(x-sx,q.y-sy);float d=length(s);
 vec3 haze=hor*mix(.80,1.05,exp(-abs(s.x)*2.2));
 if(q.y>hz){float h=up/(1.-hz);c=mix(haze,mid,smoothstep(.0,.42,h));c=mix(c,zen,smoothstep(.25,1.05,h));
  float glow=.030/(d*d*9.+.030)*.36+.20*exp(-d*7.)+.12*exp(-d*2.4)+.20*beam()*exp(-d*2.6);c+=sun*glow*mix(1.,.72,low)*mix(1.,.30,N);if(N>0.)c+=vec3(.80,.88,1.)*N*stars(vec2(x,q.y),h,d)*.8;
  // The sun: brighter in the middle, softened by the air, flatter and dimmer as it nears the water.
  float dd=length(s*vec2(1.,1.+.12*low)),disc=mix(smoothstep(r*1.45,r*.55,dd),moon(d,r),N);vec3 orb=mix(vec3(2.6,2.35,2.0),vec3(2.5,1.05,.42),smoothstep(.1,.95,P))*mix(.62,1.,sqrt(max(0.,1.-min(1.,dd*dd/(r*r)))));
  orb*=mix(1.,.55+.45*smoothstep(-.6,1.,s.y/r),low);
  if(N*disc>0.)orb=mix(orb,face(s,r)*mix(vec3(1.),vec3(1.,.80,.58),low*.8),N);c=mix(c,max(orb,c),disc);
  vec2 cl=clouds(x,up,s,mix(.50,.55,N),.020);vec3 lit=mix(vec3(.62,.65,.68),vec3(.86,.42,.30),low),dark=mix(vec3(.30,.38,.48),vec3(.19,.13,.22),low);
  lit=mix(lit,vec3(.88,.62,.54),day);lit=mix(lit,mix(vec3(1.15),vec3(1.2,.80,.66),low),W);dark=mix(dark,mix(vec3(.66,.74,.82),vec3(.62,.44,.52),low),W);lit=mix(lit,vec3(.120,.185,.280),N);dark=mix(dark,vec3(.012,.034,.080),N);
  vec3 cc=mix(dark,lit,cl.x)+sun*exp(-d*6.)*1.1*(1.-cl.y*.6)*mix(1.,.42,N);cc=mix(cc,haze,exp(-up*9.)*.75);
  c=mix(c,cc,cl.y*mix(.78,.86,low)*mix(1.,.72,N)*(1.-disc*mix(.55,.92,N)));
 }else{float y=hz-q.y,z=.11/(y+.012);vec2 w=vec2(x*z*3.,z*3.);
  float n=F(w*vec2(1.,2.6)+vec2(T*.12,T*.35)),m=F(w*vec2(2.7,6.)-vec2(T*.22,-T*.5)),f=smoothstep(.0,.36,y),wave=n*.6+m*.4-.48;
  vec3 deep=mix(vec3(.020,.085,.165),vec3(.018,.026,.075),low),near=mix(vec3(.008,.036,.085),vec3(.008,.011,.034),low);
  deep=mix(deep,vec3(.007,.034,.078),N);near=mix(near,vec3(.004,.020,.050),N);deep=mix(deep,mix(vec3(.05,.25,.38),vec3(.17,.16,.31),low),W);near=mix(near,mix(vec3(.12,.36,.46),vec3(.27,.24,.37),low),W);
  float shine=pow(1.-clamp(y*2.6+wave*.55,0.,1.),4.);c=mix(mix(deep,near,f),mix(mid,haze,.35)*.80,shine*mix(.72,.42,N));
  c+=mix(mid,haze,.3)*wave*mix(.34,.10,f);
  float wd=(r*1.2+y*.36)*(1.+.7*beam()),col=exp(-pow((x-sx)/wd,2.)),gl=smoothstep(.50,.63,m*.62+n*.38+.05*(1.-f));
  float seen=smoothstep(hz-r*1.6,hz+r*1.2,sy);c+=sun*col*(gl*(1.35+.35*beam())+.08)*mix(1.,.62,N)*mix(1.,.0,smoothstep(.06,.62,f))*mix(.16,1.,seen);
  c=mix(c,haze*.92,mix(.60,.22,N)*exp(-y*75.));}
 c=film(c*.86);c=mix(c,page,(1.-smoothstep(.20,.80,q.x))*L*mix(.80,.25,N));c=settle(c,page,q.y,length(vec2(x-sx,q.y-sy)));
 c+=(H(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}`,
    pond: KOI + `// Raindrop rings: the height of the water here, a little to the right, and a little further up.
vec3 ring(vec2 p,float s,float o){vec2 g=floor(p*s),f=fract(p*s)-.5;float e=.004*s;vec3 a=vec3(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 k=vec2(float(i),float(j)),id=g+k;float h=H(id+o),t=fract(T*.16+h*7.),r=t*1.05;vec2 c=f-k-(vec2(H(id+o+3.),H(id+o+7.))-.5)*.7;float l=length(c);
 if(abs(l-r)<.13+e){vec3 d=vec3(l,length(c+vec2(e,0)),length(c+vec2(0,e)))-r;a+=sin(d*42.)*smoothstep(.13,0.,abs(d))*(1.-t)*(1.-t);}}return a;}
float pad(vec2 p,vec2 c,float r,float a){vec2 d=p-c;float l=length(d),an=atan(d.y,d.x)-a;an=mod(an+3.1416,6.2832)-3.1416;return smoothstep(.004,-.004,l-r)*smoothstep(.0,.03,abs(an)-.22*smoothstep(0.,r*.5,l));}
// One koi seen from above: which one, where, heading which way, how long. Returns its colour, and how solid it is.
vec4 koi(vec2 p,float k,vec2 o,vec2 h,float z,float soft){vec2 d=(p-o)/z;
 float u=dot(d,h),v=dot(d,vec2(-h.y,h.x));if(abs(u)>.75||abs(v)>.4)return vec4(0.);
 v+=.055*sin(u*6.5+T*(2.3+.5*H(vec2(k,2.)))+k*3.)*smoothstep(.38,-.5,u);
 float s=max(.012,1.1/(z*R.y))*soft,x=clamp((u+.36)/.86,0.,1.),w=.205*pow(x,.72)*sqrt(1.-x)+.02*step(x,.9)*(1.-x);
 float body=smoothstep(s,-s,abs(v)-w)*step(-.36,u)*step(u,.5);
 float t=-.28-u,tail=smoothstep(s,-s,abs(v)-.022-t*.46)*smoothstep(0.,.02,t)*smoothstep(s,-s,t-.17-abs(v)*.95);
 vec2 f=vec2(u-.13,abs(v)-.125);f=vec2(f.x*.62-f.y*.78,f.x*.78+f.y*.62);float fin=smoothstep(1.+s*8.,1.-s*8.,length(f/vec2(.085,.042)))*step(.03,abs(v));
 float a=max(body,max(tail*.72,fin*.62)*(1.-body));if(soft>1.||a<=0.)return vec4(0.,0.,0.,a); // a shadow needs no colours
 vec3 white=vec3(.97,.94,.88),red=vec3(.90,.27,.13),c=white;float n=V(vec2(u*6.+k*7.,v*7.+k*3.)),m=V(vec2(u*8.+k*5.,v*9.-k*4.));
 float t6=mod(k,6.);if(t6<.5||t6>4.5)c=mix(white,red,smoothstep(.46,.54,n));
 else if(t6<1.5)c=mix(vec3(.95,.55,.16),vec3(1.,.74,.34),smoothstep(.1,.0,abs(v)));
 else if(t6<2.5)c=mix(mix(white,red,smoothstep(.45,.53,n)),vec3(.10,.11,.13),smoothstep(.60,.67,m));
 else if(t6<3.5)c=mix(red,vec3(.98,.46,.20),smoothstep(.09,.0,abs(v)));
 else c=mix(white,vec3(.98,.80,.42),smoothstep(.35,.6,n));
 c*=1.-.38*smoothstep(.45,1.,abs(v)/max(w,.01))*body;c*=1.-.16*smoothstep(.010,.0,abs(v))*smoothstep(.24,.1,u)*smoothstep(-.3,-.1,u);
 c=mix(c,vec3(.05),smoothstep(.016,.010,length(vec2(u-.385,abs(v)-.052)))*body);
 return vec4(mix(c,white,.45*max(tail,fin)*(1.-body)),a);}
void main(){vec2 p=gl_FragCoord.xy/R.y;if(C>0.&&length(p-.5)>.506){gl_FragColor=vec4(.075,.20,.20,1.);return;} // outside the round window
 vec2 q=p*1.5;
 vec3 a=ring(q,2.1,0.)+ring(q+4.,3.3,9.);vec2 n=(a.yz-a.x)*.36;float A=R.x/R.y;
 // Finished: one ring, spreading from the middle.
 vec2 o=p-vec2(A*.5,.5);float od=length(o),wave=sin((od-G*.75)*46.)*smoothstep(.11,0.,abs(od-G*.75))*beam();n+=o/max(od,.01)*wave*.16;float sway=F(p*2.+T*.04);
 float sky=smoothstep(.3,.75,F(p*vec2(1.6,2.4)+n*.6+sway*.4+vec2(0,T*.02)));
 vec3 c=mix(vec3(.07,.21,.21),vec3(.36,.56,.53),sky*.8);c=mix(c,vec3(.72,.84,.79),smoothstep(.62,.9,F(p*vec2(3.,1.2)+n+7.))*.4);
 vec2 r=p+n*.10;
 for(int i=0;i<6;i++){float k=float(i),z=.23+.07*H(vec2(k,4.));vec4 w=i==0?k0:i==1?k1:i==2?k2:i==3?k3:i==4?k4:k5;vec2 o=w.xy,h=w.zw;if(length(r-o)>z)continue;c*=1.-.42*koi(r+vec2(-.014,.026),k,o,h,z,5.).a;vec4 f=koi(r,k,o,h,z,1.);c=mix(c,mix(f.rgb,vec3(.12,.34,.33),.13),f.a);}
 // Night: dark, blue water that still shows the fish, and the moon lying in it, broken by the ripples. Morning: a little warm light.
 c=mix(c,c*vec3(1.10,1.0,.86)+vec3(.05,.025,0.),D);c=mix(c,c*vec3(.44,.54,.72)+vec3(.0,.008,.020),N);
 vec2 mo=(p-vec2(A*.66,.67)+n*.07)/.072;float ml=length(mo);if(N>0.&&ml<1.07)c=mix(c,vec3(.90,.92,.86)*(.80+.20*smoothstep(.3,.6,F(mo*1.15+5.3))),N*.86*smoothstep(1.07,.95,ml));c+=vec3(.20,.27,.34)*N*exp(-max(ml-1.,0.)*1.5)*.5;
 c+=vec3(.75,.9,.86)*(n.x+n.y)*mix(1.5,.8,N);
 for(int i=0;i<7;i++){float k=float(i);vec2 o=vec2(A*(.10+.84*H(vec2(k,1.7))),.10+.80*H(vec2(k,5.1)));o+=.006*vec2(sin(T*.3+k),cos(T*.24+k*2.));float r=.05+.055*H(vec2(k,9.));if(length(p-o)>r+.02)continue;
  c*=1.-.35*pad(p,o+vec2(.008,-.012),r,k*2.);vec2 d=p-o;float vein=smoothstep(.12,0.,abs(fract((atan(d.y,d.x))*1.75)-.5))*smoothstep(0.,r,length(d));
  c=mix(c,mix(vec3(.24,.42,.25),vec3(.46,.62,.33),(length(d)/r*.6+.4*H(vec2(k,2.))))*mix(vec3(1.),vec3(.40,.52,.66),N)+vein*mix(.06,.025,N),pad(p,o,r,k*2.));}
 c+=vec3(.55,.70,.62)*max(wave,0.)*.55;
 c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.82);c=mix(c,vec3(.075,.20,.20),.20+.30*smoothstep(.28,.52,od));gl_FragColor=vec4(c,1.);}`,
    // The land is a picture (img/mountain.webp): colour on top, then how far away and how high each point is, so cloud can lie between the ridges.
    peak: `uniform sampler2D M;
void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,wide=step(1.,as),x=(q.x-.5)*as,L=K*smoothstep(2.5,4.,as); // L: a long, low strip, as on a laptop
 float size=max(mix(mix(.56,max(.74,.415*as),wide),as*.30,K),as/2.95),top=mix(mix(.80,.74,wide),mix(.74,.84,L),K);vec2 m=vec2(abs((x-.13*as*wide*(1.-K)-.23*as*L)/(size*2.998)+mix(.512,.507,wide)),(top-q.y)/size+.018);
 float land=0.,far=1.,high=0.,soft=1.;vec3 rock=vec3(0.);if(m.y>0.){float my=min(m.y,.78);vec4 a=texture2D(M,vec2(m.x,my*.6664));rock=pow(a.rgb,vec3(2.2));vec2 lo=vec2(clamp(m.x,.002,.998)*.5,.6675+min(my,.99)*.3325);far=texture2D(M,lo).r;high=texture2D(M,lo+vec2(.5,0.)).r*3.6;land=a.a*step(far,.992);vec2 e=vec2(.0035,.0045);soft=(texture2D(M,lo+e).r+texture2D(M,lo-e).r+texture2D(M,lo+e*vec2(1,-1)).r+texture2D(M,lo-e*vec2(1,-1)).r+far)*.2;high=mix(high,(texture2D(M,lo+e+vec2(.5,0.)).r+texture2D(M,lo-e+vec2(.5,0.)).r)*1.8,.6);}
 float hz=top-size*.34,up=max(q.y-hz,0.),low=smoothstep(0.,1.,P);
 vec2 s=vec2(x-mix(mix(.150,.36*as,wide),mix(mix(.36,.42,wide),.085,L)*as,K),q.y-mix(mix(.775,.74,wide),.60,K));float d=length(s);
 vec3 sun=mix(vec3(1.,.84,.66),vec3(1.,.72,.46),low),haze=mix(mix(vec3(.38,.52,.72),vec3(.80,.52,.46),D),vec3(.80,.50,.36),low),h2=vec3(.30,.40,.56),mid=vec3(.34,.47,.66),zen=vec3(.17,.34,.60);
 sun=mix(sun,vec3(.80,.88,1.),N);haze=mix(haze,vec3(.085,.135,.225),N);h2=mix(h2,vec3(.040,.070,.135),N);mid=mix(mid,vec3(.026,.056,.120),N);zen=mix(zen,vec3(.008,.018,.050),N);
 haze=mix(haze,mix(mix(vec3(.52,.68,.88),vec3(1.0,.62,.48),D),vec3(1.05,.52,.28),low),W);h2=mix(h2,vec3(.36,.48,.68),W);mid=mix(mid,mix(vec3(.30,.50,.76),vec3(.50,.44,.62),low),W);zen=mix(zen,vec3(.10,.28,.58),W);
 vec3 page=mix(vec3(.067,.11,.188),vec3(.925,.937,.957),W);
 vec3 c=mix(haze,mid,smoothstep(.03,.34,up)),warm=mix(mix(vec3(.90,.95,1.02),vec3(1.10,.86,.76),D),vec3(1.05,.88,.78),low),shade=mix(vec3(.42,.46,.57),vec3(.026,.050,.105),N);warm=mix(warm,vec3(.150,.215,.320),N);
 if(land<1.){c=mix(c,zen,smoothstep(.22,.72,up));
 float r=mix(mix(.017,.022,wide),.030,K);c+=sun*(.020/(d*d*10.+.020)*.26+.18*exp(-d*6.)+.06*exp(-d*2.4)+.30*beam()*exp(-d*2.2))*mix(1.,.32,N);if(N>0.)c+=vec3(.80,.88,1.)*N*stars(vec2(x,q.y),up*1.6,d)*1.2;
 float disc=mix(smoothstep(r*1.45,r*.55,d),moon(d,r),N);if(disc>0.)c=mix(c,mix(vec3(2.6,2.25,1.85),N>0.?face(s,r)*1.25:vec3(0.),N),disc);
 vec2 cl=clouds(x*1.35+3.,up*.42+.20,s,mix(.445,.50,P)+.05*N,.030);vec3 cc=mix(shade,warm,cl.x)+sun*exp(-d*7.)*mix(.7,.30,N);cc=mix(cc,haze,exp(-up*8.)*.6);
 c=mix(c,cc,cl.y*mix(.86,.62,N)*(1.-disc*mix(.5,.92,N)));}
 // The land, fading into the air with distance.
 float z=2.+12.6*soft;vec3 ground=pow(rock,vec3(1.16))*1.22*mix(vec3(1.),vec3(1.12,.98,.86),low);ground=mix(ground,vec3(dot(ground,vec3(.3,.59,.11)))*vec3(.17,.235,.37),N);float air=1.-exp(-pow(far,1.25)*1.35);
 ground=mix(ground,mix(h2,haze,.45+.25*exp(-abs(s.x)*2.)),air*mix(.54,.40,W));c=mix(c,ground,land);
 // A sea of cloud in the valleys. It is thickest low down and drifts between the ridges, and thins as time passes.
 // The foot melts into the page, so there is no cloud to work out down there.
 float dl=mix(mix(.52,.25,wide),mix(.36,-.1,L),K),dh=mix(mix(.70,.56,wide),mix(.66,.45,L),K),above=smoothstep(dl,dl+.04,q.y),lid=mix(.86,.66,P)+soft*.55;
 if(land*above>0.&&soft>.07&&high<lid+.72){vec2 w=vec2(x*z*.95/size-T*.10,z*1.15+T*.02);float ww=F(w*.5+T*.015)*.8,n=F(w*.8+ww);
 float roof=lid+(n-.5)*1.25,fog=smoothstep(roof+.12,roof-.34,high)*smoothstep(.07,.22,soft)*smoothstep(.27+.10*P,.52+.10*P,n)*land*above;
 if(fog>0.){float nn=F(w*.8+vec2(.22,-.1)+ww);vec3 fc=mix(shade*.94,warm*.96,clamp(.50+(n-nn)*3.+(high-roof+.3)*.6,0.,1.));
 c=mix(c,fc,fog*mix(.94,.80,P));}}
 // Two loose banks: one across the big peak, one in front of the nearer hills.
 for(int i=0;i<2;i++){float k=float(i),dk=mix(.50,.20,k),yb=top-size*mix(.205,.355,k),v=T*mix(.020,.032,k),sc=mix(3.2,2.6,k)/max(size,.3)*.62,open=above*smoothstep(dk-.02,dk+.05,mix(1.,far,land));if(open<=0.||abs(q.y-yb)>size*.18)continue;vec2 b=vec2(x*sc-v*sc,(q.y-yb)*sc*2.6+k*5.);
  float wb=F(b*.7+T*.02)*.9,g=F(b+wb),shape=exp(-pow((q.y-yb-(F(vec2(b.x*.6,k*7.))-.5)*size*.10)/(size*.052),2.));
  float a=smoothstep(.36+.06*P,.66+.06*P,g+.16*shape)*shape*open;if(a<=0.)continue;float gg=F(b+vec2(.18,.24)+wb);
  c=mix(c,mix(shade,warm*1.03,clamp(.55+(g-gg)*2.6,0.,1.)),a*.90);}
 c=film(c*(mix(.66,.50,W)+.10*beam()));c=mix(c,page,(1.-smoothstep(.20,.80,q.x))*L*mix(.84,.35,N));c=mix(c,page,smoothstep(dh,dl,q.y)*.965);c=settle(c,page,q.y,d);
 c+=(H(gl_FragCoord.xy)-.5)/170.;gl_FragColor=vec4(c,1.);}`
  };
  // Draws scenes on one canvas. The app has one, and the small window that stays on top has its own.
  const MELT = 350;
  let night = 0, dawn = 0, light = document.documentElement.hasAttribute('data-light'), dark = 0, pale = 0, melted = 0, land = null; // the mountain picture, once it has loaded
  const waiting = new Set(), fetchLand = () => { if (land) return; land = new Image(); land.onload = () => waiting.forEach(f => f()); land.src = 'img/mountain.webp'; };
  function painter(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false }), programs = {}, me = { gl, draw, begin, onready: null };
    // A canvas with nothing drawn on it is black, or white once the phone takes its graphics back. So it stays out of sight, with a plain sky in its place, unless it holds a picture.
    const show = on => { if (canvas.hasAttribute('data-off') === on) canvas.toggleAttribute('data-off', !on); };
    show(false);
    // Preparing a scene takes a while on a slow phone. begin() asks for it ahead of time, and doesn't wait.
    const begun = {};
    function begin(k) {
      if (begun[k]) return begun[k];
      const p = begun[k] = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, PLACED[k] ? SHARED + PLACED[k] : FLAT], [gl.FRAGMENT_SHADER, SHARED + DRAW[k]]]) {
        const o = gl.createShader(type);
        gl.shaderSource(o, code); gl.compileShader(o); gl.attachShader(p, o);
      }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      return p;
    }
    function program(k) {
      if (programs[k]) return programs[k];
      const p = begin(k);
      const ok = gl.getProgramParameter(p, gl.LINK_STATUS);
      if (!ok && !gl.isContextLost()) console.warn('scene', k, gl.getProgramInfoLog(p));
      return programs[k] = { p, ok, ...Object.fromEntries(['R', 'T', 'P', 'K', 'G', 'N', 'D', 'W', 'C'].map(u => [u, gl.getUniformLocation(p, u)])) };
    }
    function setup() {
      for (const k in begun) { delete programs[k]; delete begun[k]; }
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      for (const k of ['WRAP_S', 'WRAP_T']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 0])); // only sky until the picture arrives
      if (land?.complete && land.naturalWidth) upload();
      me.onready?.();
    }
    function upload() {
      if (gl.isContextLost()) return;
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, land);
      me.onready?.();
    }
    function draw(k, w, h, t, p, K, G = 0, bright = pale, round = false) {
      if (k === 'peak') fetchLand();
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      const g = program(k);
      show(!!g.ok && !gl.isContextLost());
      if (!g.ok) return;
      gl.useProgram(g.p);
      gl.uniform2f(g.R, w, h); gl.uniform1f(g.T, t); gl.uniform1f(g.P, p); gl.uniform1f(g.K, K); gl.uniform1f(g.G, G);
      gl.uniform1f(g.N, dark); gl.uniform1f(g.D, dawn); gl.uniform1f(g.W, bright); gl.uniform1f(g.C, round ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (gl) {
      waiting.add(upload);
      setup();
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); show(false); });
      canvas.addEventListener('webglcontextrestored', setup);
    }
    return me;
  }
  // What the light is doing at this hour: night falls and lifts over an hour and a half, and the morning's warmth fades by eleven.
  const ease = (a, b, v) => { const x = Math.min(1, Math.max(0, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
  const sky = h => ({ night: Math.max(ease(17.5, 19, h), 1 - ease(5, 6.5, h)), dawn: ease(5, 6.5, h) * (1 - ease(9, 11, h)) });
  // Shows if a slow device hasn't finished drawing yet.
  const BEHIND = { sea: '#0a2137', pond: '#12302f', peak: '#111c30' }, LIGHT = { sea: '#e8eff2', pond: '#12302f', peak: '#eceff4' };
  const canvas = document.getElementById('scene'), html = document.documentElement;
  const main = painter(canvas), { gl, draw } = main;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let name = 'sea', still = false, goal = 0, now = 0, strip = 0, last = 0, dirty = true, seen = null, budget = 1.3e6, slow = 0, pace = 39, asked = 0, nap = 0;
  main.onready = stir;

  // The finished moment lasts a second and a half. 0 when there isn't one.
  let lit = -1e9;
  const beam = () => { const g = (performance.now() - lit) / 1500; return g < 1 ? g : 0; };
  // The page is light by day and dark in the evening, or always the one that was chosen. Then the scene keeps to that too: daylight, or the moon.
  let looked = -1e9, shade = root.First?.shade || '';
  function lighten() {
    const on = night < .5;
    if (on !== light) { light = on; stir(); }
    if (!html.classList.contains('melt')) { dark = night; pale = on ? 1 : 0; }
    html.toggleAttribute('data-light', on); html.dataset.theme = on ? 'light' : 'dark';
    canvas.style.background = on ? LIGHT[name] : BEHIND[name];
    edge();
  }
  // The phone's own bar above the app carries on from the top of the sky: on the Timer, then above a list. Light, then dark.
  const TOP = { sea: [['#e0e6ec', '#cdddea'], ['#162a40', '#0f1e37']], peak: [['#d6dde7', '#d2dbe7'], ['#18253d', '#162441']] };
  function edge() {
    const sky = canvas.offsetParent && document.querySelector('.band') && TOP[name];
    document.querySelector('meta[name=theme-color]').content = sky ? sky[light ? 0 : 1][strip] : getComputedStyle(document.body).backgroundColor;
  }
  function look(t) {
    if (t - looked < 20000) return;
    looked = t;
    const d = new Date(), at = sky(d.getHours() + d.getMinutes() / 60);
    if (shade) at.night = shade === 'dark' ? 1 : 0;
    else if (at.night >= .5) at.night = Math.max(.9, at.night); // white words need a sky this dark, so it steps down as the page turns
    if (at.night === night && at.dawn === dawn) return;
    // Between light and dark, the colours and the scene melt over. Not at the start, when there is nothing to melt from.
    if (html.dataset.theme && at.night < .5 !== light && !frozen() && !document.hidden) {
      html.classList.add('melt');
      clearTimeout(melted);
      melted = setTimeout(() => { html.classList.remove('melt'); lighten(); }, MELT + 250);
    }
    ({ night, dawn } = at); stir();
    html.style.setProperty('--night', night.toFixed(3));
    lighten();
  }
  // What is on screen: dark follows night, and pale follows light.
  function melt(gap) {
    const on = light ? 1 : 0, step = frozen() ? 1 : Math.min(gap, 100) / MELT, to = (a, b) => a + Math.max(-step, Math.min(step, b - a));
    if (dark === night && pale === on) return;
    dark = to(dark, night); pale = to(pale, on); dirty = true;
  }
  const frozen = () => still || calm.matches, clock = t => frozen() ? 40 : 40 + t / 1000 % 1800;
  // Asks for the next frame only when there's something to draw, so the phone can rest in between. stir() is for when something has changed.
  function ask() { if (!asked) { clearTimeout(nap); asked = requestAnimationFrame(frame); } }
  function stir() { dirty = true; ask(); }
  function sleep(ms) { clearTimeout(nap); nap = setTimeout(ask, ms); }
  function frame(t) {
    asked = 0;
    if (document.hidden || gl?.isContextLost()) return; // coming back stirs it
    look(t);
    const gap = t - last;
    if (!dirty && gap < pace) return sleep(pace - gap - 3); // about 24 frames a second: plenty for slow clouds, and kinder to a battery
    melt(gap);
    if (now !== goal) now = frozen() || Math.abs(goal - now) < .0004 ? goal : now + (goal - now) * (1 - Math.exp(-Math.min(gap, 100) / 700)); // glides to where time is
    // Held still: nothing more until something changes. It only looks up now and then to see if it's evening.
    if (!gl || !dirty && frozen()) return sleep(20000);
    const box = canvas.getBoundingClientRect(), area = box.width * box.height;
    if (!area || box.bottom < 0 || box.top > innerHeight) { last = t; dirty = false; return sleep(250); } // scrolled away, or on a page without it
    // Falling behind? Draw fewer pixels: the scenes are soft enough for it not to show. If that isn't enough, draw half as often.
    slow = gap > pace + 16 && gap < 500 ? slow + 1 : Math.max(0, slow - .5);
    const most = area * Math.min(devicePixelRatio || 1, 1.5) ** 2;
    if (slow > 12) { if (Math.min(budget, most) > 3e5) budget = Math.min(budget, most) * .7; else pace = 79; slow = 0; }
    last = t;
    // Fewer pixels on big screens: the scenes are soft, and it saves battery.
    const scale = Math.sqrt(Math.min(budget, most) / area);
    draw(name, Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale)), clock(t), now, strip, beam(), pale, true);
    dirty = false;
    sleep(frozen() ? 20000 : pace - 3 - Math.min(pace - 3, performance.now() - t));
  }
  // The scene in another window, w, that sits beside other work. Nothing moves there: it's one still picture, drawn again only once the sun or moon has gone far enough to see.
  function view(el, w) {
    const { gl, draw } = painter(el);
    if (!gl) { el.remove(); return; }
    let drawn = '';
    function step() {
      if (w.closed || gl.isContextLost()) return;
      look(performance.now()); if (document.hidden) { dark = night; pale = light ? 1 : 0; } // the app's own frames stop when its tab is hidden, and evening still comes
      const scale = Math.min(w.devicePixelRatio || 1, 2), W = Math.round(el.clientWidth * scale), H = Math.round(el.clientHeight * scale), at = Math.round(goal * 400) / 400;
      const next = [name, W, H, at, dark, pale, dawn, land?.complete].join();
      if (!W || !H || next === drawn) return;
      drawn = next;
      draw(name, W, H, 40, at, 0);
    }
    w.setInterval(step, 1000);
    w.addEventListener('resize', () => { drawn = ''; w.requestAnimationFrame(step); });
    el.addEventListener('webglcontextrestored', () => { drawn = ''; });
    w.requestAnimationFrame(step);
  }
  // Puts the picture where the page wants it: the whole band, or the round window.
  function place() {
    const band = document.querySelector('.band');
    if (!band) return edge();
    const pane = band.querySelector('.pane'), at = pane?.offsetWidth ? pane : band;
    if (at !== seen) { if (seen) watch.unobserve(seen); watch.observe(seen = at); }
    if (!canvas.offsetParent) return edge(); // hidden: nothing to place
    const a = canvas.offsetParent.getBoundingClientRect(), b = at.getBoundingClientRect(), c = canvas.style;
    c.left = `${b.left - a.left}px`; c.top = `${b.top - a.top}px`; c.width = `${b.width}px`; c.height = `${b.height}px`;
    strip = band.classList.contains('now') ? 0 : 1;
    edge();
    stir();
  }
  // Back from the background, some phones have dropped the picture. A scene held still wouldn't draw another by itself.
  for (const e of ['visibilitychange', 'pageshow']) root.addEventListener(e, stir);
  calm.addEventListener?.('change', stir);
  // Not for looks: when something fully solid covers the bottom edge of the picture, Chrome can cut the same amount off the top instead.
  document.querySelector('footer').style.opacity = '.999';
  const watch = new ResizeObserver(place);
  watch.observe(document.getElementById('view'));
  addEventListener('resize', place);
  document.fonts?.ready.then(place);
  ask();

  root.Scene = {
    names: { sea: ['Sea', 'The sun or moon sets as time passes'], pond: ['Koi pond', 'Koi and lily pads, with rain on the water'], peak: ['Mountain', 'The clouds clear as you work'] },
    set(k) { name = k; html.dataset.scene = k; looked = -1e9; look(performance.now()); lighten(); place(); },
    // 'light' or 'dark' all day and night. Nothing: whichever suits the hour.
    shade(to = '') { if (shade !== to) { shade = to; looked = -1e9; look(performance.now()); lighten(); } },
    // Held still, it's drawn again only once the sun or moon would have moved enough to see.
    progress(p) { goal = Math.min(1, Math.max(0, p)); if (frozen() && goal !== now && (goal % 1 === 0 || Math.abs(goal - now) > .002)) stir(); },
    // A short, quiet moment for something finished. Nothing moves if the scene is held still.
    glow() { if (!frozen()) lit = performance.now(); },
    still(on) { still = on; html.toggleAttribute('data-still', !!on); lit = -1e9; stir(); },
    // The others, ready for when one is picked.
    ready() { if (gl && !gl.isContextLost()) for (const k in DRAW) main.begin(k); },
    place, view
  };
  if (html.dataset.scene) root.Scene.set(html.dataset.scene); // first.js has already dressed the page
})(globalThis);
