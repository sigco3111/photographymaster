import{Ir as e,Jr as t,Nn as n,Pn as r,Pr as i,bn as a,cr as o,dr as s,gr as c,kn as l,ri as u,sr as d,ti as f,zn as p}from"./index-DcO-1yZu.js";var m={asphalt:[.0443,.0434,.0429,.496],cobble:[.1038,.0967,.0815,.7048],paving:[.2585,.2435,.2159,.7749],concrete:[.2878,.2778,.2551,.5812],brick:[.1191,.0724,.0585,.6661],"brick-painted":[.6299,.6187,.5923,.5684],plaster:[.6265,.6021,.5469,.6529],stucco:[.5435,.5151,.4553,.3184],ashlar:[.4092,.3655,.2854,.7845],marble:[.6753,.6636,.6445,.5],"tile-white":[.6924,.6973,.6641,.4486],"tile-floor":[.3193,.2825,.2238,.5138],"wood-planks":[.2113,.1676,.1211,.6237],"wood-floor":[.3162,.1727,.0757,.7528],"wood-dark":[.0684,.0232,.0096,.6732],"wood-table":[.3457,.1704,.0682,.661],"metal-painted":[.6377,.6377,.6377,.6125],"metal-brushed":[.3923,.3984,.4048,.5],"metal-rust":[.1251,.0345,.0099,.6239],corrugated:[.2452,.2458,.2466,.4628],glass:[.832,.8931,.8726,.5],fabric:[.4614,.4614,.4614,.4993],leather:[.0919,.0313,.0114,.5689],"canvas-awning":[.5073,.4927,.4639,.625],grass:[.0475,.0693,.0074,.4921],dirt:[.1552,.0924,.0458,.368],sand:[.5366,.3789,.2009,.4226],gravel:[.1183,.1033,.0851,.3192],rock:[.1609,.1432,.1177,.4649],paper:[.8062,.7773,.7046,.45],plastic:[.6597,.6597,.6597,.3644],gold:[.8262,.5044,.1366,.45],chalkboard:[.0207,.0248,.0232,.375],tar:[.0948,.0905,.0833,.3465],"roof-tile":[.0547,.0617,.0685,.5433],zinc:[.1793,.1996,.2211,.1116]},h=`
uvec2 pcg(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v;}
vec2 H(ivec2 c,ivec2 p){c=((c%p)+p)%p;return vec2(pcg(uvec2(c)+uvec2(17u+uint(p.x),91u)))/4294967295.;}
vec2 H(vec2 c){return vec2(pcg(uvec2(ivec2(floor(c+.5))+4096)))/4294967295.;}
float N(vec2 x,ivec2 p){vec2 f0=floor(x),f=x-f0;ivec2 i=ivec2(f0);vec2 u=f*f*f*(f*(f*6.-15.)+10.);
 vec2 a=H(i,p)*2.-1.,b=H(i+ivec2(1,0),p)*2.-1.,c=H(i+ivec2(0,1),p)*2.-1.,d=H(i+ivec2(1,1),p)*2.-1.;
 return 1.35*mix(mix(dot(a,f),dot(b,f-vec2(1,0)),u.x),mix(dot(c,f-vec2(0,1)),dot(d,f-vec2(1,1)),u.x),u.y);}
float fb(vec2 x,ivec2 p,int o){float a=.5,s=0.;for(int i=0;i<o;i++){s+=a*N(x,p);x*=2.;p*=2;a*=.52;}return .5+.72*s;}
float ridge(vec2 x,ivec2 p,int o){float a=.55,s=0.;for(int i=0;i<o;i++){s+=a*(1.-abs(N(x,p))*2.);x*=2.;p*=2;a*=.5;}return s;}
/* F1, distance to cell border, id */
vec4 vor(vec2 x,ivec2 p,float j){vec2 n=floor(x),f=x-n;ivec2 i=ivec2(n);float md=9.;vec2 mr=vec2(0),mg=vec2(0);
 for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){vec2 g=vec2(a,b);vec2 o=(H(i+ivec2(a,b),p)-.5)*j+.5;vec2 r=g+o-f;float d=dot(r,r);if(d<md){md=d;mr=r;mg=g;}}
 float e=9.;for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){vec2 g=mg+vec2(a,b);vec2 o=(H(i+ivec2(g),p)-.5)*j+.5;vec2 r=g+o-f;if(dot(mr-r,mr-r)>1e-5)e=min(e,dot(.5*(mr+r),normalize(r-mr)));}
 ivec2 q=((i+ivec2(mg))%p+p)%p;return vec4(sqrt(md),e,H(vec2(q)+7.3));}
vec4 vorF(vec2 x,ivec2 p,float j){vec2 n=floor(x),f=x-n;ivec2 i=ivec2(n);float md=9.;vec2 mg=vec2(0);
 for(int b=-1;b<=1;b++)for(int a=-1;a<=1;a++){vec2 g=vec2(a,b);vec2 r=g+(H(i+ivec2(a,b),p)-.5)*j+.5-f;float d=dot(r,r);if(d<md){md=d;mg=g;}}
 ivec2 q=((i+ivec2(mg))%p+p)%p;return vec4(sqrt(md),0.,H(vec2(q)+7.3));}
#define P(n) uv*float(n),ivec2(n)
#define Q(a,b) uv*vec2(a,b),ivec2(a,b)
float sat(float x){return clamp(x,0.,1.);}
/* distance (m, <0 inside) to a rounded brick; id wraps; sz = half size */
float brk(vec2 uv,vec2 n,vec2 M,float gap,float shift,float rad,vec2 jit,out vec2 id,out vec2 p,out vec2 hs){
 vec2 q=uv*n;float row=floor(q.y);q.x+=shift*mod(row,2.);id=floor(q);vec2 f=q-id-.5;id=mod(id,n);vec2 cell=M/n;p=f*cell;hs=cell*.5-gap*.5;
 vec2 k=H(id)-.5;p+=k*jit;hs-=abs(k.yx)*jit;vec2 d=abs(p)-hs+rad;return length(max(d,0.))+min(max(d.x,d.y),0.)-rad;}
float cracks(vec2 uv,int n,float w,float lo){vec2 k=uv+.018*vec2(N(P(11)),N(P(13)))+.006*vec2(N(P(47)),N(P(53)));vec4 v=vor(k*float(n),ivec2(n),1.);
 float mask=smoothstep(lo,lo+.12,fb(P(4),4));return (1.-smoothstep(0.,w,v.y))*mask;}
/* wood figure. q: x along (0..1 tile), y across in metres. returns tone 0..1 (dark lines high), kn = knot */
float grain(vec2 uv,float y,float w,vec2 id,float knotP,out float kn,out float fine){
 vec2 k=H(id*3.+11.),k2=H(id*5.+29.);float x=uv.x;float yy=y+k.x*37.;
 kn=0.;float bend=0.;
 if(k2.x<knotP){vec2 c=vec2(k.y,(k2.y-.5)*w*.55);float dx=fract(x-c.x+.5)-.5;vec2 d=vec2(dx*TILE.x,(y-c.y));float r=length(d*vec2(.55,1.));kn=smoothstep(.014,.006,r);bend=sign(d.y)*.016*exp(-r*r/.0022);}
 float ys=y-bend;
 float wob=N(vec2(x*3.,ys*9.+k.x*40.),ivec2(3,64))*.55+N(vec2(x*7.,ys*22.+k.y*40.),ivec2(7,64))*.18;
 float q=(ys-(k2.y-.5)*w*1.6)/w;float ring=q*q*mix(5.,12.,k.x)+x*floor(4.+8.*k.y)+wob*1.9+k.y*9.;float t=fract(ring);float line=smoothstep(.0,.85,t)*smoothstep(1.,.90,t)*(.45+.75*smoothstep(-.5,.6,N(vec2(x*4.,ys*31.+k.x*17.),ivec2(4,64))));
 fine=N(vec2(x*9.,ys*620.),ivec2(9,997))*.6+N(vec2(x*28.,ys*1300.),ivec2(28,997))*.5;
 return sat(line*.52+.27*fine+.20);}
`,g=(e,t,n,r,i={})=>({tile:e,size:t,hr:n,glsl:r,...i}),_=(e,t=`8,24`)=>`
 vec2 id,p,hs;float e1=N(P(90))*.0016+N(P(230))*.0011;float d=brk(uv,vec2(${t}),TILE,.011,.5,.004,vec2(.004,.003),id,p,hs)+e1;
 vec2 k=H(id),k2=H(id*7.+3.);
 float chip=smoothstep(.58,.8,fb(P(38),3))*step(.45,k2.x);d+=chip*.010*smoothstep(-.020,-.002,d);
 float in_=smoothstep(.0012,-.0012,d);float grit=N(P(330));float mid=fb(P(26),4);float big=fb(P(3),4);
 ${e}`,v={asphalt:g([3,3],1024,.009,`
 float big=fb(P(3),6),mid=fb(P(13),5);vec4 s=vorF(P(250),.95),s2=vorF(P(120),1.);float worn=smoothstep(.22,.78,mid*.75+big*.35-.05+.10*N(P(41)));
 float st=smoothstep(.62,.22,s.x),co=smoothstep(.42,.2,s2.x)*step(.58,s2.z);
 vec3 bit=vec3(.185,.185,.19)*(.84+.32*big);vec3 a=mix(vec3(.25,.248,.245),vec3(.47,.465,.445),s.z*s.z);a=mix(a,vec3(.36,.31,.28),step(.93,s.w));a=mix(a,vec3(.56,.555,.54),step(.965,s.z)*.8);
 vec3 b=mix(vec3(.29),vec3(.55,.54,.51),s2.w*s2.w);c=mix(bit,a,st*mix(.32,.90,worn));c=mix(c,b,co*mix(.22,.92,worn));
 h=.0028+st*.0017*(.4+s.w)+co*.0024+big*.0012;r=mix(.94,.74,worn*st)-.10*co*worn;
 float ck=cracks(uv,3,.006,.57)+.7*cracks(uv+.31,11,.014,.68);ck=sat(ck);c*=1.-.55*ck;h-=ck*.0028;r=mix(r,.97,ck);
 float seal=smoothstep(.028,.018,abs(vor(uv*2.+.02*vec2(N(P(9)),N(P(8))),ivec2(2),.8).y))*smoothstep(.56,.60,fb(P(2),3));c=mix(c,vec3(.115,.115,.118)*(.9+.2*mid),seal*.8);h=mix(h,.0055,seal*.8);r=mix(r,.46,seal);
 float oil=smoothstep(.69,.78,fb(uv*7.+3.,ivec2(7),5));c*=1.-.32*oil;r-=.20*oil;m=0.;`,{notile:!0,macro:.3,ns:1.15,grain:[.42,.42,.45,.35]}),cobble:g([1.92,1.92],1024,.032,`
 float row=floor(uv.y*16.);vec2 u2=uv;u2.x+=.010*N(vec2(uv.x*5.,row*1.7),ivec2(5,64));
 vec2 id,p,hs;float d=brk(u2,vec2(12,16),TILE,.008,.5,.020,vec2(.016,.010),id,p,hs)+N(P(34))*.0032+N(P(80))*.0018;vec2 k=H(id),k2=H(id*5.+1.);
 float in_=smoothstep(.002,-.0035,d);float dome=1.-pow(sat(1.+d/.040),2.6);float g=N(P(300)),mid=fb(P(40),4),big=fb(P(3),4);
 float tilt=dot(p,(k2-.5))*.16;h=.004+in_*(.013+.011*dome+k.x*.004+tilt)+mid*.0018*in_+g*.0004;
 vec3 a=mix(vec3(.315,.31,.30),vec3(.475,.46,.435),k.x);a=mix(a,vec3(.385,.345,.315),step(.76,k.y)*.8);a=mix(a,vec3(.30,.31,.325),step(k.y,.2)*.8);
 vec4 sp=vorF(P(210),1.);a*=.82+.34*mid+.10*g;a=mix(a,a*mix(.62,1.35,sp.z),smoothstep(.5,.2,sp.x)*.55);a*=.90+.16*dome;
 vec3 gap=mix(vec3(.17,.155,.135),vec3(.29,.265,.225),fb(P(60),3));float moss=smoothstep(.47,.66,big+.22*(mid-.5));vec3 mo=mix(vec3(.17,.215,.08),vec3(.34,.38,.15),fb(P(150),2));
 gap=mix(gap,mo,moss*.85);h+=(1.-in_)*(moss*.005*fb(P(120),2)+fb(P(110),2)*.002);c=mix(gap,a,in_);c=mix(c,mo,moss*.45*smoothstep(-.012,0.,d)*in_);
 r=mix(.95,mix(.74,.52,dome)+.14*mid-.08*k.x,in_);m=0.;`,{macro:.3,ns:.85,rows:[16,12,.5,0],block:[.3,.8,.08,.34],moss:.55,grain:[.36,.36,.45,.35]}),paving:g([2.4,2.4],1024,.012,`
 vec2 id,p,hs;float d=brk(uv,vec2(4,6),TILE,.006,.5,.003,vec2(.003,.0015),id,p,hs);float big=fb(P(3),5),mid=fb(P(18),5),g=N(P(400)),g2=N(P(190));vec2 k=H(id),k2=H(id*3.+5.),k3=H(id*7.+2.);
 float cf=fb(P(24),4),chip=smoothstep(.60,.80,cf);d+=N(P(60))*.0010+N(P(140))*.0006+chip*.017*smoothstep(-.030,0.,d);
 vec2 cn=abs(p)-hs;float cd=length(cn+.004);d=max(d,(.016+.05*k3.y)*step(.84,k3.x)*smoothstep(.45,.6,cf)-cd);float in_=smoothstep(.0009,-.0014,d);
 vec4 s=vorF(P(300),1.),s2=vorF(P(130),1.);vec3 a=mix(vec3(.545,.535,.51),vec3(.665,.65,.62),k.x);a=mix(a,vec3(.585,.545,.49),step(.80,k.y)*.42);a=mix(a,vec3(.51,.515,.515),step(k.y,.16)*.42);
 float ve=fb(uv*vec2(7,19)+k*9.,ivec2(7,19),5);a*=.79+.20*big+.15*mid+.18*(ve-.5);a+=.034*g+.024*g2;a*=mix(1.,mix(.62,1.28,s.z),smoothstep(.45,.2,s.x)*.62);a*=1.-.26*smoothstep(.10+.24*s2.w,.06,s2.x)*step(.93,s2.z);
 float edge=smoothstep(-.050,-.002,d);a*=1.-.22*edge*smoothstep(.30,.70,fb(P(30),4));
 vec4 gm=vor(P(17),1.);float gsz=.05+.05*gm.w;float gum=smoothstep(gsz,gsz*.75,gm.x+.045*N(P(50)))*step(.955,gm.z);a=mix(a,vec3(.27,.265,.26)*(.9+.5*gm.w),gum*.75);
 float st=smoothstep(.60,.72,fb(uv*5.+2.,ivec2(5),6));a*=1.-.20*st;
 vec3 j=mix(vec3(.20,.185,.16),vec3(.36,.33,.28),smoothstep(.45,.65,fb(P(40),3)));c=mix(j,a,in_);
 float ck=cracks(uv,4,.0075,.40)*in_*step(.84,k3.y);c*=1.-.55*ck;h=.002+in_*(.0062+k2.x*.0014+dot(p,k2-.5)*.004)+mid*.0010+g*.00020+ve*.0004*in_-ck*.003+gum*.0006-smoothstep(.10+.24*s2.w,.06,s2.x)*step(.93,s2.z)*.0008;h-=in_*.0024*smoothstep(-.006,0.,d);
 r=mix(.95,.78-.16*st-.10*k.y+.14*mid,in_)-gum*.2;m=0.;`,{macro:.26,rows:[6,4,.5,0],block:[.2,.5,.022,.45],moss:.5,grain:[.36,.36,.42,.34]}),concrete:g([3,3],1024,.01,`
 float big=fb(P(3),6),mid=fb(P(13),5),g=N(P(420)),g2=N(P(205)),cl=fb(uv*vec2(5,4)+.35*vec2(N(P(4)),N(P(5))),ivec2(5,4),7);
 vec4 po=vorF(P(58),1.);float ps=.03+.12*po.w*po.w;float pore=smoothstep(ps,ps*.45,po.x)*step(.80,po.z);vec4 p2=vorF(P(170),1.);pore=max(pore,smoothstep(.24,.1,p2.x)*step(.90,p2.z)*.7);
 vec4 ag=vorF(P(150),1.),a2=vorF(P(330),1.);float worn=smoothstep(.50,.62,fb(uv*6.+1.7,ivec2(6),7));
 c=vec3(.575,.566,.545)*(.90+.10*big+.10*cl);c=mix(c,mix(vec3(.40,.39,.375),vec3(.72,.70,.665),ag.w),smoothstep(.40,.2,ag.x)*step(.45,ag.z)*worn*.6);c*=mix(1.,mix(.80,1.16,a2.z),smoothstep(.5,.2,a2.x)*.5);c+=.026*g+.022*g2;
 float st=smoothstep(.55,.66,cl);c*=1.-.12*st*(.5+.5*mid);float li=smoothstep(.60,.65,fb(uv*4.+.3,ivec2(4),7));c=mix(c,c*vec3(1.13,1.13,1.12),li*.7);
 c*=1.-.42*pore;float ck=sat(cracks(uv,2,.0032,.56)+.6*cracks(uv+.37,7,.005,.66));c*=1.-.55*ck;h=.005+big*.0010+mid*.0009+g*.00018+g2*.00016+worn*(smoothstep(.4,.15,ag.x)*step(.45,ag.z)*.0009-.0005)-pore*.0034-ck*.0024;r=.80+.14*mid-.16*li-.06*st+.05*worn;m=0.;`,{notile:!0,macro:.22,slab:3,grain:[.36,.36,.55,.4]}),brick:g([1.1,1.05],1024,.012,_(`
 vec3 a=mix(vec3(.40,.25,.205),vec3(.52,.33,.265),k.x);a=mix(a,vec3(.35,.22,.19),smoothstep(.70,.95,k.y)*.8);a=mix(a,vec3(.60,.43,.33),smoothstep(.16,.02,k.y)*.65);a=mix(a,vec3(.26,.205,.19),step(.94,k2.y)*.75);
 a*=.84+.30*mid+.07*grit;a*=1.-.16*smoothstep(-.012,0.,d);
 vec3 mo=mix(vec3(.46,.44,.41),vec3(.60,.58,.54),fb(P(20),3))*(.88+.14*N(P(260)))*(.82+.24*big);c=mix(mo,a,in_);
 h=.0035+(1.-in_)*fb(P(130),2)*.0016+in_*(.0050+k2.x*.0012-chip*.0025*smoothstep(-.02,0.,d)+mid*.0012+grit*.00035);h-=in_*.0018*smoothstep(-.006,.001,d);r=mix(.95,.80+.14*mid-.08*k.y,in_);m=0.;`,`5,14`),{macro:.34,ns:1.05,rows:[14,5,.5,0],block:[0,0,.014,0],grain:[.3,.3,.4,.3],ref:1.8,real:!0}),"brick-painted":g([1.8,1.8],1024,.012,_(`
 float peel=smoothstep(.60,.66,fb(P(40),4)+.05*chip)*smoothstep(-.014,-.002,d)*in_*step(.55,k2.y); /* paint wears off at the edges of single bricks (courses are shuffled, so no patches over several) */vec3 pa=vec3(.86,.855,.84)*(.88+.10*big+.08*mid);pa*=1.-.10*(1.-in_);pa=mix(pa,pa*vec3(.86,.82,.75),smoothstep(.55,.8,fb(uv*vec2(14,2)+.5,ivec2(14,2),4))*.5);
 vec3 a=mix(vec3(.50,.27,.20),vec3(.62,.37,.28),k.x)*(.8+.3*mid);c=mix(pa,a,peel);c*=1.-.15*smoothstep(.0,.6,peel)*(1.-smoothstep(.6,1.,peel));
 h=.0035+in_*(.0036+k2.x*.0009+mid*.0007)+(1.-in_)*fb(P(60),2)*.0008+N(P(200))*.00016-peel*.0006;h-=in_*.0016*smoothstep(-.008,.001,d);r=mix(.56+.14*mid,.9,peel);m=0.;`),{macro:.22,ns:1,rows:[24,8,.5,0],block:[.1,.3,.02,.25],grain:[.3,.3,.32,.22]}),plaster:g([3,3],1024,.008,`
 float big=fb(P(2),6),mid=fb(P(9),5),g=N(P(360));float tr=fb(uv*vec2(9,17)+.8*vec2(N(P(5)),N(P(7))),ivec2(9,17),4);
 c=vec3(.84,.825,.79)*(.86+.15*big+.07*mid)+.014*g;float st=smoothstep(.55,.80,fb(uv*vec2(12,2)+.4,ivec2(12,2),5));c=mix(c,c*vec3(.84,.81,.76),st*.25);
 float ptc=smoothstep(.655,.668,fb(uv*3.+1.3,ivec2(3),5));c=mix(c,vec3(.80,.795,.775)*(.92+.1*mid),ptc*.6);float ck=sat(cracks(uv,3,.0042,.53)+.7*cracks(uv+.43,7,.006,.62));c*=1.-.42*ck;
 float fl=smoothstep(.715,.73,fb(uv*6.+5.,ivec2(6),6));c=mix(c,vec3(.62,.59,.53)*(.85+.3*mid),fl*.8);
 h=.004+tr*.0014+mid*.0010+g*.00010-ck*.0016+ptc*.0006-fl*.0014;r=.86+.08*mid-.05*st;m=0.;`,{notile:!0,macro:.26,grain:[.42,.42,.42,.26]}),stucco:g([2,2],1024,.008,`
 float big=fb(P(2),5),mid=fb(P(16),4);vec4 s=vorF(P(120),1.),s2=vorF(P(56),1.);float b=smoothstep(.65,.0,s.x)*(.3+.7*s.z)+.7*smoothstep(.6,.0,s2.x)*s2.z;
 c=vec3(.85,.83,.785)*(.84+.14*big+.08*mid)*(.90+.12*b);float st=smoothstep(.55,.8,fb(uv*vec2(13,2)+.4,ivec2(13,2),4));c=mix(c,c*vec3(.84,.81,.75),st*.2);float ck=cracks(uv,2,.004,.6);c*=1.-.4*ck;
 h=.001+b*.0026+mid*.0014+N(P(300))*.0002-ck*.001;r=.92;m=0.;`,{notile:!0,macro:.26,grain:[.3,.3,.4,.24]}),ashlar:g([2.4,2.4],1024,.012,`
 vec2 id,p,hs;float e1=N(P(70))*.0006+N(P(160))*.0004;float d=brk(uv,vec2(3,6),TILE,.0045,.5,.004,vec2(.0),id,p,hs)+e1;vec2 k=H(id),k2=H(id*3.+5.),k3=H(id*7.+1.);float cf=fb(P(26),4);d+=smoothstep(.62,.82,cf)*.017*smoothstep(-.028,-.001,d);
 vec2 cn=abs(p)-hs;d=max(d,(.012+.05*k3.y)*step(.74,k3.x)*smoothstep(.45,.6,cf)-length(cn+.004));float in_=smoothstep(.0008,-.0012,d);
 float big=fb(P(3),5),mid=fb(P(14),5),g=N(P(380)),g2=N(P(170)),bed=fb(uv*vec2(5,40)+k*8.,ivec2(5,40),4);
 vec3 a=mix(vec3(.72,.68,.60),vec3(.78,.745,.67),k.x);a=mix(a,vec3(.68,.65,.595),step(.74,k.y)*.45);a=mix(a,vec3(.76,.71,.61),step(k.y,.16)*.45);a*=.86+.14*big+.14*(mid-.5)+.13*(bed-.5);a+=.020*g+.016*g2;
 vec4 s=vorF(P(110),1.),s2=vorF(P(240),1.);float ps=.10+.26*s.w*s.w;float pit=smoothstep(ps,ps*.4,s.x+.10*N(P(300)))*step(.955,s.z),po=smoothstep(.30,.12,s2.x)*step(.90,s2.z)*smoothstep(.40,.62,fb(P(9),4));a*=1.-.30*pit-.16*po;
 float tool=step(.55,k3.y)*(.5+.5*sin((p.x*.94+p.y*.34)*640.+4.*N(P(20))))*smoothstep(-.012,-.03,d);a*=1.-.05*tool;a*=1.-.20*smoothstep(-.022,0.,d)*smoothstep(.25,.7,fb(P(34),3));
 c=mix(vec3(.47,.44,.385)*(.70+.45*mid),a,in_);h=.002+in_*(.0066+k2.x*.0008+mid*.0009+bed*.0008-pit*.0022-po*.0009-tool*.0006)-in_*.0028*smoothstep(-.010,.0,d)+g*.00013;r=.84+.09*mid-.07*k2.y;m=0.;`,{macro:.2,rows:[6,3,.5,0],block:[.09,.34,.012,.2],grain:[.36,.36,.45,.3]}),marble:g([2,2],1024,.002,`
 vec2 w=uv+.10*vec2(N(P(3)),N(uv*3.+1.5,ivec2(3)))+.03*vec2(N(P(8)),N(P(9)));float v1=pow(sat(ridge(w*2.,ivec2(2),5)-.12),7.),v2=pow(sat(ridge(w*5.+2.,ivec2(5),4)-.05),9.);float cl=fb(w*3.,ivec2(3),6);
 c=mix(vec3(.90,.89,.875),vec3(.74,.745,.75),smoothstep(.35,.8,cl)*.75);c=mix(c,vec3(.40,.41,.43),sat(v1*1.1));c=mix(c,vec3(.58,.54,.47),sat(v2*.55));c+=.012*N(P(200));h=.001+.00006*N(P(140));r=.14+.14*fb(P(9),4)+.06*v1;m=0.;`,{notile:!0,macro:.12,grain:[.36,.36,.03,.05]}),"tile-white":g([1.2,1.2],1024,.006,`
 vec2 id,p,hs;float d=brk(uv,vec2(8,16),TILE,.0028,.5,.0025,vec2(.0006),id,p,hs);vec2 k=H(id),k2=H(id*3.+2.);float in_=smoothstep(.0005,-.0005,d);float ed=smoothstep(-.0045,0.,d);
 c=vec3(.88,.885,.87)*(.965+.045*k.x);c=mix(c,vec3(.86,.85,.80),step(.86,k.y)*.6);c=mix(vec3(.52,.505,.47)*(.75+.5*fb(P(14),4)),c,in_);c*=1.-.05*ed;
 float cr=(1.-smoothstep(0.,.02,vor(P(60),1.).y))*step(.955,k2.x);c*=1.-.25*cr*in_;h=in_*(.0030-.0022*ed*ed+dot(p,k2-.5)*.018+N(P(20))*.00010)+(1.-in_)*fb(P(200),2)*.0005;r=mix(.88,.09+.07*fb(P(12),4)+.03*k.y,in_);m=0.;`,{macro:.1,ns:1.2,rows:[16,8,.5,0],block:[.06,.25,.014,.5],grain:[.36,.36,.04,.05]}),"tile-floor":g([2.4,2.4],1024,.006,`
 vec2 id,p,hs;float d=brk(uv,vec2(8,8),TILE,.0035,0.,.002,vec2(.001),id,p,hs)+N(P(90))*.0003;vec2 k=H(id),k2=H(id*3.+2.);float in_=smoothstep(.0006,-.0006,d);float cl=fb(uv*9.+k*8.,ivec2(9),5),big=fb(P(3),4);
 vec3 a=mix(vec3(.60,.565,.505),vec3(.70,.665,.60),k.x);a*=.84+.26*cl;vec4 s=vorF(P(170),1.);a=mix(a,mix(vec3(.38,.35,.32),vec3(.82,.79,.73),s.w),smoothstep(.40,.2,s.x)*step(.55,s.z)*.5);
 a*=1.-.10*smoothstep(-.02,0.,d);c=mix(vec3(.36,.34,.31)*(.7+.5*big),a*(.9+.15*big),in_);h=in_*(.0030-.0012*smoothstep(-.004,0.,d)+dot(p,k2-.5)*.004)+.0004*fb(P(150),2);r=mix(.9,.30+.22*fb(P(7),5),in_);m=0.;`,{macro:.18,rows:[8,8,0,0],block:[.14,.5,.012,.4],grain:[.36,.36,.1,.14]}),"wood-planks":g([2.4,1.12],1024,.012,`
 float n=8.;float row=floor(uv.y*n);vec2 id=vec2(row,3.);float w=TILE.y/n;float y=(fract(uv.y*n)-.5)*w;float jx=H(id*9.).x;float ex=abs(fract(uv.x-jx+.5)-.5)*TILE.x;vec2 pid=vec2(row,floor(uv.x-jx+1.));
 float kn,fi;float g=grain(uv,y,w,vec2(row,5.),.6,kn,fi);vec2 k=H(id+31.);float d=min(w*.5-.003-abs(y),ex-.0015)+N(P(80))*.0009+N(Q(20,200))*.0006;float in_=smoothstep(-.0005,.0012,d);float big=fb(P(3),4),we=fb(Q(6,40),4);
 vec3 a=mix(vec3(.60,.52,.42),vec3(.36,.29,.22),g);a=mix(a,vec3(.575,.545,.50)*(1.10-.45*g),smoothstep(.30,.62,we)*.8);a*=.78+.38*k.x;a=mix(a,vec3(.19,.13,.095),kn*.8);a*=.9+.2*big;
 float sp=smoothstep(.0,.03,abs(fi)-.55);a*=1.-.35*sat((1.-smoothstep(0.,.006,d)))*in_;
 vec2 nl=vec2(ex-.035,abs(y)-w*.27);float nd=length(nl);float nail=smoothstep(.0045,.0035,nd);a=mix(a,vec3(.25,.19,.16),nail);a=mix(a,a*vec3(.55,.48,.44),smoothstep(.02,.004,nd)*(1.-nail)*.6);
 float ck=smoothstep(.82,.95,N(Q(3,150))*.5+.5+.12*N(Q(2,9)));a*=1.-.5*ck;c=mix(vec3(.055,.047,.04),a,in_);h=in_*(.0082+k.y*.0012-g*.0010-fi*.0002-ck*.0016-nail*.0004-kn*.0004-y*y*.35)-.0*sp;h=max(h,0.);r=mix(1.,.80+.12*we,in_)-nail*.3;m=0.;`,{macro:.28,rows:[8,0,0,0],block:[.34,.7,.02,.25],grain:[1.6,.16,.4,.42]}),"wood-floor":g([2.4,1.2],1024,.004,`
 float n=12.;float row=floor(uv.y*n);float w=TILE.y/n;float y=(fract(uv.y*n)-.5)*w;vec2 rk=H(vec2(row,71.));float xx=uv.x*2.+rk.x;float seg=mod(floor(xx),2.);float ex=min(fract(xx),1.-fract(xx))*TILE.x*.5;vec2 id=vec2(row,seg+40.);vec2 k=H(id);
 float kn,fi;float g=grain(uv+vec2(k.x,0.),y,w,id,.16,kn,fi);float d=min(w*.5-abs(y),ex);float gap=smoothstep(.0014,.0004,d);
 vec3 a=mix(vec3(.70,.55,.39),vec3(.49,.355,.235),g*.85);a*=.78+.36*k.y;a=mix(a,a*vec3(1.03,.97,.90),smoothstep(.5,1.,k.x));a=mix(a,vec3(.25,.15,.09),kn*.75);float wear=fb(P(4),5);a*=.92+.14*wear;c=mix(a,vec3(.10,.065,.045),gap*.9);
 float sc=smoothstep(.965,.99,1.-abs(N(uv*vec2(5,31)+uv.yx*vec2(3,5),ivec2(8,36))))*.3;h=.003-gap*.0018-g*.00012-fi*.00005+k.x*.00022;h-=.0004*smoothstep(.004,0.,d);r=.27+.26*wear+.12*g+gap*.4+sc*.16;m=0.;`,{macro:.2,rows:[12,0,0,0],block:[.2,.6,.012,.3],grain:[1.6,.16,.1,.3]}),"wood-dark":g([1.6,.8],1024,.002,`
 float n=4.;float row=floor(uv.y*n);float w=TILE.y/n;float y=(fract(uv.y*n)-.5)*w;float kn,fi;float g=grain(uv,y,w,vec2(row,9.),.12,kn,fi);vec2 k=H(vec2(row,19.));float wv=fb(uv*vec2(6,3),ivec2(6,3),4);
 c=mix(vec3(.36,.225,.15),vec3(.175,.10,.068),g);c*=.82+.30*wv+.12*k.x;c=mix(c,vec3(.10,.06,.04),kn*.7);float d=w*.5-abs(y);c*=1.-.45*smoothstep(.0012,.0002,d);h=.0014-g*.00012-fi*.00006-.0005*smoothstep(.0015,0.,d);r=.40+.18*wv+.12*g;m=0.;`,{macro:.18,grain:[1.6,.16,.1,.28]}),"wood-table":g([1.6,.8],1024,.002,`
 float n=6.;float row=floor(uv.y*n);float w=TILE.y/n;float y=(fract(uv.y*n)-.5)*w;float kn,fi;float g=grain(uv,y,w,vec2(row,23.),.28,kn,fi);vec2 k=H(vec2(row,57.));float wv=fb(P(4),5);
 c=mix(vec3(.72,.54,.365),vec3(.485,.32,.195),g*.9);c*=.80+.28*k.x+.10*wv;c=mix(c,vec3(.27,.165,.10),kn*.75);float d=w*.5-abs(y);c*=1.-.35*smoothstep(.0012,.0002,d);
 vec4 v=vor(P(3),1.);float ring=smoothstep(.0035,.0015,abs(v.x*.53-.045+.001*N(P(30))))*step(.45,v.z);c*=1.-.16*ring;float scr=smoothstep(.975,.995,1.-abs(N(uv*vec2(4,23)+uv.yx*vec2(7,9),ivec2(32,32))));c*=1.+.10*scr;
 h=.0014-g*.00016-fi*.00007-.0005*smoothstep(.0015,0.,d)-scr*.0001;r=.36+.24*wv+.12*g-.12*ring;m=0.;`,{macro:.16,grain:[1.6,.16,.1,.26]}),"metal-painted":g([1.5,1.5],512,.002,`
 float big=fb(P(3),5),mid=fb(P(22),4);float op=N(P(180))*.6+N(P(90))*.4;float chf=fb(P(26),4)+.10*(big-.5);float chip=smoothstep(.845,.86,chf);float rim=smoothstep(.79,.845,chf);
 c=vec3(.84)*(.90+.12*big+.03*mid);float st=smoothstep(.55,.8,fb(uv*vec2(20,3),ivec2(20,3),4));c*=1.-.10*st;vec3 ru=mix(vec3(.34,.19,.11),vec3(.50,.29,.16),fb(P(70),3));c=mix(c,c*vec3(.86,.76,.66),rim*.6);c=mix(c,ru,chip);
 h=.0012+op*.000035+mid*.00005-chip*.00022+chip*mid*.0002;r=mix(.32+.20*big+.10*st,.92,chip);m=0.;`,{macro:.2,ns:1.2,grain:[.36,.36,.07,.1]}),"metal-brushed":g([.8,.8],512,.001,`
 float a=N(Q(3,250))+.7*N(Q(8,120))+.6*N(uv*vec2(2,500),ivec2(2,500));float big=fb(P(3),5);c=vec3(.70,.705,.71)*(.95+.03*a)*(.94+.10*big);float sm=smoothstep(.5,.75,fb(P(5),5));c*=1.-.05*sm;h=.0005+a*.000022;r=.30+.05*a+.035*sm;m=1.;`,{metal:!0,macro:.12,grain:[.8,.2,.05,.1]}),"metal-rust":g([1.5,1.5],1024,.004,`
 float big=fb(P(3),6),mid=fb(P(14),5),fi=fb(P(90),3);vec4 s=vorF(P(130),1.);vec3 a=mix(vec3(.26,.145,.095),vec3(.55,.295,.145),mid);a=mix(a,vec3(.68,.42,.22),smoothstep(.58,.8,fi)*.6);a=mix(a,vec3(.17,.115,.095),smoothstep(.55,.75,big)*.7);a*=.82+.35*fi;
 float bare=smoothstep(.70,.75,fb(uv*5.+3.,ivec2(5),6));c=mix(a,vec3(.42,.41,.40),bare*.6);float pit=smoothstep(.35,.1,s.x)*step(.6,s.z);h=.0015+fi*.0011+mid*.0010-pit*.0007-bare*.0006;c*=1.-.3*pit;r=.88+.08*fi-bare*.35;m=bare*.6;`,{metal:!0,notile:!0,macro:.25}),corrugated:g([1.216,1.216],1024,.02,`
 float a=uv.x*16.*6.2831853;float s=sin(a);float ridge_=s*.5+.5;float big=fb(P(3),5),mid=fb(P(20),4);float sp=fb(uv*vec2(16,3)+.4,ivec2(16,3),5);vec4 v=vor(P(60),1.);
 c=vec3(.60,.61,.615)*(.86+.14*big)*(.94+.11*v.z);float ru=smoothstep(.60,.76,sp+.10*(1.-ridge_)-.03);vec3 rc=mix(vec3(.36,.195,.115),vec3(.56,.32,.17),mid);c=mix(c,rc,ru*.88);c*=.90+.12*ridge_;
 float sy=fract(uv.y*2.);vec2 sc=vec2((fract(uv.x*4.-.0625+.5)-.5)*TILE.x/4.,(sy-.93)*TILE.y/2.);float sd=length(sc);float scw=smoothstep(.0075,.006,sd);c=mix(c,vec3(.40),scw*.8);c=mix(c,c*vec3(.6,.42,.3),smoothstep(.02,.006,sd)*(1.-scw)*.8);float lap=smoothstep(.003,.0,abs(sy-.97)*TILE.y*.5);c*=1.-.55*lap;
 h=.001+ridge_*.0165+scw*.0028+ru*.0003*mid-lap*.0012+.0002*N(P(40));r=mix(.42+.12*v.w,.90,ru);m=mix(.85,.05,ru)*(1.-.0*scw);`,{metal:!0,macro:.2,grain:[.36,.36,.07,.14]}),glass:g([2,2],512,.001,`
 float sm=fb(P(4),6),st=fb(uv*vec2(30,3),ivec2(30,3),4);c=vec3(.92,.95,.94);h=.0005+.00002*N(P(3));r=.02+.05*smoothstep(.55,.8,sm)+.05*smoothstep(.6,.85,st);m=0.;`,{macro:0,grain:[.36,.36,0,0]}),fabric:g([.32,.32],512,.0016,`
 vec2 q=uv*64.;vec2 i=floor(q),f=q-i-.5;float over=mod(i.x+i.y,2.);float t=over>.5?abs(f.y):abs(f.x);float l=over>.5?f.x:f.y;vec2 k=H(mod(i,64.)+vec2(over*77.,0));float th=sqrt(sat(1.-t*t*3.6))*(1.-.6*l*l*2.);float slub=fb(Q(3,64),2)*over+fb(Q(64,3),2)*(1.-over);
 c=vec3(.80)*(.66+.34*th)*(.90+.14*k.x)*(.88+.22*slub);float fz=N(P(200));c+=.02*fz;h=.0002+th*.00085*(.7+.5*slub)+fz*.00006;r=.95;m=0.;`,{macro:.14,grain:[.36,.36,.06,.12]}),leather:g([.5,.5],512,.0016,`
 vec2 w=uv+.012*vec2(N(P(12)),N(P(13)));vec4 v=vor(w*62.,ivec2(62),1.),v2=vor(w*24.,ivec2(24),1.);float cr=smoothstep(.0,.20,v.y),cr2=smoothstep(0.,.07,v2.y);float big=fb(P(3),5);
 c=vec3(.40,.245,.155)*(.80+.34*big)*(.62+.38*cr)*(.85+.15*cr2)*(.95+.1*v.z);c=mix(c,c*1.45,smoothstep(.6,.85,fb(P(5),5))*.4);h=.0002+.0007*cr*(.6+.4*v.z)+.0004*cr2;r=.42+.18*(1.-cr)+.14*big;m=0.;`,{macro:.14,grain:[.36,.36,.06,.12]}),"canvas-awning":g([.8,.8],512,.002,`
 vec2 q=uv*160.;float t=.5+.25*(sin(q.x*6.2832)*sin(q.y*6.2832))+.12*N(Q(20,160))+.12*N(Q(160,20));float big=fb(P(2),5);c=vec3(.84,.83,.81)*(.80+.22*t)*(.90+.14*big);float st=smoothstep(.52,.78,fb(uv*vec2(9,2),ivec2(9,2),5));c=mix(c,c*vec3(.78,.75,.69),st*.6);
 h=.0008+t*.0003+big*.0006;r=.90;m=0.;`,{macro:.16,grain:[.36,.36,.06,.12]}),grass:g([2,2],1024,.03,`
 float big=fb(P(3),5),mid=fb(P(16),4);float bl=0.,hh=0.,tn=0.;for(int i=0;i<5;i++){float a=float(i)*1.2566+.3;mat2 R=mat2(1.,float(i%3)-1.,float((i+1)%3)-1.,1.);vec2 q=R*uv;float fi_=float(i);float n_=N(q*vec2(150.,26.)+fi_*vec2(0.,0.),ivec2(150,26)*1);n_=pow(sat(1.-abs(n_)*2.3),3.);float hi=n_*(.4+.6*fb(uv*22.+fi_*3.7,ivec2(22),2));if(hi>hh){hh=hi;tn=H(vec2(fi_,3.)).x;}}
 vec3 a=mix(vec3(.12,.16,.055),vec3(.40,.47,.18),hh);a=mix(a,a*vec3(1.35,1.15,.75),smoothstep(.45,.75,mid)*.45);a*=.75+.45*big;a*=.85+.3*tn;vec3 so=vec3(.27,.215,.15)*(.7+.5*fb(P(80),3));float ba=smoothstep(.66,.78,fb(uv*6.+1.,ivec2(6),5));c=mix(a,so,ba*.7*(1.-.6*hh));
 h=.006+hh*.012+mid*.007;r=.92;m=0.;`,{notile:!0,macro:.35,ns:.7}),dirt:g([2,2],1024,.03,`
 float big=fb(P(2),6),mid=fb(P(11),5),fi=fb(P(120),3);vec4 s=vorF(P(46),1.),s2=vorF(P(130),1.);float pe=smoothstep(.12+.24*s.w,.08*s.w,s.x)*step(.72,s.z),p2=smoothstep(.36,.12,s2.x)*step(.55,s2.z);
 vec3 a=mix(vec3(.35,.265,.185),vec3(.52,.415,.30),mid);a*=.75+.45*big;a*=.86+.28*fi;vec3 st=mix(vec3(.42,.38,.33),vec3(.62,.58,.52),s.w);a=mix(a,st*(.85+.25*fi),pe);a=mix(a,mix(vec3(.30,.235,.17),vec3(.60,.53,.44),s2.w),p2*.6);
 float ck=(1.-smoothstep(0.,.03,vor(uv*14.+.3*vec2(N(P(9)),N(P(8))),ivec2(14),1.).y))*smoothstep(.60,.75,big);a*=1.-.28*ck;c=a;h=.006+mid*.008+fi*.0016+pe*.007*sqrt(sat(1.-s.x*2.6))+p2*.0018-ck*.004;r=.95-.15*pe;m=0.;`,{notile:!0,macro:.32,ns:.9}),sand:g([2,2],1024,.02,`
 vec2 w=uv+.03*vec2(N(P(3)),N(P(4)))+.012*vec2(N(P(9)),N(P(10)));float rp=sin((w.y*22.+w.x*3.)*6.2831853+1.5*N(P(7)))*.5+.5;rp=pow(rp,1.4)*smoothstep(.2,.6,fb(uv*3.+.2,ivec2(3),3));float g=N(P(480)),big=fb(P(2),5);vec4 s=vorF(P(260),1.);
 c=mix(vec3(.70,.585,.425),vec3(.83,.725,.56),big*.6+rp*.35);c+=.06*g;c=mix(c,mix(vec3(.40,.33,.25),vec3(.93,.88,.78),s.w),smoothstep(.3,.1,s.x)*step(.86,s.z)*.6);h=.004+rp*.0075+big*.004+g*.0003;r=.94;m=0.;`,{notile:!0,macro:.22,ns:.9}),gravel:g([1.6,1.6],1024,.03,`
 vec2 w=uv+.004*vec2(N(P(40)),N(P(41)));vec4 a=vor(w*52.,ivec2(52),1.),b=vor(w*98.+.5,ivec2(98),1.);float da=smoothstep(0.,.34,a.y),db=smoothstep(0.,.32,b.y);float useA=step(.38,a.z);float g=fb(P(210),2),big=fb(P(3),4);
 vec3 ca=mix(vec3(.40,.385,.365),vec3(.70,.67,.62),a.w);ca=mix(ca,vec3(.50,.40,.325),step(.84,fract(a.z*7.3))*.8);vec3 cb=mix(vec3(.33,.31,.285),vec3(.60,.565,.51),b.w);
 float top=da*useA;c=mix(vec3(.13,.115,.095),cb,smoothstep(.05,.5,db));c=mix(c,ca,smoothstep(.12,.4,top));c*=(.78+.40*g)*(.85+.24*big);c*=.62+.38*max(da*useA,db*.8);h=.002+db*.006*(.5+b.w*.5)+smoothstep(.05,.4,top)*(.006+.012*sqrt(da)*(.4+.6*a.w))+g*.0006;r=.84+.1*g;m=0.;`,{macro:.24,ns:.85,ao:1.3}),rock:g([3,3],1024,.14,`
 vec2 w=uv+.045*vec2(N(P(3)),N(P(4)))+.018*vec2(N(P(9)),N(P(8)));float a=fb(w*vec2(3,4),ivec2(3,4),7);float t=a*8.+.5*N(w*vec2(7,9),ivec2(7,9));float f=fract(t);float ter=(floor(t)+smoothstep(.0,.42,f)*.75+.25*f)/8.;
 float rd=ridge(w*vec2(4,7),ivec2(4,7),6),mid=fb(P(24),5),fi=fb(P(150),3);vec4 v=vor(w*vec2(3,4)+.25*vec2(N(P(7)),N(P(6))),ivec2(3,4),1.);float ck=(1.-smoothstep(0.,.018+.02*mid,v.y))*smoothstep(.42,.6,mid*.5+a*.5);
 float lip=smoothstep(.0,.10,f)*smoothstep(.42,.2,f);c=mix(vec3(.33,.315,.295),vec3(.565,.54,.50),ter);c*=.72+.32*mid+.26*fi;c=mix(c,vec3(.45,.375,.30),smoothstep(.5,.72,fb(uv*4.+2.,ivec2(4),5))*.45);c*=1.-.30*lip;c*=1.-.45*ck;c*=.90+.18*rd;
 vec4 q=vorF(P(170),1.);c=mix(c,mix(vec3(.22),vec3(.74,.72,.69),step(.5,q.w)),smoothstep(.4,.15,q.x)*step(.7,q.z)*.35);
 float ln=fb(uv*8.+6.,ivec2(8),6)+.12*(fi-.5);float li=smoothstep(.655,.69,ln);c=mix(c,mix(vec3(.55,.565,.47),vec3(.50,.43,.23),step(.62,v.w))*(.75+.5*fi),li*.6);
 h=.006+ter*.085+rd*.012+mid*.010+fi*.0028-ck*.012;r=.90-.08*a;m=0.;`,{notile:!0,macro:.3,ns:.8}),paper:g([.6,.6],512,6e-4,`
 float f=fb(P(60),4),b=fb(P(3),4),g=N(P(240));vec4 v=vor(P(4),1.);float cr=1.-smoothstep(0.,.012,v.y);c=vec3(.93,.915,.875)*(.95+.05*b)+.012*g-.018*cr;h=.0002+f*.00009+v.z*.0001*smoothstep(0.,.3,v.y);r=.92;m=0.;`,{macro:.08,grain:[.36,.36,.03,.06]}),plastic:g([.6,.6],512,6e-4,`
 vec4 s=vorF(P(150),1.);float b=fb(P(3),5);c=vec3(.84)*(.96+.05*b);float sc=smoothstep(.97,.995,1.-abs(N(uv*vec2(4,23)+uv.yx*vec2(7,9),ivec2(32,32))));h=.0002+.00006*smoothstep(.6,.1,s.x)-sc*.00005;r=.38+.12*b+.10*sc;m=0.;`,{macro:.06,grain:[.36,.36,.03,.06]}),gold:g([.6,.6],512,8e-4,`
 float b=fb(P(4),6),f=fb(P(40),4);c=vec3(.95,.76,.42)*(.92+.10*b);float ta=smoothstep(.55,.85,b);c=mix(c,vec3(.62,.44,.22),ta*.25);h=.0003+f*.00012;r=.20+.07*ta+.06*f;m=1.;`,{metal:!0,macro:.1,grain:[.36,.36,.03,.06]}),chalkboard:g([1.6,1.6],1024,8e-4,`
 vec2 w=uv+.02*vec2(N(P(3)),N(P(4)));float sm=fb(w*vec2(3,7)+.6*N(P(3)),ivec2(3,7),6),s2=fb(w*vec2(26,5),ivec2(26,5),4),g=N(P(300));c=vec3(.145,.160,.155)*(.92+.12*g);c+=vec3(.17,.175,.17)*smoothstep(.38,.85,sm)*(.55+.6*s2);h=.0003+g*.00004;r=.90;m=0.;`,{macro:.1,grain:[.36,.36,.03,.06]}),tar:g([3,3],512,.02,`
 float big=fb(P(3),5);vec4 s=vorF(P(140),1.);c=mix(vec3(.25,.245,.24),vec3(.46,.45,.43),s.z)*(.75+.4*big);h=.004+smoothstep(.6,.1,s.x)*.005*s.w+big*.004;r=.94;m=0.;`,{notile:!0,macro:.35}),"roof-tile":g([1.76,2],1024,.06,`
 float n=8.,rw=8.;vec2 q=uv*vec2(n,rw);vec2 id=floor(q);vec2 f=q-id;float a=(f.x-.5);vec2 k=H(id);float arch=cos(a*3.1415927*1.0);float lip=1.-f.y;float big=fb(P(3),5),mid=fb(P(30),4);
 c=mix(vec3(.225,.24,.26),vec3(.33,.345,.36),k.x)*(.75+.35*mid+.2*big);c*=1.-.6*smoothstep(.07,.0,f.y)-.5*smoothstep(.43,.5,abs(a));c=mix(c,vec3(.30,.33,.22),smoothstep(.6,.75,big)*.4);h=.008+.026*arch+.016*lip+.0008*mid;h*=smoothstep(0.,.05,f.y)*.35+.65;r=.42+.25*mid;m=0.;`,{macro:.2,ns:.9}),zinc:g([2.6,2.6],512,.012,`
 float f=fract(uv.x*4.);float d=min(f,1.-f)*TILE.x/4.;float seam=smoothstep(.014,.009,d);float big=fb(P(3),6),st=fb(uv*vec2(22,3),ivec2(22,3),4);c=vec3(.50,.525,.55)*(.82+.24*big)*(.90+.16*st);c*=1.-.25*smoothstep(.03,.012,d)*(1.-seam);h=.001+seam*.010+.0005*N(P(6));r=.50+.16*big;m=.35;`,{metal:!0,macro:.2})},ee=`void surf(vec2 uv,out vec3 c,out float h,out float r,out float m){c=pow(vec3(fb(P(4),6),fb(P(9),5),fb(uv*18.+3.,ivec2(18),4)),vec3(1.));h=0.;r=1.;m=0.;}`,y=`void surf(vec2 uv,out vec3 c,out float h,out float r,out float m){float a=N(P(23)),b=N(P(61)),d=N(P(137)),e=N(P(230));vec4 v=vorF(P(84),1.),w=vorF(P(31),1.);float gr=smoothstep(.60,.12,v.x)*(v.z-.35),pit=smoothstep(.30,.08,w.x)*step(.74,w.z);h=.0011*clamp(.5+.13*a+.15*b+.13*d+.08*e+.30*gr-.40*pit,0.,1.);c=vec3(.5);r=1.;m=0.;}`,te={...v.brick,photo:!0,ns:1.25,glsl:`
 vec2 q=uv+vec2(0.,.0615);vec3 a=vec3(0);for(int i=0;i<5;i++)a+=texture(PC,q+vec2(float(i%3)-1.,float(i/2)-1.)*.0028).rgb*.2;float br=smoothstep(.10,.24,(a.r-a.b)/max(a.r,.05));c=texture(PC,q).rgb;
 h=.0030+br*.0060+(dot(c,vec3(.33))-.28)*.006;r=clamp(texture(PN,q).b,.55,1.);m=0.;`},b=`#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}`,x=`#version 300 es
precision highp float;precision highp int;`,S=null,C,w=null,T=new Map,E=new Map;function D(){if(S)return S;if(C=new OffscreenCanvas(1024,1024),!(S=C.getContext(`webgl2`,{alpha:!1,antialias:!1,depth:!1,premultipliedAlpha:!1,powerPreference:`high-performance`})))throw Error(`texgen: WebGL2 unavailable`);return S.getExtension(`EXT_color_buffer_float`),S.getExtension(`EXT_color_buffer_half_float`),S.getExtension(`KHR_parallel_shader_compile`),S.bindVertexArray(S.createVertexArray()),S}function O(e,t){let n=D(),r=n.createProgram();for(let[t,i]of[[n.VERTEX_SHADER,b],[n.FRAGMENT_SHADER,e]]){let e=n.createShader(t);n.shaderSource(e,i),n.compileShader(e),n.attachShader(r,e),r[`s`+t]=e}return n.linkProgram(r),{p:r,u:new Proxy({},{get:(e,t)=>t in e?e[t]:e[t]=n.getUniformLocation(r,t)})}}function k(e,t){let n=D();if(!n.getProgramParameter(e.p,n.LINK_STATUS)){let r=e.p[`s`+n.FRAGMENT_SHADER];throw Error(`texgen ${t}: ${n.getShaderInfoLog(r)||n.getProgramInfoLog(e.p)}`)}}var ne=x+`
uniform sampler2D A,B,PN;uniform int mode;uniform vec2 px;uniform float S,hr,aoK;uniform bool metal;out vec4 o;
float hh(ivec2 p,int n){return texelFetch(B,(p+n*4)%n,0).x;}
void main(){int n=int(S);ivec2 p=ivec2(gl_FragCoord.xy);p.y=n-1-p.y;vec4 b=texelFetch(B,p,0);
 if(mode==0){vec2 d;d.x=(hh(p+ivec2(1,0),n)-hh(p-ivec2(1,0),n))*2.+hh(p+ivec2(1,1),n)-hh(p+ivec2(-1,1),n)+hh(p+ivec2(1,-1),n)-hh(p+ivec2(-1,-1),n);d.y=(hh(p+ivec2(0,1),n)-hh(p-ivec2(0,1),n))*2.+hh(p+ivec2(1,1),n)-hh(p+ivec2(1,-1),n)+hh(p+ivec2(-1,1),n)-hh(p+ivec2(-1,-1),n);
  vec3 N=normalize(vec3(-d/(8.*px)*aoK,1.));o=vec4(N*.5+.5,1);return;}
 if(mode==3){vec2 d=vec2(hh(p+ivec2(1,0),n)-hh(p-ivec2(1,0),n),hh(p+ivec2(0,1),n)-hh(p-ivec2(0,1),n));vec3 N=normalize(vec3(-d/(2.*px)*aoK,1.));o=vec4(N.xy*.5+.5,clamp(b.x/hr,0.,1.),1);return;}
 if(mode==5){vec2 x=(texelFetch(PN,ivec2(p.x,(p.y+63)%n),0).xy*2.-1.)*aoK;o=vec4(normalize(vec3(x,sqrt(max(.05,1.-dot(x,x)))))*.5+.5,1);return;}
 float ao=0.;for(int i=0;i<18;i++){float a=float(i)*2.39996,r=1.5+float(i)*float(i)*.075*S/1024.;vec2 q=vec2(cos(a),sin(a))*r;float dz=hh(p+ivec2(round(q)),n)-b.x;ao+=clamp(dz/(length(q*px)+1e-5),0.,1.6);}ao=clamp(1.-ao/18.*1.5,.25,1.);
 if(mode==1){vec3 c=texelFetch(A,p,0).rgb*mix(1.,ao,.5);o=vec4(pow(c,vec3(1./2.2)),1);return;}
 o=vec4(ao,b.y,metal?b.z:clamp(b.x/hr,0.,1.),1);}`;function A(e,t){return x+`
uniform float S;layout(location=0) out vec4 oA;layout(location=1) out vec4 oB;const vec2 TILE=vec2(${(t?.tile[0]??1).toFixed(4)},${(t?.tile[1]??1).toFixed(4)});${h}
${t?`${t.photo?`uniform sampler2D PC,PN;`:``}void surf(vec2 uv,out vec3 c,out float h,out float r,out float m){${t.glsl}
}`:e===`_detail`?y:ee}
void main(){vec3 c;float h,r,m;surf(gl_FragCoord.xy/S,c,h,r,m);oA=vec4(pow(clamp(c,0.,1.),vec3(2.2)),1);oB=vec4(h,clamp(r,.02,1.),m,1);}`}function j(e){let t=T.get(e);return t||(t=O(A(e,e[0]===`_`?null:N(e)),[]),T.set(e,t)),t}var M=null,N=e=>e===`brick`&&M?te:v[e],P=null,F=()=>P??=(async()=>{let e=async e=>{for(let t=0;;t++)try{let t=await fetch(e);if(!t.ok)throw Error(`missing `+e);return await createImageBitmap(await t.blob(),{imageOrientation:`flipY`,premultiplyAlpha:`none`,colorSpaceConversion:`none`})}catch(e){if(t>2)throw e;await new Promise(e=>setTimeout(e,300))}},[t,n]=await Promise.all([e(new URL(new URL(`brick_c-ZKSlNCF0.webp`,import.meta.url).href,``+import.meta.url).href),e(new URL(new URL(`brick_n-CLFV4plg.webp`,import.meta.url).href,``+import.meta.url).href)]),r=D(),i=e=>{let t=r.createTexture();return r.activeTexture(r.TEXTURE0),r.bindTexture(r.TEXTURE_2D,t),r.pixelStorei(r.UNPACK_FLIP_Y_WEBGL,!1),r.texImage2D(r.TEXTURE_2D,0,r.RGBA8,r.RGBA,r.UNSIGNED_BYTE,e),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MIN_FILTER,r.LINEAR),r.texParameteri(r.TEXTURE_2D,r.TEXTURE_MAG_FILTER,r.LINEAR),e.close(),t};M={c:i(t),n:i(n)},T.delete(`brick`);let a=B.get(`brick`);if(a){B.delete(`brick`);let e=V(`brick`);for(let t of[`map`,`normalMap`,`orm`])a[t].image=e[t].image,a[t].needsUpdate=!0;B.set(`brick`,a)}})().catch(e=>console.warn(`brick photo not used:`,String(e)));function I(){return w??=O(ne,[])}function re(e){let t=E.get(e);if(t)return t;let n=D(),r=(t,r)=>{let i=n.createTexture();return n.bindTexture(n.TEXTURE_2D,i),n.texStorage2D(n.TEXTURE_2D,r?Math.log2(e)+1:1,t,e,e),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),i},i=r(n.RGBA16F,!0),a=r(n.RGBA32F,!1),o=n.createFramebuffer(),s=n.createFramebuffer();return n.bindFramebuffer(n.FRAMEBUFFER,o),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,i,0),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT1,n.TEXTURE_2D,a,0),n.drawBuffers([n.COLOR_ATTACHMENT0,n.COLOR_ATTACHMENT1]),n.bindFramebuffer(n.FRAMEBUFFER,s),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,i,Math.log2(e)),t={size:e,a:i,h:a,fb:o,mipFb:s},E.set(e,t),t}function L(n,r){let a=new t(n);return a.flipY=!1,a.wrapS=a.wrapT=i,a.anisotropy=8,a.colorSpace=r?e:``,a.userData.shared=!0,a.needsUpdate=!0,a}function R(e,t,n){let r=D(),i=re(n),a=j(e);k(a,e),C.width!==n&&(C.width=C.height=n),r.viewport(0,0,n,n),r.disable(r.BLEND),r.bindFramebuffer(r.FRAMEBUFFER,i.fb),r.useProgram(a.p),r.uniform1f(a.u.S,n);let o=t?.photo&&M;o&&(r.activeTexture(r.TEXTURE3),r.bindTexture(r.TEXTURE_2D,o.n),r.activeTexture(r.TEXTURE2),r.bindTexture(r.TEXTURE_2D,o.c),r.uniform1i(a.u.PC,2),r.uniform1i(a.u.PN,3)),r.drawArrays(r.TRIANGLES,0,3),r.activeTexture(r.TEXTURE1),r.bindTexture(r.TEXTURE_2D,i.h),r.activeTexture(r.TEXTURE0),r.bindTexture(r.TEXTURE_2D,i.a),r.generateMipmap(r.TEXTURE_2D);let s=I();return k(s,`final`),r.useProgram(s.p),r.uniform1i(s.u.A,0),r.uniform1i(s.u.B,1),r.uniform1i(s.u.PN,3),r.uniform1f(s.u.S,n),r.uniform2f(s.u.px,(t?.tile[0]??1)/n,(t?.tile[1]??1)/n),r.uniform1f(s.u.hr,t?.hr??1),r.uniform1i(s.u.metal,+!!t?.metal),r.uniform1f(s.u.aoK,t?.ns??1),{t:i,out:e=>(r.bindFramebuffer(r.FRAMEBUFFER,null),r.uniform1i(s.u.mode,e),r.drawArrays(r.TRIANGLES,0,3),C.transferToImageBitmap())}}function z(e,t,n){let r=new Float32Array(4);e.bindFramebuffer(e.FRAMEBUFFER,t.mipFb),e.readPixels(0,0,1,1,e.RGBA,e.FLOAT,r);let i=new Float32Array(t.size*t.size*4);e.bindFramebuffer(e.FRAMEBUFFER,t.fb),e.readBuffer(e.COLOR_ATTACHMENT1),e.readPixels(0,0,t.size,t.size,e.RGBA,e.FLOAT,i),e.readBuffer(e.COLOR_ATTACHMENT0);let a=0;for(let e=0;e<i.length;e+=4)a+=i[e];return[...r.slice(0,3),a/(t.size*t.size)/n].map(e=>+e.toFixed(4))}var B=new Map,ie={};function V(e){let t=B.get(e);if(t)return t;let n=N(e);if(!n)throw Error(`unknown material `+e);e===`brick`&&!M&&F();let i=performance.now(),a=D(),{t:o,out:s}=R(e,n,n.size),c=L(s(1),!0),l=L(s(n.photo?5:0),!1),u=L(s(2),!1),d=m[e]??z(a,o,n.hr);return t={map:c,normalMap:l,orm:u,avg:new r(d[0],d[1],d[2]),meanH:d[3]},B.set(e,t),ie[e]=+(performance.now()-i).toFixed(1),t}var H=null;function U(){if(!H){let{t:e,out:t}=R(`_macro`,null,512),n=D(),r=w;n.uniform1f(r.u.aoK,0),H=L(t(1),!1)}return H}var W=null;function G(){if(!W){let{out:e}=R(`_detail`,{tile:[.36,.36],size:512,hr:.0011,glsl:``},512);W=L(e(3),!1)}return W}async function K(e){let t=D(),n=t.getExtension(`KHR_parallel_shader_compile`);e.includes(`brick`)&&await F();let r=[...new Set([...e.filter(e=>v[e]&&!B.has(e)),`_macro`,`_detail`])];I();let i=r.map(j);if(n)for(let e=0;e<400&&!i.every(e=>t.getProgramParameter(e.p,n.COMPLETION_STATUS_KHR));e++)await new Promise(e=>setTimeout(e,4));U(),G();for(let e of r)e[0]!==`_`&&(V(e),await new Promise(e=>setTimeout(e,0)))}var q=new Map,J={kRT:{value:null},kRM:{value:new s},kRP:{value:new u(0,0,0,0)}},Y=`uniform sampler2D kRT;uniform mat4 kRM;uniform vec4 kRP;`,X=`if(kRP.y>.5&&abs(vKW.y-kRP.x)<.35){vec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);float dv=distance(cameraPosition,vKW);vec4 rp=kRM*vec4(vKW.x+wn.x*(.9+dv*.10),kRP.x,vKW.z+wn.z*(.9+dv*.10),1.);vec2 ru=rp.xy/rp.w;float rg=material.roughness;float ld=clamp(rg*9.,0.,kRP.z);
 vec3 rc=vec3(0);float s=.0035+rg*.05;for(int i=0;i<5;i++){float o=(float(i)-2.)*.5;rc+=min(textureLod(kRT,clamp(ru+vec2(0.,o*s*1.6),.002,.998),ld).rgb,vec3(12.));}rc*=.2;
 float k=step(.98,wn.y+.4)*smoothstep(.62,.30,rg);reflectedLight.indirectSpecular=mix(reflectedLight.indirectSpecular,rc*EnvironmentBRDF(normal,normalize(vViewPosition),material.specularColor,material.specularF90,rg),k);}`;function ae(e,t){let n={uv:0,metric:1,local:2,world:3}[t.proj??`uv`];e.defines={...e.defines,K_PROJ:n};let r=e.defines;t.notile&&(r.K_NOTILE=``),t.wet&&(r.K_WET=``),t.grime&&(r.K_GRIME=``),t.heightInB&&(r.K_HB=``),t.rows&&(r.K_ROWS=``),t.slab&&n===3&&(r.K_SLAB=``),t.moss&&t.heightInB&&(r.K_MOSS=``),t.rustic&&t.rows&&(r.K_RUSTIC=``);let i=t.tile??[1,1],o=t.grain??[.36,.36,.5,.3],s=e=>({value:new u(e[0],e[1],e[2],e[3])}),c=!e.aoMap||e.aoMap===e.roughnessMap,l=!e.metalnessMap||e.metalnessMap===e.roughnessMap;c||(r.K_AO2=``),l||(r.K_MET2=``);let d={kMacroT:{value:U()},kDetT:{value:G()},kH:{value:t.meanH??.5},kT:s([1/i[0],1/i[1],t.macro??.2,t.wet??0]),kD:s([1/o[0],1/o[1],o[2],o[3]]),kR:s(t.rows??[1,1,0,0]),kBl:s(t.block??[.16,.5,.02,.25]),kSl:{value:new f(t.slab??3,t.moss??0)}};return e.userData.k=d,e.onBeforeCompile=e=>{Object.assign(e.uniforms,d,t.wet?J:{}),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vKP;varying vec3 vKN;varying vec3 vKW;`).replace(`#include <project_vertex>`,`#include <project_vertex>
{ vec4 kp=vec4(transformed,1.);vec3 kn=objectNormal;
#ifdef USE_INSTANCING
 kp=instanceMatrix*kp;kn=mat3(instanceMatrix)*kn;
#endif
 vec4 kw=modelMatrix*kp;vKW=kw.xyz;
#if K_PROJ==3
 vKP=kw.xyz;vKN=mat3(modelMatrix)*kn;
#else
 vec3 ks=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));vKP=kp.xyz*ks;vKN=kn/ks;
#endif
}`);let n=e=>(c?e.replace(/texture2D\(\s*aoMap\s*,\s*\w+\s*\)/g,`kOrm`):e).replace(/texture2D\(\s*metalnessMap\s*,\s*\w+\s*\)/g,l?`kOrm`:`kTex(metalnessMap)`).replace(/texture2D\(\s*roughnessMap\s*,\s*\w+\s*\)/g,`kOrm`).replace(/texture2D\(\s*(\w+)\s*,\s*v\w+Uv\s*\)/g,`kTex($1)`),r=a;e.fragmentShader=e.fragmentShader.replace(`#include <uv_pars_fragment>`,`#include <uv_pars_fragment>
varying vec3 vKP;varying vec3 vKN;varying vec3 vKW;uniform sampler2D kMacroT,kDetT;uniform vec4 kT,kD,kR,kBl;uniform vec2 kSl;uniform float kH;
#ifdef K_WET
${Y}
#endif
vec2 kUv,kUc,kM,kDx,kDy;vec3 kMx,kMy,kDt,kBh=vec3(.5);vec4 kOrm=vec4(1.);vec2 kTilt=vec2(0.);float kG=0.,kPud=0.,kDamp=0.,kPx,kNear,kBf=0.,kJ=0.;
vec3 kh3(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yxz+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
vec2 kRaw(){
#ifdef USE_MAP
 return vMapUv;
#else
 return vec2(0.);
#endif
}
void kSetup(){
#if K_PROJ==0
 kUv=kRaw();kM=kUv/kT.xy;
#elif K_PROJ==1
 kM=kRaw();kUv=kM*kT.xy;
#else
 vec3 n=normalize(vKN);if(abs(n.y)>.72)kM=vec2(vKP.x,-vKP.z);else{float a=floor((atan(n.x,n.z)+.13)/.392699+.5)*.392699;kM=vec2(vKP.x*cos(a)-vKP.z*sin(a),vKP.y);}kUv=kM*kT.xy;
#endif
 kUc=kUv;kDx=dFdx(kUv);kDy=dFdy(kUv);{vec2 mx=kDx/kT.xy,my=kDy/kT.xy;kPx=sqrt(max(dot(mx,mx),dot(my,my)));}kNear=1.-smoothstep(.0012,.0065,kPx);
 kMx=texture2D(kMacroT,kM*vec2(.071,.083)+.13).rgb;kMy=texture2D(kMacroT,kM*.31+.57).rgb;kDt=texture2D(kDetT,kM*kD.xy).rgb;
#ifdef K_ROWS
 {float r=kUv.y*kR.x+kR.w,i=floor(r);vec3 h=kh3(vec2(i,kR.x+3.));float free=step(kR.y,.5),src=free>.5?floor(h.x*kR.x):2.*floor(h.x*kR.x*.5)+mod(i,2.);kUv.y=(src+r-i-kR.w)/kR.x;kUv.x+=free>.5?h.y:floor(h.y*kR.y)/kR.y;
  vec2 b=vec2(kUv.x*max(kR.y,1.)+kR.z*mod(src,2.),i);kBh=kh3(vec2(floor(b.x)*(1.-free)+i*31.,i+7.));vec2 fw=(abs(kDx)+abs(kDy))*vec2(max(kR.y,1.),kR.x);kBf=1.-smoothstep(.30,1.1,max(fw.x,fw.y));
#ifdef K_RUSTIC
  float y=(r-i)/(kR.x*kT.y),H=1./(kR.x*kT.y),e=min(y,H-y);kJ=(1.-smoothstep(.010,.024+kPx,e))*step(abs(vKN.y),.5);kTilt.y=(y<H*.5?-1.:1.)*smoothstep(.004,.014,e)*(1.-smoothstep(.022,.034,e))*.9*kBf;
#endif
 }
#endif
}
vec4 kTex(sampler2D s){
#ifdef K_NOTILE
 float k=kMx.g*9.,i=floor(k),f=fract(k);vec2 oa=fract(sin(vec2(3.,7.)*i)*43.7),ob=fract(sin(vec2(3.,7.)*(i+1.))*43.7);
 return mix(textureGrad(s,kUv+oa,kDx,kDy),textureGrad(s,kUv+ob,kDx,kDy),smoothstep(.35,.65,f));
#elif defined(K_ROWS)
 return textureGrad(s,kUv,kDx,kDy);
#else
 return texture2D(s,kUv);
#endif
}`).replace(`#include <map_fragment>`,`kSetup();
#ifdef USE_ROUGHNESSMAP
 kOrm=kTex(roughnessMap);
#endif
${n(r.map_fragment)}
{ /* weathering in the scale of metres: soft clouds plus stains with an outline */ float s1=smoothstep(.40,.60,kMx.r+(kMy.g-.5)*.34),s2=smoothstep(.44,.60,kMy.r+(kMx.b-.5)*.5);float a=(kMx.r-.5)*.9+(kMy.r-.5)*.5+(s1-.5)*.17+(s2-.5)*.10;diffuseColor.rgb*=max(.2,1.+a*kT.z*2.2)*mix(vec3(1.),vec3(1.05,1.,.93),clamp((kMx.b-.45)*kT.z*8.,-1.,1.));
 diffuseColor.rgb*=1.+(kDt.b-.5)*kD.w*(.25+.75*kNear); }
#ifdef K_ROWS
 { float bt=(kBh.x-.5)*kBl.x+(kBh.y>.90?-.4:0.)*kBl.x;diffuseColor.rgb*=(1.+bt*kBf)*mix(vec3(1.),kBh.z>.5?vec3(1.07,1.,.90):vec3(.95,1.,1.05),abs(kBh.z-.5)*2.*kBl.y*kBf);kTilt+=(kBh.xy-.5)*kBl.z*kBf; }
#endif
#ifdef K_RUSTIC
 diffuseColor.rgb*=1.-.72*kJ;
#endif
#ifdef K_MOSS
 { float j=1.-smoothstep(kH*.42,kH*.86,kOrm.b);float w=smoothstep(.50,.66,kMx.b+(kMy.b-.5)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.056,.060,.028)*(.5+1.3*kDt.b),j*w*kSl.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.115,.095,.070)*(.6+.8*kDt.b),j*(1.-w)*smoothstep(.45,.65,kMy.g)*kSl.y*.8); }
#endif
#ifdef K_SLAB
 if(abs(vKN.y)>.72){ vec2 q=kM/kSl.x,id=floor(q),f=q-id,e=min(f,1.-f)*kSl.x;float d=min(e.x,e.y),w=max(kPx*.8,.0035);vec3 h=kh3(id+3.);kJ=1.-smoothstep(w,w*1.8+.001,d+(kMy.r-.5)*.003);float far=1.-smoothstep(.02,.12,kPx);kBf=1.-smoothstep(.3,1.2,kPx/kSl.x*2.);
  diffuseColor.rgb*=(1.+(h.x-.5)*.30*kBf)*mix(vec3(1.),h.z>.5?vec3(1.05,1.,.93):vec3(.96,1.,1.03),kBf)*(1.-(.10+.30*kMy.g*kMy.g)*exp(-d*11.)*far);diffuseColor.rgb*=1.-.74*kJ*clamp(.0055/w,.0,1.);kTilt+=(h.xy-.5)*.012;kBh=h; }
#endif
#ifdef K_GRIME
 { /* rain runs down below ledges in streaks of different length; dirt that comes from the ground sits in blotches */ float g=1.-vColor.a,yx=dFdx(vKP.y),yy=dFdy(vKP.y),up=abs(vKN.y)>.6?1.:smoothstep(0.,.08,(dFdx(vColor.a)*yx+dFdy(vColor.a)*yy)/(yx*yx+yy*yy+1e-9)),st=texture2D(kMacroT,vec2(kM.x*1.55+(kMy.r-.5)*.10,kM.y*.050)+.31).g,sf=texture2D(kMacroT,vec2(kM.x*5.3,kM.y*.11)+.77).r;st=clamp((st-.5)*2.1+(sf-.5)*.7+.5,0.,1.);kG=clamp(g*mix((.30+1.05*smoothstep(st*.85-.12,st*.85+.26,g))*mix(.8,1.2,kMy.g),.42+.85*smoothstep(.34,.66,kMy.g*.62+kMx.b*.38+(kDt.b-.5)*.35*kNear),up),0.,1.);diffuseColor.rgb*=mix(vec3(1.),vec3(.27,.245,.215),kG); }
#endif`).replace(`#include <roughnessmap_fragment>`,`${n(r.roughnessmap_fragment)}
 roughnessFactor=clamp(roughnessFactor*(1.+(kMy.b-.5)*.5+(kDt.b-.5)*.55*kNear+(kBh.z-.5)*kBl.w*kBf)+kG*.2,.02,1.);
#ifdef K_WET
 { float hgt=kH;
#if defined(USE_ROUGHNESSMAP) && defined(K_HB)
 hgt=texelRoughness.b;
#endif
 float w=kT.w;kDamp=smoothstep(0.,.5,w+(kMx.r-.5)*.5);float lv=(kMx.g-.5)*1.5+(kMy.r-.5)*.45+(w-.80)*1.15;kPud=smoothstep(-.02,.05,lv-(hgt-kH)*.32)*step(.001,w);
 diffuseColor.rgb*=mix(1.,.52,max(kDamp,kPud));roughnessFactor=mix(roughnessFactor,mix(roughnessFactor*.42,.05,kPud),max(kDamp,kPud)); }
#endif`).replace(`#include <metalnessmap_fragment>`,n(r.metalnessmap_fragment)).replace(`#include <normal_fragment_maps>`,`${n(r.normal_fragment_maps).replace(/vNormalMapUv/g,`kUv`).replace(/mapN\.xy \*= normalScale;/,`mapN.xy*=normalScale;mapN.xy+=(kDt.rg*2.-1.)*kD.z*kNear*(1.-kJ)+kTilt;`)}
#ifdef K_WET
 normal=normalize(mix(normal,nonPerturbedNormal,max(kPud*.985,kDamp*.35)));
#endif`).replace(`#include <normal_fragment_begin>`,r.normal_fragment_begin.replace(/vNormalMapUv/g,`kUc`)).replace(`#include <aomap_fragment>`,n(r.aomap_fragment)).replace(`#include <lights_fragment_end>`,`#include <lights_fragment_end>
#ifdef K_WET
 ${X}
#endif`)},e.customProgramCacheKey=()=>`k6`+JSON.stringify(e.defines),e}function oe(e,t={}){let n=e+JSON.stringify(t),i=q.get(n);if(i)return i;let a=e,o=t.wet??0;e===`asphalt-wet`&&(a=`asphalt`,o=t.wet??.75);let s=a===`ashlar-rustic`;s&&(a=`ashlar`);let l=v[a],u=V(a),d=t.proj??(t.worldUV?`world`:t.scale?`local`:`uv`),f=t.scale?t.scale/(l.ref??l.tile[0]):1;l.real&&f>.5&&(f=1+(f-1)*.25);let p=new c({map:u.map,normalMap:u.normalMap,roughnessMap:u.orm,aoMap:u.orm,aoMapIntensity:.85,roughness:t.roughness===void 0?1:t.roughness/.8,metalness:+!!l.metal,side:t.side??0,envMapIntensity:t.envMapIntensity??1});l.metal&&(p.metalnessMap=u.orm);let m=t.normalScale??1;if(p.normalScale.set(m,m),t.vertexColors)p.vertexColors=!0,p.color.setRGB(1/u.avg.r,1/u.avg.g,1/u.avg.b);else if(t.color!==void 0){let e=new r(t.color);if(a.startsWith(`wood`)){let t=e.r*.3+e.g*.59+e.b*.11;e.lerp(new r(t,t,t),.26)}p.color.setRGB(Math.min(4,e.r/u.avg.r),Math.min(4,e.g/u.avg.g),Math.min(4,e.b/u.avg.b))}return e===`glass`&&(p.transparent=!0,p.opacity=.16,p.depthWrite=!1,p.normalMap=null,p.aoMap=null,p.roughness=t.roughness??1,p.envMapIntensity=t.envMapIntensity??1.6),ae(p,{proj:d,tile:[l.tile[0]*f,l.tile[1]*f],notile:l.notile&&l.tile[0]*f>.5,macro:t.macro??l.macro,wet:o,heightInB:!l.metal,meanH:u.meanH,grime:t.vertexColors,rows:d===`uv`?void 0:l.rows,block:l.block,grain:l.grain,slab:l.slab&&l.slab*Math.max(1,f*.75),moss:l.moss,rustic:s}),p.name=e,p.userData.shared=!0,q.set(n,p),p}function se(e){return K(e.map(e=>e===`asphalt-wet`?`asphalt`:e===`ashlar-rustic`?`ashlar`:e))}function ce(e){let t=v[e],n=V(e);return{map:n.map,normalMap:n.normalMap,orm:n.orm,tile:t.tile,avg:n.avg.clone()}}function Z(t,n,r,a={}){let o=document.createElement(`canvas`);o.width=t,o.height=n,r(o.getContext(`2d`));let s=new l(o);return s.colorSpace=a.srgb===!1?``:e,a.repeat&&(s.wrapS=s.wrapT=i),s.anisotropy=a.anisotropy??8,a.mipmaps===!1&&(s.generateMipmaps=!1,s.minFilter=d),a.shared&&(s.userData.shared=!0),s}function le(e,t,r,a=4,s=!0){let c;if(e instanceof HTMLCanvasElement){let n=e.getContext(`2d`).getImageData(0,0,t,r).data;c=new Float32Array(t*r);for(let e=0;e<r;e++)for(let i=0;i<t;i++)c[(r-1-e)*t+i]=n[(e*t+i)*4]/255}else c=e;let l=new Uint8Array(t*r*4),u=e=>s?(e+t)%t:Math.max(0,Math.min(t-1,e)),f=e=>s?(e+r)%r:Math.max(0,Math.min(r-1,e));for(let e=0;e<r;e++){let n=f(e-1)*t,r=f(e+1)*t,i=e*t;for(let e=0;e<t;e++){let t=u(e-1),o=u(e+1),s=((c[i+o]-c[i+t])*2+c[n+o]-c[n+t]+c[r+o]-c[r+t])*a/8,d=((c[r+e]-c[n+e])*2+c[r+t]-c[n+t]+c[r+o]-c[n+o])*a/8,f=1/Math.hypot(s,d,1),p=(i+e)*4;l[p]=(-s*f*.5+.5)*255,l[p+1]=(-d*f*.5+.5)*255,l[p+2]=(f*.5+.5)*255,l[p+3]=255}}let m=new p(l,t,r);return m.wrapS=m.wrapT=s?i:n,m.magFilter=d,m.minFilter=o,m.generateMipmaps=!0,m.anisotropy=8,m.needsUpdate=!0,m}var ue={serif:`Didot, "Bodoni 72", Georgia, "Times New Roman", serif`,sans:`"Helvetica Neue", Helvetica, Arial, sans-serif`,condensed:`"Avenir Next Condensed", "Arial Narrow", Impact, sans-serif`,script:`"Snell Roundhand", "Brush Script MT", "Segoe Script", cursive`,slab:`Rockwell, "American Typewriter", "Courier New", serif`,mono:`Menlo, Consolas, monospace`,round:`"Arial Rounded MT Bold", "Avenir Next", Verdana, sans-serif`,hand:`"Bradley Hand", "Chalkboard SE", "Comic Sans MS", cursive`,display:`Copperplate, "Gill Sans", Optima, Palatino, serif`};function Q(e,t,n,r,i,a,o={}){let s=o.kind??`painted`,c=o.fg??(s===`chalk`?`#e9e6da`:`#f3ead2`);e.save(),e.beginPath(),e.rect(t,n,r,i),e.clip();let l=o.bg===void 0?s===`chalk`?`#23282a`:s===`neon`||s===`led`?`#0c0c10`:`#1f3b34`:o.bg;if(l&&(e.fillStyle=l,e.fillRect(t,n,r,i),s!==`plain`&&s!==`led`)){let a=e.createLinearGradient(0,n,0,n+i);a.addColorStop(0,`rgba(255,255,255,.07)`),a.addColorStop(.5,`rgba(0,0,0,0)`),a.addColorStop(1,`rgba(0,0,0,.16)`),e.fillStyle=a,e.fillRect(t,n,r,i)}if(o.stripe&&(e.fillStyle=o.stripe,e.fillRect(t,n+i*.86,r,i*.06)),o.border){e.strokeStyle=o.border,e.lineWidth=i*.022;let a=i*.07;e.strokeRect(t+a,n+a,r-2*a,i-2*a),e.lineWidth=i*.008,e.strokeRect(t+a*1.55,n+a*1.55,r-3.1*a,i-3.1*a)}let u=a.split(`
`),d=o.sub?.2:0,f=ue[o.font??`serif`],p=o.weight??(o.font===`serif`||o.font===`script`?`600`:`700`),m=i*(.74-d)/u.length,h=m*.84;e.letterSpacing=`0px`,e.textAlign=`center`,e.textBaseline=`middle`;let g=t=>{e.font=`${p} ${t}px ${f}`,e.letterSpacing=`${(o.spacing??.03)*t}px`};g(h);let _=Math.max(...u.map(t=>e.measureText(t).width));if(_>r*.86&&(h*=r*.86/_,g(h)),u.forEach((a,o)=>{let l=t+r/2,f=n+i*(.5-d*.62)+(o-(u.length-1)/2)*m;if(s===`neon`){e.lineJoin=`round`;for(let[t,n,r]of[[.5,.5,.1],[.2,.8,.07]])e.shadowColor=c,e.shadowBlur=h*t,e.globalAlpha=n,e.strokeStyle=c,e.lineWidth=h*r,e.strokeText(a,l,f);e.shadowBlur=0,e.globalAlpha=1,e.strokeStyle=`#fff`,e.lineWidth=h*.022,e.strokeText(a,l,f)}else(s===`enamel`||s===`painted`)&&(e.fillStyle=`rgba(0,0,0,.45)`,e.fillText(a,l+h*.025,f+h*.035)),e.fillStyle=c,e.fillText(a,l,f),s===`chalk`&&(e.globalAlpha=.35,e.strokeStyle=c,e.lineWidth=1,e.strokeText(a,l+1,f+1),e.globalAlpha=1)}),o.sub&&(g(i*.115),e.letterSpacing=`${i*.02}px`,e.fillStyle=c,e.globalAlpha=.85,e.fillText(o.sub,t+r/2,n+i*.8,r*.84),e.globalAlpha=1),s===`led`){e.fillStyle=`rgba(0,0,0,.55)`;let a=Math.max(3,i/24);for(let o=0;o<r;o+=a)e.fillRect(t+o,n,a*.3,i);for(let o=0;o<i;o+=a)e.fillRect(t,n+o,r,a*.3)}let v=o.wear??(s===`painted`?.5:s===`chalk`?.8:0);if(v>0){let o=7+a.length*131+a.charCodeAt(0)*17,c=()=>(o=o*16807%0x7fffffff)/0x7fffffff;for(let a=0;a<90*v;a++){e.globalAlpha=.03+.06*c(),e.fillStyle=c()>.5?`#000`:s===`chalk`?`#fff`:`#b9a98c`;let a=i*(.02+.2*c()*c());e.beginPath(),e.ellipse(t+c()*r,n+c()*i,a*(1+3*c()),a*.5,c()*3,0,7),e.fill()}}e.restore()}var $=new Map;function de(e,t={}){let n=e+JSON.stringify(t),r=$.get(n);if(!r){let i=t.w??1024,a=t.h??256;r=Z(i,a,n=>Q(n,0,0,i,a,e,t),{shared:!0}),$.set(n,r)}return r}export{Z as a,se as c,U as d,le as i,de as l,Y as n,oe as o,Q as r,ce as s,X as t,J as u};