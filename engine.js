const $=id=>document.getElementById(id), canvas=$('world'), ctx=canvas.getContext('2d'), audio=$('audio');
const edges=[20,60,250,500,2000,4000,8000,20000], hues=[345,24,49,151,194,244,286], bands=Array(7).fill(.08);
let ac,analyser,bins,url,w,h,t=0,seed=Math.random()*100,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,energy=.08,baseline=.08,flux=0,lastBeat=-10,period=.6,bursts=[],previous=Array(7).fill(0),last=performance.now();
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
let needsFrame = true;
function resize(){needsFrame=true;const d=Math.min(devicePixelRatio||1,1.5);w=innerWidth;h=innerHeight;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)}resize();addEventListener('resize',resize);
function setup() {
  if (ac) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  const context = new Audio();
  try {
    const spectrum = context.createAnalyser();
    spectrum.fftSize = 4096;
    spectrum.smoothingTimeConstant = .65;
    spectrum.connect(context.destination);
    context.createMediaElementSource(audio).connect(spectrum);
    ac = context;
    analyser = spectrum;
    bins = new Uint8Array(spectrum.frequencyBinCount);
  } catch (error) {
    context.close().catch(() => {});
    throw error;
  }
}

$('file').onchange=()=>{const f=$('file').files[0];if(!f)return;audio.pause();if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);audio.src=url;audio.load();$('status').textContent=f.name+' • tap Start journey';bursts=[];lastBeat=-10};

function enableAnalysis() {
  try {
    setup();
    ac?.resume().catch(() => {});
  } catch {
    $('status').textContent = 'Music analysis is unavailable in this browser.';
  }
}

$('start').onclick = async () => {
  if (url) {
    enableAnalysis();
    try {
      if (audio.paused) await audio.play();
    } catch (error) {
      $('status').textContent = 'Playback failed: ' + error.message;
      return;
    }
  }
  resetEnding();
  $('exitFromControls').hidden = false;
  setImmersive(true);
};
audio.addEventListener('play', enableAnalysis);
audio.addEventListener('error',()=>{$('status').textContent='This media could not be decoded. Try MP3, M4A, WAV or MP4 with audio.'});
$('variation').onclick=()=>{seed=Math.random()*100;targetSeed=seed; needsFrame=true; $('status').textContent='New visual variation generated';};
function setPaused(value) {
  paused = value;
  needsFrame = true;
  $('pause').textContent = paused ? 'Resume visuals' : 'Pause visuals';
  syncPath();
}

function setImmersive(immersive) {
  $('controls').hidden = immersive;
  $('journeyBar').hidden = !immersive;
  document.body.classList.toggle('immersive', immersive);
  syncPath();
  (immersive ? $('show') : $('start')).focus({preventScroll: true});
  if (immersive) window.scrollTo(0, 0);
}

$('pause').textContent = paused ? 'Resume visuals' : 'Pause visuals';
$('pause').onclick = () => setPaused(!paused);
$('hide').onclick = () => setImmersive(true);
$('show').onclick = () => setImmersive(false);
$('exit').onclick = $('exitFromControls').onclick = exitJourney;
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && (!$('journeyBar').hidden || !$('exitFromControls').hidden)) exitJourney();
});
function exitJourney() {
  audio.pause();
  $('exitFromControls').hidden = true;
  stopTones();
  stopSol();
  resetEnding();
  setImmersive(false);
  $('status').textContent = 'Journey exited.';
}
function sample(lo,hi){const hz=ac.sampleRate/analyser.fftSize;let sum=0,n=0;for(let i=Math.max(1,Math.ceil(lo/hz));i<Math.min(bins.length,Math.ceil(hi/hz));i++){sum+=bins[i];n++}return sum/(255*Math.max(n,1))}
function color(i,l,a,shift=0){return 'hsla('+((hues[i]+shift+360)%360)+',90%,'+l+'%,'+clamp(a)+')'}
function draw(now=performance.now()){
requestAnimationFrame(draw);
const elapsed = (now-last)/1000;
if (document.hidden || ((paused || ending >= 1) && !needsFrame)) {
  last = now;
  return;
}
if (elapsed < 1/30 && !needsFrame) return;
const dt = paused ? 0 : clamp(elapsed,0,.1);
last = now;
needsFrame = false;
if (gpu && $('renderer').value !== 'classic' && !paused && elapsed < .25) adaptQuality(elapsed);
t += dt;
updatePath(dt);updateImagery(dt); if($('evolve').checked){if(t>=nextEvolution){targetSeed=Math.random()*100;nextEvolution=t+Number($('evolutionRate').value);}seed+=(targetSeed-seed)*dt*.12;}const active=analyser&&!audio.paused;let raw=edges.slice(0,7).map((_,i)=>.06+.035*Math.sin(t*.4+i));if(active){analyser.getByteFrequencyData(bins);raw=raw.map((_,i)=>sample(edges[i],edges[i+1]))}flux=raw.reduce((s,v,i)=>s+Math.max(0,v-previous[i]),0);previous=raw;for(let i=0;i<7;i++)bands[i]+=(raw[i]-bands[i])*(1-Math.exp(-dt*7));const e=bands.reduce((a,b)=>a+b,0)/7;energy+=(e-energy)*dt*4;baseline+=(e-baseline)*dt*.35;life+=(clamp(energy*1.8+Math.max(0,e-baseline)*2)-life)*dt*.7;travelClock+=dt*(.35+life*1.1);
if(active&&flux>.22&&t-lastBeat>.28){const gap=t-lastBeat;if(gap<1.5&&gap>.3)period=period*.8+gap*.2;lastBeat=t;bursts.push({time:t,band:raw.indexOf(Math.max(...raw)),power:clamp(flux)});if(bursts.length>12)bursts.shift()}
const k=+$('intensity').value,mode=$('mode').value,R=Math.min(w,h)*.46,anticipation=active&&t-lastBeat<period*1.5?Math.pow(clamp((t-lastBeat)/period),4):0;
if($('renderer').value!=='classic'&&gpu){drawDimension();return;}
ctx.fillStyle='#050610';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);
for(let i=0;i<7;i++){const a=i*6.283/7+t*.06+seed, x=Math.cos(a)*R*.42,y=Math.sin(a)*R*.42;const g=ctx.createRadialGradient(x,y,0,x,y,R*(.65+bands[i]));g.addColorStop(0,color(i,48,(.04+bands[i]*.32)*k));g.addColorStop(1,color(i,15,0));ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h)}
ctx.globalCompositeOperation='lighter';
const symmetry=mode==='Sacred Geometry'?12:mode==='Meditation'?6:8+Math.floor(seed%5),speed=mode==='Meditation'?.045:.12;
for(let i=0;i<7;i++){const b=bands[i],n=symmetry,rad=R*(.16+i*.105)*(1+b*.25+anticipation*.025);ctx.strokeStyle=color(i,55+b*25,(.14+b*.6)*k);ctx.lineWidth=.6+b*1.5;ctx.shadowColor=color(i,65,.8);ctx.shadowBlur=5+b*16;
for(let j=0;j<n;j++){const a=j*6.283/n+t*speed*(i%2?1:-1)+seed;ctx.beginPath();if(mode==='Cymatic Immersion'){for(let q=0;q<=100;q++){const z=q*6.283/100,r=rad*(1+.18*Math.cos(z*n+a)+.07*Math.sin(z*(i+3)));const x=Math.cos(z)*r,y=Math.sin(z)*r;q?ctx.lineTo(x,y):ctx.moveTo(x,y)}}else if((i+Math.floor(seed))%3===0){for(let q=0;q<=6;q++){const z=a+q*Math.PI/3,x=Math.cos(z)*rad+Math.cos(a)*rad*.36,y=Math.sin(z)*rad+Math.sin(a)*rad*.36;q?ctx.lineTo(x,y):ctx.moveTo(x,y)}}else{ctx.ellipse(Math.cos(a)*rad*.46,Math.sin(a)*rad*.46,rad,rad*(.25+b*.5),a,0,6.283)}ctx.stroke();if(mode==='Cymatic Immersion')break}}
ctx.shadowBlur=0;
for(let i=0;i<7;i++){ctx.fillStyle=color(i,68,(.2+bands[i]*.65)*k);for(let j=0;j<100;j++){const a=j*2.39996+seed+i+t*.09*(i+1),r=R*Math.sqrt(j/100)*(.65+bands[i]*.45),wave=Math.sin(a*symmetry+r/R*12+t*.5);if(mode==='Cymatic Immersion'&&Math.abs(wave)>.2)continue;const x=Math.cos(a)*r,y=Math.sin(a)*r;ctx.fillRect(x,y,1+bands[i]*2,1+bands[i]*2)}}
bursts=bursts.filter(b=>t-b.time<1.6);for(const b of bursts){const age=t-b.time,r=R*(.12+age*.9);ctx.strokeStyle=color(b.band,75,(1-age/1.6)*b.power*.5*k);ctx.lineWidth=1+b.power*2;ctx.beginPath();ctx.arc(0,0,r,0,6.283);ctx.stroke();for(let j=0;j<24;j++){const a=j*6.283/24+seed;ctx.fillStyle=color(b.band,80,(1-age/1.6)*.6);ctx.fillRect(Math.cos(a)*r,Math.sin(a)*r,2,2)}}
if(mode==='Mystery'||mode==='Emergence'){ctx.strokeStyle=color(4,80,.45);for(let j=0;j<12;j++){const a=j*6.283/12+t*.08;ctx.save();ctx.translate(Math.cos(a)*R*.85,Math.sin(a)*R*.85);ctx.rotate(a);ctx.beginPath();for(let q=0;q<6;q++){const x=Math.sin(seed+j*7+q*3)*12,y=q*5-12;q?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.stroke();ctx.restore()}}
ctx.restore()}
// Start after renderer initialization.

let tonePair=null;
function stopTones(){if(!tonePair)return;const pair=tonePair;tonePair=null;pair.gain.gain.setTargetAtTime(0,ac.currentTime,.04);for(const o of pair.osc)o.stop(ac.currentTime+.25);setTimeout(()=>{pair.gain.disconnect();pair.merger.disconnect();for(const o of pair.osc)o.disconnect()},350)}
async function syncTones(){if(!$('beat').checked||audio.paused||document.hidden){stopTones();return}try{if(!ac)return;await ac.resume();if(!$('beat').checked||audio.paused||document.hidden)return;const diff=Number($('beatRate').value);if(!tonePair){const merger=ac.createChannelMerger(2),gain=ac.createGain(),osc=[ac.createOscillator(),ac.createOscillator()];gain.gain.value=0;merger.connect(gain);gain.connect(ac.destination);osc.forEach((o,i)=>{o.frequency.value=220+i*diff;o.connect(merger,0,i);o.start()});tonePair={osc,gain,merger}}tonePair.osc[1].frequency.setTargetAtTime(220+diff,ac.currentTime,.15);tonePair.gain.gain.setTargetAtTime(Math.min(.025,Math.max(0,Number($('beatLevel').value))),ac.currentTime,.12)}catch(e){$('beat').checked=false;stopTones();$('status').textContent='Optional tones unavailable: '+e.message}}
$('beat').addEventListener('change',syncTones);$('beatRate').addEventListener('change',syncTones);$('beatLevel').addEventListener('input',syncTones);$('beatStop').onclick=()=>{$('beat').checked=false;stopTones()};audio.addEventListener('playing',syncTones);for(const event of ['pause','ended','error','emptied'])audio.addEventListener(event,stopTones);document.addEventListener('visibilitychange',()=>{if(document.hidden){$('beat').checked=false;stopTones()}});

let sol=null;
function stopSol(){if(!sol)return;const s=sol;sol=null;s.g.gain.setTargetAtTime(0,ac.currentTime,.04);s.o.stop(ac.currentTime+.25);setTimeout(()=>{s.o.disconnect();s.g.disconnect()},350)}
async function syncSol(){if(!$('solOn').checked||audio.paused||document.hidden){stopSol();return}try{if(!ac)return;await ac.resume();if(!$('solOn').checked||audio.paused||document.hidden)return;const f=Number($('solHz').value);if(![174,285,396,417,528,639,741,852,963].includes(f))return;if(!sol){const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.value=0;o.connect(g);g.connect(ac.destination);o.start();sol={o,g}}sol.o.frequency.setTargetAtTime(f,ac.currentTime,.2);sol.g.gain.setTargetAtTime(Math.min(.015,Math.max(0,Number($('solLevel').value))),ac.currentTime,.15)}catch(e){$('solOn').checked=false;stopSol();$('status').textContent='Harmonic tone unavailable: '+e.message}}
for(const id of ['solOn','solHz','solLevel'])$(id).addEventListener(id==='solLevel'?'input':'change',syncSol);
$('solStop').onclick=()=>{$('solOn').checked=false;stopSol()};audio.addEventListener('playing',syncSol);for(const event of ['pause','ended','error','emptied'])audio.addEventListener(event,stopSol);document.addEventListener('visibilitychange',()=>{if(document.hidden){$('solOn').checked=false;stopSol()}});

/* GPU ray-marched dimensional environment; original canvas remains fallback. */
const dimensional=document.createElement('canvas');dimensional.setAttribute('aria-hidden','true');Object.assign(dimensional.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',display:'none'});canvas.after(dimensional);
let frameAverage = 1/30, adaptiveScale = 1, qualityChangedAt = 0;
function adaptQuality(elapsed) {
  frameAverage += (elapsed - frameAverage) * .08;
  if (t - qualityChangedAt < 2) return;
  qualityChangedAt = t;
  if (frameAverage > .047) adaptiveScale = Math.max(.55, adaptiveScale - .1);
  if (frameAverage < .036) adaptiveScale = Math.min(1, adaptiveScale + .05);
}
let gpu=null,targetSeed=seed,nextEvolution=0,worldMorph=0,life=0,travelClock=0;
$('randomize').onclick=()=>{const options=['tunnel','sanctuary','architecture'];const choices=options.filter(x=>x!==$('renderer').value);$('renderer').value=choices[Math.floor(Math.random()*choices.length)];$('renderer').onchange();$('variation').click();};
function initDimension(){
 const gl=dimensional.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL unavailable');
 const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}'));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,`#ifdef GL_FRAGMENT_PRECISION_HIGH
 precision highp float;
 #else
 precision mediump float;
 #endif
 uniform vec2 res;uniform float time,energy,seed,mode,mid,pulse,life,travelClock,palette,gesture,gestureAge;uniform vec2 steer;uniform float zoom;uniform vec3 low,high;
 mat2 rot(float a){return mat2(cos(a),-sin(a),sin(a),cos(a));}
 float scene(vec3 p){p.xy+=.32*vec2(sin(p.z*.7+time*.4+seed),cos(p.z*.5-time*.3));p.xy=rot(p.z*.24+time*.18)*p.xy;vec3 q=mod(p+2.,4.)-2.;q.xy=rot(seed*.1+q.z*.4)*q.xy;float a=atan(q.y,q.x);float growth=.18*sin(time*.65+p.z*.8+seed)+.22*low.x+.12*pulse;float petals=.16*sin(a*(3.+floor(mod(seed,5.)))+time*.7+q.z);float ring=length(vec2(length(q.xy)-(.95+growth+petals),q.z))-(.045+.035*mid);vec3 b=abs(q)-vec3(.58+growth,.58+growth,.58+.12*sin(time+seed));float box=length(max(b,0.))+min(max(b.x,max(b.y,b.z)),0.);float shell=abs(box)-.035;float detail=sin(q.x*19.+sin(q.z*7.))*sin(q.y*17.)*sin(q.z*15.);shell+=detail*.018;ring+=detail*.012;float organic=length(vec2(length(q.xy)-(.65+.22*sin(a*5.+q.z*2.+time*.4)),q.z*.7))-.06;float first=mix(ring,min(ring,shell),clamp(mode,0.,1.));float second=mix(min(ring,shell),shell,clamp(mode-1.,0.,1.));float shape=mix(first,second,smoothstep(.8,1.2,mode));return mix(shape,min(shape,organic),life*.65);}
 void main(){vec2 uv=(2.*gl_FragCoord.xy-res)/res.y;vec3 ro=vec3(.18*sin(time*.4)+steer.x,.18*cos(time*.3)+steer.y,travelClock),rd=normalize(vec3(rot(.12*sin(time*.3+seed))*uv,1.4*zoom+.15*sin(time*.5)));float travel=.1,glow=0.;vec3 col=vec3(.008,.009,.025);for(int i=0;i<48;i++){vec3 p=ro+rd*travel;float d=scene(p);glow+=.008/(.035+abs(d));if(d<.008||travel>22.)break;travel+=max(.015,d*.8);}vec3 tint=mix(vec3(.16,.35,.9),vec3(1.,.24,.09),clamp(low.x+low.y,0.,1.));tint=mix(tint,vec3(.3,1.,.65),clamp(high.x+high.y,0.,1.));vec3 spectral=vec3(1.,.08,.18)*low.x+vec3(1.,.4,.04)*low.y+vec3(1.,.8,.12)*low.z+vec3(.12,1.,.35)*mid+vec3(.05,.8,1.)*high.x+vec3(.3,.2,1.)*high.y+vec3(.8,.15,1.)*high.z; tint=mix(tint,spectral/(.35+length(spectral)),.65);vec3 shadow=vec3(.018,.024,.052),light=vec3(.65,.74,.94);if(palette>.5&&palette<1.5){shadow=vec3(.045,.027,.014);light=vec3(.91,.68,.36);}else if(palette>1.5&&palette<2.5){shadow=vec3(.008,.035,.045);light=vec3(.49,.83,.73);}else if(palette>2.5&&palette<3.5){shadow=vec3(.045,.012,.023);light=vec3(.95,.48,.30);}else if(palette>3.5&&palette<4.5){shadow=vec3(.026,.016,.045);light=vec3(.76,.58,.85);}else if(palette>4.5){shadow=vec3(.012);light=vec3(.91,.88,.80);}float fog=exp(-travel*.065);float radiance=1.-exp(-glow*.32);vec3 material=mix(shadow,light,pow(radiance,1.6));material=mix(material,tint,.16);col=shadow*.55+material*radiance*(.55+energy*.75)*(.35+.65*fog);col+=light*pow(radiance,5.)*.22;col*=1.-.22*clamp(dot(uv,uv)*.35,0.,1.);float env=smoothstep(0.,.65,gestureAge)*(1.-smoothstep(1.2,4.,gestureAge));float radius=length(uv);if(gesture<.5){col+=light*env*.32*exp(-radius*radius*1.8);}else if(gesture<1.5){float dust=fract(sin(dot(floor(uv*110.+time*.5),vec2(12.9898,78.233)))*4375.5453);col=col*(1.-env*.55)+light*step(.985,dust)*env*.18;}else if(gesture<2.5){col+=light*env*.18*exp(-18.*abs(radius-gestureAge*.45));}else if(gesture<3.5){col*=1.-env*.85;}else{col+=light*env*.12*exp(-12.*abs(radius-.5-gestureAge*.15));}gl_FragColor=vec4(1.-exp(-col),1.);}
 `));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'pos');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);const u={};for(const n of ['res','time','energy','seed','mode','low','high','mid','pulse','life','travelClock','palette','gesture','gestureAge','steer','zoom'])u[n]=gl.getUniformLocation(p,n);return {gl,u};
}
function fallbackDimension(){needsFrame=true; $('renderer').value='classic';dimensional.style.display='none';canvas.style.visibility='visible';syncPath();}
dimensional.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;fallbackDimension();$('status').textContent='GPU context lost; classic renderer restored.'});
$('renderer').onchange=()=>{needsFrame=true;if($('renderer').value==='classic'){fallbackDimension();return}try{gpu=gpu||initDimension();dimensional.style.display='block';canvas.style.visibility='hidden';syncPath()}catch(e){fallbackDimension();$('status').textContent='GPU renderer unavailable; classic mode retained.'}};
function drawDimension(){if(!gpu||$('renderer').value==='classic')return;const {gl,u}=gpu;const scale=Number($('quality').value)*adaptiveScale;const dw=Math.max(1,Math.floor(innerWidth*scale)),dh=Math.max(1,Math.floor(innerHeight*scale));if(dimensional.width!==dw||dimensional.height!==dh){dimensional.width=dw;dimensional.height=dh}gl.viewport(0,0,dw,dh);gl.uniform2f(u.res,dw,dh);gl.uniform1f(u.time,t);gl.uniform1f(u.energy,Math.min(.8,energy*Number($('intensity').value)));gl.uniform1f(u.seed,seed);const selected=$('renderer').selectedIndex-1;worldMorph=paused?selected:worldMorph+(selected-worldMorph)*.045;gl.uniform1f(u.mode,worldMorph);gl.uniform1f(u.life,life);gl.uniform2f(u.steer,steer.x,steer.y);gl.uniform1f(u.zoom,steer.zoom);gl.uniform1f(u.gesture,gesture);gl.uniform1f(u.gestureAge,Math.min(5,t-gestureStart));gl.uniform1f(u.palette,Number($('palette').value));gl.uniform1f(u.travelClock,travelClock);gl.uniform1f(u.mid,bands[3]);gl.uniform1f(u.pulse,Math.exp(-Math.max(0,t-lastBeat)*3));gl.uniform3f(u.low,bands[0],bands[1],bands[2]);gl.uniform3f(u.high,bands[4],bands[5],bands[6]);gl.drawArrays(gl.TRIANGLES,0,3);}

let gesture=0,gestureStart=-10;const reduced=matchMedia('(prefers-reduced-motion: reduce)');let signature={};try{signature=JSON.parse(localStorage.getItem('resonance-signature')||'{}')||{}}catch{}function saveSignature(){try{localStorage.setItem('resonance-signature',JSON.stringify(signature))}catch{}}$('conductorToggle').onclick=()=>{const panel=$('conductorActions');panel.hidden=!panel.hidden;$('conductorToggle').setAttribute('aria-expanded',String(!panel.hidden))};for(const b of document.querySelectorAll('[data-gesture]'))b.onclick=()=>{if(paused||reduced.matches){$('conductorStatus').textContent='Effects unavailable while visuals are paused or reduced motion is enabled.';return}if(!gpu||$('renderer').value==='classic'){$('conductorStatus').textContent='Select a dimensional world first.';return}gesture=Number(b.dataset.gesture);gestureStart=t;$('conductorStatus').textContent=b.textContent+' activated';if($('learn').checked){signature[gesture]=(Number(signature[gesture])||0)+1;saveSignature()}};$('resetSignature').onclick=()=>{signature={};try{localStorage.removeItem('resonance-signature')}catch{}$('status').textContent='Conductor preference history cleared.'};
const steer = {x: 0, y: 0, zoom: 1, tx: 0, ty: 0, tz: 1};
const surface = $('pathSurface');
let pointer = null;

function updatePath(dt) {
  const participation = $('participation').value;
  if (participation === 'autonomous' || (!pointer && participation === 'collaborative')) {
    steer.tx *= Math.exp(-dt * .45);
    steer.ty *= Math.exp(-dt * .45);
    steer.tz = 1 + (steer.tz - 1) * Math.exp(-dt * .35);
  }
  const k = 1 - Math.exp(-dt * 3);
  steer.x += (steer.tx - steer.x) * k;
  steer.y += (steer.ty - steer.y) * k;
  steer.zoom += (steer.tz - steer.zoom) * k;
}

function syncPath() {
  const autonomous = $('participation').value === 'autonomous';
  surface.hidden = !$('controls').hidden || autonomous || $('renderer').value === 'classic' ||
    paused || reduced.matches;
  if (surface.hidden) pointer = null;
  $('conductor').hidden = autonomous;
}

function steerBy(x, y) {
  steer.tx = clamp(steer.tx + x, -1.4, 1.4);
  steer.ty = clamp(steer.ty + y, -1.4, 1.4);
}

$('participation').addEventListener('change', syncPath);
surface.addEventListener('pointerdown', event => {
  if (pointer || event.button !== 0) return;
  pointer = {id: event.pointerId, x: event.clientX, y: event.clientY};
  surface.setPointerCapture(event.pointerId);
});
surface.addEventListener('pointermove', event => {
  if (pointer?.id !== event.pointerId) return;
  steerBy((event.clientX - pointer.x) / innerWidth * 2,
    (pointer.y - event.clientY) / innerHeight * 2);
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  surface.addEventListener(name, event => {
    if (pointer?.id === event.pointerId) pointer = null;
  });
}
document.addEventListener('keydown', event => {
  if (surface.hidden || event.altKey || event.ctrlKey || event.metaKey) return;
  const offsets = {ArrowLeft: [-.16, 0], ArrowRight: [.16, 0], ArrowUp: [0, .16], ArrowDown: [0, -.16]};
  const offset = offsets[event.key];
  if (!offset) return;
  event.preventDefault();
  steerBy(...offset);
});
$('pathReset').onclick = () => {
  pointer = null;
  steer.tx = steer.ty = 0;
  steer.tz = 1;
};
syncPath();
reduced.addEventListener('change', event => setPaused(event.matches));

// Local-only imagery and portable visual snapshots.
const imageLayer=document.createElement('div');Object.assign(imageLayer.style,{position:'fixed',inset:'0',pointerEvents:'none',zIndex:'1',overflow:'hidden',mixBlendMode:'screen'});imageLayer.setAttribute('aria-hidden','true');dimensional.after(imageLayer);
const imageSlots=[0,1].map(()=>{const el=document.createElement('img');Object.assign(el.style,{position:'absolute',width:'100%',height:'100%',objectFit:'cover',opacity:'0',filter:'saturate(.65)',maskImage:'radial-gradient(ellipse,black 15%,transparent 85%)'});imageLayer.append(el);return el});
let imageUrls=[], imageSelection = 0, imageClock=0,imageIndex=0,ending=0,endingActive=false;
function clearImages(){imageSlots.forEach(el=>{el.removeAttribute('src');el.style.opacity='0'});imageUrls.forEach(u=>URL.revokeObjectURL(u));imageUrls=[];imageClock=0;imageIndex=0}
$('clearImages').onclick = () => {
  imageSelection++;
  clearImages();
  $('personalImages').value = '';
  $('imageStatus').textContent = '';
};
$('personalImages').onchange = async () => {
  const selection = ++imageSelection;
  clearImages();
  const files = Array.from($('personalImages').files)
    .filter(file => /^image\/(jpeg|png|webp|gif|avif|heic|heif)$/.test(file.type) && file.size <= 20_000_000)
    .slice(0, 12);
  $('imageStatus').textContent = 'Checking local images…';
  const urls = await Promise.all(files.map(file => new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => resolve(url);
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    probe.src = url;
  })));
  const decoded = urls.filter(Boolean);
  if (selection !== imageSelection) {
    decoded.forEach(url => URL.revokeObjectURL(url));
    return;
  }
  imageUrls = decoded;
  needsFrame = true;
  $('imageStatus').textContent = decoded.length ? decoded.length + ' local images ready.' : 'No supported images could be opened.';
};
function updateImagery(dt){if(endingActive)ending=Math.min(1,ending+dt/8);imageLayer.style.opacity=String(reduced.matches?0:1-ending);dimensional.style.opacity=canvas.style.opacity=String(1-ending*.9);if(!imageUrls.length||reduced.matches)return;imageClock+=dt;const cycle=24,phase=imageClock%cycle/cycle;imageIndex=Math.floor(imageClock/cycle)%imageUrls.length;const opacity=Number($('imagePresence').value)*(.45+energy*.55);for(let i=0;i<2;i++){const el=imageSlots[i],u=imageUrls[(imageIndex+i)%imageUrls.length];if(el.getAttribute('src')!==u)el.src=u;el.style.opacity=String(opacity*(i===0?Math.cos(phase*Math.PI/2)**2:Math.sin(phase*Math.PI/2)**2));}}
function resetEnding() {
  ending = 0;
  endingActive = false;
  needsFrame = true;
  $('preserve').hidden = true;
  $('journeyStatus').textContent = '';
}
audio.addEventListener('ended', () => {
  endingActive = $('gentleEnd').checked;
  if (endingActive && paused) ending = 1;
  needsFrame = true;
  $('status').textContent = 'Journey complete. You can save an imprint in Creative Studio.';
  $('journeyStatus').textContent = 'Journey complete.';
  $('preserve').hidden = false;
});
audio.addEventListener('play', resetEnding);
$('preserve').onclick = () => $('saveImprint').click();

const invitations = [...document.querySelectorAll('[data-world]')];
$('intention').addEventListener('input', () => {
  invitations.forEach(button => button.setAttribute('aria-pressed', 'false'));
});
for (const invitation of invitations) {
  invitation.onclick = () => {
    invitations.forEach(button => button.setAttribute('aria-pressed', String(button === invitation)));
    $('intention').value = invitation.textContent;
    $('evolve').checked = true;
    $('evolutionRate').value = invitation.dataset.pace || '20';
    $('palette').value = invitation.dataset.palette;
    $('renderer').value = invitation.dataset.world;
    $('renderer').onchange();
    seed = targetSeed = Math.random() * 100;
    needsFrame = true;
  };
}
$('controls').addEventListener('input', () => { needsFrame = true; });
$('intention').addEventListener('change',()=>{const v=$('intention').value.toLowerCase();const rules=[[/forest|garden|ocean|nature/,2],[/ancient|temple|desert|gold/,1],[/cosmic|space|star/,0],[/fire|volcan|ember/,3],[/dream|mystic|violet/,4],[/monochrome|obsidian|black/,5]];const match=rules.find(([re])=>re.test(v));if(match)$('palette').value=String(match[1]);$('status').textContent=match?'Intention matched to a cinematic palette.':'Intention saved in the current journey; no matching palette.'});
$('saveImprint').onclick=()=>{const data={version:1,kind:'resonance-imprint',seed,renderer:$('renderer').value,palette:Number($('palette').value),intensity:Number($('intensity').value),mode:$('mode').value,intention:$('intention').value.slice(0,240)};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='resonance-imprint.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)};
$('loadImprint').onchange=async()=>{try{const f=$('loadImprint').files[0];if(!f||f.size>16384)throw Error('Invalid imprint size');const d=JSON.parse(await f.text());if(d.version!==1||d.kind!=='resonance-imprint'||!Number.isFinite(d.seed)||d.seed<0||d.seed>100||!['classic','tunnel','sanctuary','architecture'].includes(d.renderer)||!Number.isInteger(d.palette)||d.palette<0||d.palette>5||!Number.isFinite(d.intensity)||d.intensity<.2||d.intensity>1.5||!Array.from($('mode').options).some(o=>o.value===d.mode)||typeof d.intention!=='string'||d.intention.length>240)throw Error('Unsupported imprint');seed=targetSeed=d.seed;$('renderer').value=d.renderer;$('renderer').onchange();$('palette').value=String(d.palette);$('intensity').value=String(d.intensity);$('mode').value=d.mode;$('intention').value=d.intention;$('evolve').checked=false;$('memoryStatus').textContent='Imprint restored; music and personal images remain separate.'}catch(e){$('memoryStatus').textContent=e.message}};
draw();
