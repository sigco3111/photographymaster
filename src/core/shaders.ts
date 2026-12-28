import * as THREE from 'three';

// ------------------------------------------------------------------------------------------------------------------
// Global shader patches (installed once, before any material compiles)
//  * fog      : exponential height fog + forward-scattering toward the sun, for every stock material
//  * alpha    : opaque lit materials write "AO exemption" (fog, emissive) in the HDR target's alpha; transparents add their coverage
//  * sun      : filtered 2-cascade sun shadow (see kits/sky.ts)
// ------------------------------------------------------------------------------------------------------------------
/** rgb = extra in-scatter toward the sun, a = 1/scaleHeight. Shared by reference by every material. */
export const FOG_A = new Float32Array(4);
/** strength of the polarizing filter on the lens, read by sky, water and wet ground */ export const POLAR = { value: 0 };
/** xyz = direction to the sun, w = base height */
export const FOG_B = new Float32Array(4);
/** moves the noise of soft shadows on from picture to picture: the antialiasing, or the exposure of a photo, adds them up to a smooth edge */
export const TURN = new Float32Array(2);
export const FOG_COLOR_GLSL = /* glsl */`
vec3 pmFogTint( vec3 dir ) { float c = max( dot( dir, pmFogB.xyz ), 0.0 ); float c2 = c * c, c8 = c2 * c2 * c2 * c2; return pmFogA.rgb * ( c2 * 0.18 + c8 * 0.34 + c8 * c8 * c8 * c8 * 0.48 ); }`;
let installed = false;
export function installShaderPatches() {
  if (installed) return; installed = true; const C = THREE.ShaderChunk as unknown as Record<string, string>;
  const uni = { pmFogA: { value: FOG_A }, pmFogB: { value: FOG_B } };
  Object.assign((THREE.UniformsLib as any).fog, uni); (THREE.UniformsLib as any).lights.pmTurn = { value: TURN };
  for (const k in THREE.ShaderLib) { const u = (THREE.ShaderLib as any)[k].uniforms; if (u?.fogColor) { u.pmFogA = { value: FOG_A }; u.pmFogB = { value: FOG_B }; u.pmTurn = { value: TURN }; } }
  C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
	varying float vFogDepth;
	varying vec3 vPmFogRay;
#endif`;
  C.fog_vertex = /* glsl */`
#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
	vPmFogRay = ( vec4( mvPosition.xyz, 0.0 ) * viewMatrix ).xyz;
#endif`;
  C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	varying vec3 vPmFogRay;
	uniform vec4 pmFogA;
	uniform vec4 pmFogB;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
	${FOG_COLOR_GLSL}
#endif`;
  C.fog_fragment = /* glsl */`
#ifdef USE_FOG
	{
		float pmD = length( vPmFogRay );
		#ifdef FOG_EXP2
			float pmH = clamp( vPmFogRay.y * pmFogA.w, -8.0, 40.0 );
			float pmI = abs( pmH ) > 0.001 ? ( 1.0 - exp( - pmH ) ) / pmH : 1.0 - 0.5 * pmH;
			float fogFactor = 1.0 - exp( - fogDensity * exp( - clamp( ( cameraPosition.y - pmFogB.w ) * pmFogA.w, -2.0, 20.0 ) ) * pmI * pmD );
		#else
			float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
		#endif
		gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor + pmFogTint( vPmFogRay / max( pmD, 0.0001 ) ), fogFactor );
		#if defined( OPAQUE ) && ( defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON ) )
			// alpha of the HDR target = how much ambient occlusion must be ignored here
			gl_FragColor.a = clamp( max( fogFactor, dot( totalEmissiveRadiance, vec3( 0.6 ) ) ), 0.0, 1.0 );
		#endif
	}
#endif`;
  const src = C.shadowmap_pars_fragment.replace('float interleavedGradientNoise(', 'uniform vec2 pmTurn;\n\t\tfloat interleavedGradientNoise(').replaceAll('interleavedGradientNoise( gl_FragCoord.xy )', 'interleavedGradientNoise( gl_FragCoord.xy + pmTurn )') /* the grain in the soft shadows of sun and lamps lies elsewhere in every frame, so it averages out */, a = src.indexOf('float getSunShadow('), b = src.indexOf('#if NUM_POINT_LIGHT_SHADOWS > 0', a);
  if (a > 0 && b > a) C.shadowmap_pars_fragment = src.slice(0, a) + /* glsl */`float getSunShadow(
			#if defined( SHADOWMAP_TYPE_PCF )
				sampler2DShadow shadowMap,
			#else
				sampler2D shadowMap,
			#endif
			SunLightShadow s, int shadowIndex ) {
			float viewDepth = vSunShadowWorldPosition.w; int o = shadowIndex * SUN_LIGHT_CASCADES; float shadow = 1.0;
			for ( int i = SUN_LIGHT_CASCADES - 1; i >= 0; i -- ) {
				if ( i > 0 && viewDepth >= sunShadowCascade[ o ].x && viewDepth < sunShadowCascade[ o ].z ) continue; // near cascade fully covers this pixel
				vec4 cs = sunShadowCascade[ o + i ]; // begin, end, fade start, world size of a texel
				if ( viewDepth >= cs.x && viewDepth < cs.y ) {
					vec4 p = sunShadowMatrix[ o + i ] * vec4( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * cs.w * s.shadowNormalBias, 1.0 );
					float lit = 1.0; float rel = cs.w / max( sunShadowCascade[ o ].w, 0.00001 );
					p.z += s.shadowBias * rel;
					#if defined( SHADOWMAP_TYPE_PCF )
						float ang = interleavedGradientNoise( gl_FragCoord.xy + pmTurn ) * PI2; vec2 r = vec2( clamp( s.shadowRadius / cs.w, 1.0, 3.5 ) ) / s.shadowMapSize; lit = 0.0;
						for ( int k = 0; k < 8; k ++ ) lit += texture( shadowMap, vec3( p.xy + vogelDiskSample( k, 8, ang ) * r, p.z ) );
						lit *= 0.125;
					#else
						lit = step( p.z, texture2D( shadowMap, p.xy ).r );
					#endif
					lit = mix( 1.0, lit, s.shadowIntensity );
					shadow = mix( lit, shadow, smoothstep( cs.z, cs.y, viewDepth ) );
				}
			}
			return shadow;
		}

	#endif

	` + src.slice(b);
}
installShaderPatches();
export const FS_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const LIN = /* glsl */`float linZ(sampler2D t, vec2 uv, float n, float f){ float d=texture2D(t,uv).x;
#ifdef USE_REVERSED_DEPTH_BUFFER
 return n*f/(n+d*(f-n));
#else
 return n*f/(f-d*(f-n));
#endif
 }`;
const COC = /* glsl */`uniform float near,far,focus,cocScale,maxCoc; float cocOf(float z){ return clamp((1.-focus/z)*cocScale*.5,-maxCoc,maxCoc); }`;
/** half-res split into premultiplied far / near layers (mip-mapped) + CoC radii in half-res px */
export const DOF_PRE_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tColor,tDepth; uniform vec2 res; ${COC}
${LIN}
layout(location=0) out highp vec4 oFar; layout(location=1) out highp vec4 oNear; layout(location=2) out highp vec4 oCoc;
void main(){ vec2 px=1./res; vec4 f=vec4(0.),n=vec4(0.); float cf=0.,cn=0.; for(int i=0;i<4;i++){ vec2 uv=vUv+(vec2(float(i&1),float(i>>1))-.5)*px; float c=cocOf(linZ(tDepth,uv,near,far))*.5; vec3 s=min(texture2D(tColor,uv).rgb,vec3(90.)); float wn=smoothstep(.12,.7,-c), wf=max(smoothstep(.12,.7,c),.004*(1.-wn)); /* sharp pixels only matter where nothing else is known (behind a near blur) */ f+=vec4(s*wf,wf); n+=vec4(s*wn,wn); cf=max(cf,c); cn=max(cn,-c); if(cn>.4||c<0.) cn=max(cn,-cocOf(linZ(tDepth,vUv+(vec2(float(i&1),float(i>>1))-.5)*5.*px,near,far))*.5); } /* the wider taps repair the averaged depth of antialiased silhouettes */
 oFar=f*.25; oNear=n*.25; oCoc=vec4(max(cf,0.),max(cn,0.),0.,1.); }`;
/** 1/16 res maximum of the near CoC, already dilated by its own reach */
export const DOF_TILE_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tCoc; uniform vec2 texel; uniform float dilate; void main(){ float m=0.; if(dilate<.5){ for(int y=0;y<4;y++) for(int x=0;x<4;x++) m=max(m,texture2D(tCoc,vUv+(vec2(float(x),float(y))-1.5)*2.*texel).g); } else { for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){ vec2 o=vec2(float(x),float(y)); float c=texture2D(tCoc,vUv+o*texel).g; float d=max(0.,length(o)-1.2)*8.; m=max(m,c*step(d,c)); } } gl_FragColor=vec4(0.,m,0.,1.); }`;
/** ring gather. far = gather with coc rejection, near = scatter-as-gather with true partial coverage */
export const DOF_GATHER_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tFar,tNear,tCoc,tTile; uniform vec2 res, box; uniform float blades,swirl,rot; uniform int rings;
layout(location=0) out highp vec4 oFar; layout(location=1) out highp vec4 oNear;
vec2 lens(float a,float r,vec2 rc){ float k=1.; if(blades>4.){ float seg=6.2831853/blades,am=mod(a+.3,seg); k=cos(seg*.5)/cos(am-seg*.5); } vec2 o=vec2(cos(a),sin(a))*r*k; if(swirl>0.){ vec2 d=normalize(rc+1e-4); float s=dot(rc,rc)*swirl*.6; o-=d*dot(o,d)*clamp(s,0.,.78); } return o; }
void main(){ vec2 px=1./res; vec2 rc=vUv*2.-1.; if(abs(rc.x)>box.x||abs(rc.y)>box.y){ oFar=vec4(0.); oNear=vec4(0.); return; } vec2 c0=texture2D(tCoc,vUv).rg;
 float N=texture2D(tTile,vUv).g; float R=c0.r; float hid=0.; if(c0.g>.45&&c0.g>R){ R=max(c0.g,N); hid=1.; } vec4 f=textureLod(tFar,vUv,0.); if(R>.45){ int rn=clamp(int(ceil(R/1.5)),2,rings); float fr=float(rn); float lod=max(0.,log2(R/fr)+.45); f=textureLod(tFar,vUv,lod); for(int i=1;i<=rn;i++){ int n=i*6; float r=float(i)/fr*(R-.35*R/fr); for(int j=0;j<n;j++){ float a=(float(j)+.5*float(i&1))/float(n)*6.2831853+rot; vec2 o=lens(a,r,rc); vec2 uv=vUv+o*px; float c=min(texture2D(tCoc,uv).r,R); float w=max(hid,smoothstep(r-1.6,r+.4,c+R/fr*.5)); f+=textureLod(tFar,uv,lod)*w; } } }
 oFar=f.a>1e-5?vec4(f.rgb/f.a,1.):vec4(0.);
 vec4 nn=vec4(0.); if(N>.45){ int rn=clamp(int(ceil(N/1.5)),2,rings); float fr=float(rn); float tot=1.+3.*fr*(fr+1.); float lod=max(0.,log2(N/fr)+.45); float el=N*N/tot; vec4 s=textureLod(tNear,vUv,lod); nn=s*min(1.,el/max(c0.g*c0.g,1.)); for(int i=1;i<=rn;i++){ int n=i*6; float r=float(i)/fr*N; for(int j=0;j<n;j++){ float a=(float(j)+.5*float(i&1))/float(n)*6.2831853+rot; vec2 uv=vUv+lens(a,r,rc)*px; float c=texture2D(tCoc,uv).g; float w=smoothstep(r-1.5,r+1.5,c+N/fr*.5); nn+=textureLod(tNear,uv,lod)*w*min(1.,el/max(c*c,1.)); } } }
 oNear=nn.a>1e-4?vec4(nn.rgb/nn.a,clamp(nn.a*1.12,0.,1.)):vec4(0.); }`;
export const DOF_COMP_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tColor,tDepth,tFar,tNear; uniform vec2 texel; ${COC}
${LIN}
vec4 tent(sampler2D t,vec2 uv){ vec2 d=texel*.75; vec4 a=texture2D(t,uv)*2.; float w=2.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.)*d; a+=texture2D(t,uv+o); w+=1.; } return a/w; }
void main(){ float c=cocOf(linZ(tDepth,vUv,near,far)); vec4 s=texture2D(tColor,vUv); vec3 o=s.rgb; vec2 fp=1./vec2(textureSize(tDepth,0)); float cm=c; for(int i=0;i<4;i++) cm=min(cm,cocOf(linZ(tDepth,vUv+(i<2?vec2(float(i)*2.-1.,0.):vec2(0.,float(i)*2.-5.))*1.2*fp,near,far))); if(cm<-1.5&&cm<c-1.) c=cm; /* antialiased rim of a blurred foreground object */ float k=smoothstep(.55,2.1,abs(c)); float known=1.; if(k>0.){ vec4 f=tent(tFar,vUv); if(f.a>.02) o=mix(o,f.rgb/f.a,k); else known=0.; } vec4 n=tent(tNear,vUv), nc=texture2D(tNear,vUv); if(n.a>.003&&nc.a>.002){ float a=n.a; if(c<0.&&known<.5) a=max(a,k); o=mix(o,nc.rgb,a); } gl_FragColor=vec4(o,1.); }`;
/** Halving pass. The first one keeps the light that scatters in glass (lamps and glints fully, middle tones hardly: no veil over the picture) and puts what the light meter reads into alpha. */
export const DOWN_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 texel; uniform float first,ex; vec4 S(vec2 o){ vec4 c=texture2D(t,vUv+o*texel); if(first>.5){ vec3 r=min(c.rgb,vec3(80.)); float m=max(r.r,max(r.g,r.b)); c.a=dot(r,vec3(.2126,.7152,.0722))/(1.+m*.05); float e=m*ex; c.rgb=r/(1.+m*.025)*(e/(e+.9)); } return c; }
void main(){ vec4 e=S(vec2(0.)); vec4 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
 gl_FragColor=e*.125+(a+c+g+i)*.03125+(b+d+f+h)*.0625+(j+k+l+m)*.125; }`;
/** Doubling pass, added to the next finer size. gain < 1 makes every wider ring weaker: a tight core with a long faint tail, like the glare of a real lens. */
export const UP_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 texel; uniform float gain; void main(){ vec2 d=texel; vec4 c=texture2D(t,vUv)*4.; c+=(texture2D(t,vUv+vec2(-d.x,0))+texture2D(t,vUv+vec2(d.x,0))+texture2D(t,vUv+vec2(0,d.y))+texture2D(t,vUv-vec2(0,d.y)))*2.; c+=texture2D(t,vUv+d)+texture2D(t,vUv-d)+texture2D(t,vUv+vec2(d.x,-d.y))+texture2D(t,vUv+vec2(-d.x,d.y)); gl_FragColor=c/16.*vec4(vec3(gain),1.); }`;
/**
 * Temporal antialiasing for the live view: every frame looks through a slightly different point of each pixel and the results add up.
 * Only the camera's own motion is followed (from depth). Anything that moved by itself is found by its depth, which no longer fits, and by its colour, which leaves the
 * range of its neighbours; there the picture starts afresh, so nobody drags a ghost behind them. alpha of the history = distance, negative where it was just restarted.
 */
export const TAA_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tColor,tHist; uniform highp sampler2D tDepth; uniform vec2 res,jit; uniform mat4 reproj; uniform float near,far,reset,still,follow,ex;
layout(location=0) out highp vec4 o;
#ifdef USE_REVERSED_DEPTH_BUFFER
 #define NEARER(a,b) (a>b)
 #define CLIPZ(d) (d)
 float lin(float d){ return near*far/(near+d*(far-near)); }
#else
 #define NEARER(a,b) (a<b)
 #define CLIPZ(d) (d*2.-1.)
 float lin(float d){ return near*far/(far-d*(far-near)); }
#endif
vec3 enc(vec3 c){ c=max(c,0.)*ex; c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),(c.r-c.b)*.5,dot(c,vec3(-.25,.5,-.25))); }
vec3 dec(vec3 y){ float t=y.x-y.z; vec3 c=max(vec3(t+y.y,y.x+y.z,t-y.y),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.002)/ex; }
vec3 past(vec2 uv){ vec2 s=uv*res,c=floor(s-.5)+.5,f=s-c; vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w=w1+w2; vec2 a=(c-1.)/res,b=(c+2.)/res,m=(c+w2/w)/res;
 vec4 r=vec4(texture2D(tHist,m).rgb,1.)*(w.x*w.y); r+=vec4(texture2D(tHist,vec2(m.x,a.y)).rgb,1.)*(w.x*w0.y); r+=vec4(texture2D(tHist,vec2(a.x,m.y)).rgb,1.)*(w0.x*w.y); r+=vec4(texture2D(tHist,vec2(b.x,m.y)).rgb,1.)*(w3.x*w.y); r+=vec4(texture2D(tHist,vec2(m.x,b.y)).rgb,1.)*(w.x*w3.y); return r.rgb/r.a; }
void main(){ ivec2 P=ivec2(gl_FragCoord.xy),E=ivec2(res)-1; vec3 m1=vec3(0.),m2=vec3(0.),cur=vec3(0.),lo=vec3(9.),up=vec3(-9.); float ws=0.;
 for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ vec3 c=enc(texelFetch(tColor,clamp(P+ivec2(x,y),ivec2(0),E),0).rgb); vec2 d=vec2(x,y)+jit; float w=exp(-2.6*dot(d,d)); cur+=c*w; ws+=w; m1+=c; m2+=c*c; lo=min(lo,c); up=max(up,c); } cur/=ws; m1/=9.; vec3 sg=sqrt(max(m2/9.-m1*m1,0.));
 float d0=texelFetch(tDepth,P,0).x,dn=d0,df=d0; ivec2 pn=ivec2(0); for(int i=0;i<4;i++){ ivec2 q=ivec2((i&1)*2-1,(i&2)-1); float d=texelFetch(tDepth,clamp(P+q,ivec2(0),E),0).x; if(NEARER(d,dn)){ dn=d; pn=q; } if(NEARER(df,d)) df=d; }
 vec2 uv=(vec2(P+pn)+.5)/res; vec4 h=reproj*vec4(uv*2.-1.,CLIPZ(dn),1.); vec2 hv=vUv+(h.xy/h.w*.5+.5-uv); float z0=lin(d0),zn=lin(dn),zf=lin(df); vec3 H=cur; bool cut=reset>.5||hv.x<=0.||hv.y<=0.||hv.x>=1.||hv.y>=1.||h.w<=0., fresh=false; float v=length((hv-vUv)*res);
 if(!cut){ float zh=texelFetch(tHist,ivec2(hv*res),0).a; fresh=zh<0.; zh=abs(zh); cut=zh<zn*h.w*.94-.015||zh>zf*h.w*1.06+.015; H=enc(past(hv)); }
 if(follow>.5&&zn<7.&&reset<.5&&v>.05){ /* the photographer moves along with the view */ vec4 s=texelFetch(tHist,P,0); if(abs(abs(s.a)-z0)<z0*.03){ vec3 q=enc(s.rgb); if(cut||dot(abs(q-cur),vec3(1.))<dot(abs(H-cur),vec3(1.))*.8){ H=q; cut=false; fresh=s.a<0.; } } }
 vec3 R=min(sg*mix(1.05,1.6,still),max(up-m1,m1-lo))+1e-4; vec3 q=H-m1,u=abs(q/R); float k=max(u.x,max(u.y,u.z)); if(k>1.) H=m1+q/k;
 if(cut) cur=mix(cur,m1,.5); /* nothing to add up here: smooth the steps instead */ float a=cut?1.:fresh?.5:mix(.085,.16,clamp(v*.05,0.,1.)); o=vec4(dec(mix(H,cur,a)),cut?-z0:z0); }`;
const LIN2 = /* glsl */`
#ifdef USE_REVERSED_DEPTH_BUFFER
 #define SKY(d) (d<=0.)
 float lin(float d){ return near*far/(near+d*(far-near)); }
#else
 #define SKY(d) (d>=1.)
 float lin(float d){ return near*far/(far-d*(far-near)); }
#endif
`;
/**
 * Puts the half-size occlusion and the quarter-size light beams into the full picture, keeping both on their own side of every edge (weights by distance).
 * The scene writes "ignore occlusion here" (fog, glowing things, glass) into alpha, and bright sunlit surfaces are only half occluded, because occlusion belongs to the ambient light.
 */
export const AO_COMP_FRAG = /* glsl */`varying vec2 vUv; uniform sampler2D sceneDiffuse,tDiffuse,tVol; uniform highp sampler2D sceneDepth,downsampledDepth; uniform float near,far,intensity,vol;
${LIN2}
void main(){ ivec2 P=ivec2(gl_FragCoord.xy); vec4 c=texelFetch(sceneDiffuse,P,0); float d=texelFetch(sceneDepth,P,0).x,z=lin(d);
 if(!SKY(d)&&c.a<.99){ ivec2 S=textureSize(tDiffuse,0)-1; vec2 q=vUv*vec2(S+1)-.5; ivec2 b=ivec2(floor(q)); vec2 f=q-vec2(b); float s=0.,w=0.; for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1),p=clamp(b+o,ivec2(0),S); vec2 k=mix(1.-f,f,vec2(o)); float g=(k.x*k.y+.01)/(.004+abs(lin(texelFetch(downsampledDepth,p,0).x)/z-1.)); s+=texelFetch(tDiffuse,p,0).r*g; w+=g; }
  float ao=pow(clamp(s/w,0.,1.),intensity); c.rgb*=mix(ao,1.,max(clamp(c.a,0.,1.),.55*smoothstep(.35,1.6,dot(c.rgb,vec3(.2126,.7152,.0722))))); }
 if(vol>.5){ ivec2 S=textureSize(tVol,0)-1; vec2 q=vUv*vec2(S+1)-.5; ivec2 b=ivec2(floor(q)); vec2 f=q-vec2(b); vec4 s=vec4(0.); float zz=min(z,200.); for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1); vec4 v=texelFetch(tVol,clamp(b+o,ivec2(0),S),0); vec2 k=mix(1.-f,f,vec2(o)); s+=vec4(v.rgb,1.)*(k.x*k.y+.01)/(.03+abs(v.a/zz-1.)); } c.rgb=max(c.rgb+s.rgb/s.a,c.rgb*.7); }
 gl_FragColor=c; }`;
/**
 * Sun beams: walks the line of sight through the shadow map of the sun. The fog already glows as if nothing stood in the light, so what is in shadow is taken out of it again,
 * and lit dust adds a little more toward the sun. Quarter size; every frame starts its steps elsewhere and the antialiasing smooths them out.
 */
export const VOL_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform highp sampler2D tDepth; uniform highp sampler2DShadow tShadow; uniform mat4 inv; uniform mat4 sm[2]; uniform vec4 casc[2]; uniform vec3 eye,fwd,sunDir,beam; uniform vec4 pmFogA,pmFogB; uniform float near,far,fog,turn,reach;
layout(location=0) out highp vec4 o;
${LIN2}
${FOG_COLOR_GLSL}
float hg(float c,float g){ float k=1.+g*g-2.*g*c; return (1.-g*g)/(12.566*k*sqrt(k)); }
float lit(vec3 p,float z){ int i=z>=casc[0].x&&z<casc[0].y?0:1; if(z>=casc[1].y) return 1.; vec4 q=sm[i]*vec4(p,1.); return texture(tShadow,vec3(q.xy,q.z)); }
void main(){ ivec2 P=ivec2(gl_FragCoord.xy); float z=lin(texelFetch(tDepth,min(P*4+ivec2(1+int(mod(turn,2.)),2),textureSize(tDepth,0)-1),0).x);
 vec4 w=inv*vec4(vUv*2.-1.,.01,1.); vec3 ray=w.xyz/w.w-eye; ray/=dot(ray,fwd); float L=length(ray),S=min(z,reach); vec3 dir=ray/L; float c=dot(dir,sunDir);
 float j=fract(52.9829189*fract(dot(vec2(P)+5.588238*turn,vec2(.06711056,.00583715)))); float t=0.,lost=0.,air=0.,s0=0.; const float N=10.;
 for(float i=0.;i<N;i++){ float a=(i+1.)/N,s1=S*a*sqrt(a),s=mix(s0,s1,j),ds=(s1-s0)*L; vec3 p=eye+ray*s; float V=lit(p,s); float k=fog*exp(-clamp((p.y-pmFogB.w)*pmFogA.w,-2.,20.)); lost+=(1.-V)*k*ds*exp(-t); air+=(V-.35)*ds*exp(-max(p.y-pmFogB.w,0.)*.03-s*.012); t+=k*ds; s0=s1; }
 o=vec4(-pmFogTint(dir)*lost*.6/* mist in the shade still catches light from all around */+beam*(hg(c,.74)*.6+hg(c,.3)*.4)*air,min(z,200.)); }`;
/** every 3x3 block of the beams holds nine different starting points: their mean, kept on one side of an edge, is smooth */
export const VOL_BLUR_FRAG = /* glsl */`precision highp float; uniform sampler2D t; void main(){ ivec2 P=ivec2(gl_FragCoord.xy),S=textureSize(t,0)-1; vec4 c=texelFetch(t,P,0); vec3 s=c.rgb; float w=1.; for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ if(x==0&&y==0) continue; vec4 v=texelFetch(t,clamp(P+ivec2(x,y),ivec2(0),S),0); float k=max(0.,1.-abs(v.a/c.a-1.)*6.); s+=v.rgb*k; w+=k; } gl_FragColor=vec4(s/w,c.a); }`;
/** adds one moment of an exposure; off = whole pixels by which that moment was drawn beside its place */
export const ADD_FRAG = /* glsl */`precision highp float; uniform sampler2D t; uniform float k; uniform vec2 off; void main(){ gl_FragColor=vec4(clamp(texelFetch(t,clamp(ivec2(gl_FragCoord.xy)-ivec2(off),ivec2(0),textureSize(t,0)-1),0).rgb,vec3(0.),vec3(400.))*k,1.); }`;
/** exact time coverage of a round light sweeping from A to B during one sample: turns moving lamps into continuous trails */
export const STREAK_VERT = /* glsl */`attribute vec4 a, b, col; uniform vec2 res; varying vec2 vP; varying vec3 vC; varying float vL, vR, vZ; void main(){ vec4 A=projectionMatrix*viewMatrix*vec4(a.xyz,1.), B=projectionMatrix*viewMatrix*vec4(b.xyz,1.); vC=col.rgb; if(A.w<.1||B.w<.1){ gl_Position=vec4(2.,2.,2.,1.); return; }
 vec2 sa=A.xy/A.w*res*.5, sb=B.xy/B.w*res*.5; vec2 d=sb-sa; float l=length(d); vec2 t=l>1e-3?d/l:vec2(1.,0.), n=vec2(-t.y,t.x); float r=max(.7,b.w*projectionMatrix[1][1]/min(A.w,B.w)*res.y*.5); float e=r+1.5; vL=l; vR=r; vP=vec2(position.x>0.?l+e:-e,position.y*2.*e-e); float w=position.x>0.?B.w:A.w; vZ=w; vec2 s=sa+t*vP.x+n*vP.y; gl_Position=vec4(s/(res*.5),0.,1.); }`;
export const STREAK_FRAG = /* glsl */`precision highp float; varying vec2 vP; varying vec3 vC; varying float vL, vR, vZ; uniform sampler2D tDepth; uniform vec2 res; uniform float near,far; ${LIN} void main(){ float y=abs(vP.y); float c=sqrt(max(0.,vR*vR-y*y)); float ov=max(0.,min(vP.x+c,vL)-max(vP.x-c,0.)); float f=vL>.5?ov/vL:step(length(vP),vR); f*=smoothstep(vR+.5,vR-.5,y); float z=linZ(tDepth,gl_FragCoord.xy/res,near,far); f*=step(vZ-.25,z); gl_FragColor=vec4(vC*f,0.); }`;
export const PROBE_FRAG = /* glsl */`precision highp float; uniform sampler2D tDepth; uniform vec2 uvp; uniform float near,far; ${LIN} void main(){ gl_FragColor=vec4(linZ(tDepth,uvp,near,far)); }`;
export const METER_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D t; void main(){ gl_FragColor=vec4(texture2D(t,vUv).aaa,1.); }`;
/** sunstars: diffraction at a small iris throws a ray off every blade edge (even blade counts overlap in pairs). Pass 0 keeps only light sources, pass 1 streaks them. */
export const STAR_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 texel; uniform float stage,exposure,axes,span,rot;
void main(){ if(stage<.5){ vec3 s=vec3(0.); for(int y=0;y<4;y++)for(int x=0;x<4;x++){ vec3 c=min(texture2D(t,vUv+(vec2(x,y)-1.5)*texel).rgb*exposure,vec3(400.)); float m=max(c.r,max(c.g,c.b)); s+=c/max(m,1e-4)*min(max(m-9.,0.),90.); } s/=16.; float me=max(s.r,max(s.g,s.b)); if(me>0.){ float ring=0.,asp=texel.x/texel.y; for(int k=0;k<12;k++){ float q=float(k)*.5236; vec3 c=texture2D(t,vUv+vec2(cos(q)*asp,sin(q))*.045).rgb*exposure; ring+=clamp((max(c.r,max(c.g,c.b))-4.)/8.,0.,1.); } s*=1.-smoothstep(.08,.3,ring/12.); } /* wide glare, such as a glitter path, has no rays: only compact lights do */ gl_FragColor=vec4(s,1.); return; }
 vec3 o=vec3(0.); for(int a=0;a<9;a++){ if(float(a)>=axes) break; float th=rot+3.14159265*float(a)/axes; vec2 d=vec2(cos(th),sin(th))*texel; for(int i=1;i<=64;i++){ float s=float(i); if(s>span) break; float w=(1.-s/span); w*=w/(1.+s*.22); o+=(texture2D(t,vUv+d*s).rgb+texture2D(t,vUv-d*s).rgb)*w; } } gl_FragColor=vec4(o,1.); }`;
export const FINAL_FRAG = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tColor,tBloom,tDepth,tStar; uniform vec2 res; uniform float star,near,far,bloom,exposure,distortion,vignette,ca,noise,time,flare,sharp,contrast,saturation,temp,tint,fade,mono,grain,halation,peaking,zebra,focus,cocScale,frame,aspect,surround,flip,fish; uniform vec3 wb,lift,gainC,shadowTint,highTint,monoMix,gShadow,gHigh; uniform vec4 gTone; uniform float gVib,gMid,sizes;
${LIN}
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 h33(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yxz+33.33); return fract((q.xxy+q.yzz)*q.zyx); }
vec3 gauss(vec2 p){ return (h33(p)+h33(p+37.1)+h33(p+91.7)-1.5)*1.15; } // ~unit variance, soft tails
// AgX (Troy Sobotka), curve fit by Benjamin Wrensch. The log window is narrowed from 16.5 to 12.8 stops around 18% grey: the punch and the ~5 stops of
// highlight headroom of a real camera profile instead of the flat log look.
vec3 agxC(vec3 x){ vec3 x2=x*x,x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+.4298*x2+.1191*x-.00232; }
vec3 agx(vec3 v){ const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=M*max(v,0.)*1.1; v=clamp(.606+(log2(max(v,1e-7))+2.474)/12.8,0.,1.); return agxC(v); }
vec3 agxInv(vec3 v){ const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return max(M*v,0.); }
void main(){ vec2 V=vec2(vUv.x,flip>.5?1.-vUv.y:vUv.y); vec2 p=V*2.-1.; float asp=res.x/res.y; vec2 q=p; float inF=1.; if(surround>.5){ vec2 half_=vec2(frame*aspect/asp,frame); q=p/half_; vec2 e=abs(q); inF=step(max(e.x,e.y),1.); }
 float r2=dot(q*vec2(aspect,1.),q*vec2(aspect,1.))/(aspect*aspect+1.); vec2 uv=V;
 if(inF>.5){ float r1=max(sqrt(r2),1e-4); float k=fish>.01?tan(min(r1*fish,1.45))/(r1*tan(fish)):1.+distortion*(r2-1.)*.35; uv=(p*k)*.5+.5; }
 vec2 cd=(uv-.5)*ca*.006*r2*inF; vec3 c=texture2D(tColor,uv).rgb; if(ca>.001){ c.r=texture2D(tColor,uv+cd).r; c.b=texture2D(tColor,uv-cd).b; }
 { vec2 d=.75/res; vec3 bl=(texture2D(tColor,uv+d).rgb+texture2D(tColor,uv-d).rgb+texture2D(tColor,uv+vec2(d.x,-d.y)).rgb+texture2D(tColor,uv+vec2(-d.x,d.y)).rgb)*.25; c+=clamp((c-bl)*mix(.3,.95,sharp*(1.-.5*r2)),-c*.12,c*.12+.001); }
 vec4 bA=texture2D(tBloom,uv); vec3 b=bA.rgb;
 // clarity: a spot against the mean of its surroundings from 2 to 128 px (alpha of the glare), which lifts texture and depth without touching the overall brightness
 { float m=max(c.r,max(c.g,c.b)),Y=dot(min(c,vec3(80.)),vec3(.2126,.7152,.0722))/(1.+min(m,80.)*.05); c*=pow(clamp((Y+.012/exposure)/(bA.a/sizes+.012/exposure),.45,2.6),gTone.z); }
 c=mix(c,b,clamp(bloom*(1.+flare*.8),0.,.6)); { vec3 g=b*3.; c+=g*vec3(1.,.28,.1)*halation*.12*smoothstep(.6,3.,max(g.r,max(g.g,g.b))*exposure); }
 c*=exposure; if(star>.001) c+=texture2D(tStar,uv).rgb*star; c*=wb; c*=mix(1.,1.-smoothstep(.15,1.25,r2)*.85,vignette*inF);
 c*=vec3(1.+temp*.18,1.+tint*.06,1.-temp*.18);
 // sensor noise in linear light: shot noise (sqrt of the signal) + read noise; fine luma grain plus coarser chroma blotches, like a developed raw
 if(noise>.001){ vec2 g=floor(gl_FragCoord.xy*(res.y>1300.?1300./res.y:1.)); float s=mod(floor(time*61.7),977.)*13.13; vec3 n1=gauss(g+s); vec2 g2=g*.42+s; vec2 i=floor(g2),f=fract(g2); f=f*f*(3.-2.*f); vec3 n2=mix(mix(gauss(i),gauss(i+vec2(1,0)),f.x),mix(gauss(i+vec2(0,1)),gauss(i+vec2(1,1)),f.x),f.y); vec3 chroma=n2-dot(n2,vec3(.333)); float fine=n1.g*.8+(n1.r-n1.b)*.12; vec3 nn=vec3(fine)+(n1-vec3(n1.g))*.22+chroma*vec3(1.1,.55,1.35); float Y=dot(max(c,0.),vec3(.3,.59,.11)); c+=nn*(sqrt(max(mix(vec3(Y),c,.5),0.))*.085+.011)*noise; c=max(c,vec3(0.)); }
 c=clamp(agxInv(agx(c)),0.,1.); // display encoded
 // the print of this place: black point, a steeper middle with soft ends, more colour where there is little, split tone
 c=max(c-gTone.x*(1.-smoothstep(0.,.4,c)),0.); c=mix(gMid*pow(c/gMid,vec3(1.+gTone.y)),1.-(1.-gMid)*pow((1.-c)/(1.-gMid),vec3(1.+gTone.y)),step(gMid,c)); { float hi=max(c.r,max(c.g,c.b)),y=dot(c,vec3(.2126,.7152,.0722)),k=hi-min(c.r,min(c.g,c.b)); c=max(mix(vec3(y),c,gTone.w*(1.+gVib*(1.-smoothstep(0.,.55,k))-.16*smoothstep(.45,.9,k)/* skin under a lamp must not turn orange */)),0.); c+=gShadow*(1.-y)*(1.-y)*smoothstep(0.,.12,y)+gHigh*y*y*(1.-.6*y); }
 float l=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(l),c,saturation*1.2),0.); c=(c-.45)*contrast+.45; c=c*gainC+lift*(1.-c);
 l=clamp(dot(c,vec3(.2126,.7152,.0722)),0.,1.); c+=shadowTint*(1.-l)*(1.-l)*.5+highTint*l*l*.5; if(mono>.5){ float y=dot(max(c,0.),monoMix); c=vec3(y)+shadowTint*(1.-y)*.4+highTint*y*.4; } c=c*(1.-fade)+fade*.55;
 if(grain>.001){ vec2 g=gl_FragCoord.xy*(1080./max(res.y,1.)); float s=floor(time*24.)*13.7; float n=vn(g*.9+s)*.6+vn(g*.45+s*1.7)*.4-.5; float w=(1.-abs(clamp(l,0.,1.)*2.-1.)*.7); c+=n*grain*.22*w; }
 if(inF>.5&&surround>.5){ if(peaking>.5){ float z=linZ(tDepth,uv,near,far); vec2 px=1./res; vec3 e=abs(texture2D(tColor,uv+vec2(px.x,0)).rgb-texture2D(tColor,uv-vec2(px.x,0)).rgb)+abs(texture2D(tColor,uv+vec2(0,px.y)).rgb-texture2D(tColor,uv-vec2(0,px.y)).rgb); float ed=dot(e,vec3(.33))/(dot(texture2D(tColor,uv).rgb,vec3(.33))+.05); float k=abs(1.-focus/z)*cocScale; c=mix(c,vec3(1.,.15,.1),smoothstep(.25,.6,ed)*(1.-smoothstep(1.,2.2,k))); }
  if(zebra>.5&&min(c.r,min(c.g,c.b))>.985) c=mix(c,vec3(.05),step(.5,fract((gl_FragCoord.x+gl_FragCoord.y+time*30.)/12.))*.7); }
 c+=(h21(gl_FragCoord.xy+time)-.5)/255.; if(surround>.5&&inF<.5) c=c*.16; gl_FragColor=vec4(clamp(c,0.,1.),1.); }`;
