'use strict';
const Tombala = (() => {
  const MAX=32, POINTS=[10,20,50], AWARDS=['Birinci çinko','İkinci çinko','Tombala'];
  const ALPHABET='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const range=n=>Array.from({length:n},(_,i)=>i);
  function random(n){
    const a=new Uint32Array(1),limit=4294967296-4294967296%n;
    do{crypto.getRandomValues(a)}while(a[0]>=limit);
    return a[0]%n;
  }
  const code=n=>range(n).map(()=>ALPHABET[random(ALPHABET.length)]).join('');
  function shuffle(a){
    for(let i=a.length-1;i>0;i--){
      const j=random(i+1);
      [a[i],a[j]]=[a[j],a[i]];
    }
    return a;
  }
  const clean=(v,n)=>typeof v==='string'?Array.from(v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim().replace(/\s+/g,' ')).slice(0,n).join(''):'';
  // Give every decade a place, then fill each row to five. Numbers rise down the columns.
  function ticket(){
    const rows=[[],[],[]], result=range(27).map(()=>0);
    shuffle(range(9)).forEach((col,i)=>rows[i%3].push(col));
    for(const row of rows)row.push(...shuffle(range(9).filter(c=>!row.includes(c))).slice(0,2));
    for(let c=0;c<9;c++){
      const slots=range(3).filter(r=>rows[r].includes(c));
      const lo=c===0?1:c*10,hi=c===8?90:c*10+9;
      const nums=shuffle(range(hi-lo+1)).slice(0,slots.length).sort((a,b)=>a-b);
      slots.forEach((r,i)=>result[r*9+c]=nums[i]+lo);
    }
    return result;
  }
  function lines(card){
    return range(3).filter(r=>card.n.slice(r*9,r*9+9).every(n=>!n||card.hit.includes(n)));
  }
  function player(name,face,bot=false){
    return {id:code(10),name:clean(name,16)||'Misafir',face:Number.isInteger(face)&&face>=0&&face<8?face:0,
      bot,online:true,ready:bot,watch:false,score:0,plus:0,auto:bot,cards:[],best:0,rows:0};
  }
  const botNames=['Kardan Adam','Tarçın','Tilki','Pofuduk','Kutup','Kurabiye','Mırmır','Noel Baba'];
  const defaults={speed:6,cards:1,rounds:1};
  class Table {
    constructor(name,face,room='',options={}){
      const host=player(name,face);
      host.ready=true;
      this.s={room,phase:'lobby',host:host.id,players:[host],opts:{...defaults},round:1,draws:[],
        prizes:[],paused:false,due:0,chat:[],turn:0};
      this.bag=[];
      this.configure(options||{});
    }
    get(id){return this.s.players.find(p=>p.id===id)}
    add(name,face,bot=false){
      if(this.s.players.length>=MAX)return null;
      const p=player(name,face,bot);
      const base=p.name;
      let i=1;
      while(this.s.players.some(v=>v.name.toLocaleLowerCase('tr')===p.name.toLocaleLowerCase('tr')))p.name=base.slice(0,13)+' '+(++i);
      p.watch=this.s.phase!=='lobby';
      this.s.players.push(p);
      return p;
    }
    bot(){
      const f=range(8).find(i=>!this.s.players.some(p=>p.face===i))??random(8);
      return this.add(botNames[f],f,true);
    }
    configure(opts){
      const s=this.s;
      if(s.phase!=='lobby')return;
      if([0,3,4,6,8,10,12].includes(opts.speed))s.opts.speed=opts.speed;
      if([1,2,3].includes(opts.cards))s.opts.cards=opts.cards;
      if([1,3,5].includes(opts.rounds))s.opts.rounds=opts.rounds;
    }
    remove(id){
      const s=this.s;
      if(id===s.host)return;
      s.players=s.players.filter(p=>p.id!==id);
    }
    start(now=Date.now()){
      const s=this.s;
      if(!['lobby','result'].includes(s.phase))return false;
      if(s.phase==='lobby'&&s.players.some(p=>p.online&&!p.ready))return false;
      if(s.phase==='result'){
        if(s.round>=s.opts.rounds)return false;
        s.round++;
      }
      s.players=s.players.filter(p=>p.online);
      const dealt=new Set();
      for(const p of s.players){
        p.watch=false;p.best=0;p.rows=0;p.plus=0;
        p.cards=range(s.opts.cards).map(()=>{
          let n;
          do{n=ticket()}while(dealt.has(n.join(',')));
          dealt.add(n.join(','));
          return {n,hit:[]};
        });
      }
      this.bag=shuffle(range(90).map(i=>i+1));
      Object.assign(s,{turn:s.turn+1,phase:'play',prizes:[],draws:[],paused:false,due:s.opts.speed?now+s.opts.speed*1000:0});
      return true;
    }
    reset(){
      const s=this.s;
      s.players=s.players.filter(p=>p.online);
      for(const p of s.players)Object.assign(p,{cards:[],best:0,rows:0,score:0,plus:0,ready:p.bot||p.id===s.host,watch:false});
      Object.assign(s,{phase:'lobby',round:1,prizes:[],draws:[],paused:false,due:0});
      this.bag=[];
    }
    speed(seconds,now=Date.now()){
      const s=this.s;
      if(s.phase!=='play'||![0,3,4,6,8,10,12].includes(seconds))return false;
      s.opts.speed=seconds;s.due=seconds&&!s.paused?now+seconds*1000:0;
      return true;
    }
    pause(now=Date.now()){
      if(this.s.phase!=='play')return false;
      this.s.paused=!this.s.paused;
      return this.speed(this.s.opts.speed,now);
    }
    // The host awards all ties made on the same draw. A short final window lets others mark the last ball.
    score(p,now){
      const s=this.s;
      p.best=Math.max(0,...p.cards.map(c=>c.hit.length));
      p.rows=Math.max(0,...p.cards.map(c=>lines(c).length));
      for(let i=0;i<p.rows;i++){
        const prize=s.prizes[i]??={at:s.draws.length,winners:[]};
        if(prize.at!==s.draws.length||prize.winners.some(w=>w.id===p.id))continue;
        prize.winners.push({id:p.id,name:p.name,face:p.face});
        p.plus+=POINTS[i];p.score+=POINTS[i];
      }
      if(p.rows===3&&s.phase==='play'){s.phase='last';s.due=now+3500}
    }
    fill(p,now){
      for(const c of p.cards)c.hit=c.n.filter(n=>n&&this.s.draws.includes(n));
      this.score(p,now);
    }
    draw(now=Date.now()){
      const s=this.s;
      if(s.phase!=='play'||s.paused||!this.bag.length)return false;
      const n=this.bag.pop();
      s.draws.push(n);
      s.due=s.opts.speed?now+s.opts.speed*1000:0;
      for(const p of s.players)if(p.online&&!p.watch&&p.auto){
        for(const c of p.cards)if(c.n.includes(n))c.hit.push(n);
        this.score(p,now);
      }
      if(!this.bag.length&&s.phase==='play'){s.phase='last';s.due=now+10000}
      return true;
    }
    tick(now=Date.now()){
      const s=this.s;
      if(!s.due||now<s.due||s.paused)return false;
      if(s.phase==='play')return this.draw(now);
      if(s.phase!=='last')return false;
      if(!s.prizes[2])for(const p of s.players)if(p.online&&!p.watch)this.fill(p,now);
      s.due=0;s.phase='result';
      return true;
    }
    act(id,a,now=Date.now()){
      const s=this.s,p=this.get(id);
      if(!p||!p.online||!a||typeof a!=='object')return false;
      if(a.type==='ready'&&s.phase==='lobby'&&id!==s.host){
        p.ready=!!a.on;return true;
      }
      if(a.type==='chat'){
        const text=clean(a.text,140);
        if(!text)return false;
        s.chat.push({id:p.id,name:p.name,face:p.face,text,ts:now});
        s.chat=s.chat.slice(-40);return true;
      }
      if(!['play','last'].includes(s.phase)||p.watch||s.paused||a.turn!==s.turn)return false;
      if(a.type==='auto'){
        p.auto=!!a.on;
        if(p.auto)this.fill(p,now);
        return true;
      }
      if(a.type!=='mark'||!Number.isInteger(a.card)||!s.draws.includes(a.n))return false;
      const c=p.cards[a.card];
      if(!c||!c.n.includes(a.n)||c.hit.includes(a.n))return false;
      c.hit.push(a.n);this.score(p,now);return true;
    }
    // A client only receives their own cards. Never send the bag or reconnection tokens.
    view(id,now=Date.now()){
      const s=this.s;
      return {...s,now,me:id,players:s.players.map(({cards,...p})=>p),cards:this.get(id)?.cards||[],
        draws:s.draws.slice(),prizes:s.prizes.slice(),chat:s.chat.slice()};
    }
  }
  return {MAX,POINTS,AWARDS,code,range,random,clean,ticket,lines,Table};
})();
if(typeof module!=='undefined')module.exports=Tombala;
