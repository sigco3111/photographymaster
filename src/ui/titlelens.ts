/** The title image: a working lens seen from the front, on a studio sweep. Nine blades, coated glass, engraved rings. One fragment shader. */
const VS = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a; gl_Position=vec4(a,0.,1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 uv; out vec4 O;
uniform vec2 res,center,tilt; uniform float rad,time,hole,ringA,nameA,motion; uniform sampler2D engr,fnum; uniform vec3 pa,pb,pc;
const float PI=3.14159265;
float h1(float n){ return fract(sin(n*127.1)*43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
float box(vec2 p,vec2 b,float r){ vec2 d=abs(p)-b+r; return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
float ss(float a,float b,float x){ return smoothstep(a,b,x); }
vec3 back(vec2 p){ // seamless studio paper
  float g=mix(.60,.80,ss(-1.4,1.1,p.y)); g*=1.-.16*dot(p*vec2(.35,.5),p*vec2(.35,.5)); g=mix(g,g*1.06,ss(1.6,0.,length(p-vec2(-1.2,.7)))); return vec3(g)*vec3(.985,1.,1.005); }
float ringLight(float a,float w,float o){ // anisotropic turned metal under two softboxes
  float l=pow(max(0.,cos(a-2.25)),w)+.75*pow(max(0.,cos(a-2.25-PI)),w)+o*pow(max(0.,cos(a+.65)),w*3.); return l; }
vec3 scene(vec2 q){ // evening street rendered as discs of confusion, upside down like a real lens image
  q=-q; vec3 c=mix(pa*.35,pb*.5,ss(-.9,.5,q.y+.25*q.x)); c+=pc*.45*exp(-7.*abs(q.y+.12)); float k=mix(.028,.12,hole);
  for(int i=0;i<34;i++){ float f=float(i); vec2 p=vec2(h1(f)*2.6-1.3,(h1(f+40.)-.45)*1.1*mix(.4,1.,h1(f+9.))); p.x+=sin(time*.13*motion+f)*.05; float r=k*mix(.6,1.5,h1(f+3.)); float d=length(q-p); float s=ss(r,r*.88,d)*(.62+.38*ss(r*.6,r,d)); vec3 t=mix(mix(pc,vec3(1.,.93,.8),h1(f+5.)),mix(pb,vec3(.35,.65,1.),h1(f+7.)),step(.62,h1(f+6.))); float tw=.75+.25*sin(time*motion*(.4+h1(f)*.9)+f*3.); c+=t*s*tw*mix(1.5,.42,hole)*mix(.5,1.2,h1(f+8.)); }
  return c; }
void main(){
  vec2 px=gl_FragCoord.xy; float mn=min(res.x,res.y); vec2 p=(px-center)/rad; float aa=1.5/rad; float r=length(p),a=atan(p.y,p.x);
  vec2 sp=(px-res*.5)/(res.y*.5); vec3 col=back(sp);
  // soft contact shadow on the paper
  float sh=ss(1.55,.75,length((p-vec2(.10,-.16))*vec2(1.,.98))); col*=1.-.55*sh*sh; float sh2=ss(1.14,.98,length(p-vec2(.03,-.045))); col*=1.-.55*sh2;
  vec3 L=vec3(0.);
  if(r<1.02){
    vec3 m; float grain=n2(vec2(r*420.,a*2.))*.5+n2(vec2(r*900.,a*5.))*.5;
    // outer ring with knurling
    float base=.022; float rl=ringLight(a,3.,.35);
    m=vec3(base)+vec3(.95,.98,1.)*rl*.085*(.75+.5*grain);
    if(r>.955){ float kn=abs(fract(a/PI*2.*48.)-.5)*2.; float g=ss(.25,.55,kn); m=mix(vec3(.006),m*1.15,g); m+=vec3(.10)*rl*ss(.5,.7,kn)*(1.-ss(.7,.95,kn)); m*=mix(1.,.35,ss(.985,1.0,r)); }
    // chamfers catch the light
    float ch=ss(.012,.0,abs(r-.948)); m+=vec3(.55)*ch*(rl*.8+.08);
    float ch2=ss(.007,.0,abs(r-.846)); m=mix(m,vec3(.004),ch2); ch2=ss(.006,.0,abs(r-.837)); m+=vec3(.42)*ch2*(ringLight(a+PI,3.,.3)*.8+.05);
    // f-number ring (rotates), name ring (counter-rotates)
    if(r<.945&&r>.845){ vec2 q=rot(-ringA)*p; vec4 t=texture(fnum,q*.5+.5); m=mix(m,t.rgb*(.62+.55*rl),t.a); }
    if(r<.835&&r>.700){ m=vec3(.016)+vec3(.9,.95,1.)*ringLight(a+.25,4.,.2)*.055*(.7+.6*grain); vec2 q=rot(-nameA)*p; vec4 t=texture(engr,q*.5+.5); m=mix(m,t.rgb*(.62+.55*rl),t.a); }
    float ch3=ss(.007,.0,abs(r-.698)); m+=vec3(.5)*ch3*(rl*.7+.06);
    // inner light baffle: fine threads falling into the barrel
    if(r<.695){ vec2 q=p-tilt*.03; float rr=length(q); float th=.5+.5*sin(rr*560.); float dep=ss(.60,.695,rr); m=vec3(.010+.035*th*dep)*(.6+2.2*ringLight(atan(q.y,q.x)+PI,2.5,.1)); }
    // ---- glass ----
    float G=.632; if(r<G){
      vec2 q1=p-tilt*.055; float r1=length(q1);
      vec3 g=vec3(.006,.007,.009); // inner barrel steps
      g+=vec3(.05)*ss(.01,.0,abs(r1-.565))*(.3+ringLight(atan(q1.y,q1.x)+PI,2.,.1)); g+=vec3(.022)*(.5+.5*sin(r1*300.))*ss(.47,.56,r1)*(1.-ss(.56,.6,r1))*(.4+ringLight(a+PI,2.,0.));
      vec2 q2=p-tilt*.095; float r2=length(q2); float IR=.455;
      if(r2<IR){ // iris
        const float N=9.; float R=mix(.035,.50,hole); float tw=(1.-hole)*1.9; vec2 z=rot(tw)*q2; float curve=.12*hole+.06;
        float an=atan(z.y,z.x); float seg=2.*PI/N; int kb=-1; float dv=0.,dp=0.; float mx=-9.;
        float s0=floor(an/seg+.5); 
        for(int j=-4;j<=4;j++){ float b=(s0+float(j))*seg; vec2 dir=vec2(cos(b),sin(b)); float t=dot(z,vec2(-dir.y,dir.x)); float d=dot(z,dir)-R+curve*t*t/max(R,.12); mx=max(mx,d); float b0=b-seg; vec2 d0=vec2(cos(b0),sin(b0)); float t0=dot(z,vec2(-d0.y,d0.x)); float e=dot(z,d0)-R+curve*t0*t0/max(R,.12); if(d>0.&&e<=0.){ kb=j; dv=d; dp=e; an=b; } }
        vec3 im=scene(q2/.46*1.15)*mix(.5,1.,ss(0.,.05,-mx))*1.05; float ed=ss(-aa*1.2,aa*1.2,mx);
        float la=an-tw; float lit=.35+.65*pow(.5+.5*cos(la-2.3),2.); vec3 bl=vec3(.030,.031,.034)*lit*2.1; bl*=.85+.3*n2(vec2(dot(z,vec2(cos(an),sin(an)))*260.,la*3.)); bl+=vec3(.20,.21,.23)*ss(aa*3.,0.,dv)*lit; bl*=1.-.72*ss(-.05,0.,dp); bl*=ss(IR,IR-.05,r2)*.9+.1; bl+=vec3(.05)*pow(max(0.,1.-abs(dot(z,vec2(cos(an+.9),sin(an+.9)))-.12)*9.),2.)*lit;
        g=mix(im,bl,ed); }
      // coated reflections: each element mirrors the softboxes at its own depth, tint and orientation
      float edge=r/G; vec3 refl=vec3(0.);
      vec2 w; float b;
      w=(p-tilt*-.05-vec2(-.215,.265))*rot(.42); w.x+=w.y*w.y*1.2; b=ss(.012,-.012,box(w,vec2(.125,.175),.03)); b*=1.-.85*ss(.012,.0,abs(w.x)-.0)*1.-.0; b*=1.-.8*ss(.010,.004,abs(w.y)); refl+=vec3(.62,.70,.86)*b*(.42+.9*ss(-.2,.2,w.y));
      w=(p-tilt*.16-vec2(.20,-.245))*rot(.42)*1.5; w.x-=w.y*w.y*.9; b=ss(.03,-.03,box(w,vec2(.12,.17),.04)); refl+=vec3(.50,.12,.52)*b*.42;
      w=(p-tilt*.24-vec2(.115,-.13))*rot(.42)*2.6; b=ss(.05,-.05,box(w,vec2(.12,.17),.05)); refl+=vec3(.10,.55,.34)*b*.36;
      w=(p-tilt*-.12-vec2(-.10,.12))*rot(.42)*3.1; b=ss(.06,-.06,box(w,vec2(.12,.17),.05)); refl+=vec3(.75,.42,.10)*b*.30;
      w=(p-tilt*.3-vec2(.30,-.36)); refl+=vec3(.2,.35,.9)*ss(.07,.0,length(w))*.35;
      float fr=pow(edge,7.); refl+=mix(vec3(.18,.10,.34),vec3(.10,.30,.36),.5+.5*sin(a*2.+tilt.x*3.))*fr*.75*(.35+rl); refl+=vec3(.55,.6,.7)*ss(.93,.965,edge)*(1.-ss(.965,1.,edge))*(.08+.8*pow(max(0.,cos(a-2.25)),5.)+.4*pow(max(0.,cos(a+.9)),7.));
      g+=refl; g+=n2(p*700.)*.004; m=mix(m,g,ss(G,G-aa*1.5,r)); }
    L=m; col=mix(col,pow(clamp(L/(1.+L*.18),0.,1.),vec3(1./2.2)),ss(1.+aa,1.-aa,r));
  }
  // fixed index mark beside the ring
  vec2 ip=p-vec2(-1.055,0.); float im=ss(.017+aa,.017-aa,length(ip)); col=mix(col,vec3(.80,.16,.09),im);
  col+=(h2(px+fract(time))-.5)*.012; O=vec4(col,1.); }`;
export const LENS_STOPS = [1.4, 2, 2.8, 4, 5.6, 8, 11, 16];
const STEP = 0.30;
function engraving(kind: 'name' | 'f') {
  const S = 2048, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d')!; x.translate(S / 2, S / 2); x.textAlign = 'center'; x.textBaseline = 'middle'; const face = '"DIN Alternate","Bahnschrift","Roboto Condensed","Arial Narrow",sans-serif';
  const arc = (t: string, r: number, a0: number, track: number, color: string) => { x.fillStyle = color; const ws = [...t].map(ch => x.measureText(ch).width + track); let a = a0 - ws.reduce((s, w) => s + w, 0) / r / 2; [...t].forEach((ch, i) => { a += ws[i] / 2 / r; x.save(); x.rotate(a); x.fillText(ch, 0, -r); x.restore(); a += ws[i] / 2 / r; }); };
  if (kind === 'name') { x.font = `700 74px ${face}`; arc('PHOTOGRAPHY MASTER', S / 2 * 0.765, 0, 14, '#f1f2f0'); x.font = `700 62px ${face}`; arc('1:1.4  50 mm', S / 2 * 0.767, Math.PI, 9, '#f1f2f0'); x.font = `700 46px ${face}`; arc('9 BLADES', S / 2 * 0.767, Math.PI * 0.62, 9, '#f5b81c'); arc('ø 72', S / 2 * 0.767, -Math.PI * 0.62, 9, '#f5b81c'); }
  else { x.font = `700 70px ${face}`; LENS_STOPS.forEach((n, i) => { x.save(); x.rotate(-Math.PI / 2 + i * STEP); x.fillStyle = '#f5b81c'; x.translate(0, -S / 2 * 0.89); x.fillText(String(n), 0, 6); x.restore(); }); x.fillStyle = '#d9dcda'; for (let i = 0; i < LENS_STOPS.length - 1; i++) { x.save(); x.rotate(-Math.PI / 2 + (i + 0.5) * STEP); x.fillRect(-2, -S / 2 * 0.912, 4, 34); x.restore(); } x.font = `700 56px ${face}`; arc('보는 이를 위해', S / 2 * 0.892, Math.PI * 0.62, 6, '#8d9392'); }
  return c;
}
const hex = (s: string) => { const n = parseInt(s.slice(1), 16); const f = (v: number) => Math.pow(v / 255, 2.2); return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
export interface TitleLens { canvas: HTMLCanvasElement; setStop(i: number): void; setPalette(p: string[]): void; layout(f: (w: number, h: number) => { x: number; y: number; r: number }): void; dispose(): void }
export function createTitleLens(reduced: () => boolean): TitleLens {
  const canvas = document.createElement('canvas'); canvas.className = 'title-lens'; canvas.setAttribute('aria-hidden', 'true'); const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  let stop = 0, cur = 9, raf = 0, dead = false, lay: (w: number, h: number) => { x: number; y: number; r: number } = (w, h) => ({ x: w * 0.72, y: h / 2, r: h * 0.45 }); const tilt = [0, 0], want = [0, 0]; let pal = ['#152036', '#b3405a', '#f0b254'].map(hex), target = pal; let t0 = 0, last = 0;
  const mv = (e: PointerEvent) => { want[0] = (e.clientX / innerWidth - 0.5) * 2; want[1] = -(e.clientY / innerHeight - 0.5) * 2; }; addEventListener('pointermove', mv);
  const api: TitleLens = { canvas, setStop: i => { stop = Math.max(0, Math.min(LENS_STOPS.length - 1, i)); }, setPalette: p => { target = p.map(hex); }, layout: f => { lay = f; }, dispose() { dead = true; cancelAnimationFrame(raf); removeEventListener('pointermove', mv); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } };
  if (!gl) return api;
  const sh = (t: number, s: string) => { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(o)); return o; }; const pr = gl.createProgram()!; gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'a'); const loc = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); const U = (n: string) => gl.getUniformLocation(pr, n);
  (['engr', 'fnum'] as const).forEach((n, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, engraving(i ? 'f' : 'name')); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); gl.uniform1i(U(n), i); });
  const u = Object.fromEntries(['res', 'center', 'tilt', 'rad', 'time', 'hole', 'ringA', 'nameA', 'motion', 'pa', 'pb', 'pc'].map(n => [n, U(n)]));
  const draw = (t: number) => {
    if (dead) return; raf = requestAnimationFrame(draw); const dt = Math.min(0.05, (t - last) / 1000 || 0.016); last = t; if (!t0) t0 = t; const rd = reduced(); const k = Math.min(1.75, devicePixelRatio || 1); const w = Math.round(canvas.clientWidth * k), hh = Math.round(canvas.clientHeight * k); if (!w || !hh) return; if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; } gl.viewport(0, 0, w, hh);
    const e = 1 - Math.exp(-dt * (rd ? 60 : 4.2)); cur += (stop - cur) * e; for (let i = 0; i < 2; i++) tilt[i] += ((rd ? 0 : want[i]) - tilt[i]) * (1 - Math.exp(-dt * 3)); pal = pal.map((c, i) => c.map((v, j) => v + (target[i][j] - v) * e)); const l = lay(canvas.clientWidth, canvas.clientHeight);
    gl.uniform2f(u.res, w, hh); gl.uniform2f(u.center, l.x * k, hh - l.y * k); gl.uniform1f(u.rad, l.r * k); gl.uniform2f(u.tilt, tilt[0], tilt[1]); gl.uniform1f(u.time, (t - t0) / 1000); gl.uniform1f(u.motion, rd ? 0 : 1); gl.uniform1f(u.hole, Math.pow(Math.SQRT1_2, Math.max(0, cur)) * 1.0); gl.uniform1f(u.ringA, cur * STEP); gl.uniform1f(u.nameA, 0.06 - cur * 0.05); gl.uniform3fv(u.pa, pal[0]); gl.uniform3fv(u.pb, pal[1]); gl.uniform3fv(u.pc, pal[2]); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }; raf = requestAnimationFrame(draw); return api;
}
