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
  journeyPhase = sectionEnergy = 0;
  $('exitFromControls').hidden = false;
  setImmersive(true);
};
audio.addEventListener('play', enableAnalysis);
audio.addEventListener('error',()=>{$('status').textContent='This media could not be decoded. Try MP3, M4A, WAV or MP4 with audio.'});
$('variation').onclick=()=>{seed=Math.random()*100; needsFrame=true; $('status').textContent='New visual variation generated';};
function setPaused(value) {
  paused = value;
  needsFrame = true;
  $('pause').textContent = paused ? 'Resume visuals' : 'Pause visuals';
  syncPath();
}

function setImmersive(immersive) {
  needsFrame = true;
  $('controls').hidden = immersive;
  $('journeyBar').hidden = !immersive;
  document.body.classList.toggle('immersive', immersive);
  if (immersive && !gpu && $('renderer').value !== 'classic') $('renderer').onchange();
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
function smoothstep(min, max, value) {
  const fraction = clamp((value - min) / (max - min));
  return fraction * fraction * (3 - 2 * fraction);
}

function draw(now=performance.now()){
requestAnimationFrame(draw);
const elapsed = (now-last)/1000;
if (document.hidden || ((paused || ending >= 1 || !$('controls').hidden) && !needsFrame)) {
  last = now;
  return;
}
if (elapsed < 1/30 && !needsFrame) return;
const dt = paused ? 0 : clamp(elapsed,0,.1);
last = now;
needsFrame = false;
if (gpu && $('renderer').value !== 'classic' && !paused && elapsed < .25) adaptQuality(elapsed);
t += dt;
updatePath(dt);
updateImagery(dt);
const active = analyser && !audio.paused;
let raw = edges.slice(0, 7).map((_, i) => .06 + .035 * Math.sin(t * .4 + i));
if (active) {
  analyser.getByteFrequencyData(bins);
  raw = raw.map((_, i) => sample(edges[i], edges[i + 1]));
}
flux = raw.reduce((sum, value, i) => sum + Math.max(0, value - previous[i]), 0);
previous = raw;
for (let i = 0; i < 7; i++) bands[i] += (raw[i] - bands[i]) * (1 - Math.exp(-dt * 7));
const mean = bands.reduce((sum, band) => sum + band, 0) / 7;
energy += (mean - energy) * dt * 4;
baseline += (mean - baseline) * dt * .35;
life += (clamp(energy * 1.8 + Math.max(0, mean - baseline) * 2) - life) * dt * .7;
const growing = $('evolve').checked && !reduced.matches;
const rise = active ? clamp((mean - baseline) * 5 + (bands[0] + bands[1]) * .45) : 0;
sectionEnergy += (rise - sectionEnergy) * (1 - Math.exp(-dt * (rise > sectionEnergy ? 2 : .65)));
if (growing && !endingActive) {
  const pace = Number($('evolutionRate').value);
  journeyPhase += dt * (1 + sectionEnergy * .85) / (pace * 4);
}
const arc = journeyPhase % 1;
const opening = smoothstep(.02, .30, arc) * (1 - smoothstep(.68, .98, arc));
const flowering = smoothstep(.25, .53, arc) * (1 - smoothstep(.63, .89, arc));
const root = growing ? opening * (1 - ending) : 0;
const bloom = growing ? flowering * (1 - ending) : 0;
travelClock += dt * (.35 + life * 1.1 + bloom * .62);
if(active&&flux>.22&&t-lastBeat>.28){const gap=t-lastBeat;if(gap<1.5&&gap>.3)period=period*.8+gap*.2;lastBeat=t;bursts.push({time:t,band:raw.indexOf(Math.max(...raw)),power:clamp(flux)});if(bursts.length>12)bursts.shift()}
const k=+$('intensity').value,mode=$('mode').value,R=Math.min(w,h)*.46,anticipation=active&&t-lastBeat<period*1.5?Math.pow(clamp((t-lastBeat)/period),4):0;
if($('renderer').value!=='classic'&&gpu){drawDimension(dt, root, bloom);return;}
ctx.fillStyle='#050610';ctx.fillRect(0,0,w,h);ctx.save();ctx.translate(w/2,h/2);ctx.scale(1 + root * .13, 1 + root * .13);
for(let i=0;i<7;i++){const a=i*6.283/7+t*.06+seed, x=Math.cos(a)*R*.42,y=Math.sin(a)*R*.42;const g=ctx.createRadialGradient(x,y,0,x,y,R*(.65+bands[i]));g.addColorStop(0,color(i,48,(.04+bands[i]*.32)*k));g.addColorStop(1,color(i,15,0));ctx.fillStyle=g;ctx.fillRect(-w/2,-h/2,w,h)}
ctx.globalCompositeOperation='lighter';
const symmetry=mode==='Sacred Geometry'?12:mode==='Meditation'?6:8+Math.floor(seed%5),speed=mode==='Meditation'?.045:.12;
for(let i=0;i<7;i++){const b=bands[i],n=symmetry,rad=R*(.16+i*.105)*(1+b*.25+anticipation*.025);ctx.strokeStyle=color(i,55+b*25,(.14+b*.6)*k);ctx.lineWidth=.6+b*1.5;ctx.shadowColor=color(i,65,.8);ctx.shadowBlur=5+b*16;
for(let j=0;j<n;j++){const a=j*6.283/n+(t*speed+bloom*.4)*(i%2?1:-1)+seed;ctx.beginPath();if(mode==='Cymatic Immersion'){for(let q=0;q<=100;q++){const z=q*6.283/100,r=rad*(1+.18*Math.cos(z*n+a)+.07*Math.sin(z*(i+3)));const x=Math.cos(z)*r,y=Math.sin(z)*r;q?ctx.lineTo(x,y):ctx.moveTo(x,y)}}else if((i+Math.floor(seed))%3===0){for(let q=0;q<=6;q++){const z=a+q*Math.PI/3,x=Math.cos(z)*rad+Math.cos(a)*rad*.36,y=Math.sin(z)*rad+Math.sin(a)*rad*.36;q?ctx.lineTo(x,y):ctx.moveTo(x,y)}}else{ctx.ellipse(Math.cos(a)*rad*.46,Math.sin(a)*rad*.46,rad,rad*(.25+b*.5),a,0,6.283)}ctx.stroke();if(mode==='Cymatic Immersion')break}}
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
let gpu=null,worldMorph=1,life=0,travelClock=0;
let journeyPhase = 0, sectionEnergy = 0;
function randomizeWorld() {
  const worlds = ['tunnel', 'sanctuary', 'architecture'];
  const options = worlds.filter(world => world !== $('renderer').value);
  $('renderer').value = options[Math.floor(Math.random() * options.length)];
  $('renderer').onchange();
  // Keep playback and the journey clock intact, even if GPU initialization falls back.
  seed = (seed + 25 + Math.random() * 50) % 100;
  needsFrame = true;
  if ($('renderer').value !== 'classic') $('status').textContent = 'New visual world generated.';
}
$('randomize').onclick = $('randomizeNow').onclick = randomizeWorld;
function initDimension(){
 const gl=dimensional.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL unavailable');
 const compile=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
 const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,'attribute vec2 pos;void main(){gl_Position=vec4(pos,0.,1.);}'));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 res, steer;
uniform float time, energy, seed, mode, mid, pulse, life, travelClock, palette, gesture, gestureAge, zoom, growth, blossom, unfold;
uniform vec3 low, high;

mat2 rot(float angle) {
  float s = sin(angle), c = cos(angle);
  return mat2(c, -s, s, c);
}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 19.19);
  return fract((q.x + q.y) * q.z);
}

float portal(vec3 p) {
  float bay = floor((p.z + 1.6) / 5.8);
  float z = mod(p.z + 1.6, 5.8) - 2.9;
  float phase = seed * .19 + bay * .61;
  vec2 xy = p.xy - .22 * vec2(sin(bay * .8), cos(bay * .6));
  xy = rot((growth * .26 + blossom * .27) * sin(bay * .8 + z * .7 + seed)) * xy;
  float r = length(xy);
  float a = atan(xy.y, xy.x + .00001);
  float swell = life * .42 + low.x * .33;
  float petal = sin(a * 6. + phase + z * .35);
  float variation = .5 + .5 * sin(unfold + bay * .46);
  petal = mix(petal, sin(a * 9. - phase + z * .64), blossom * variation * .78);
  float bevel = cos(a * 12. - phase) * .10;
  float aperture = 1.32 + swell + growth * .32 + (.19 + blossom * .28) * petal + bevel;
  float rim = length(vec2((r - aperture) * .86, z * 1.5)) - .115;
  float outer = length(vec2(r - aperture - .38, z + .26)) - .047;
  float inner = length(vec2(r - aperture + .18, z - .12)) - .028;

  float channel = abs(sin(a * 6. + phase * .5 + z * .15));
  float arch = max((channel - .078) * max(r, .35), abs(z + (r - aperture) * .72) - .29);
  arch = max(arch, max(aperture - r, r - 4.45));

  float threads = abs(sin(a * 9. + p.z * .42 + phase)) * max(r, .35) * .22;
  float helix = length(vec2(r - (1.95 + .22 * cos(p.z * .60 + phase)), threads)) - .052;
  float crystal = max(abs(xy.x) * .82 + abs(xy.y) * .58 - (1.75 + swell), abs(z) * .75 - .52);
  crystal = max(crystal, -(abs(xy.x) * .82 + abs(xy.y) * .58 - 1.52 - swell));

  float tunnel = min(rim, min(helix, inner));
  float sanctuary = min(min(rim, outer), min(inner, arch));
  float architecture = min(crystal, min(arch, outer));
  float shape = mix(tunnel, sanctuary, clamp(mode, 0., 1.));
  shape = mix(shape, architecture, clamp(mode - 1., 0., 1.));
  // Reveal additional ribs by moving them into the aperture as the bloom opens.
  float petalTip = aperture + .37 + sin(a * 6. - phase * .5 + unfold) * .46;
  float crown = length(vec2(r - petalTip, z * 1.12 - .36 * petal)) - (.018 + blossom * .041);
  float stem = abs(sin(a * 3. + phase + z * .32)) * max(r, .5);
  float branch = max(stem - .06, abs(z + (r - aperture) * .58) - .08);
  branch = max(branch, max(aperture + .28 - r, r - 3.9));
  shape = min(shape, min(crown + (1. - blossom) * .31, branch + (1. - growth) * .24));
  return shape + .013 * sin(24. * xy.x) * sin(27. * xy.y) * sin(18. * z);
}

float stars(vec2 p) {
  vec2 cell = floor(p);
  float id = hash(cell);
  vec2 offset = vec2(hash(cell + 3.7), hash(cell + 7.1)) * .65 + .17;
  float star = 1. - smoothstep(.012, .12, length(fract(p) - offset));
  return star * pow(id, 15.);
}

void main() {
  vec2 uv = (2. * gl_FragCoord.xy - res) / res.y;
  float radius = length(uv);
  vec2 camera = .22 * vec2(sin(time * .27), cos(time * .20)) + steer * .64;
  vec3 ro = vec3(camera, travelClock);
  vec2 lens = rot(sin(time * .16 + seed) * .11) * uv;
  vec3 rd = normalize(vec3(lens - camera * .34, (1.55 - blossom * .18) * zoom));

  float depth = .04;
  float glow = 0.;
  float hit = 0.;
  for (int i = 0; i < 48; i++) {
    float d = portal(ro + rd * depth);
    glow += exp(-abs(d) * 13.) * exp(-depth * .09) * .077;
    if (d < .007) {
      hit = 1.;
      break;
    }
    if (depth > 20.) break;
    depth += max(.024, d * .73);
  }

  vec3 shadow = vec3(.025, .039, .091);
  vec3 glowColor = vec3(.42, .57, .98);
  vec3 metal = vec3(.96, .84, .63);
  if (palette > .5 && palette < 1.5) {
    shadow = vec3(.072, .032, .059);
    glowColor = vec3(.58, .34, .52);
    metal = vec3(1., .64, .27);
  } else if (palette < 2.5 && palette > 1.5) {
    shadow = vec3(.017, .074, .085);
    glowColor = vec3(.25, .69, .68);
    metal = vec3(.84, .91, .61);
  } else if (palette < 3.5 && palette > 2.5) {
    shadow = vec3(.094, .022, .028);
    glowColor = vec3(.78, .25, .23);
    metal = vec3(1., .74, .48);
  } else if (palette < 4.5 && palette > 3.5) {
    shadow = vec3(.057, .027, .10);
    glowColor = vec3(.57, .33, .81);
    metal = vec3(.99, .73, .55);
  } else if (palette > 4.5) {
    shadow = vec3(.045, .050, .068);
    glowColor = vec3(.44, .49, .62);
    metal = vec3(.97, .93, .85);
  }

  float horizon = exp(-length(lens + vec2(.04, -.12)) * (2.8 - life * .55));
  float spotlight = exp(-dot(lens, lens) * 21.);
  float haze = .65 + .35 * cos(lens.x * 8. + sin(lens.y * 7. + seed) * 1.5);
  float azimuth = atan(lens.y + .14, lens.x - .11 + .00001);
  float shafts = pow(.5 + .5 * sin(azimuth * 5. + seed * .13), 9.);
  shafts *= smoothstep(.09, .3, radius) * exp(-radius * 1.85);
  float dust = stars(lens * 34. + vec2(seed * .4, travelClock * .16));
  dust += stars(lens * 77. - vec2(travelClock * .08, seed * .13)) * (.23 + high.x * .53);
  vec3 color = shadow * (.23 + horizon * 2.65);
  color += glowColor * horizon * haze * (.16 + life * .34);
  color += glowColor * glow * (.16 + mid * .28 + energy * .28);
  color += metal * (spotlight * (.27 + .38 * life) + dust * .56);
  color += mix(glowColor, metal, .59) * shafts * (.13 + .60 * life + blossom * .63);

  if (hit > .5) {
    vec3 p = ro + rd * depth;
    vec2 e = vec2(.013, 0.);
    float base = portal(p);
    vec3 normal = normalize(vec3(portal(p + e.xyy), portal(p + e.yxy),
      portal(p + e.yyx)) - base + vec3(.00001));
    vec3 key = normalize(vec3(-.45, .74, -.6));
    float diffuse = max(0., dot(normal, key));
    float edge = pow(1. - clamp(dot(normal, -rd), 0., 1.), 2.2);
    float grain = hash(floor(p.xy * 82. + p.z * 12.));
    float filament = pow(.5 + .5 * sin(length(p.xy) * 58. + p.z * 13.), 9.);
    vec3 surface = shadow * (.42 + diffuse * 2.2 + grain * .38);
    surface += metal * (diffuse * diffuse * (.28 + low.y * .28) + filament * (.13 + high.y * .33));
    float trim = edge * (.10 + .90 * filament);
    surface += metal * trim * (.42 + high.z * .57 + blossom * .30);
    surface += glowColor * edge * (.20 + pulse * .14);
    color = mix(color, surface + color * .25, exp(-depth * .097));
  }

  float env = smoothstep(0., .65, gestureAge) * (1. - smoothstep(1.2, 4., gestureAge));
  if (gesture < .5) {
    color += metal * env * .42 * exp(-radius * radius * 1.8);
  } else if (gesture < 1.5) {
    color = color * (1. - env * .57) + dust * glowColor * env;
  } else if (gesture < 2.5) {
    color += glowColor * env * .36 * exp(-18. * abs(radius - gestureAge * .45));
  } else if (gesture < 3.5) {
    color *= 1. - env * .72;
  } else {
    color += metal * env * .25 * exp(-12. * abs(radius - .5 - gestureAge * .15));
  }

  color *= 1. - .47 * smoothstep(.42, 1.9, radius);
  color = 1. - exp(-color * 1.35);
  gl_FragColor = vec4(pow(color, vec3(.79)), 1.);
}
`));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));gl.useProgram(p);const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);const a=gl.getAttribLocation(p,'pos');gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,2,gl.FLOAT,false,0,0);const u={};for(const n of ['res','time','energy','seed','mode','low','high','mid','pulse','life','travelClock','palette','gesture','gestureAge','steer','zoom','growth','blossom','unfold'])u[n]=gl.getUniformLocation(p,n);return {gl,u};
}
function fallbackDimension(){needsFrame=true; $('renderer').value='classic';dimensional.style.display='none';canvas.style.visibility='visible';syncPath();}
dimensional.addEventListener('webglcontextlost',e=>{e.preventDefault();gpu=null;fallbackDimension();$('status').textContent='GPU context lost; classic renderer restored.'});
$('renderer').onchange=()=>{needsFrame=true;if($('renderer').value==='classic'){fallbackDimension();return}try{gpu=gpu||initDimension();dimensional.style.display='block';canvas.style.visibility='hidden';syncPath()}catch(e){fallbackDimension();$('status').textContent='GPU renderer unavailable; classic mode retained.'}};
function drawDimension(dt, growth, blossom){if(!gpu||$('renderer').value==='classic')return;const {gl,u}=gpu;const scale=Number($('quality').value)*adaptiveScale;const dw=Math.max(1,Math.floor(innerWidth*scale)),dh=Math.max(1,Math.floor(innerHeight*scale));if(dimensional.width!==dw||dimensional.height!==dh){dimensional.width=dw;dimensional.height=dh}gl.viewport(0,0,dw,dh);gl.uniform2f(u.res,dw,dh);gl.uniform1f(u.time,t);gl.uniform1f(u.energy,Math.min(.8,energy*Number($('intensity').value)));gl.uniform1f(u.seed,seed);const selected=$('renderer').selectedIndex-1;worldMorph=paused||!$('controls').hidden?selected:worldMorph+(selected-worldMorph)*(1-Math.exp(-dt*1.5));gl.uniform1f(u.mode,worldMorph);gl.uniform1f(u.life,life);gl.uniform1f(u.growth,growth);gl.uniform1f(u.blossom,blossom);gl.uniform1f(u.unfold,journeyPhase*2.39996%6.2831853);gl.uniform2f(u.steer,steer.x,steer.y);gl.uniform1f(u.zoom,steer.zoom);gl.uniform1f(u.gesture,gesture);gl.uniform1f(u.gestureAge,Math.min(5,t-gestureStart));gl.uniform1f(u.palette,Number($('palette').value));gl.uniform1f(u.travelClock,travelClock);gl.uniform1f(u.mid,bands[3]);gl.uniform1f(u.pulse,Math.exp(-Math.max(0,t-lastBeat)*3));gl.uniform3f(u.low,bands[0],bands[1],bands[2]);gl.uniform3f(u.high,bands[4],bands[5],bands[6]);gl.drawArrays(gl.TRIANGLES,0,3);}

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
    $('evolutionRate').value = invitation.dataset.pace || '7';
    $('palette').value = invitation.dataset.palette;
    $('renderer').value = invitation.dataset.world;
    $('renderer').onchange();
    seed = Math.random() * 100;
    needsFrame = true;
  };
}
$('controls').addEventListener('input', () => { needsFrame = true; });
$('intention').addEventListener('change',()=>{const v=$('intention').value.toLowerCase();const rules=[[/forest|garden|ocean|nature/,2],[/ancient|temple|desert|gold/,1],[/cosmic|space|star/,0],[/fire|volcan|ember/,3],[/dream|mystic|violet/,4],[/monochrome|obsidian|black/,5]];const match=rules.find(([re])=>re.test(v));if(match)$('palette').value=String(match[1]);$('status').textContent=match?'Intention matched to a cinematic palette.':'Intention saved in the current journey; no matching palette.'});
$('saveImprint').onclick=()=>{const data={version:1,kind:'resonance-imprint',seed,renderer:$('renderer').value,palette:Number($('palette').value),intensity:Number($('intensity').value),mode:$('mode').value,intention:$('intention').value.slice(0,240)};const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=u;a.download='resonance-imprint.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)};
$('loadImprint').onchange=async()=>{try{const f=$('loadImprint').files[0];if(!f||f.size>16384)throw Error('Invalid imprint size');const d=JSON.parse(await f.text());if(d.version!==1||d.kind!=='resonance-imprint'||!Number.isFinite(d.seed)||d.seed<0||d.seed>100||!['classic','tunnel','sanctuary','architecture'].includes(d.renderer)||!Number.isInteger(d.palette)||d.palette<0||d.palette>5||!Number.isFinite(d.intensity)||d.intensity<.2||d.intensity>1.5||!Array.from($('mode').options).some(o=>o.value===d.mode)||typeof d.intention!=='string'||d.intention.length>240)throw Error('Unsupported imprint');seed=d.seed;journeyPhase=sectionEnergy=0;$('renderer').value=d.renderer;$('renderer').onchange();$('palette').value=String(d.palette);$('intensity').value=String(d.intensity);$('mode').value=d.mode;$('intention').value=d.intention;$('evolve').checked=false;$('memoryStatus').textContent='Imprint restored; music and personal images remain separate.'}catch(e){$('memoryStatus').textContent=e.message}};
draw();
