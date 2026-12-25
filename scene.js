// Draws the moving background and bends it under every on-screen `.glass` element.
export const SCENES = [
  { id: 'mercury', name: 'Mercury White', tone: 'light', color: '#ffffff' },
  { id: 'chrome', name: 'Dark Mercury', tone: 'dark', color: '#08090b' },
  { id: 'galaxy', name: 'Galaxy', tone: 'dark', color: '#07060f' },
  { id: 'night', name: 'Night Sky', tone: 'dark', color: '#071225' },
  { id: 'aurora', name: 'Aurora', tone: 'dark', color: '#04121a' },
  { id: 'ocean', name: 'Ocean at Night', tone: 'dark', color: '#050d18' },
];
const MAX = 10;

const FRAG = `precision highp float;
uniform vec2 R; uniform float T, G, D; uniform int M, N; uniform vec4 B[${MAX}]; uniform float C[${MAX}];
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*ns(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }

float stars(vec2 p,float n,float keep){
  p*=n; vec2 id=floor(p), o=vec2(h1(id),h1(id+7.7))*.7+.15; float k=h1(id+3.1);
  if(k<keep) return 0.;
  float b=pow((k-keep)/(1.-keep),3.)*.85+.15, d=length(p-id-o);
  float tw=.72+.28*sin(T*(.6+2.*h1(id+9.2))+k*90.);
  return b*tw*(smoothstep(.075,.0,d)+.22*b*smoothstep(.32,.0,d));
}
// Liquid metal: a folded height field, lit by a studio with white softboxes and black gaps.
float metal(vec2 q){
  for(int i=1;i<5;i++){ float f=float(i);
    q.x+=.62/f*sin(f*1.35*q.y+T*.16+f*1.7);
    q.y+=.50/f*sin(f*1.55*q.x-T*.13+f*.9); }
  return sin(q.x*1.1+q.y*1.7);
}
vec3 studio(vec3 n){
  vec3 r=reflect(vec3(0,0,-1),n);
  float e=r.y*.85+r.x*.38;
  float v=.60+.32*e;
  v=mix(v,1.,smoothstep(.12,.42,e)*smoothstep(.86,.60,e));
  v=mix(v,.07,smoothstep(-.18,-.46,e)*smoothstep(-.92,-.62,e));
  v=mix(v,.96,smoothstep(-.80,-.97,e));
  v=mix(v,.22,smoothstep(.80,.97,e)*.8);
  return vec3(v*.985,v*.993,v);
}
vec3 mercury(vec2 p,float a,float dark){
  float v=p.y/a;
  vec3 bg=dark>.5?mix(vec3(.050,.054,.064),vec3(.020,.022,.027),smoothstep(0.,.8,v)):vec3(1);
  vec2 q=vec2(p.x*1.25,p.y*2.1)+vec2(0,T*.015); float e=.004;
  float h=metal(q), hx=metal(q+vec2(e,0))-h, hy=metal(q+vec2(0,e))-h;
  vec3 n=normalize(vec3(-vec2(hx*1.25,hy*2.1)/e*.17,1.));
  vec3 m=studio(n);
  // the pool rises at both sides and dissolves into the page toward the top middle
  float edge=pow(abs(p.x-.5)*2.,1.6), top=.46+.12*edge+.035*sin(p.x*7.+T*.3);
  float body=smoothstep(top+.03,top-.13,v+.045*h);
  if(dark>.5) m=pow(m,vec3(1.7))*.80; else m=mix(m,vec3(1),.10);
  vec3 col=mix(bg,m,body);
  for(int i=0;i<5;i++){ float f=float(i);
    vec2 c=vec2(.60+.085*f+.02*sin(T*.3+f*2.),a*(.66+.045*sin(f*2.4)+.015*sin(T*.45+f*1.9)));
    float r=.008+.009*h1(vec2(f,4.)); vec2 g=(p-c)/r; float l=dot(g,g);
    if(l<1.){ vec3 dn=vec3(g,sqrt(1.-l)); col=mix(col,studio(normalize(dn+vec3(0,0,.35)))*(dark>.5?.8:1.),smoothstep(1.,.75,l)); } }
  return col;
}
vec3 galaxy(vec2 p,float a){
  vec3 col=vec3(.018,.014,.045)+vec3(.05,.02,.10)*fbm(p*2.2+T*.012);
  vec2 q=rot(.55)*(p-vec2(.52,a*.60)); q.y*=2.1;
  float r=length(q)+1e-4, an=atan(q.y,q.x)-T*.035;
  float arm=pow(.5+.5*cos(2.*an+7.5*log(r+.06)),2.2);
  float dust=fbm(rot(-T*.035)*q*7.+3.);
  float disk=exp(-r*3.3);
  col+=disk*arm*(.35+1.1*dust)*mix(vec3(1.05,.62,.80),vec3(.34,.42,1.15),smoothstep(.04,.50,r))*1.55;
  col*=1.-.55*disk*smoothstep(.50,.72,fbm(rot(-T*.035)*q*10.+9.))*(1.-arm);
  col+=vec3(1.,.86,.68)*(exp(-r*17.)*1.15+exp(-r*60.)*.7);
  col+=stars(p+T*.0010,26.,.55)*vec3(.80,.86,1.)+stars(p+T*.0022,13.,.62)*vec3(1.,.93,.86)*1.2;
  col+=stars(rot(-T*.035)*q,46.,.45)*disk*2.2*vec3(.9,.9,1.);
  return col;
}
vec3 night(vec2 p,float a){
  float v=p.y/a;
  vec3 col=mix(vec3(.10,.17,.33),vec3(.012,.028,.085),smoothstep(.0,.75,v));
  col+=vec3(.16,.10,.12)*exp(-v*7.);
  float b=dot(p-vec2(.5,a*.62),vec2(.80,.60)), cl=fbm(p*4.+vec2(T*.008,0));
  col+=exp(-b*b*22.)*(.05+.30*cl*cl)*vec3(.62,.70,1.);
  float sky=smoothstep(.10,.30,v);
  col+=sky*(stars(p,30.,.55)+stars(p+4.,15.,.60)*1.25)*vec3(.88,.92,1.);
  float k=floor(T/9.), u=fract(T/9.)*9.;                       // one shooting star every 9 seconds
  if(u<1.1){ vec2 s=vec2(.15+.5*h1(vec2(k,1.)),a*(.72+.2*h1(vec2(k,2.))))+u*vec2(.55,-.28), e=p-s, dr=normalize(vec2(-.55,.28));
    float al=clamp(dot(e,dr),0.,.20); col+=smoothstep(.0045,0.,length(e-dr*al))*(1.-al/.20)*sin(u/1.1*3.14); }
  for(int i=0;i<3;i++){ float f=float(i), y=a*(.15-.045*f)+.09*(fbm(vec2(p.x*(2.+f)+f*8.+T*.004*(f+1.),f))-.5);
    col=mix(col,mix(vec3(.050,.085,.17),vec3(.010,.018,.040),f*.5),smoothstep(.003,-.003,p.y-y)); }
  return col;
}
vec3 aurora(vec2 p,float a){
  float v=p.y/a; vec3 col=mix(vec3(.020,.090,.115),vec3(.008,.020,.052),smoothstep(0.,.8,v));
  col+=smoothstep(.12,.4,v)*(stars(p,28.,.6)+stars(p+2.,14.,.65))*.8;
  for(int i=0;i<4;i++){ float f=float(i);
    float x=p.x*1.5+f*1.3, w=.22*sin(x*2.1+T*.13+f)+.16*fbm(vec2(x*2.2-T*.05,f*3.+T*.04));
    float y0=a*(.38+.095*f)+w, d=p.y-y0;
    float ray=.55+.45*ns(vec2(x*26.+sin(T*.2+f)*2.,T*.25+f*9.));
    float g=d>0.?exp(-d*(3.4+f*.5)):exp(d*34.);
    vec3 c=mix(vec3(.10,.95,.52),vec3(.50,.25,.95),smoothstep(.02,.46,d+.05*f));
    col+=c*g*ray*(.46-.07*f)*(.55+.45*sin(x*1.4+T*.17+f*2.));
  }
  return mix(col,vec3(.004,.016,.022),smoothstep(.004,-.004,p.y-a*.10-.07*fbm(vec2(p.x*5.,2.))));
}
vec3 ocean(vec2 p,float a){
  float hz=a*.56; vec2 m=vec2(.85,a*.862); vec3 col;
  if(p.y>hz){ float v=(p.y-hz)/(a-hz), d=length(p-m);
    col=mix(vec3(.105,.17,.27),vec3(.012,.030,.070),smoothstep(0.,.9,v));
    col+=stars(p,28.,.62)*.75*smoothstep(.12,.4,v)*smoothstep(.1,.25,d);
    col+=vec3(.55,.66,.80)*(exp(-d*7.)*.42);
    col=mix(col,vec3(.96,.95,.89)*(.86+.14*fbm((p-m)*26.)),smoothstep(.0615,.058,d));
    col=mix(col,vec3(.13,.18,.27),.5*smoothstep(.50,.78,fbm(vec2(p.x*2.2-T*.012,p.y*9.)))*smoothstep(.5,.0,v));
  } else { float z=1./(hz-p.y+.035), y=log(hz-p.y+.035); vec2 q=vec2((p.x-m.x)*(z*1.1+5.),-y*9.+z*.9);
    float w=ns(q*vec2(1.6,3.2)+vec2(T*.25,T*.55))*.6+ns(q*vec2(3.7,7.)-vec2(T*.32,-T*.8))*.4;
    float dp=(hz-p.y)/hz;
    col=mix(vec3(.075,.13,.20),vec3(.008,.024,.050),smoothstep(0.,.55,dp))*(.65+.7*w);
    float col2=exp(-pow((p.x-m.x)/(.05+.30*dp),2.));
    col+=vec3(.86,.90,.92)*col2*smoothstep(.56,.80,w+.10*(1.-dp))*(1.-.55*dp);
    col+=vec3(.10,.15,.20)*smoothstep(.62,.86,w)*(1.-dp);
  }
  return col;
}
vec3 scene(vec2 px){ vec2 p=vec2(px.x,R.y-px.y)/R.x; float a=R.y/R.x;
  if(M==0) return mercury(p,a,0.); if(M==1) return mercury(p,a,1.); if(M==2) return galaxy(p,a);
  if(M==3) return night(p,a); if(M==4) return aurora(p,a); return ocean(p,a); }

void main(){
  vec2 px=vec2(gl_FragCoord.x,0.)/D; px.y=R.y-gl_FragCoord.y/D;
  float inside=0., rim=0.; vec2 nr=vec2(0);
  for(int i=0;i<${MAX};i++){ if(i>=N) break;
    vec2 hs=B[i].zw*.5, q=px-B[i].xy-hs; float r=min(C[i],min(hs.x,hs.y));
    vec2 e=abs(q)-hs+r; float d=length(max(e,0.))+min(max(e.x,e.y),0.)-r;
    if(d<0.){ inside=1.; vec2 sg=vec2(q.x<0.?-1.:1.,q.y<0.?-1.:1.);
      nr=sg*(max(e.x,e.y)>0.?normalize(max(e,0.)+1e-5):(e.x>e.y?vec2(1,0):vec2(0,1)));
      rim=pow(clamp(1.+d/26.,0.,1.),2.2); }
  }
  vec3 col;
  float k=inside*rim*G;
  if(k>.004){ vec2 o=nr*k*64.;                                 // thick edge pulls the scene inward, colors split slightly
    col=vec3(scene(px-o*.93).r,scene(px-o).g,scene(px-o*1.07).b); }
  else col=scene(px);
  // calm the middle of a panel so text stays readable, keep the rim clear
  if(inside>.5) col=mix(col,M==0?vec3(1):vec3(.045,.050,.065),(1.-rim)*(M==0?.74:M==1?.70:.45));
  col+=(h1(gl_FragCoord.xy)-.5)/180.;
  gl_FragColor=vec4(col,1);
}`;

export function startScene(canvas) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let mode = 0, glass = 0.6, at = {};
  const api = { set(id, g) { mode = SCENES.findIndex(s => s.id === id); glass = g; } };
  if (!gl) return api; // the page's own background color shows instead

  function setup() {
    const prog = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src); gl.compileShader(sh); gl.attachShader(prog, sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(sh));
    }
    gl.linkProgram(prog); gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p');
    gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
    for (const n of ['R', 'T', 'G', 'D', 'M', 'N', 'B', 'C']) at[n] = gl.getUniformLocation(prog, n);
  }
  setup();
  canvas.addEventListener('webglcontextlost', e => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', setup);

  const rects = new Float32Array(MAX * 4), radii = new Float32Array(MAX);
  let last = 0, clock = 20;
  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 30 || gl.isContextLost()) return; // about 30 frames a second, to save battery
    if (!still.matches) clock += Math.min(now - last, 100) / 1000;
    last = now;
    const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio, 1.5);
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      gl.viewport(0, 0, canvas.width, canvas.height);
    }
    let n = 0;
    for (const el of document.querySelectorAll('.glass')) {
      const r = el.getBoundingClientRect();
      if (n === MAX || !r.width || r.bottom < 0 || r.top > h) continue;
      rects.set([r.left, r.top, r.width, r.height], n * 4);
      radii[n++] = parseFloat(getComputedStyle(el).borderTopLeftRadius);
    }
    gl.uniform2f(at.R, w, h); gl.uniform1f(at.T, clock); gl.uniform1f(at.G, glass); gl.uniform1f(at.D, d);
    gl.uniform1i(at.M, mode); gl.uniform1i(at.N, n); gl.uniform4fv(at.B, rects); gl.uniform1fv(at.C, radii);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  requestAnimationFrame(frame);
  return api;
}
