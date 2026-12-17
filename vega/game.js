'use strict';
(()=>{
  const {W,H,WAVES,MAX_LEVEL,COOLDOWN,guns,sites,species,stats,clamp,Battle,fresh}=Vega;
  const $=s=>document.querySelector(s);
  const map=$('#map'), canvas=$('#world'), deck=$('#deck'), prompt=$('#prompt'), inspector=$('#inspector');
  const tip=$('#tip'), notice=$('#notice'), start=$('#start'), strike=$('#strike');
  const shade=$('#shade'), dialog=$('#dialog'), game=$('#game');
  const portrait=matchMedia('(max-aspect-ratio:4/5)');
  const icon=id=>`<svg aria-hidden="true"><use href="#${id}"/></svg>`;
  const price=n=>`<span class="cost">${icon('credit')}${n}</span>`;
  const upper=t=>t.toLocaleUpperCase('tr-TR');
  const number=n=>String(n).padStart(2,'0');
  const read=(key,init)=>{
    try{return JSON.parse(localStorage.getItem('vega.1.'+key))??init}catch{return init}
  };
  function write(key,value){
    try{localStorage.setItem('vega.1.'+key,JSON.stringify(value))}catch{/* Private mode still supports the current session. */}
  }
  const ui={selected:-1,build:-1,hover:-1,aiming:false,pointer:null,shake:read('shake',true)};
  const cards=[], pads=[], foes=[];
  let speed=1, mode='', volume=read('sound',.48), best=read('best',0);
  if(!Number.isFinite(volume)||volume<0||volume>1)volume=.48;
  if(!Number.isInteger(best)||best<0||best>WAVES)best=0;
  let lastSave=read('save',null), b, art, view, noticeTimer, previous=0, accumulator=0;
  let sound,noise,lastAttack=0;
  function unlock(){
    if(!window.AudioContext)return;
    if(!sound){
      sound=new AudioContext();
      noise=sound.createBuffer(1,Math.floor(sound.sampleRate*.4),sound.sampleRate);
      const data=noise.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
    }
    if(sound.state==='suspended')sound.resume().catch(()=>{});
  }
  function tone(hz,end,length,power,wave='sine',delay=0){
    if(!volume || !sound || sound.state!=='running')return;
    const at=sound.currentTime+delay, gain=sound.createGain();
    let source;
    if(wave==='noise'){
      source=sound.createBufferSource();source.buffer=noise;
      const low=sound.createBiquadFilter();low.frequency.value=hz;
      source.connect(low);low.connect(gain);
    }else{
      source=sound.createOscillator();source.type=wave;
      source.frequency.setValueAtTime(hz,at);source.frequency.exponentialRampToValueAtTime(end,at+length);
      source.connect(gain);
    }
    gain.connect(sound.destination);
    gain.gain.setValueAtTime(.0001,at);
    gain.gain.exponentialRampToValueAtTime(volume*power,at+.008);
    gain.gain.exponentialRampToValueAtTime(.0001,at+length);
    source.start(at);source.stop(at+length);
  }
  function sfx(kind,d){
    if(kind==='fire'){
      if(performance.now()-lastAttack<54)return;lastAttack=performance.now();
      if(d.type===0)tone(760,130,.16,.079,'triangle');
      if(d.type===1)tone(1230,10,.28,.14,'noise');
      if(d.type===2){tone(930,80,.18,.038,'sawtooth');tone(2100,80,.08,.07,'noise')}
      if(d.type===3)tone(1030,94,.25,.065,'triangle');
    }
    if(kind==='boom'||kind==='orbital'){
      tone(530,50,.37,.32,'noise');tone(112,27,.38,.26);
      if(kind==='orbital')tone(1680,50,.63,.14,'sawtooth');
    }
    if(kind==='leak')tone(250,83,.47,.23,'triangle');
    if(kind==='build'){tone(468,680,.13,.2);tone(936,1100,.14,.1,'sine',.09)}
    if(kind==='sell')tone(640,310,.15,.12);
    if(kind==='start'){tone(204,232,.32,.18,'triangle');tone(355,471,.24,.14,'triangle',.14)}
    if(kind==='won'||kind==='clear')[392,494,587,784].forEach((v,i)=>tone(v,v,.3,.15,'sine',i*.095));
    if(kind==='lost')[311,220,155,110].forEach((v,i)=>tone(v,v*.8,.6,.22,'triangle',i*.16));
  }
  document.addEventListener('pointerdown',unlock,{passive:true});
  function save(){
    if(b.phase==='ready'){lastSave=b.checkpoint();write('save',lastSave)}
  }
  function notify(kind,data){
    view.fx(kind,data);
    sfx(kind,data);
    if(kind==='build'||kind==='sell')save();
    if(kind==='clear'||kind==='lost'||kind==='won'){
      const done=kind==='won'?WAVES:b.wave-1;
      best=Math.max(best,done);write('best',best);
      cancel();
      if(kind==='clear'){
        save();
        toast(`${number(done)}. akın tamamlandı  ·  +${data} kredi`+(done%10===0?'  ·  Üs onarıldı':''),2300);
      }else{
        if(kind==='won')write('save',null);
        show(kind);
      }
    }
  }
  function toast(text,ms=1800){
    clearTimeout(noticeTimer);notice.textContent=text;notice.hidden=false;
    noticeTimer=setTimeout(()=>notice.hidden=true,ms);
  }
  function hint(node,title,body){
    if(mode||ui.aiming||matchMedia('(hover: none)').matches)return;
    tip.innerHTML=`<strong>${title}</strong>${body}`;
    tip.hidden=false;
    const r=node.getBoundingClientRect();
    tip.style.left=clamp((r.left+r.right-tip.offsetWidth)/2,10,innerWidth-tip.offsetWidth-10)+'px';
    tip.style.top=(r.top-tip.offsetHeight-10)+'px';
  }
  function bindTip(node,title,copy){
    node.addEventListener('pointerenter',()=>hint(node,title,copy));
    node.addEventListener('pointerleave',()=>tip.hidden=true);
    node.addEventListener('pointerdown',()=>tip.hidden=true);
  }
  function resize(){
    const ww=game.clientWidth,hh=game.clientHeight;
    const deckTop=deck.getBoundingClientRect().top;
    let width=Math.min(ww,hh*2.13),height=clamp(hh,width/1.97,width/1.54);
    let left=(ww-width)/2,top=(hh-height)*.49;
    if(portrait.matches){
      const hud=$('.readout').getBoundingClientRect().bottom;
      const available=deckTop-hud;
      width=ww*1.05;
      height=Math.min(ww*.75,available);
      left=-ww*.012;
      top=hud+(available-height)*.34;
      $('#roster').style.top=(top+height*.94+deckTop)/2+'px';
    }else{
      // Keep the lowest pad clear of the cards on short landscape screens.
      const lowest=Math.max(...sites.map(([,y])=>y))/H;
      top=Math.min(top,deckTop-height*(lowest+.054)-4);
    }
    map.style.width=width+'px';map.style.height=height+'px';
    map.style.left=left+'px';map.style.top=top+'px';
    const density=Math.min(devicePixelRatio||1,2,2450/width);
    canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
    tip.hidden=true;
    if(!inspector.hidden)positionInspector();
  }
  function setup(){
    species.forEach(({name},type)=>{
      const el=document.createElement('div');
      el.innerHTML=`<canvas></canvas><b></b><span>${name}</span>`;
      VegaArt.card(el.querySelector('canvas'),art.enemies[type]);
      $('#roster div').append(el);foes.push(el);
    });
    guns.forEach((g,type)=>{
      const el=document.createElement('button');
      el.className='card';el.style.setProperty('--accent',g.color);
      el.setAttribute('aria-label',g.name+' kulesi, '+g.cost+' kredi');
      el.innerHTML=`<canvas></canvas><kbd>${type+1}</kbd><strong>${upper(g.name)}</strong>${price(g.cost)}`;
      VegaArt.card(el.querySelector('canvas'),art.turrets[type]);
      el.onclick=()=>choose(type);
      bindTip(el,g.name,g.info+`<br>Hasar ${g.damage} · Menzil ${g.range}`);
      deck.append(el);cards.push(el);
    });
    sites.forEach(([x,y],index)=>{
      const el=document.createElement('button');el.className='site';
      el.style.left=x/W*100+'%';el.style.top=y/H*100+'%';
      el.onpointerenter=e=>{if(e.pointerType!=='touch')ui.hover=index};
      el.onpointerleave=()=>{if(ui.hover===index)ui.hover=-1};
      el.onclick=()=>siteClick(index);
      pads.push(el);$('#sites').append(el);
    });
    bindTip(strike,'Yörünge atışı','Bir bölgedeki düşmanlara ağır hasar verir. Savaş sırasında hedefi haritadan seç. 24 saniyede yenilenir.');
    window.addEventListener('resize',resize);
    resize();
  }
  function reset(saveData=fresh()){
    b=new Battle(saveData,notify);
    view.clear();speed=1;accumulator=0;notice.hidden=true;
    cancel();save();sync();hide();
  }
  function cancel(){
    ui.selected=-1;ui.build=-1;ui.aiming=false;
    inspector.hidden=true;tip.hidden=true;prompt.hidden=true;
    deck.classList.remove('covered');
    game.classList.remove('aiming','choosing');
    for(const el of cards){el.classList.remove('chosen');el.setAttribute('aria-pressed','false')}
    strike.setAttribute('aria-pressed','false');
  }
  function instruction(text){
    notice.hidden=true;prompt.hidden=false;prompt.querySelector('span').textContent=text;
  }
  function choose(type){
    if(mode)return;
    if(ui.build===type){cancel();return}
    if(b.money<guns[type].cost){toast('Bu kule için '+(guns[type].cost-b.money)+' kredi daha gerekiyor.');return}
    if(ui.selected>=0&&!b.towers[ui.selected]){
      b.buy(ui.selected,type);cancel();sync();return;
    }
    if(b.towers.every(Boolean)){toast('Tüm noktalar dolu. Bir kuleyi yükseltebilir veya satabilirsin.');return}
    cancel();ui.build=type;
    cards[type].classList.add('chosen');cards[type].setAttribute('aria-pressed','true');
    instruction(guns[type].name+' için bir + noktası seç');
  }
  function siteClick(index){
    if(mode)return;
    if(ui.selected===index){cancel();return}
    if(ui.build>=0 && !b.towers[index]){
      b.buy(index,ui.build);cancel();sync();return;
    }
    cancel();ui.selected=index;
    if(b.towers[index])inspect();
    else{
      instruction('Bu noktaya kurmak için bir kule seç');
      game.classList.add('choosing');
    }
  }
  function positionInspector(){
    const w=inspector.offsetWidth,h=inspector.offsetHeight;
    deck.classList.remove('covered');
    if(portrait.matches){
      const low=Math.max(...pads.map(p=>p.getBoundingClientRect().bottom));
      const aboveDeck=deck.getBoundingClientRect().top-h-8;
      const aboveControls=Math.min(strike.getBoundingClientRect().top,start.getBoundingClientRect().top)-h-8;
      const coversDeck=aboveDeck<low+6;
      deck.classList.toggle('covered',coversDeck);
      inspector.style.top=(coversDeck?Math.min(aboveControls,(aboveControls+low)/2):aboveDeck)+'px';
      inspector.style.left=(game.clientWidth-w)/2+'px';
      return;
    }
    const r=pads[ui.selected].getBoundingClientRect();
    const top=clamp((r.top+r.bottom-h)/2,8,innerHeight-h-8);
    const left=innerWidth-r.right>=r.left?r.right+6:r.left-w-6;
    inspector.style.top=top+'px';inspector.style.left=clamp(left,6,innerWidth-w-6)+'px';
  }
  function inspect(){
    const t=b.towers[ui.selected],g=guns[t.type],next=t.cost?stats(t.type,t.level+1):null;
    const rate=time=>(1/time).toFixed(2).replace('.',',');
    const stat=(name,value,after)=>`<span>${name}<b>${value}${next?`<em> → ${after}</em>`:''}</b></span>`;
    inspector.hidden=false;
    inspector.innerHTML=`
      <button class="close" aria-label="Kapat">${icon('cross')}</button>
      <span class="level" style="color:${g.color}">SEVİYE ${t.level} / ${MAX_LEVEL}</span>
      <h2>${upper(g.name)}</h2><p>${g.info}</p>
      <div class="stats">
        ${stat('Hasar',t.damage,next?.damage)}
        ${stat('Menzil',t.range,next?.range)}
        ${stat('Atış/sn',rate(t.time),next&&rate(next.time))}
      </div>
      <button id="upgrade" class="primary" ${!next||t.cost>b.money?'disabled':''}>${next?'YÜKSELT '+price(t.cost):'EN YÜKSEK SEVİYE'}</button>
      <button id="sell" class="secondary">SAT ${price(t.refund)}</button>`;
    inspector.querySelector('.close').onclick=cancel;
    $('#upgrade').onclick=()=>{
      if(b.upgrade(ui.selected)){inspect();sync()}
    };
    $('#sell').onclick=()=>{b.sell(ui.selected);cancel();sync()};
    positionInspector();
  }
  function ability(){
    if(mode)return;
    if(ui.aiming){cancel();return}
    if(b.phase!=='running'){toast('Yörünge atışını akın sırasında kullanabilirsin.');return}
    if(b.cooldown>0){toast('Atış '+Math.ceil(b.cooldown)+' saniye içinde hazır olacak.');return}
    cancel();ui.aiming=true;ui.hover=-1;game.classList.add('aiming');
    strike.setAttribute('aria-pressed','true');
    instruction('Vurmak istediğin bölgeyi seç');
  }
  function launch(){
    if(mode||b.phase!=='ready')return;
    save();cancel();notice.hidden=true;b.start();sync();
    if(b.wave%10===0)toast('Kraliçe yaklaşıyor!');
  }
  function pointer(e){
    const r=canvas.getBoundingClientRect();
    return {x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};
  }
  canvas.onpointermove=e=>{ui.pointer=pointer(e)};
  canvas.onpointerleave=()=>{ui.pointer=null};
  canvas.onclick=e=>{
    if(mode)return;
    const {x,y}=pointer(e);
    if(ui.aiming){b.orbital(x,y);cancel();sync();return}
    cancel();
  };
  game.addEventListener('click',e=>{if(e.target===game && !mode)cancel()});
  game.oncontextmenu=e=>{e.preventDefault();if(!mode)cancel()};
  prompt.querySelector('button').onclick=cancel;
  function changeSpeed(){
    speed=speed===3?1:speed+1;
    $('#speed b').textContent=speed+'x';
  }
  $('#speed').onclick=changeSpeed;
  $('#pauseBtn').onclick=()=>show('pause');
  $('#settingsBtn').onclick=()=>show('settings');
  strike.onclick=ability;start.onclick=launch;
  function change(node,text){if(node.textContent!==String(text))node.textContent=text}
  let stamp='',rosterStamp='';
  function updateRoster(left){
    const key=b.wave+'-'+b.phase+'-'+left;
    if(key===rosterStamp)return;
    rosterStamp=key;
    const counts=species.map(()=>0);
    for(const type of b.queue)counts[type]++;
    for(const e of b.enemies)counts[e.type]++;
    foes.forEach((el,i)=>{
      el.hidden=counts[i]===0;
      change(el.querySelector('b'),'×'+counts[i]);
    });
    change($('#rosterTitle'),b.phase==='ready'?'AKINDAKİ DÜŞMANLAR':'KALAN DÜŞMANLAR');
  }
  function sync(){
    const key=[b.wave,b.hp,b.money,b.phase,b.enemies.length,b.queue.length,Math.ceil(b.cooldown*10),speed,ui.aiming,b.towers.map(t=>t?t.type+'-'+t.level:'').join('.')].join('|');
    if(stamp===key)return;stamp=key;
    change($('#waveNo'),number(b.wave));change($('#lifeNo'),b.hp);
    $('.meter.life').classList.toggle('danger',b.hp<6);
    change($('#balance'),b.money.toLocaleString('tr-TR'));change($('#speed b'),speed+'x');
    cards.forEach((el,i)=>el.classList.toggle('poor',b.money<guns[i].cost));
    pads.forEach((el,i)=>{
      const t=b.towers[i];el.classList.toggle('built',!!t);
      el.setAttribute('aria-label',t?guns[t.type].name+' kulesi, seviye '+t.level:'Boş inşa noktası '+(i+1));
    });
    if(!inspector.hidden){
      const t=b.towers[ui.selected];$('#upgrade').disabled=!t.cost||t.cost>b.money;
    }
    const left=b.enemies.length+b.queue.length;
    updateRoster(left);
    start.disabled=b.phase!=='ready';
    change($('#start strong'),start.disabled?'KALAN DÜŞMAN  ·  '+left:'AKINI BAŞLAT');
    change($('#incoming'),b.wave%10===0&&b.phase==='ready'?'KRALİÇE AKINI':'');
    $('#progress').style.width=(1-left/b.total)*100+'%';
    strike.style.setProperty('--charge',(1-b.cooldown/COOLDOWN)*100+'%');
    strike.classList.toggle('charging',b.cooldown>0);
    change($('#cooldown'),b.cooldown>0?Math.ceil(b.cooldown):'');
    change($('#strikeStatus'),ui.aiming?'HEDEF SEÇ':b.cooldown>0?'DOLUYOR':'HAZIR');
  }
  function hide(){
    mode='';shade.hidden=true;previous=performance.now();
    game.querySelectorAll('header,footer,#sites').forEach(n=>n.inert=false);
    dialog.innerHTML='';
  }
  function show(which){
    cancel();mode=which;shade.hidden=false;
    game.querySelectorAll('header,footer,#sites').forEach(n=>n.inert=true);
    const lost=mode==='lost',ended=mode==='won'||lost;
    const names={pause:'DURAKLATILDI',settings:'AYARLAR',help:'NASIL OYNANIR?',reset:'YENİ OYUN',lost:'ÜS DÜŞTÜ',won:'ZAFER'};
    const button=(label,action,main=false)=>`<button data-act="${action}" class="${main?'primary':'secondary'}">${label}</button>`;
    let content=`<small>VEGA &nbsp; / &nbsp; AKIN ${number(b.wave)}</small><h2 id="dialogTitle">${names[mode]}</h2>`;
    if(!ended)content+=`<button data-act="close" class="close" aria-label="Kapat">${icon('cross')}</button>`;
    if(mode==='pause'){
      content+=`<p>Yok edilen düşman ${b.kills} &nbsp; · &nbsp; Rekor ${best} akın</p>`+button('DEVAM ET','close',true)+button('AYARLAR','settings')+button('NASIL OYNANIR?','help')+button('YENİ OYUN','reset');
    }else if(mode==='settings'){
      content+=`<label>Ses seviyesi<input id="volume" type="range" min="0" max="100" value="${volume*100}"></label>
        <label>Ekran sarsıntısı<input id="shake" type="checkbox" ${ui.shake?'checked':''}></label>`;
      if(document.fullscreenEnabled)content+=button(document.fullscreenElement?'TAM EKRANDAN ÇIK':'TAM EKRAN','full');
      content+=button('NASIL OYNANIR?','help')+button('YENİ OYUN','reset')+button('OYUNA DÖN','close',true);
    }else if(mode==='help'){
      content+=`<div class="help">
        <p>Üssünü <b>50 akın</b> boyunca koru. Her 10. akında Kraliçe gelir. Onu atlattığında üssün 3 can kazanır.</p>
        <p>Bir <b>kule kartı</b> ve bir <b>+</b> noktası seç. Kurulu kuleye dokunarak onu yükselt veya değerinin %70’ine sat.</p>
        <p><b>Akını Başlat</b> ile savaşa gir. Kuleler kara ve hava hedeflerine otomatik ateş eder. <b>Yörünge Atışı</b> düğmesine veya <b>Q</b> tuşuna bas, ardından haritada hedefini seç.</p>
        <p><b>1–4</b> Kule seç &nbsp; · &nbsp; <b>H</b> Hız &nbsp; · &nbsp; <b>Esc</b> İptal<br><b>Boşluk</b> Başlat veya duraklat</p>
        <p>İlerleme her akının başında bu tarayıcıya kaydedilir.</p></div>`+button('OYUNA DÖN','close',true);
    }else if(mode==='reset'){
      content+=`<p>Mevcut savunman silinecek ve ilk akına döneceksin.</p>`+button('BAŞTAN BAŞLA','new',true)+button('VAZGEÇ','pause');
    }else{
      content+=`<p>${lost?'Düşmanlar üs kalkanını aştı.':'50 akını da atlattın. Vega güvende!'}<br>Yok edilen düşman ${b.kills} &nbsp; · &nbsp; Rekor ${best} akın</p>`;
      if(lost)content+=button('AKINI TEKRARLA','retry',true);
      content+=button('YENİ OYUN','new',!lost);
    }
    dialog.innerHTML=content;
    if(which==='settings'){
      $('#volume').oninput=e=>{volume=e.target.value/100;write('sound',volume)};
      $('#volume').onchange=()=>tone(665,820,.13,.18);
      $('#shake').onchange=e=>{ui.shake=e.target.checked;write('shake',ui.shake)};
    }
    dialog.querySelector('.primary').focus({preventScroll:true});
  }
  dialog.onclick=async e=>{
    const action=e.target.closest('button')?.dataset.act;
    if(!action)return;
    if(action==='close')hide();
    else if(action==='new')reset();
    else if(action==='retry')reset(lastSave);
    else if(action==='full'){
      try{
        if(document.fullscreenElement)await document.exitFullscreen();
        else await document.documentElement.requestFullscreen();
        show('settings');
      }catch{e.target.textContent='Tam ekran kullanılamıyor'}
    }else show(action);
  };
  shade.onclick=e=>{if(e.target===shade && !['lost','won'].includes(mode))hide()};
  window.addEventListener('keydown',e=>{
    if(!b||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
    unlock();
    if(mode){
      if(['lost','won'].includes(mode))return;
      if(e.code==='Escape'||(e.code==='Space'&&mode==='pause')){e.preventDefault();hide()}
      return;
    }
    if(e.code==='Escape'){
      if(ui.selected!==-1||ui.build!==-1||ui.aiming)cancel();
      else show('pause');
    }
    if(e.code==='Space'){e.preventDefault();b.phase==='ready'?launch():show('pause')}
    if(e.code==='KeyH')changeSpeed();
    if(e.code==='KeyQ')ability();
    if(/^Digit[1-4]$/.test(e.code))choose(Number(e.code.slice(-1))-1);
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden && !mode && b?.phase==='running')show('pause');
  });
  function frame(now){
    const dt=Math.min(.1,Math.max(0,(now-previous)/1000));previous=now;
    if(!mode){
      const period=b.phase==='running'?dt*speed:dt;
      accumulator+=period;
      while(accumulator>=1/60){b.step(1/60);accumulator-=1/60}
      sync();view.draw(b,ui,period);
    }else view.draw(b,ui,0);
    requestAnimationFrame(frame);
  }
  VegaArt.assets().then(loaded=>{
    art=loaded;view=VegaArt.renderer(canvas,art);
    setup();reset(Vega.validCheckpoint(lastSave)?lastSave:fresh());
    view.draw(b,ui,0);$('#loader').hidden=true;
    requestAnimationFrame(frame);
  }).catch(err=>{
    console.error(err);$('#loader span').textContent='Görseller yüklenemedi. Oyun dosyalarını kontrol et.';
  });
})();
