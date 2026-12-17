'use strict';
// Validate every value that crosses from another room owner's browser into the UI.
function validRoom(s,room){
  const num=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
  const arr=(a,k,fn)=>Array.isArray(a)&&a.length<=k&&a.every(fn);
  const identity=p=>p&&typeof p.id==='string'&&/^[A-Z2-9]{10}$/.test(p.id)&&
    typeof p.name==='string'&&p.name.length<=40&&num(p.face,7);
  const player=p=>identity(p)&&num(p.best,15)&&num(p.rows,3)&&num(p.score)&&num(p.plus);
  const ball=n=>num(n,90);
  return s&&s.room===room&&['lobby','play','last','result'].includes(s.phase)&&
    num(s.now)&&num(s.due)&&num(s.turn)&&num(s.round,5)&&num(s.opts?.rounds,5)&&
    num(s.opts.cards,3)&&num(s.opts.speed,12)&&arr(s.players,Tombala.MAX,player)&&
    s.players.some(p=>p.id===s.me)&&arr(s.draws,90,ball)&&
    arr(s.cards,3,c=>c&&arr(c.n,27,ball)&&c.n.length===27&&arr(c.hit,15,ball))&&
    arr(s.prizes,3,p=>p&&arr(p.winners,Tombala.MAX,identity)&&p.winners.length)&&
    arr(s.chat,40,m=>identity(m)&&typeof m.text==='string'&&m.text.length<=300);
}
// Single authority: only the room owner deals, draws, scores and validates incoming moves.
class Salon {
  constructor(ui,table=null,keys={}){
    this.ui=ui;
    this.table=table;
    this.keys=keys;
    this.links=new Map();
    this.clients=new Set();
    this.online=false;
    this.options=window.TOMBALA_SIGNAL||{secure:true};
    this.Transport=window.TombalaLAN||window.Peer;
    this.closed=false;
    this.limit=new Map();
  }
  serverId(room){return 'ybt-v1-'+room}
  host(){
    const s=this.table.s;
    const peer=this.peer=new this.Transport(this.serverId(s.room),this.options);
    this.timeout=setTimeout(()=>this.ui.status('Sunucuya ulaşılamadı. Bağlantını kontrol et.',true),14000);
    peer.on('open',()=>{
      if(this.closed)return;
      clearTimeout(this.timeout);
      this.online=true;this.ui.status('');this.publish();
    });
    peer.on('connection',c=>this.accept(c));
    peer.on('disconnected',()=>{
      if(this.closed)return;
      this.ui.status('Yeni bağlantılar için sunucuya yeniden bağlanılıyor…');
      this.retry=setTimeout(()=>{if(!peer.destroyed&&peer.disconnected)peer.reconnect()},2500);
    });
    peer.on('error',e=>{
      if(this.closed||e.type==='peer-unavailable'||e.type==='webrtc')return;
      if(e.type==='unavailable-id'&&this.recovering&&(!this.tries||this.tries<5)){
        clearTimeout(this.timeout);
        this.tries=(this.tries||0)+1;
        this.retry=setTimeout(()=>{if(!this.closed)this.host()},2200);
        return;
      }
      if(!this.online){
        clearTimeout(this.timeout);
        this.ui.status(e.type==='unavailable-id'?'Bu kod kullanımda. Yeniden oda kur.':'Oda açılamadı. İnternet bağlantını kontrol et.',true);
      }
    });
    this.pulse=setInterval(()=>{
      for(const c of this.clients){
        if(Date.now()-c.lastSeen>30000)c.close();
        else if(c.open)c.send({kind:'ping'});
      }
    },6000);
  }
  accept(c){
    if(this.closed||this.clients.size>=Tombala.MAX+6){c.close();return}
    this.clients.add(c);
    c.lastSeen=Date.now();
    let id=null,dead=false;
    const timer=setTimeout(()=>{if(!id)c.close()},10000);
    const end=()=>{
      if(dead)return;
      dead=true;clearTimeout(timer);this.clients.delete(c);
      if(this.closed||!id||this.links.get(id)!==c)return;
      this.links.delete(id);
      const p=this.table.get(id);
      if(p){
        p.online=false;
        if(this.table.s.phase==='lobby'){
          p.ready=false;
          setTimeout(()=>{
            if(!this.closed&&!p.online&&this.table.s.phase==='lobby'&&this.table.get(id))this.remove(id);
          },30000);
        }
        this.publish();
      }
    };
    c.on('close',end);
    c.on('error',end);
    const deny=text=>{if(c.open)c.send({kind:'deny',text});setTimeout(()=>c.close(),300)};
    c.on('data',msg=>{
      if(this.closed||dead||!msg||typeof msg!=='object')return;
      c.lastSeen=Date.now();
      if(msg.kind==='pong')return;
      if(!id){
        if(msg.kind!=='hello'||typeof msg.token!=='string'||!/^[A-Z2-9]{26}$/.test(msg.token)){deny('Bağlantı geçersiz.');return}
        const key=Object.keys(this.keys).find(k=>this.keys[k]===msg.token);
        let p=key&&this.table.get(key);
        if(!p)p=this.table.add(msg.name,msg.face);
        if(!p){deny('Bu oda dolu.');return}
        id=p.id;this.keys[id]=msg.token;p.online=true;clearTimeout(timer);
        const prev=this.links.get(id);
        this.links.set(id,c);
        if(prev&&prev!==c)prev.close();
        this.publish();
      }else if(this.links.get(id)===c){
        if(msg.kind==='leave'){this.remove(id);return}
        if(msg.kind==='act')this.move(id,msg.action);
      }
    });
  }
  move(id,a){
    if(!a||typeof a.type!=='string')return;
    const now=Date.now();
    if(a.type==='chat'){
      if(now-(this.limit.get(id)||0)<500)return;
      this.limit.set(id,now);
    }
    if(this.table.act(id,a,now))this.publish();
  }
  remove(id){
    if(id===this.table.s.host)return;
    const c=this.links.get(id);
    this.links.delete(id);delete this.keys[id];this.limit.delete(id);
    this.table.remove(id);
    if(c?.open){c.send({kind:'deny',text:'Odadan ayrıldın.'});setTimeout(()=>c.close(),250)}
    this.publish();
  }
  publish(){
    if(this.closed)return;
    const b=this.table;
    this.ui.state(b.view(b.s.host));
    // Coalesce simultaneous marks from busy tables into one update.
    if(this.sendTimer||!this.links.size)return;
    this.sendTimer=setTimeout(()=>{
      this.sendTimer=null;
      for(const [id,c] of this.links)if(c.open)c.send({kind:'state',s:b.view(id)});
    },90);
  }
  join(room,profile,token){
    this.room=room;this.profile=profile;this.token=token;
    this.tries=0;this.connect();
  }
  connect(){
    if(this.closed)return;
    const peer=this.peer=new this.Transport('ybt-p-'+Tombala.code(20),this.options);
    let failed=false;
    const fail=()=>{
      if(this.closed||failed||this.peer!==peer)return;
      failed=true;
      clearTimeout(this.timeout);clearInterval(this.pulse);
      peer.destroy();
      this.online=false;
      if(this.tries++<(this.hadSeat?10:2)){
        this.ui.status(this.hadSeat?'Bağlantı koptu. Koltuğun geri alınıyor…':'Oda aranıyor…');
        this.retry=setTimeout(()=>this.connect(),this.hadSeat?3000:1200);
      }else this.ui.status('Masaya ulaşılamadı. Oda kodunu ve bağlantını kontrol et.',true);
    };
    this.timeout=setTimeout(fail,10500);
    peer.on('error',fail);
    peer.on('open',()=>{
      if(this.closed||failed)return;
      // Binary serialization chunks large room snapshots and chat histories.
      const c=this.conn=peer.connect(this.serverId(this.room),{reliable:true,serialization:'binary'});
      c.on('open',()=>c.send({kind:'hello',...this.profile,token:this.token}));
      c.on('close',fail);c.on('error',fail);
      c.on('data',msg=>{
        if(this.closed||failed||!msg)return;
        this.lastSeen=Date.now();
        if(msg.kind==='ping'){c.send({kind:'pong'});return}
        if(msg.kind==='deny'){
          failed=true;clearTimeout(this.timeout);clearInterval(this.pulse);
          this.ui.denied(msg.text);return;
        }
        if(msg.kind!=='state'||!validRoom(msg.s,this.room))return;
        if(!this.online){
          this.online=this.hadSeat=true;this.tries=0;
          clearTimeout(this.timeout);this.ui.status('');
          this.pulse=setInterval(()=>{if(Date.now()-this.lastSeen>25000)fail()},4000);
        }
        this.ui.state(msg.s);
      });
    });
  }
  action(action){
    if(this.table)this.move(this.table.s.host,action);
    else if(this.conn?.open&&this.online)this.conn.send({kind:'act',action});
  }
  close(leave=true){
    if(this.closed)return;
    this.closed=true;
    clearInterval(this.pulse);clearTimeout(this.sendTimer);clearTimeout(this.retry);clearTimeout(this.timeout);
    if(leave){
      if(this.table){for(const c of this.links.values())if(c.open)c.send({kind:'deny',text:'Oda sahibi masayı kapattı.'})}
      else if(this.conn?.open)this.conn.send({kind:'leave'});
    }
    const peer=this.peer;
    if(peer){
      if(leave)setTimeout(()=>peer.destroy(),180);
      else peer.destroy();
    }
  }
}
