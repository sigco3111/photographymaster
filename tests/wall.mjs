// how often is something solid between the photographer's head and the walking camera, or the camera inside a wall
import puppeteer from 'puppeteer-core';
const stages=process.argv[2].split(','), url=process.env.URL??'http://localhost:5199/';
const b=await puppeteer.launch({executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true,args:['--use-angle=metal','--enable-gpu','--mute-audio'],defaultViewport:{width:1280,height:720}});
const kill=setTimeout(()=>{console.log('TIMEOUT');b.process()?.kill();process.exit(2)},110000);
const p=await b.newPage();p.on('pageerror',e=>console.log('ERR',e.message));
for(const s of stages){ await p.goto(`${url}?q=low&stage=${s}&mute`,{waitUntil:'load'});await p.waitForFunction(()=>window.__ready,{timeout:60000,polling:200});
 const r=await p.evaluate(async()=>{ __ui.local.tour=true; window.__manual=true; const g=__game; g.setState('playing'); const THREE=await import('/node_modules/.vite/deps/three.js').catch(()=>null)??window.THREE; const T=THREE; if(!T) return 'no three'; const P=g.player,col=g.colliders??g.col, st=g.stage, cam=g.pipeline?.camera??g.cam??Object.values(g).find(o=>o?.isPerspectiveCamera);
  if(!col) return {keys:Object.keys(g)};
  const boxes=col.all.filter(c=>c.t==='b'&&c.y1-c.y0>2&&Math.max(c.hx,c.hz)>1&&Math.min(c.hx,c.hz)>.05); const B=st.bounds; let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  const inp={axis:()=>0,pressed:()=>false,down:()=>false,takeLook:()=>({x:0,y:0}),moveX:0,moveZ:0,swipeLook:false};
  const mesh=[]; g.scene.traverse(o=>{ if(o.isMesh&&!o.isSkinnedMesh&&!(o.isInstancedMesh&&o.count>300)&&o.visible){const m=Array.isArray(o.material)?o.material[0]:o.material; if(m&&!m.transparent&&m.opacity===1&&!m.alphaTest) mesh.push(o);} });
  const ray=new T.Raycaster(); let n=0,inside=0,vis=0; const ex=[],names={}; const t0=performance.now();
  for(let i=0;i<3000&&performance.now()-t0<8000&&boxes.length;i++){ const c=boxes[Math.floor(rnd()*boxes.length)]; const u=rnd()*2-1, sd=rnd()<.5?-1:1, along=rnd()<.5; const lx=along?u*c.hx:sd*(c.hx+.34+rnd()*.5), lz=along?sd*(c.hz+.34+rnd()*.5):u*c.hz; const x=c.x+lx*c.cos+lz*c.sin,z=c.z-lx*c.sin+lz*c.cos;
   if(x<B.minX||x>B.maxX||z<B.minZ||z>B.maxZ) continue; const gy=st.groundHeight(x,z); if(c.y0>gy+1||c.y1<gy+2) continue; const q={x,z}; if(col.resolve(q,.31,gy,gy+1.7)) continue; n++;
   const yaw=rnd()*6.283; P.teleport(x,z,yaw,(rnd()-.6)*.5,st); P.aimBlend=0; P.boom=3.1; for(let k=0;k<3;k++) P.update(1/60,inp,st,col,cam,40,60);
   // near-plane corners
   const cs=[[0,0],[1,1],[1,-1],[-1,1],[-1,-1]].map(a=>new T.Vector3(a[0],a[1],cam.reversedDepth?1:-1).unproject(cam)); let bad=false; for(const v of [cam.position,...cs]) for(const k of boxes){ if(!k.on||v.y<k.y0||v.y>k.y1) continue; const dx=v.x-k.x,dz=v.z-k.z; if(Math.abs(dx*k.cos-dz*k.sin)<k.hx&&Math.abs(dx*k.sin+dz*k.cos)<k.hz){bad=true;break;} } if(bad) inside++;
   if(n%4===0){ const h=new T.Vector3(P.position.x,P.position.y+P.eye,P.position.z),d=cam.position.clone().sub(h),L=d.length(); ray.set(h,d.normalize()); ray.far=L+.1; ray.near=.05; const hit=ray.intersectObjects(mesh,false)[0]; if(hit){vis++; const nm=(hit.object.name||hit.object.parent?.name||'?')+'|'+(hit.object.material?.name||''); names[nm]=(names[nm]??0)+1; if(ex.length<9&&!bad&&(names[nm]<=2)) ex.push([+x.toFixed(1),+z.toFixed(1),+yaw.toFixed(2),nm,hit.point.toArray().map(v=>+v.toFixed(1))]);} }
  } const w0=performance.now(); new P.walls.constructor(g.scene,(x,z)=>st.groundHeight(x,z)); const wallMs=Math.round(performance.now()-w0); return {n,wallMs,tris:P.walls.size,perUpdateUs:(()=>{const t=performance.now();for(let i=0;i<2000;i++)P.update(1/60,inp,st,col,cam,40,60);return Math.round((performance.now()-t)/2)})(),inside,visTested:Math.floor(n/4),vis,meshes:mesh.length,names:Object.entries(names).sort((a,b)=>b[1]-a[1]).slice(0,9),ex}; });
 console.log(s,JSON.stringify(r)); }
clearTimeout(kill); await b.close();
