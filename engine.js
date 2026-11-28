const $=id=>document.getElementById(id), canvas=$('world'), ctx=canvas.getContext('2d'), audio=$('audio');
const edges=[20,60,250,500,2000,4000,8000,20000], hues=[345,24,49,151,194,244,286], bands=Array(7).fill(.08);
let ac,analyser,bins,url,w,h,t=0,seed=Math.random()*100,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,energy=.08,baseline=.08,flux=0,lastBeat=-10,period=.6,bursts=[],previous=Array(7).fill(0),last=performance.now();
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
function resize(){const d=Math.min(devicePixelRatio||1,1.5);w=innerWidth;h=innerHeight;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)}resize();addEventListener('resize',resize);
function setup(){if(ac)return;ac=new (window.AudioContext||window.webkitAudioContext)();analyser=ac.createAnalyser();analyser.fftSize=4096;analyser.smoothingTimeConstant=.65;const source=ac.createMediaElementSource(audio);source.connect(analyser);analyser.connect(ac.destination);bins=new Uint8Array(analyser.frequencyBinCount)}
$('file').onchange=()=>{const f=$('file').files[0];if(!f)return;audio.pause();if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);audio.src=url;audio.load();$('status').textContent=f.name+' • tap Start journey';bursts=[];lastBeat=-10};
$('start').onclick=async()=>{if(!url){$('status').textContent='Choose an audio or video file first.';return}try{setup();await ac.resume();await audio.play();$('status').textContent='Journey in progress • media stays on your device'}catch(e){$('status').textContent='Playback failed: '+e.message}};
audio.addEventListener('play',()=>{try{setup();ac.resume().catch(()=>{})}catch(e){$('status').textContent=e.message}});
audio.addEventListener('error',()=>{$('status').textContent='This media could not be decoded. Try MP3, M4A, WAV or MP4 with audio.'});
$('variation').onclick=()=>{seed=Math.random()*100};
$('pause').textContent=paused?'Resume visuals':'Pause visuals';$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'Resume visuals':'Pause visuals'};
$('hide').onclick=()=>{$('controls').hidden=true;$('controls').style.display='none';$('show').hidden=false};$('show').onclick=()=>{$('controls').hidden=false;$('controls').style.display='grid';$('show').hidden=true};
function sample(lo,hi){const hz=ac.sampleRate/analyser.fftSize;let sum=0,n=0;for(let i=Math.max(1,Math.ceil(lo/hz));i<Math.min(bins.length,Math.ceil(hi/hz));i++){sum+=bins[i];n++}return sum/(255*Math.max(n,1))}
function color(i,l,a,shift=0){return 'hsla('+((hues[i]+shift+360)%360)+',90%,'+l+'%,'+clamp(a)+')'}
function draw(now=performance.now()){requestAnimationFrame(draw);const dt=clamp((now-last)/1000,0,.05);last=now;if(paused&&t>0)return;t+=paused?.001:dt;const active=analyser&&!audio.paused;let raw=edges.slice(0,7).map((_,i)=>.06+.035*Math.sin(t*.4+i));if(active){analyser.getByteFrequencyData(bins);raw=raw.map((_,i)=>sample(edges[i],edges[i+1]))}flux=raw.reduce((s,v,i)=>s+Math.max(0,v-previous[i]),0);previous=raw;for(let i=0;i<7;i++)bands[i]+=(raw[i]-bands[i])*(1-Math.exp(-dt*7));const e=bands.reduce((a,b)=>a+b,0)/7;energy+=(e-energy)*dt*4;baseline+=(e-baseline)*dt*.35;
if(active&&flux>.22&&t-lastBeat>.28){const gap=t-lastBeat;if(gap<1.5&&gap>.3)period=period*.8+gap*.2;lastBeat=t;bursts.push({time:t,band:raw.indexOf(Math.max(...raw)),power:clamp(flux)});if(bursts.length>12)bursts.shift()}
const k=+$('intensity').value,mode=$('mode').value,R=Math.min(w,h)*.46,anticipation=active&&t-lastBeat<period*1.5?Math.pow(clamp((t-lastBeat)/period),4):0;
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
draw();
