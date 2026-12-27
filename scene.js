// The moving scenes behind the app, drawn by the graphics chip so there are no videos to download. Only the mountain's land is a picture.
// Each one shows time passing: the sun or moon sets, the mist clears. The dial does the counting.
(root => {
  const SHARED = `precision highp float;uniform vec2 R;uniform float T,P,K,G,N,D,W,C;
float H(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// H at the four corners around p, worked out together, then blended.
float V(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 x=fract(vec2(i.x,i.x+1.)*123.34).xyxy,y=fract(vec2(i.y,i.y+1.)*456.21).xxyy,d=x*(x+45.32)+y*(y+45.32),h=fract((x+d)*(y+d));h.xy=mix(h.xz,h.yw,f.x);return mix(h.x,h.y,f.y);}
float F(vec2 p){float s=0.,a=.53;for(int i=0;i<4;i++){s+=a*V(p);p=mat2(1.6,1.2,-1.2,1.6)*p+3.1;a*=.5;}return s;}
// Painted like a woodblock print: a few flat tones that shade into each other, one plain sun or moon, and no sparkle.
// W is 1 while the page is light, in the daytime. N is night, D is early morning, both 0 to 1.
vec3 tone(vec3 night,vec3 day){return mix(night,day,W);}
// The sun or moon: a plain disc with a clean edge.
float disc(float d,float r){return smoothstep(r+1.2/R.y,r-1.2/R.y,d);}
// The finished moment: up, then away. G runs 0 to 1.
float beam(){return G>0.?sin(3.1416*pow(G,.7)):0.;}
`;
  // Settles a scene behind words: it melts into the page at the foot, and a little towards the top. A strip above a list keeps to one side on a wide screen.
  // The grain is too fine to see. It keeps long, slow shading from showing bands.
  const SETTLE = `vec3 settle(vec3 c,vec3 page,vec2 q,float L){c=mix(c,page,mix(.10,.28,K)*smoothstep(.55,1.,q.y));c=mix(c,page,(1.-smoothstep(.20,.80,q.x))*L*.7);
 return mix(c,page,smoothstep(mix(.34,.50,K),0.,q.y))+(H(gl_FragCoord.xy)-.5)/170.;}
`;
  // Worked out once for each picture, not at every point of it.
  const FLAT = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}', KOI = 'varying vec4 k0,k1,k2;\n', PLACED = {
    // Where koi k is at time t: a slow wandering loop that stays inside the window. They keep a third of the way round from each other, so they never cross. Each of k0 to k2 is where it is, then which way it is heading.
    pond: KOI + `attribute vec2 a;
vec2 at(float k,float t,float A){float a=t*.05+k*2.094+.6;return vec2(A*.5,.44)+vec2(cos(a)*(.20+.13*H(vec2(k,6.)))+.05*sin(a*2.3+k),sin(a+.5*sin(a*.7+k))*(.18+.13*H(vec2(k,8.))));}
vec4 swim(float k){float A=R.x/R.y;vec2 o=at(k,T,A);return vec4(o,normalize(at(k,T+.8,A)-o));}
void main(){k0=swim(0.);k1=swim(1.);k2=swim(2.);gl_Position=vec4(a,0.,1.);}`
  };
  const DRAW = {
    sea: SETTLE + `void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,wide=step(1.,as),x=(q.x-.5)*as,L=K*smoothstep(2.5,4.,as),hz=mix(mix(.72,.52,wide),.62,K);
 float r=mix(mix(.017,.024,wide),.034,K),sx=mix(mix(.135,.23*as,wide),mix(mix(.34,.415,wide),.35,L)*as,K),sy=mix(hz+mix(mix(.070,.23,wide),.06,K),hz-r*1.3,P),low=smoothstep(.1,1.,P);
 vec3 page=tone(vec3(.039,.129,.216),vec3(.910,.937,.949)),warm=tone(vec3(.215,.235,.300),mix(vec3(.945,.875,.815),vec3(.930,.800,.725),low));
 vec3 top=tone(vec3(.050,.125,.205),vec3(.770,.835,.870)),hor=mix(tone(vec3(.130,.245,.335),vec3(.895,.905,.895)),warm,max(low*.8,D*.6*W)),sea=mix(tone(vec3(.050,.150,.235),vec3(.640,.755,.800)),warm,low*.14);
 vec3 sun=mix(tone(vec3(.900,.885,.830),vec3(1.,.975,.930)),tone(vec3(.880,.760,.620),vec3(.860,.450,.330)),low),c;
 float up=q.y-hz,d=length(vec2(x-sx,q.y-sy));
 if(up>0.){c=mix(hor,top,smoothstep(0.,.75,up/(1.-hz)));
  // One thin veil of haze, long and level, that hardly moves.
  float veil=F(vec2(x*.8-T*.004,up*6.+T*.002));c=mix(c,tone(hor*1.05,vec3(.955,.950,.940)),smoothstep(.40,.85,veil)*.38*smoothstep(0.,.10,up));
  c+=(sun-c)*(.16+.22*beam())*exp(-d*mix(7.,5.,W));c=mix(c,sun,disc(d,r));
 }else{float y=-up,z=.11/(y+.02);
  // Long, low swell: finer far away, and gone by the foot.
  float n=F(vec2(x*z*1.3+T*.02,z*7.+T*.10))-.5,near=smoothstep(0.,.40,y);
  c=mix(mix(hor,sea,.72),sea,smoothstep(0.,.10,y));c=mix(c,page,near*.55);c+=n*mix(tone(vec3(.075),vec3(.085)),vec3(.015),near);
  float seen=smoothstep(hz-r*1.4,hz+r,sy),path=exp(-pow((x-sx)/(r*.8+y*.12),2.))*smoothstep(.30,.0,y);
  c=mix(c,sun,path*(.18+.82*smoothstep(-.12,.20,n))*(.40+.3*beam())*seen);}
 gl_FragColor=vec4(settle(c,page,q,L),1.);}`,
    pond: KOI + `// Raindrop rings, only a few at a time: the height of the water here, a little to the right, and a little further up.
vec3 ring(vec2 p,float s,float o){vec2 g=floor(p*s),f=fract(p*s)-.5;float e=.004*s;vec3 a=vec3(0.);for(int j=-1;j<2;j++)for(int i=-1;i<2;i++){vec2 k=vec2(float(i),float(j)),id=g+k;float h=H(id+o),t=fract(T*.07+h*7.),r=t*1.05;vec2 c=f-k-(vec2(H(id+o+3.),H(id+o+7.))-.5)*.7;float l=length(c);
 if(abs(l-r)<.09+e){vec3 d=vec3(l,length(c+vec2(e,0)),length(c+vec2(0,e)))-r;a+=sin(d*46.)*smoothstep(.09,0.,abs(d))*(1.-t)*(1.-t);}}return a;}
// One koi seen from above, as a few strokes of a brush: which one, where, heading which way, how long. Returns its colour, and how solid it is.
vec4 koi(vec2 p,float k,vec2 o,vec2 h,float z){vec2 d=(p-o)/z;
 float u=dot(d,h),v=dot(d,vec2(-h.y,h.x));if(abs(u)>.75||abs(v)>.3)return vec4(0.);
 v+=.045*sin(u*5.5+T*(1.2+.3*H(vec2(k,2.)))+k*3.)*smoothstep(.38,-.5,u);
 float s=1.6/(z*R.y),x=clamp((u+.40)/.88,0.,1.),w=.178*pow(x,.80)*sqrt(1.-x);
 float body=smoothstep(s,-s,abs(v)-w)*step(-.40,u)*step(u,.48),t=-.30-u,tail=smoothstep(s,-s,abs(v)-.012-t*.30)*smoothstep(0.,.05,t)*smoothstep(.30,.10,t);
 float a=max(body,tail*.55);if(a<=0.)return vec4(0.);
 float n=V(vec2(u*4.5+k*7.,v*4.+k*3.));vec3 white=vec3(.93,.92,.86),red=vec3(.85,.40,.26);
 return vec4(mix(white,red,smoothstep(.44,.52,n)*step(k,1.5)*body),a);}
// A lily leaf, lying still: one flat tone with a notch, its middle at c. Returns how solid it is.
float leaf(vec2 p,vec2 c,float r,float a){vec2 d=p-c;float l=length(d),s=1.2/R.y;if(l>r+s)return 0.;float n=abs(mod(atan(d.y,d.x)-a+3.1416,6.2832)-3.1416);return smoothstep(s,-s,l-r)*smoothstep(-s,s,(n-.24)*l);}
void main(){vec2 p=gl_FragCoord.xy/R.y;if(C>0.&&length(p-.5)>.506){gl_FragColor=vec4(.090,.190,.185,1.);return;} // outside the round window
 vec3 a=ring(p*1.5,1.7,0.);vec2 n=(a.yz-a.x)*.36;float A=R.x/R.y;
 // Finished: one ring, spreading from the middle.
 vec2 o=p-vec2(A*.5,.5);float od=length(o),wave=sin((od-G*.75)*46.)*smoothstep(.11,0.,abs(od-G*.75))*beam();n+=o/max(od,.01)*wave*.16;
 // Still water: one deep green, with a slow, wide sheen of sky.
 vec3 c=mix(vec3(.085,.185,.180),vec3(.225,.345,.325),smoothstep(.30,.78,F(p*vec2(1.1,1.7)+n*.5+vec2(T*.006,T*.004))));
 vec2 r=p+n*.10;
 // Morning: a little warm light. Night: darker.
 c+=vec3(.035,.018,0.)*D;c=mix(c,c*vec3(.50,.58,.70),N);vec3 lit=mix(vec3(1.),vec3(.70,.74,.80),N);
 for(int i=0;i<3;i++){float k=float(i),z=.29+.05*H(vec2(k,4.));vec4 w=i==0?k0:i==1?k1:k2;if(length(r-w.xy)>z)continue;c*=1.-.22*koi(r+vec2(-.012,.022),k,w.xy,w.zw,z).a;vec4 f=koi(r,k,w.xy,w.zw,z);c=mix(c,mix(f.rgb*lit,c,.14),f.a);}
 // Four leaves by the edges, clear of the time. The koi pass under them.
 for(int i=0;i<4;i++){vec4 l=i==0?vec4(-.31,.27,.105,-.6):i==1?vec4(-.155,.375,.055,1.9):i==2?vec4(.375,-.255,.105,2.4):vec4(.215,-.385,.050,-1.2);
  vec2 m=vec2(A*.5+l.x*max(1.,A*.85),.5+l.y);if(length(p-m)>l.z+.03)continue;c*=1.-.25*leaf(p,m+vec2(.007,-.010),l.z,l.w);c=mix(c,mix(vec3(.40,.53,.38),vec3(.33,.46,.35),step(1.,mod(float(i),2.)))*mix(vec3(1.),vec3(.46,.56,.64),N),leaf(p,m,l.z,l.w));}
 c+=vec3(.70,.82,.78)*((n.x+n.y)*mix(.85,.45,N)+max(wave,0.)*.35);
 gl_FragColor=vec4(mix(c,vec3(.075,.165,.165),.35*smoothstep(.25,.52,od)),1.);}`,
    // The land is a picture (img/mountain.webp): on top, how solid it is and its light and dark, then how far away and how high each point is. Only its shapes are used: each ridge is one tone, paler with distance, standing in mist.
    peak: SETTLE + `uniform sampler2D M;
void main(){vec2 q=gl_FragCoord.xy/R;float as=R.x/R.y,wide=step(1.,as),x=(q.x-.5)*as,L=K*smoothstep(2.5,4.,as); // L: a long, low strip, as on a laptop
 float size=max(mix(mix(.56,max(.74,.415*as),wide),as*.30,K),as/2.95),top=mix(mix(.80,.74,wide),mix(.74,.84,L),K);vec2 m=vec2(abs((x-.13*as*wide*(1.-K)-.23*as*L)/(size*2.998)+mix(.512,.507,wide)),(top-q.y)/size+.018);
 float land=0.,far=1.,high=0.,lum=.5;if(m.y>0.){vec4 a=texture2D(M,vec2(m.x,min(m.y,.78)*.6664));vec2 lo=vec2(clamp(m.x,.002,.998)*.5,.6675+min(m.y,.99)*.3325);far=texture2D(M,lo).r;high=texture2D(M,lo+vec2(.5,0.)).r*3.6;land=a.a*step(far,.992)*smoothstep(.004,.05,m.x);lum=dot(a.rgb,vec3(.3,.59,.11));}
 float hz=top-size*.34,up=max(q.y-hz,0.),low=smoothstep(.1,1.,P),r=mix(mix(.016,.021,wide),.030,K);
 float d=length(vec2(x-mix(mix(.150,.36*as,wide),mix(mix(.36,.42,wide),.085,L)*as,K),q.y-mix(mix(.775,.74,wide),.60,K)));
 vec3 page=tone(vec3(.067,.110,.188),vec3(.925,.937,.957)),sun=mix(tone(vec3(.900,.885,.840),vec3(1.,.975,.930)),tone(vec3(.880,.790,.680),vec3(.905,.560,.430)),low);
 vec3 sky=tone(vec3(.085,.135,.225),vec3(.800,.840,.885)),mist=mix(tone(vec3(.185,.250,.360),vec3(.915,.915,.920)),tone(vec3(.215,.225,.310),vec3(.945,.880,.835)),max(low*.8,D*.6*W));
 vec3 c=mix(mist,sky,smoothstep(.02,.50,up));c+=(sun-c)*(.14+.22*beam())*exp(-d*6.);c=mix(c,sun,disc(d,r));
 if(land>0.){vec3 ridge=mix(tone(vec3(.060,.100,.170),vec3(.520,.585,.670)),tone(vec3(.128,.180,.275),vec3(.790,.828,.872)),smoothstep(.10,.80,far));
  ridge+=(lum-.45)*tone(vec3(.05),vec3(.10))*smoothstep(.95,.35,far);
  // Mist in the valleys, thick at the foot of each ridge. It drifts slowly and clears as time passes.
  float n=F(vec2(x*2.2/size-T*.008,q.y*5./size+far*4.+T*.003))-.5,fog=smoothstep(mix(1.35,.45,P)+n*.9,-.05,high);
  c=mix(c,mix(ridge,mist,fog*mix(.92,.70,P)),land);}
 float dl=mix(mix(.50,.22,wide),mix(.34,-.1,L),K),dh=mix(mix(.70,.56,wide),mix(.66,.45,L),K);
 gl_FragColor=vec4(settle(mix(c,page,smoothstep(dh,dl,q.y)),page,q,L),1.);}`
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
  // Drawing starts with the first set(). Any sooner, and it would hold up the rest of the app.
  let looked = -1e9, shade = '', going = false;
  function lighten() {
    const on = night < .5;
    if (on !== light) { light = on; stir(); }
    if (!html.classList.contains('melt')) { dark = night; pale = on ? 1 : 0; }
    html.toggleAttribute('data-light', on); html.dataset.theme = on ? 'light' : 'dark';
    canvas.style.background = on ? LIGHT[name] : BEHIND[name];
    edge();
  }
  // The phone's own bar above the app carries on from the top of the sky: on the Timer, then above a list. Light, then dark.
  const TOP = { sea: [['#dbe4ea', '#dee7ec'], ['#0b2136', '#0b1f35']], peak: [['#e2e6ec', '#e4e8ee'], ['#162035', '#152138']] };
  function edge() {
    const sky = canvas.offsetParent && document.querySelector('.band') && TOP[name];
    document.querySelector('meta[name=theme-color]').content = sky ? sky[light ? 0 : 1][strip] : getComputedStyle(document.body).backgroundColor;
  }
  function look(t) {
    if (t - looked < 20000) return;
    looked = t;
    const d = new Date(), at = Daylight.sky(d.getHours() + d.getMinutes() / 60);
    if (shade) at.night = shade === 'dark' ? 1 : 0;
    else if (at.night >= .5) at.night = Math.max(.9, at.night); // white words need a sky this dark, so it steps down as the page turns
    if (at.night === night && at.dawn === dawn) return;
    // Between light and dark, the colours and the scene melt over. Not at the start, when there is nothing to melt from.
    if (going && at.night < .5 !== light && !frozen() && !document.hidden) {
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
  function ask() { if (going && !asked) { clearTimeout(nap); asked = requestAnimationFrame(frame); } }
  function stir() { dirty = true; ask(); }
  // The page itself shows first: the first drawing can hold up a slow phone. The 500 ms is for a tab opened behind another, where no frames run.
  function rise() { if (!going) { going = true; stir(); } }
  function sleep(ms) { clearTimeout(nap); nap = setTimeout(ask, ms); }
  function frame(t) {
    asked = 0;
    if (document.hidden || gl?.isContextLost()) return; // coming back stirs it
    look(t);
    const gap = t - last;
    if (!dirty && gap < pace) return sleep(pace - gap - 3); // about 24 frames a second: plenty for a slow sea, and kinder to a battery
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

  root.Scene = {
    names: { sea: ['Sea', 'The sun or moon sets as time passes'], pond: ['Koi pond', 'Koi and lily leaves, with a little rain'], peak: ['Mountain', 'The mist clears as you work'] },
    set(k) { name = k; html.dataset.scene = k; looked = -1e9; look(performance.now()); lighten(); place(); if (going) return ask(); requestAnimationFrame(() => setTimeout(rise)); setTimeout(rise, 500); },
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
})(globalThis);
