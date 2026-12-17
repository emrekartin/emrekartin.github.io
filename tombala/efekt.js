'use strict';
const Winter=(()=>{
  const paths={
    sound:'M3 9h4l5-4v14l-5-4H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
    mute:'M3 9h4l5-4v14l-5-4H3z M16 9l6 6 M22 9l-6 6',
    help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M9.5 9a2.6 2.6 0 1 1 4.4 1.9Q12 12 12 13.6 M12 17h.01',
    settings:'M10 2h4l.7 2.5 2.2 1.2 2.5-.6 2.1 3.7-1.9 1.9v2.6l1.9 1.9-2.1 3.7-2.5-.6-2.2 1.2L14 22h-4l-.7-2.5-2.2-1.2-2.5.6-2.1-3.7 1.9-1.9v-2.6L2.5 8.8l2.1-3.7 2.5.6 2.2-1.2z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
    plus:'M12 5v14 M5 12h14', close:'M6 6l12 12M6 18 18 6',ok:'M4 12l5 5L20 6',
    players:'M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2 M17 4a4 4 0 0 1 0 7 M19 14q3 1 3 5v2',
    create:'M12 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M1 20a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6z M18 6v8M14 10h8',
    join:'M13 3h6q2 0 2 2v14q0 2-2 2h-6 M2 12h13 M10 7l5 5-5 5',
    exit:'M10 3H5q-2 0-2 2v14q0 2 2 2h5 M9 12h13 M17 7l5 5-5 5',
    change:'M15 5l4 4 M4 16L17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z',
    bot:'M6 7h12a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3 M12 7V3M11 3h2 M8 12v2m8-2v2M1 12v3m22-3v3 M10 17h4',
    arrow:'M4 12h16m-6-6 6 6-6 6',chev:'M9 5l7 7-7 7',
    share:'M9 10l7-4m-7 8 7 4 M9 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 5a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M22 19a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
    copy:'M9 8h11v13H9zM15 5V3H4v13h2',send:'M3 3l18 9-18 9 3-9z M6 12h15',
    chat:'M8 18l-5 3 1-6a8 8 0 0 1-1-4C3 0 21 0 21 11q0 9-13 7z M8 11h.1m4 0h.1m4 0h.1',
    crown:'M4 16 2 6l6 5 4-8 4 8 6-5-2 10z M5 20h14',
    cup:'M6 3h12v5q0 7-6 7T6 8z M6 5H2q0 6 5 6m11-6h4q0 6-5 6 M12 15v5m-5 1h10',
    play:'M6 3v18l14-9z',pause:'M7 5v14m10-14v14',
    board:'M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18',
    home:'M2 11 12 3l10 8 M5 9v12h5v-7h4v7h5V9',
    full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
    bell:'M4 17q2-2 2-7a6 6 0 1 1 12 0q0 5 2 7H4 M10 20q2 3 4 0M12 2v2',
    star:'m12 2 2.9 6.4L22 9l-5.4 4.8 1.8 7L12 17l-6.4 3.8 1.8-7L2 9l7.1-.6z',
    snow:'M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3l3 3 3-3M9 21l3-3 3 3M4 10l3-1-1-4M18 19l-1-4 3-1M4 14l3 1-1 4M18 5l-1 4 3 1'
  };
  const icon=id=>`<svg class="ic" aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]||''}"/></svg>`;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let config={sound:true,music:false,voice:false,snow:!reduced};
  try{const p=JSON.parse(localStorage.getItem('kar.fx'));for(const k in config)if(typeof p?.[k]==='boolean')config[k]=p[k]}catch{}
  let context,beat=0;
  function wake(){
    try{
      if(!context)context=new AudioContext();
      if(context.state==='suspended')context.resume().catch(()=>{});
    }catch{}
  }
  function note(hz,duration,volume,delay=0,kind='sine'){
    if(!context||context.state!=='running'||!config.sound)return;
    const t=context.currentTime+delay,o=context.createOscillator(),g=context.createGain();
    o.type=kind;o.frequency.value=hz;o.connect(g);g.connect(context.destination);
    g.gain.setValueAtTime(.00001,t);
    g.gain.exponentialRampToValueAtTime(volume,t+.01);
    g.gain.exponentialRampToValueAtTime(.00001,t+duration);
    o.start(t);o.stop(t+duration+.02);
  }
  function fx(kind){
    const tune={tap:[650],hit:[740,988],wrong:[210,152],ball:[440,659],join:[523,784,1046],prize:[523,659,784,988,1046,1568]}[kind]||[];
    tune.forEach((n,i)=>{note(n,kind==='tap'?.095:.65,.12,i*.092);note(n*2.01,.24,.023,i*.092)});
  }
  setInterval(()=>{
    if(!config.music||!config.sound||document.hidden)return;
    const seq=[76,79,83,0,81,79,74,0,72,76,79,83,81,0,76,0,74,78,81,86,83,0,79,78,76,0,74,71,72,0,0,0];
    const hz=n=>440*2**((n-69)/12);
    const n=seq[beat%32];
    if(n)note(hz(n),1,.034);
    if(beat%4===0)note(hz([48,55,53,48,50,55,52,48][beat%32/4]),1.6,.045,0,'triangle');
    beat++;
  },330);
  function announce(n){
    if(!config.sound||!config.voice||!window.speechSynthesis)return;
    speechSynthesis.cancel();
    const phrase=new SpeechSynthesisUtterance(String(n));
    phrase.lang='tr-TR';phrase.rate=.92;speechSynthesis.speak(phrase);
  }
  function toggle(k){
    if(!Object.hasOwn(config,k))return;
    config[k]=!config[k];
    try{localStorage.setItem('kar.fx',JSON.stringify(config))}catch{}
    if(!config.voice||!config.sound)window.speechSynthesis?.cancel();
    if(k==='snow')snow();
  }
  const canvas=document.getElementById('snow'),c=canvas.getContext('2d'),party=document.getElementById('party'),p=party.getContext('2d');
  let width,height,flakes=[],snowFrame,prev=0;
  function resize(){
    width=innerWidth;height=innerHeight;
    canvas.width=party.width=width;canvas.height=party.height=height;
    flakes=Array.from({length:Math.min(160,Math.round(width/8))},()=>({x:Math.random()*width,y:Math.random()*height,r:.6+Math.random()**2*2.3,d:Math.random()*6}));
  }
  function snow(time=0){
    cancelAnimationFrame(snowFrame);
    if(!config.snow){c.clearRect(0,0,width,height);return}
    snowFrame=requestAnimationFrame(snow);
    if(time-prev<32)return;
    const dt=Math.min(65,time-prev)/1000;prev=time;
    c.clearRect(0,0,width,height);
    for(const f of flakes){
      f.y+=dt*(10+12*f.r);f.x+=dt*(8+Math.sin(time*.001+f.d)*15);
      if(f.y>height+5){f.y=-5;f.x=Math.random()*width}
      if(f.x>width+5)f.x=-3;
      c.fillStyle='rgba(240,250,255,'+(.22+f.r*.14)+')';
      c.beginPath();c.arc(f.x,f.y,f.r,0,Math.PI*2);c.fill();
    }
  }
  let burstFrame;
  function celebrate(){
    if(reduced)return;
    cancelAnimationFrame(burstFrame);
    const pieces=Array.from({length:145},(_,i)=>({x:i%2?0:width,y:height*.77,
      vx:(i%2?1:-1)*width*(Math.random()*.65+.12),vy:-height*(.6+Math.random()*.88),r:Math.random()*6,col:['#fff5be','#ffd14e','#ef344c','#53f0c6','#86d9ff'][i%5]}));
    const start=performance.now();
    function draw(time){
      const t=(time-start)/1000;
      p.clearRect(0,0,width,height);
      if(t>3)return;
      for(const b of pieces){
        p.save();p.translate(b.x+b.vx*(1-Math.exp(-1.3*t)),b.y+b.vy*t+height*.55*t*t);
        p.rotate(b.r+6*t);p.fillStyle=b.col;p.fillRect(-4,-5,8*Math.sin(b.r+10*t),11);p.restore();
      }
      burstFrame=requestAnimationFrame(draw);
    }
    burstFrame=requestAnimationFrame(draw);
  }
  resize();snow();
  // Celebrate the change of year in the device's local time, even during a round.
  let year=new Date().getFullYear();
  function midnight(){
    const now=new Date(),target=new Date(year+1,0,1);
    const left=Math.ceil((target-now)/1000);
    if(left>10)return;
    const display=document.getElementById('midnight');
    display.hidden=false;
    if(left>0){
      display.textContent=left;
      note(660,.45,.12);
    }else{
      year=now.getFullYear();
      display.textContent='Mutlu yıllar! '+year;
      celebrate();fx('prize');
      setTimeout(()=>display.hidden=true,4500);
    }
  }
  setInterval(midnight,1000);
  window.addEventListener('resize',resize);
  window.addEventListener('pointerdown',wake,{passive:true});
  window.addEventListener('keydown',wake);
  return {icon,config,toggle,fx,celebrate,announce};
})();
