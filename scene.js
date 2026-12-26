// The moving scenes behind the app, drawn by the graphics chip so there are no videos to download.
// Each one shows time passing: the sun sets, the screen slides shut, the clouds clear.
(root => {
  const SHARED = `precision highp float;uniform vec2 R;uniform float T,P,K;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float V(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+vec2(1,1)),f.x),f.y);}
float F(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*V(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
`;
  const DRAW = {
    sea: `void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,x=(q.x-.5)*as,hz=mix(as>1.?.56:.72,.70,K);
 float sx=mix(as>1.?.17*as:.10,.0,K),r=mix(as>1.?.15:.055,.11,K),sy=mix(hz+mix(as>1.?.26:.075,.02,K),hz-mix(as>1.?.13:.045,.0,K),P);
 vec3 top=mix(vec3(.17,.37,.56),vec3(.11,.15,.36),P),low=mix(vec3(.93,.90,.82),vec3(.97,.52,.42),smoothstep(0.,.85,P));
 low=mix(low,vec3(.42,.27,.46),smoothstep(.85,1.,P));
 float d=length(vec2(x-sx,q.y-sy));vec3 sun=mix(vec3(1.,.97,.88),vec3(1.,.36,.26),smoothstep(0.,.7,P)),c;
 if(q.y>hz){float k=(q.y-hz)/(1.-hz);c=mix(low,top,pow(k,.72));
  float cl=F(vec2(x*1.3+T*.006,q.y*9.));c=mix(c,mix(low,vec3(1.),.35),smoothstep(.52,.8,cl)*.35*(1.-k));
  c+=sun*.28*exp(-d*4.);c=mix(c,sun,smoothstep(r+1.5/R.y,r-1.5/R.y,d));
 }else{float y=hz-q.y,z=.11/(y+.012);vec2 w=vec2(x*z*3.,z*3.);
  float n=F(w*vec2(1.,2.6)+vec2(T*.12,T*.35)),m=F(w*vec2(2.7,6.)-vec2(T*.22,-T*.5));float f=smoothstep(.0,.34,y);
  vec3 deep=mix(vec3(.05,.23,.36),vec3(.05,.09,.22),P),near=mix(vec3(.03,.15,.27),vec3(.03,.05,.14),P);
  c=mix(mix(low,deep,.55),deep,smoothstep(0.,.1,y));c=mix(c,near,f);
  float wave=n*.6+m*.4-.48;c+=mix(low,top,.4)*wave*mix(.55,.35,f);
  float wd=.05+y*.42,col=exp(-pow((x-sx)/wd,2.));float gl=smoothstep(.50,.66,m*.6+n*.4+.05*(1.-f));
  float up=smoothstep(hz-r-.02,hz+r*.5,sy);c+=sun*col*gl*mix(.95,.0,smoothstep(.1,.85,f))*mix(.12,1.,up);
  c=mix(c,low,.55*exp(-y*90.));}
 c+=(H(gl_FragCoord.xy)-.5)/160.;gl_FragColor=vec4(c,1.);}`,
    pond: `float ring(vec2 p,float s,float o){vec2 g=floor(p*s),f=fract(p*s)-.5;float a=0.;for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 k=vec2(float(i),float(j)),id=g+k;float h=H(id+o),t=fract(T*.16+h*7.);vec2 c=k+(vec2(H(id+o+3.),H(id+o+7.))-.5)*.7;float d=length(f-c),r=t*1.05;a+=sin((d-r)*42.)*smoothstep(.13,0.,abs(d-r))*(1.-t)*(1.-t);}return a;}
float pad(vec2 p,vec2 c,float r,float a){vec2 d=p-c;float l=length(d),an=atan(d.y,d.x)-a;an=mod(an+3.1416,6.2832)-3.1416;return smoothstep(.004,-.004,l-r)*smoothstep(.0,.03,abs(an)-.22*smoothstep(0.,r*.5,l));}
// Where koi k is at time t: a slow wandering loop that stays inside the window.
vec2 at(float k,float t,float A){float a=t*(.085+.022*H(vec2(k,3.)))*(mod(k,2.)<.5?1.:-1.)+k*2.3;return vec2(A*.5,.44)+vec2(cos(a)*(.20+.13*H(vec2(k,6.)))+.05*sin(a*2.3+k),sin(a+.5*sin(a*.7+k))*(.18+.13*H(vec2(k,8.))));}
// One koi seen from above. Returns its colour, and how solid it is.
vec4 koi(vec2 p,float k,float A,float soft){vec2 o=at(k,T,A),h=normalize(at(k,T+.4,A)-o),d=(p-o)/(.23+.07*H(vec2(k,4.)));
 float u=dot(d,h),v=dot(d,vec2(-h.y,h.x));if(abs(u)>.75||abs(v)>.4)return vec4(0.);
 v+=.055*sin(u*6.5+T*(2.3+.5*H(vec2(k,2.)))+k*3.)*smoothstep(.38,-.5,u);
 float s=.012*soft,x=clamp((u+.36)/.86,0.,1.),w=.205*pow(x,.72)*sqrt(1.-x)+.02*step(x,.9)*(1.-x);
 float body=smoothstep(s,-s,abs(v)-w)*step(-.36,u)*step(u,.5);
 float t=-.28-u,tail=smoothstep(s,-s,abs(v)-.022-t*.46)*smoothstep(0.,.02,t)*smoothstep(s,-s,t-.17-abs(v)*.95);
 vec2 f=vec2(u-.13,abs(v)-.125);f=vec2(f.x*.62-f.y*.78,f.x*.78+f.y*.62);float fin=smoothstep(1.+s*8.,1.-s*8.,length(f/vec2(.085,.042)))*step(.03,abs(v));
 vec3 white=vec3(.97,.94,.88),red=vec3(.90,.27,.13),c=white;float n=V(vec2(u*6.+k*7.,v*7.+k*3.)),m=V(vec2(u*8.+k*5.,v*9.-k*4.));
 if(k<.5||k>4.5)c=mix(white,red,smoothstep(.46,.54,n));
 else if(k<1.5)c=mix(vec3(.95,.55,.16),vec3(1.,.74,.34),smoothstep(.1,.0,abs(v)));
 else if(k<2.5)c=mix(mix(white,red,smoothstep(.45,.53,n)),vec3(.10,.11,.13),smoothstep(.60,.67,m));
 else if(k<3.5)c=mix(red,vec3(.98,.46,.20),smoothstep(.09,.0,abs(v)));
 else c=mix(white,vec3(.98,.80,.42),smoothstep(.35,.6,n));
 c*=1.-.38*smoothstep(.45,1.,abs(v)/max(w,.01))*body;c*=1.-.16*smoothstep(.010,.0,abs(v))*smoothstep(.24,.1,u)*smoothstep(-.3,-.1,u);
 c=mix(c,vec3(.05),smoothstep(.016,.010,length(vec2(u-.385,abs(v)-.052)))*body);
 float a=max(body,max(tail*.72,fin*.62)*(1.-body));return vec4(mix(c,white,.45*max(tail,fin)*(1.-body)),a);}
void main(){vec2 p=gl_FragCoord.xy/R.y;float e=.004;vec2 q=p*1.5;
 float a=ring(q,2.1,0.)+ring(q+4.,3.3,9.),b=ring(q+vec2(e,0),2.1,0.)+ring(q+4.+vec2(e,0),3.3,9.),c2=ring(q+vec2(0,e),2.1,0.)+ring(q+4.+vec2(0,e),3.3,9.);
 vec2 n=vec2(b-a,c2-a)*.5;float A=R.x/R.y;vec2 g=p-vec2(A*.5,.80);float gd=length(g*vec2(.62,1.));n+=normalize(g+1e-4)*sin(gd*62.-T*4.2)*.035*exp(-gd*6.)*step(p.y,.84);float sway=F(p*2.+T*.04);
 float sky=smoothstep(.3,.75,F(p*vec2(1.6,2.4)+n*.6+sway*.4+vec2(0,T*.02)));
 vec3 c=mix(vec3(.07,.21,.21),vec3(.36,.56,.53),sky*.8);c=mix(c,vec3(.72,.84,.79),smoothstep(.62,.9,F(p*vec2(3.,1.2)+n+7.))*.4);
 for(int i=0;i<6;i++){float k=float(i);vec2 r=p+n*.10;c*=1.-.42*koi(r+vec2(-.014,.026),k,A,5.).a;vec4 f=koi(r,k,A,1.);c=mix(c,mix(f.rgb,vec3(.12,.34,.33),.13),f.a);}
 c+=vec3(.75,.9,.86)*(n.x+n.y)*1.5;
 // The waterfall: a sheet of water over a dark stone lip, and foam where it lands.
 float fx=(p.x-A*.5)/.20,wob=F(vec2(p.x*9.,T*.5))-.5,sheet=smoothstep(1.,.86,abs(fx)+wob*.16)*smoothstep(.795,.825,p.y+wob*.03);
 float run=F(vec2(p.x*46.,p.y*5.+T*2.1)),run2=F(vec2(p.x*95.,p.y*8.+T*3.1));
 c=mix(c,mix(vec3(.20,.42,.42),vec3(.90,.97,.95),smoothstep(.30,.72,run*.65+run2*.35)),sheet*.92);
 float foam=smoothstep(.055,.0,abs(p.y-.805+wob*.02))*smoothstep(1.18,.7,abs(fx))*smoothstep(.34,.62,F(vec2(p.x*30.+T*.5,p.y*34.+T*1.6)));
 c=mix(c,vec3(.95,.99,.97),foam*.9);
 float lip=.955+.02*(V(vec2(p.x*11.,2.))-.5);vec3 stone=mix(vec3(.10,.13,.13),vec3(.30,.34,.32),F(p*vec2(13.,22.)));c=mix(c,stone,smoothstep(lip,lip+.008,p.y)*(1.-sheet*.25));
 for(int i=0;i<7;i++){float k=float(i);vec2 o=vec2(A*(.10+.84*H(vec2(k,1.7))),.09+.60*H(vec2(k,5.1)));o+=.006*vec2(sin(T*.3+k),cos(T*.24+k*2.));float r=.05+.055*H(vec2(k,9.));
  c*=1.-.35*pad(p,o+vec2(.008,-.012),r,k*2.);vec2 d=p-o;float vein=smoothstep(.12,0.,abs(fract((atan(d.y,d.x))*1.75)-.5))*smoothstep(0.,r,length(d));
  c=mix(c,mix(vec3(.24,.42,.25),vec3(.46,.62,.33),length(d)/r*.6+.4*H(vec2(k,2.)))+vein*.06,pad(p,o,r,k*2.));}
 gl_FragColor=vec4(c,1.);}`,
    peak: `float ridge(float x,float s,float o){return V(vec2(x*s+o,o))*.55+V(vec2(x*s*2.3+o,o+4.))*.28+V(vec2(x*s*6.+o,o+8.))*.11+V(vec2(x*s*17.,o))*.035;}
void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,up=mix(-.05,.16,K),x=(q.x-.5)*as,Y=q.y-up;
 vec3 sky=mix(vec3(.94,.84,.84),vec3(.74,.84,.91),smoothstep(.45,1.,q.y));sky=mix(sky,vec3(.98,.80,.74),.55*exp(-pow((Y-.52)*5.,2.)));
 float d=length(vec2(x-mix(.20,-.24,K)*as,Y-mix(.71,.60,K)));vec3 c=mix(sky,vec3(1.,.98,.95),smoothstep(.072+1.5/R.y,.072-1.5/R.y,d)*.95),puff=vec3(.99,.955,.945),shade=vec3(.80,.80,.87);
 // High, thin cloud crossing the sky and the sun.
 float hi=F(vec2(x*1.1-T*.026,q.y*6.5+T*.004));c=mix(c,puff,smoothstep(.42,.66,hi)*.85*smoothstep(.46,.60,Y));
 for(int i=0;i<6;i++){float k=float(i),h=.60-k*.095+(ridge(x,1.05+k*.32,k*7.3+2.)-.5)*(.34-k*.030);
  if(i==1)h=max(h,.70-abs(x-.02*as)*.62+(V(vec2(x*22.,3.))-.5)*.022-.02*smoothstep(.03,.0,abs(x-.02*as)));
  vec3 ink=mix(vec3(.52,.60,.73),vec3(.075,.125,.21),pow(k/5.,.8));
  float below=h-Y;c=mix(c,mix(ink,shade,smoothstep(.0,.24,below)*(.42-.06*k)),smoothstep(-.7/R.y,.9/R.y,below));
  // A belt of cloud always crosses the peak, however much the rest has cleared.
  if(i==1){vec2 b=vec2(x*(as>1.?1.9:3.6)-T*.045,Y*8.);float e=F(b+vec2(0.,T*.010)),m=(as>1.?.545:.585)+(F(vec2(x*2.2-T*.045,2.))-.5)*.11,z=abs(Y-m)+(e-.5)*.05;
   c=mix(c,mix(shade,puff,smoothstep(-.05,.03,Y-m+(e-.5)*.06)),smoothstep(.06,.01,z)*smoothstep(.24,.48,e+.06)*.93);}
  // A bank of cloud lies in front of each ridge, drifting; near banks move faster. It thins out as time passes.
  if(i<5){float v=T*(.028+.013*k),s=2.1+k*.35;vec2 w=vec2(x*s-v,Y*s*2.3+k*5.);
   float n=F(w+vec2(0.,T*.012)),top=(as>1.?.55:.62)-k*.098+(F(vec2(x*s*1.4-v*1.35,k*9.))-.5)*.26-P*.045+.02;
   float body=smoothstep(.0,.055,top-Y+(n-.5)*.10)*smoothstep(.24,.06,top-Y);
   float a=body*smoothstep(.22+.20*P,.50+.20*P,n+.12)*(1.-.07*k);
   c=mix(c,mix(shade,puff,smoothstep(.10,.0,top-Y-(n-.5)*.12)*.8+.2*n),clamp(a,0.,1.));}}
 float lo=mix(as>1.?.28:.41,.34,K),hiE=mix(as>1.?.50:.53,.66,K);
 c=mix(c,vec3(.067,.11,.188),smoothstep(hiE,lo,q.y)*.97);
 c+=(H(gl_FragCoord.xy)-.5)/120.;gl_FragColor=vec4(c,1.);}`
  };
  // Draws scenes on one canvas. The app has one, and the small window that stays on top has its own.
  function painter(canvas) {
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false }), programs = {}, me = { gl, draw, onready: null };
    function program(k) {
      if (programs[k]) return programs[k];
      const p = gl.createProgram();
      for (const [type, code] of [[gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'], [gl.FRAGMENT_SHADER, SHARED + DRAW[k]]]) {
        const o = gl.createShader(type);
        gl.shaderSource(o, code); gl.compileShader(o); gl.attachShader(p, o);
      }
      gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn('scene', k, gl.getProgramInfoLog(p));
      return programs[k] = { p, ...Object.fromEntries(['R', 'T', 'P', 'K'].map(u => [u, gl.getUniformLocation(p, u)])) };
    }
    function setup() {
      for (const k in programs) delete programs[k];
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      me.onready?.();
    }
    function draw(k, w, h, t, p, K) {
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      const g = program(k);
      gl.useProgram(g.p);
      gl.uniform2f(g.R, w, h); gl.uniform1f(g.T, t); gl.uniform1f(g.P, p); gl.uniform1f(g.K, K);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    if (gl) {
      setup();
      canvas.addEventListener('webglcontextlost', e => e.preventDefault());
      canvas.addEventListener('webglcontextrestored', setup);
    }
    return me;
  }
  const canvas = document.getElementById('scene'), html = document.documentElement;
  const main = painter(canvas), { gl, draw } = main;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let name = 'sea', still = false, goal = 0, now = 0, strip = 0, last = 0, dirty = true, thumbs = [], seen = null;
  main.onready = () => dirty = true;

  const frozen = () => still || calm.matches, clock = t => frozen() ? 40 : 40 + t / 1000 % 1800;
  function frame(t) {
    requestAnimationFrame(frame);
    if (document.hidden || gl?.isContextLost()) return;
    const gap = t - last;
    if (!dirty && gap < 32) return;
    if (now !== goal) { // glides to where time is
      now = frozen() || Math.abs(goal - now) < .0004 ? goal : now + (goal - now) * (1 - Math.exp(-Math.min(gap, 100) / 700));
      html.style.setProperty('--p', now.toFixed(4));
      dirty = true;
    }
    if (!dirty && frozen()) return;
    last = t;
    if (!gl) return;
    const secs = clock(t);
    for (const [el, k] of thumbs.splice(0)) { draw(k, el.width, el.height, 40, .25, 0); el.getContext('2d').drawImage(canvas, 0, 0); }
    const box = canvas.getBoundingClientRect();
    if (box.bottom < 0 || box.top > innerHeight) { dirty = false; return; } // scrolled away
    // Fewer pixels on big screens: the scenes are soft, and it saves battery.
    const scale = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(1.3e6 / Math.max(1, box.width * box.height)));
    draw(name, Math.max(1, Math.round(box.width * scale)), Math.max(1, Math.round(box.height * scale)), secs, now, strip);
    dirty = false;
  }
  // Keeps a scene running in another window, w. It uses that window's own frames, because the app's stop when its tab is hidden.
  function view(el, w) {
    const { gl, draw } = painter(el);
    if (!gl) { el.remove(); return; }
    let at = goal, prev = -99, drawn = '';
    w.requestAnimationFrame(function step(t) {
      if (w.closed) return;
      w.requestAnimationFrame(step);
      if (t - prev < 32 || gl.isContextLost()) return;
      at = frozen() || Math.abs(goal - at) < .0004 ? goal : at + (goal - at) * (1 - Math.exp(-Math.min(t - prev, 100) / 700));
      prev = t;
      const scale = Math.min(w.devicePixelRatio || 1, 2), W = Math.round(el.clientWidth * scale), H = Math.round(el.clientHeight * scale), secs = clock(t);
      const next = [name, W, H, secs, at].join();
      if (!W || !H || next === drawn) return;
      drawn = next;
      draw(name, W, H, secs, at, 0);
    });
  }
  // Puts the picture where the page wants it: the whole band, or the round window.
  function place() {
    const band = document.querySelector('.band');
    if (!band) return;
    const pane = band.querySelector('.pane'), at = pane?.offsetWidth ? pane : band;
    if (at !== seen) { if (seen) watch.unobserve(seen); watch.observe(seen = at); }
    const a = canvas.offsetParent.getBoundingClientRect(), b = at.getBoundingClientRect(), c = canvas.style;
    c.left = `${b.left - a.left}px`; c.top = `${b.top - a.top}px`; c.width = `${b.width}px`; c.height = `${b.height}px`;
    strip = band.classList.contains('now') ? 0 : 1;
    dirty = true;
  }
  if (!gl) canvas.hidden = true;
  const watch = new ResizeObserver(place);
  watch.observe(document.getElementById('view'));
  addEventListener('resize', place);
  document.fonts?.ready.then(place);
  requestAnimationFrame(frame);

  root.Scene = {
    names: { sea: ['Sea', 'The sun sets as time passes'], pond: ['Koi pond', 'A paper screen slides shut'], peak: ['Mountain', 'The clouds clear as you work'] },
    set(k) { name = k; html.dataset.scene = k; place(); },
    progress(p) { goal = Math.min(1, Math.max(0, p)); },
    still(on) { still = on; dirty = true; },
    thumb(el, k) { thumbs.push([el, k]); dirty = true; },
    place, view
  };
})(globalThis);
