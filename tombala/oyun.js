'use strict';
(()=>{
 const {Table,MAX,code,clean,random,lines,POINTS,AWARDS,range}=Tombala;
 const {icon:I,fx,config}=Winter;
 const $=s=>document.querySelector(s);
 const screen=$('#screen'),bar=$('#bar'),modal=$('#modal'),chat=$('#chat'),connection=$('#connection');
 const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const read=(key,defaultValue,store=localStorage)=>{try{return JSON.parse(store.getItem('tombala.'+key))??defaultValue}catch{return defaultValue}};
 function save(key,value,store=localStorage){
   try{if(value==null)store.removeItem('tombala.'+key);else store.setItem('tombala.'+key,JSON.stringify(value))}catch{}
 }
 const session=(k,v)=>save(k,v,sessionStorage);
 const faceNames=['Kardan Adam','Geyik','Tilki','Penguen','Kutup ayısı','Kurabiye','Kedi','Noel Baba'];
 const avatar=f=>`<i class="avatar" style="--x:${f%4*100/3}%;--y:${f>3?100:0}%" aria-hidden="true"></i>`;
 const btn=(act,text,cls='',attrs='')=>`<button type="button" data-act="${act}" class="${cls}" ${attrs}>${text}</button>`;
 const circle=(act,icon,label,more='')=>btn(act,I(icon),'round '+more,`title="${label}" aria-label="${label}"`);
 const safeFace=f=>Number.isInteger(f)&&f>=0&&f<8?f:0;
 const accents=['#cd213b','#00836b','#2266b2'];
 const profile={name:clean(read('name',''),16),face:safeFace(read('face',0))};
 const reactions=['👏','🥳','🎄','❤️','😂','🍀'];
 let net=null,s=null,me=null,local=false,dialog='',delta=0,toastTimer,cardTab=0,unread=false,roomToken='';
 const owner=()=>!!net?.table;
 const running=()=>s&&['play','last'].includes(s.phase);
 const scoreOrder=(a,b)=>b.score-a.score||b.best-a.best;
 const gameOrder=(a,b)=>b.rows-a.rows||b.best-a.best||b.score-a.score;
 function toast(text,duration=2400){
   const t=$('#toast');
   clearTimeout(toastTimer);t.textContent=text;t.hidden=false;
   toastTimer=setTimeout(()=>t.hidden=true,duration);
 }
 function set(el,html){
   if(el._html===html)return;
   el._html=html;el.innerHTML=html;
 }
 function heading(title){return `<div class="heading"><h2>${title}</h2>${circle('close','close','Kapat')}</div>`}
 function show(type,html,focus){
   dialog=type;modal.className=type;modal.innerHTML=html;
   if(!modal.open)modal.showModal();
   modal.scrollTop=0;
   if(focus)$(focus)?.focus();
   else modal.focus({preventScroll:true});
 }
 function close(){
   modal.close();dialog='';
 }
 modal.addEventListener('cancel',()=>dialog='');
 modal.addEventListener('click',e=>{if(e.target===modal){
   const r=modal.getBoundingClientRect();
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();
 }});
 function settings(){
   const controls=[['sound','Oyun sesleri'],['music','Yılbaşı müziği'],['voice','Sayıları seslendir'],['snow','Kar yağışı']];
   show('settings',heading('Ayarlar')+controls.map(([k,label])=>btn('fx:'+k,`${label}<i></i>`,'switch',`role="switch" aria-checked="${config[k]}" ${k==='voice'&&!window.speechSynthesis?'disabled':''}`)).join('')+
    `<p class="muted">Seslendirme cihazındaki Türkçe sesi kullanır. Müzik ve seslendirme için oyun sesleri açık olmalı.</p>`+
    (document.fullscreenEnabled?btn('full',I('full')+(document.fullscreenElement?'Tam ekrandan çık':'Tam ekran'),'soft wide'):'')+
    btn('help',I('help')+'Nasıl oynanır?','soft wide'));
 }
 function help(){
   show('help',heading('Nasıl oynanır?')+`<div class="guide">
    <h3>${I('players')} Bir masaya otur</h3>
    <p>Oda kurup kodu veya bağlantıyı paylaş. Arkadaşların hazır olunca oyunu başlat. Oda sahibinin sekmesi açık kalmalı. Başlamış bir oyuna katılırsan sonraki tura kadar izlersin.</p>
    <h3>${I('board')} Sayıları kapat</h3>
    <p>Torbadaki 90 sayı birer kez çekilir. Kartında çıkan sayılara dokun. Önceki sayıları da kapatabilirsin. “Otomatik işaretle” tüm kartlarını senin için takip eder.</p>
    <h3>${I('cup')} Çinkoları topla</h3>
    <p>Bir sırayı ilk tamamlayan 10 puan alır. Aynı kartta iki sırayı ilk bitiren 20, tüm 15 sayıyı ilk kapatan 50 puan kazanır. Aynı çekilişte yetişen herkes tam puan alır. İlk tombaladan sonra son işaretler için 3,5 saniye var.</p>
    <p>Tek turda tombala yapan, çok turlu oyunda toplam puanı en yüksek olan kazanır. Eşitlikte birlikte kazanırsınız.</p>
    <h3>${I('bell')} Masa yönetimi</h3><p>Ev sahibi sayı çekebilir, hızı değiştirebilir ve duraklatabilir. Elle çekimde “Sayı çek” düğmesini kullan. Sayı panosundan çekilen tüm sayılara bakabilirsin.</p>
    </div>`+btn('close','Anladım','big green wide'));
 }
 function drawBar(){
   const actions=circle('fx:sound',config.sound?'sound':'mute',config.sound?'Sesi kapat':'Sesi aç')+
     (s&&!local?circle('chat','chat','Sohbet',unread?'dot':''):'')+
     (!s?circle('help','help','Nasıl oynanır?'):'')+circle('settings','settings','Ayarlar');
   const left=s?circle('leave','exit','Ayrıl')+
    `<img class="mini" src="assets/baslik.png" alt="Yılbaşı Tombala">`+
    (s.room?btn('share',I('share')+`<span>Oda </span><b>${s.room}</b>`,'room-button'):'')+
    (s.phase!=='lobby'?`<span class="tur">Tur ${s.round}/${s.opts.rounds}</span>`:''):'';
   set(bar,`<div class="brand">${left}</div><nav>${actions}</nav>`);
 }
 function home(){
   document.body.className='home';drawBar();
   set(screen,`<div class="welcome">
    <h1><img class="logo" src="assets/baslik.png" alt="Yılbaşı Tombala"></h1>
    <div class="menu">
      <div class="player-input">
        ${btn('avatar',avatar(profile.face)+'<i>'+I('change')+'</i>','face-button','aria-label="Avatar değiştir"')}
        <input id="nickname" maxlength="16" autocomplete="off" aria-label="Oyuncu adın" placeholder="Adını yaz" value="${esc(profile.name)}">
        ${btn('edit',I('change'),'plain','aria-label="Adını değiştir"')}
      </div>
      ${btn('create',I('create')+'Oda Kur'+I('chev'),'big red main-action')}
      ${btn('join',I('join')+'Odaya Katıl'+I('chev'),'big green main-action')}
      ${btn('practice',I('bot')+'Botlarla Oyna','practice')}
    </div>
   </div>`);
 }
 function editAvatar(){
   show('avatar-pick',heading('Avatarını seç')+`<div class="avatars">${faceNames.map((n,f)=>btn('face:'+f,avatar(f),f===profile.face?'active':'',`aria-label="${n}" title="${n}"`)).join('')}</div>`);
 }
 function identify(){
   const input=$('#nickname');
   profile.name=clean(input?.value||profile.name,16)||['Kutup','Kar','Çam','Yıldız','Kestane','Tarçın'][random(6)]+(10+random(90));
   if(input)input.value=profile.name;
   save('name',profile.name);save('face',profile.face);
 }
 function joinForm(code=''){
   show('joinForm',heading('Odaya katıl')+`<form id="joinForm">
    <label>Oyuncu adın<input id="joinName" required maxlength="16" value="${esc(profile.name)}" placeholder="Adını yaz" autocomplete="off"></label>
    <label>Oda kodu<input id="room" class="code" required maxlength="6" minlength="6" value="${esc(code)}" placeholder="ABC234" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
    <button class="big green wide">${I('join')}Katıl</button></form>`,profile.name?'#room':'#joinName');
 }
 const inviteUrl=()=>location.protocol==='file:'?'':(window.TOMBALA_INVITE||location.origin+location.pathname)+'#oda='+s.room;
 function share(){
   if(!s?.room)return;
   const link=inviteUrl();
   let qr='';
   if(link){
     const q=qrcode(0,'M');q.addData(link);q.make();
     qr=`<div class="qr">${q.createSvgTag({cellSize:4,scalable:true,title:'Odaya katıl'})}</div>`;
   }
   show('share',heading('Arkadaşlarını davet et')+`<div class="invite">
     ${qr}<span>ODA KODU</span>${btn('copycode',s.room+I('copy'),'code plain')}
     <p>${link?'QR kodu okut veya bağlantıyı paylaş.':'Arkadaşların kendi cihazında Odaya Katıl menüsüne bu kodu yazabilir.'}</p>
     ${link?btn('copy',I('copy')+'Bağlantıyı kopyala','big green wide'):''}
     ${link&&navigator.share?btn('send',I('share')+'Paylaş','soft wide'):''}
     <small hidden id="copied"></small></div>`);
 }
 async function copy(text){
   try{await navigator.clipboard.writeText(text)}
   catch{
     const field=document.createElement('input');
     (modal.open?modal:document.body).append(field);field.value=text;field.select();
     const ok=document.execCommand('copy');field.remove();
     if(!ok){window.prompt('Kopyala',text);return}
   }
   if(modal.open&&$('#copied')){$('#copied').hidden=false;$('#copied').textContent='Kopyalandı!'}
   else toast('Oda kodu kopyalandı.');
 }
 function status(text,error=false){
   connection.hidden=!text;
   connection.innerHTML=`<span>${esc(text)}</span>${error?btn('retry','Tekrar dene','soft'):''}${!s||error?btn('cancel','Ayrıl','soft'):''}`;
   if(!s)screen.inert=!!text;
 }
 function quit(leave=true){
   net?.close(leave);net=null;s=null;me=null;roomToken='';local=false;
   close();session('session',null);status('');chat.hidden=true;unread=false;
   window.speechSynthesis?.cancel();$('#toast').hidden=true;
   if(location.hash.startsWith('#oda='))try{history.replaceState(null,'',location.pathname+location.search)}catch{}
   home();
 }
 const callbacks={state:receive,status,denied:text=>{quit(false);toast(text)}};
 function create(solo=false){
   identify();close();
   local=solo;
   const b=new Table(profile.name,profile.face,solo?'':code(6),read('opts',{}));
   net=new Salon(callbacks,b);
   if(solo){
     for(let i=0;i<3;i++)b.bot();
     b.start();net.publish();
   }else{
     status('Oda kuruluyor…');
     net.host();
   }
 }
 function join(room,token=code(26)){
   close();status('Odaya bağlanılıyor…');
   roomToken=token;net=new Salon(callbacks);net.join(room,profile,token);
 }
 function backup(){
   if(!net||!s)return;
   if(owner()){
     const t=net.table;
     session('session',{table:t.s,bag:t.bag,keys:net.keys});
   }else session('session',{room:s.room,token:roomToken});
 }
 function resume(data){
   if(data.table){
     const b=new Table(profile.name,profile.face);
     b.s=data.table;b.bag=data.bag;
     for(const p of b.s.players)if(!p.bot&&p.id!==b.s.host)p.online=false;
     if(b.s.phase==='play'){b.s.paused=true;b.s.due=0}
     if(b.s.phase==='last')b.s.due=Date.now()+3500;
     local=!b.s.room;
     net=new Salon(callbacks,b,data.keys);
     if(local)net.publish();
     else{status('Oda geri açılıyor…');net.recovering=true;net.host()}
   }else join(data.room,data.token);
 }
 function retry(){
   const old=net;
   old.close(false);
   if(old.table){
     if(s||old.recovering)resume({table:old.table.s,bag:old.table.bag,keys:old.keys});
     else create();
   }else join(old.room,old.token);
 }
 function receive(next){
   const old=s,first=!old||old.turn!==next.turn;
   s=next;me=s.players.find(p=>p.id===s.me);
   if(!me){quit(false);return}
   if(!owner())delta=Date.now()-s.now;
   else delta=0;
   if(first)cardTab=0;
   if(first&&s.phase==='play')$('#toast').hidden=true;
   if(old&&s.phase!==old.phase&&['play','result','lobby'].includes(s.phase)&&dialog!=='leave'){
     close();chat.hidden=true;
   }
   if(old&&s.players.length>old.players.length){
     fx('join');toast(s.players.at(-1).name+' masaya katıldı.');
   }
   if(!first&&s.draws.length>old.draws.length){
     fx('ball');Winter.announce(s.draws.at(-1));
   }
   if(old&&s.prizes.length>old.prizes.length){
     const idx=s.prizes.length-1,w=s.prizes[idx].winners;
     fx('prize');Winter.celebrate();
     toast(AWARDS[idx]+'!  '+w.slice(0,3).map(p=>p.name).join(', ')+(w.length>3?' +'+(w.length-3):''),2700);
   }
   if(s.phase==='result'&&old?.phase!=='result'){fx('prize');Winter.celebrate()}
   const msg=s.chat.at(-1);
   if(msg&&old&&old.chat.at(-1)?.ts!==msg.ts&&msg.id!==s.me&&chat.hidden){
     unread=true;
     if(old.prizes.length===s.prizes.length)toast(msg.name+' · '+msg.text.slice(0,52));
   }
   backup();render();
 }

 function choose(k,title,values,fmt=v=>v){
   const current=s.opts[k];
   return `<div class="choice"><label>${title}</label><div>${values.map(v=>btn('set:'+k+':'+v,fmt(v),current===v?'picked':'',`aria-pressed="${current===v}" ${owner()?'':'disabled'}`)).join('')}</div></div>`;
 }
 function players(lobby=false){
   const sorted=lobby?s.players:[...s.players].sort(gameOrder);
   return sorted.map(p=>{
     const info=!p.online?'Bağlantı yok':p.bot?'Bot':p.id===s.host?'Oda sahibi':p.watch?'İzleyici':p.ready?'Hazır':'Bekliyor';
     const tag=p.id===s.me?' (Sen)':'';
     const sub=lobby||p.watch||!p.online?info:`${p.rows? p.rows+' sıra · ':''}${p.best}/15${p.bot?' · Bot':''}`;
     return `<div class="person ${p.id===s.me?'self':''} ${!p.online?'offline':''}">
       ${avatar(p.face)}<div class="pname"><b>${esc(p.name)}${tag}</b><small>${p.id===s.host?I('crown'):''}${sub}</small></div>
       ${lobby?`<span class="signal ${p.ready&&p.online?'yes':''}">${p.ready&&p.online?I('ok'):'…'}</span>`:`<strong>${p.score} <small>p</small></strong>`}
       ${owner()&&p.id!==s.host&&(lobby||dialog==='list')?btn('remove:'+p.id,I('close'),'plain remove','aria-label="Masadan çıkar"'):''}
     </div>`;
   }).join('');
 }
 function lobby(){
   const waiting=s.players.filter(p=>p.online&&!p.ready).length;
   const count=s.players.length;
   const start=owner()?btn('start',I('play')+(waiting?'Hazır bekleniyor ('+waiting+')':'Oyunu Başlat'),'big red wide',waiting?'disabled':''):
     btn('ready',I('ok')+(me.ready?'Hazırım · Geri al':'Hazırım'),'big '+(me.ready?'green':'red')+' wide');
   return `<section class="lobby panel">
     <div class="lobby-title"><h1>${local?'Bot masası':'Bekleme odası'}</h1>
     ${local?'':btn('share',I('share')+'Davet et','soft')}</div>
     <div class="lobby-body"><div class="crew">
      <div class="heading"><h3>${I('players')}Oyuncular <span>${count}/${MAX}</span></h3>
        ${owner()?btn('bot',I('plus')+'Bot ekle','soft',count>=MAX?'disabled':''):''}</div>
      <div class="scroll-list">${players(true)}</div>
     </div>
     <div class="rules">
       <h3>${I('settings')}Masa ayarları</h3>
       ${choose('cards','Kişi başı kart',[1,2,3],v=>v+' kart')}
       ${choose('rounds','Tur sayısı',[1,3,5],v=>v+' tur')}
       ${choose('speed','Sayı çekme aralığı',[0,3,4,6,8,10,12],v=>v?v+' sn':'Elle')}
       ${start}
       <small>${!owner()?'Oyun hazır olduğunda oda sahibi başlatacak.':local?'Bot ekle veya masada tek başına oyna.':'Oda sahibi sensin. Sekmeyi açık tut.'}</small>
     </div></div>
   </section>`;
 }
 const ball=(n,cls='')=>`<span class="ball ${cls}" style="--hue:${[0,155,211,34,342][(n||0)%5]}"><b>${n||I('snow')}</b></span>`;
 const playerTitle=()=>`<h3>${I('players')}Masa <span>${s.players.filter(p=>p.online).length}</span></h3>`;
 function prizeList(){
   return AWARDS.map((label,i)=>{
     const w=s.prizes[i]?.winners;
     return `<div class="reward ${w?'won':''}"><i>${i===2?I('cup'):i+1}</i>
       <div><b>${label}</b><small>${w?esc(w[0].name)+(w.length>1?' +'+(w.length-1):''):'Bekleniyor'}</small></div>
       <strong>+${POINTS[i]}</strong></div>`;
   }).join('');
 }
 function cardHTML(){
   if(me.watch)return `<section class="watch"><h2>İzleyici koltuğu</h2><p>Bu tur başladı. Yeni turda kartın dağıtılacak.</p>${btn('board',I('board')+'Sayı panosu','soft')}</section>`;
   const c=s.cards[cardTab],done=lines(c);
   const pending=card=>card.n.filter(n=>s.draws.includes(n)&&!card.hit.includes(n)).length;
   return `<div class="card-heading">
    <div class="tabs">${s.cards.map((card,i)=>btn('tab:'+i,`Kart ${i+1}${pending(card)?'<em>'+pending(card)+'</em>':''}`,cardTab===i?'selected':'')).join('')}</div>
    ${btn('auto','Otomatik işaretle<i></i>','switch',`role="switch" aria-checked="${me.auto}" ${s.paused?'disabled':''}`)}
   </div>
   <div class="ticket" style="--accent:${accents[cardTab]}"><div class="squares">
   ${c.n.map((n,i)=>{
      const hit=c.hit.includes(n),available=s.draws.includes(n)&&!hit;
      const cls=done.includes(Math.floor(i/9))?' line':'';
      if(!n)return `<span class="empty${cls}">${I('snow')}</span>`;
      return btn('mark:'+n,`<span>${n}</span>`,`number${cls}${hit?' hit':available?' available':''}`,`aria-label="${n}${hit?', kapalı':available?', çekildi':''}" ${hit||s.paused?'disabled':''}`);
   }).join('')}</div>
   <div class="ticket-foot"><span>${esc(me.name)}</span><b>${done.length===3?'Tombala!':done.length?done.length+' sıra tamam':'Yılbaşı Tombala'}</b><span>${c.hit.length} / 15</span></div></div>`;
 }
 function boardHTML(){
   return `<div class="all-numbers">${range(90).map(i=>`<span class="${s.draws.at(-1)===i+1?'current':s.draws.includes(i+1)?'past':''}">${i+1}</span>`).join('')}</div>`;
 }
 function play(){
   const n=s.draws.at(-1);
   const controls=owner()?`${btn('draw',I('play')+'Sayı çek','big red',s.paused||s.phase==='last'?'disabled':'')}
    ${circle('pause',s.paused?'play':'pause',s.paused?'Devam et':'Duraklat')}
    ${btn('speed',I('settings')+(s.opts.speed?s.opts.speed+' sn':'Elle'),'soft')}`:
    `<span class="wait-owner">${s.opts.speed?'Otomatik çekiliş':'Oda sahibi sayı çekecek'}</span>`;
   return `<section class="play-layout">
     <div class="table panel">
      <div class="drawing">
       <div class="orb" aria-live="polite">${ball(n,'giant')}</div>
       <div class="last-balls">
        <div class="heading"><h3>Son sayılar</h3><span>${s.draws.length} / 90</span></div>
        <div class="recent">${range(6).map(i=>s.draws.at(-2-i)?ball(s.draws.at(-2-i)):'<i></i>').join('')}</div>
        <div class="time"><i id="timeBar"></i></div>
        <span id="timeText"></span>
       </div>
      </div>
      ${cardHTML()}
      <div class="play-controls">${s.phase==='last'?'<strong>Son işaretler için ek süre!</strong>':controls}
       ${btn('board',I('board')+'<span>Pano</span>','soft','aria-label="Sayı panosu"')}
       ${btn('list',I('players')+s.players.length,'soft compact','aria-label="Oyuncular"')}</div>
     </div>
     <aside class="side panel"><div class="prizes">${prizeList()}</div>
       <div class="heading">${playerTitle()}${btn('list','Tümü '+I('chev'),'plain')}</div>
       <div class="scroll-list">${players()}</div></aside>
   </section>`;
 }
 function result(){
   const final=s.round>=s.opts.rounds;
   const ranked=[...s.players].filter(p=>!p.watch).sort(scoreOrder);
   const winners=final&&s.opts.rounds>1?ranked.filter(p=>p.score===ranked[0].score):s.prizes[2]?.winners||[];
   const names=winners.map(p=>esc(p.name)).join(', ');
   return `<section class="result panel">
     <div class="trophy">${I('cup')}</div>
     <h1>${final&&s.opts.rounds>1?'Masa şampiyonu':'Tombala!'}</h1>
     <h2>${names||'Tur tamamlandı'}</h2>
     <div class="prizes">${prizeList()}</div>
     <div class="heading"><h3>Skor tablosu</h3><small>${s.draws.length} sayı çekildi</small></div>
     <div class="rankings">${ranked.map((p,i)=>`<div class="person ${p.id===s.me?'self':''}"><b>${i+1}</b>${avatar(p.face)}<div class="pname"><b>${esc(p.name)}${p.id===s.me?' (Sen)':''}</b></div><small>+${p.plus}</small><strong>${p.score} puan</strong></div>`).join('')}</div>
     <div class="result-actions">${btn('board',I('board')+'Pano','soft')}
     ${owner()?btn(final?'reset':'start',final?'Yeniden oyna':'Sonraki tur','big green'):'<small>Oda sahibi bekleniyor</small>'}</div>
   </section>`;
 }
 function messages(){
   const box=$('#messages');
   const html=s.chat.map(m=>`<div class="message">${avatar(m.face)}<div><b>${esc(m.name)}</b><p>${esc(m.text)}</p></div></div>`).join('')||'<p class="muted">İlk mesajı sen gönder!</p>';
   if(box._html!==html){set(box,html);box.scrollTop=box.scrollHeight}
 }
 function overlays(){
   if(dialog==='board')show('board',heading('Sayı panosu')+boardHTML()+`<div class="history">${s.draws.slice().reverse().join('  ·  ')||'Henüz sayı çekilmedi.'}</div>`);
   if(dialog==='list')show('list',heading('Masa')+prizeList()+`<div class="scroll-list">${players()}</div>`);
 }
 function render(){
   document.body.className='phase-'+s.phase;
   drawBar();
   const previous=screen.querySelector('.scroll-list')?.scrollTop||0;
   const last=$('.giant b')?.textContent;
   set(screen,s.phase==='lobby'?lobby():s.phase==='result'?result():play());
   if($('.scroll-list'))$('.scroll-list').scrollTop=previous;
   if($('.giant b')&&last!==$('.giant b').textContent)$('.giant').classList.add('pop');
   if(!chat.hidden)messages();
   if(modal.open)overlays();
   time();
 }
 function time(){
   if(!running()||!$('#timeText'))return;
   const remain=Math.max(0,s.due+delta-Date.now());
   $('#timeText').textContent=s.paused?'Duraklatıldı':!s.due?'Elle çekim':(s.phase==='last'?'Son süre':'Sıradaki sayı')+' · '+Math.ceil(remain/1000)+' sn';
   $('#timeBar').style.width=(s.due?Math.min(100,remain/(s.phase==='last'?35:s.opts.speed*10)):0)+'%';
 }
 function confirmation(title,text,action,label){
   show('confirm',heading(title)+`<p>${text}</p><div class="result-actions">${btn('close','Vazgeç','soft')}${btn(action,label,'big red')}</div>`);
 }
 function speak(text){
   if(!clean(text,140))return;
   net.action({type:'chat',text});
 }

 function click(action,node){
   const [a,x,y]=action.split(':');
   const b=net?.table;
   if(a!=='mark')fx('tap');
   if(a==='close'){close();return}
   if(a==='help'){help();return}
   if(a==='settings'){settings();return}
   if(a==='fx'){
     Winter.toggle(x);drawBar();if(dialog==='settings')settings();
     if(config.sound)fx('tap');return;
   }
   if(a==='full'){
     if(document.fullscreenElement)document.exitFullscreen().then(settings).catch(()=>{});
     else document.documentElement.requestFullscreen().then(settings).catch(()=>{});
     return;
   }
   if(a==='retry'){retry();return}
   if(a==='cancel'){quit();return}
   if(!s){
     if(net)return;
     if(a==='edit')$('#nickname').focus();
     if(a==='avatar')editAvatar();
     if(a==='face'){
       profile.name=clean($('#nickname').value,16);profile.face=+x;
       save('face',profile.face);close();home();
     }
     if(a==='create')create();
     if(a==='practice')create(true);
     if(a==='join'){profile.name=clean($('#nickname').value,16);joinForm()}
     return;
   }
   if(a==='leave')confirmation('Masadan ayrıl',b&&!local?'Oda kapanacak ve tüm oyuncular ayrılacak.':'Bu masadan ayrılmak istiyor musun?','exit','Ayrıl');
   if(a==='exit'){quit();return}
   if(a==='share')share();
   if(a==='copycode')copy(s.room);
   if(a==='copy')copy(inviteUrl());
   if(a==='send')navigator.share({title:'Yılbaşı Tombala',text:'Masaya katıl! Oda kodu '+s.room,url:inviteUrl()}).catch(()=>{});
   if(a==='chat'){
     chat.hidden=!chat.hidden;unread=false;drawBar();
     if(!chat.hidden){messages();$('#messages').scrollTop=$('#messages').scrollHeight;if(matchMedia('(pointer:fine)').matches)$('#say input').focus()}
   }
   if(a==='react')speak(reactions[+x]);
   if(a==='ready')net.action({type:'ready',on:!me.ready});
   if(a==='auto')net.action({type:'auto',on:!me.auto,turn:s.turn});
   if(a==='tab'){cardTab=+x;render()}
   if(a==='mark'){
     if(!s.draws.includes(+x)){
       fx('wrong');node.classList.add('wrong');setTimeout(()=>node.classList.remove('wrong'),360);
       toast('Bu sayı henüz çekilmedi.',1050);return;
     }
     net.action({type:'mark',turn:s.turn,card:cardTab,n:+x});fx('hit');
   }
   if(a==='board'||a==='list'){dialog=a;overlays()}
   if(!b)return;
   if(a==='bot'&&s.phase==='lobby'){b.bot();net.publish()}
   if(a==='remove'){
     const p=b.get(x);
     if(!p)return;
     if(p.bot&&s.phase==='lobby')net.remove(x);
     else confirmation('Oyuncuyu çıkar',esc(p.name)+' masadan çıkarılsın mı?','kick:'+x,'Çıkar');
   }
   if(a==='kick'){close();net.remove(x)}
   if(a==='set'){
     b.configure({[x]:Number(y)});save('opts',b.s.opts);net.publish();
   }
   if(a==='start'&&b.start())net.publish();
   if(a==='pause'&&b.pause())net.publish();
   if(a==='draw'&&b.draw())net.publish();
   if(a==='speed'){
     show('speed',heading('Çekiliş hızı')+`<div class="speed-grid">${[0,3,4,6,8,10,12].map(v=>btn('rate:'+v,v?v+' sn':'Elle','soft '+(v===s.opts.speed?'picked':''))).join('')}</div>`+
      btn('resetask','Bekleme odasına dön','soft wide'));
   }
   if(a==='rate'){close();if(b.speed(+x))net.publish()}
   if(a==='resetask')confirmation('Masayı sıfırla','Bu oyun bitecek ve puanlar sıfırlanacak.','reset','Sıfırla');
   if(a==='reset'){close();b.reset();net.publish()}
 }
 $('#reactions').innerHTML=reactions.map((r,i)=>btn('react:'+i,r,'plain')).join('');
 $('#say button').innerHTML=I('send');
 $('#say').onsubmit=e=>{
   e.preventDefault();
   const input=$('#say input');speak(input.value);input.value='';input.focus();
 };
 document.addEventListener('click',e=>{
   const node=e.target.closest('button[data-act]');
   if(node&&!node.disabled)click(node.dataset.act,node);
 });
 document.addEventListener('input',e=>{
   if(e.target.id==='room')e.target.value=e.target.value.toUpperCase().replace(/[^A-Z2-9]/g,'');
   if(e.target.id==='nickname'){profile.name=clean(e.target.value,16);save('name',profile.name)}
 });
 document.addEventListener('submit',e=>{
   if(e.target.id!=='joinForm')return;
   e.preventDefault();
   const name=clean($('#joinName').value,16);
   if(!name){$('#joinName').focus();return}
   profile.name=name;save('name',name);
   const room=$('#room').value.toUpperCase();
   if(/^[A-Z2-9]{6}$/.test(room))join(room);
 });
 document.addEventListener('keydown',e=>{
   if(modal.open||e.repeat)return;
   if(e.key==='Escape'&&!chat.hidden){chat.hidden=true;return}
   if(e.target.matches('input,select,textarea'))return;
   if(e.key==='Escape'&&s)click('leave');
   if(running()&&e.code==='Space'&&owner()&&!e.target.matches('button')){
     e.preventDefault();click('draw');
   }
 });
 setInterval(()=>{
   if(net?.table&&net.table.tick())net.publish();
   else time();
 },100);
 window.addEventListener('pagehide',()=>{backup();net?.close(false)});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 home();
 const invite=/^#oda=([A-Z2-9]{6})$/i.exec(location.hash)?.[1]?.toUpperCase();
 const prev=read('session',null,sessionStorage);
 if(prev&&(!invite||invite===(prev.table?.room||prev.room))){
   try{resume(prev)}catch{quit(false)}
 }else if(invite)joinForm(invite);
})();
