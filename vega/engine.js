/* Coordinates use the 1672 × 941 map as their reference frame. */
'use strict';
const Vega = (() => {
  const W = 1672, H = 941, WAVES = 50, MAX_LEVEL = 6, COOLDOWN = 24, BLAST = 190;
  const guns = [
    {name:'Plazma', color:'#4bdcff', cost:100, damage:16, time:.32, range:280,
      info:'Hızlı atışlarla tek hedefi vurur.'},
    {name:'Füze', color:'#ff983c', cost:150, damage:67, time:1.64, range:359,
      info:'Patlama alanındaki tüm düşmanları vurur.'},
    {name:'Tesla', color:'#c28aff', cost:200, damage:27, time:.91, range:245,
      info:'Elektrik üç hedefe sıçrar ve onları yavaşlatır.'},
    {name:'Lazer', color:'#ff5962', cost:250, damage:99, time:.82, range:330,
      info:'Yoğun ışını zırhı delerek tek hedefe ağır hasar verir.'}
  ];
  const species = [
    {name:'Pençe', hp:1, speed:111, size:90, bounty:5, hit:1, color:'#ff6632'},
    {name:'Yaban arısı', air:true, hp:.81, speed:145, size:100, bounty:5, hit:1, color:'#ffaf34'},
    {name:'Zırhlı', hp:2.75, speed:73, size:128, bounty:11, hit:2, color:'#ffb742'},
    {name:'Hayalet', air:true, hp:1.39, speed:163, size:118, bounty:8, hit:1, color:'#d55cff'},
    {name:'Asit', hp:.86, speed:190, size:86, bounty:6, hit:1, color:'#b0f332'},
    {name:'Kraliçe', hp:11.5, speed:63, size:176, bounty:65, hit:5, color:'#ff3e25'}
  ];
  const sites = [[267,531],[525,533],[731,670],[766,386],[940,615],[1095,377],[1172,632],[1390,521]];
  const dist = (x,y,p) => Math.hypot(x-p.x,y-p.y);
  const clamp = (v,min,max) => Math.max(min,Math.min(max,v));
  function curve(nodes) {
    // Densely sample the spline, then use arc length for constant travel speed.
    const points = [];
    let length = 0;
    for(let i=0;i<nodes.length-1;i++){
      const a=nodes[Math.max(0,i-1)], b=nodes[i], c=nodes[i+1], d=nodes[Math.min(i+2,nodes.length-1)];
      for(let j=0;j<20;j++){
        const t=j/20;
        const [x,y]=[0,1].map(k=>b[k]+.5*t*((c[k]-a[k])+t*((2*a[k]-5*b[k]+4*c[k]-d[k])+t*(3*b[k]-a[k]-3*c[k]+d[k]))));
        if(points.length) length+=dist(x,y,points[points.length-1]);
        points.push({x,y,length});
      }
    }
    const [x,y]=nodes[nodes.length-1];
    length+=dist(x,y,points[points.length-1]);
    points.push({x,y,length});
    return {length,points};
  }
  const ground = curve([[-110,640],[12,633],[120,631],[213,638],[320,655],[422,665],[514,658],[603,633],[660,593],[688,547],[718,501],[770,468],[843,447],[919,449],[1006,463],[1090,478],[1162,479],[1224,464],[1266,439],[1313,392],[1373,343],[1431,301]]);
  const sky = curve([[-110,144],[90,207],[271,275],[480,337],[635,375],[852,389],[1068,399],[1273,366],[1431,289]]);

  function place(e) {
    const {length,points}=e.route;
    while(e.index<points.length-2 && points[e.index+1].length<e.travel) e.index++;
    const a=points[e.index], b=points[e.index+1];
    const f=clamp((e.travel-a.length)/(b.length-a.length),0,1);
    e.progress=e.travel/length;
    e.x=a.x+(b.x-a.x)*f;
    e.y=a.y+(b.y-a.y)*f+e.lane*clamp((1-e.progress)*9,0,1);
    e.slope=Math.atan2(b.y-a.y,b.x-a.x);
  }
  function stats(type,level=1) {
    const g=guns[type], n=level-1;
    return {
      damage:Math.round(g.damage*Math.pow(1.58,n)),
      time:g.time/(1+n*.055), range:g.range+n*13,
      cost:level===MAX_LEVEL?0:5*Math.round(g.cost*[.8,1.1,1.5,2.1,2.9][n]/5)
    };
  }
  function newTower(index,type,level=1){
    let paid=guns[type].cost;
    for(let i=1;i<level;i++)paid+=stats(type,i).cost;
    const [x,y]=sites[index];
    const refund=Math.floor(paid*7/10);
    return {x,y,index,type,level,paid,refund,...stats(type,level),wait:0,flash:0,dir:1,aim:0,side:0};
  }
  const waveSize=w=>11+Math.ceil(w*.56);
  function waveRoster(w){
    const total=waveSize(w), roster=[];
    for(let i=0;i<total;i++) {
      let type=0;
      if(w===1) type=[0,1,2,3,0,1,0,0,1,0,0,0][i];
      else if(w%10===0 && i===Math.floor(total*.65))type=5;
      else if(w>=3 && (i+w)%5===0)type=2;
      else if(w>=5 && (i*3+w)%7<2)type=4;
      else if(w>=7 && (i+w)%4===0)type=3;
      else if((i+2*w)%3===0 || w%5===4)type=1;
      roster.push(type);
    }
    return roster;
  }
  const health = w=> 86+20*w+.63*w*w;
  function fresh(){
    return {wave:1,hp:20,money:350,kills:0,cooldown:0,builds:[null,[0,1],null,null,[2,1],[1,1],null,null]};
  }
  function validCheckpoint(s){
    const integer=(v,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
    return !!s && integer(s.wave,1,WAVES) && integer(s.hp,1,20) &&
      integer(s.money,0) && integer(s.kills,0) && Number.isFinite(s.cooldown) &&
      s.cooldown>=0 && s.cooldown<=COOLDOWN && Array.isArray(s.builds) && s.builds.length===sites.length &&
      s.builds.every(v=>v===null || (Array.isArray(v) && v.length===2 &&
        integer(v[0],0,guns.length-1) && integer(v[1],1,MAX_LEVEL)));
  }
  class Battle {
    constructor(save=fresh(),notify=()=>{}){
      this.notify=notify;
      this.wave=save.wave; this.hp=save.hp; this.money=save.money;
      this.kills=save.kills; this.cooldown=save.cooldown;
      this.towers=save.builds.map((pair,i)=>pair?newTower(i,...pair):null);
      this.enemies=[]; this.shots=[];
      // Spawn intervals and lanes use the enemy ID. Restore it even for older saves.
      this.serial=0;
      for(let w=1;w<this.wave;w++)this.serial+=waveSize(w);
      this.prepare();
    }
    checkpoint(){
      const {wave,hp,money,kills,cooldown}=this;
      return {wave,hp,money,kills,cooldown,builds:this.towers.map(t=>t && [t.type,t.level])};
    }
    prepare(){
      this.phase='ready';
      this.queue=waveRoster(this.wave);
      this.total=this.queue.length;
      const lanes=[-3,-64,14,-91,-6,93], offset=[442,567,294,379,169,214];
      // Six visible scouts in wave one become the actual first enemies.
      if(this.wave===1){
        for(let i=0;i<6;i++)this.spawn(offset[i],lanes[i]);
      }else{
        let high=0,low=0;
        for(let i=0;i<5;i++){
          const air=species[this.queue[0]].air;
          const n=air?high++:low++;
          if(n>=3) break;
          this.spawn((air?410:362)-n*118,(n%2===1?1:-1)*(air?27:10));
        }
      }
      this.spawnTimer=.47;
      for(const t of this.towers)if(t){t.wait=0;t.dir=1;t.aim=0;t.flash=0}
    }
    start(){
      if(this.phase!=='ready')return;
      this.phase='running';
      this.notify('start',this.wave);
    }
    spawn(travel=0,lane){
      const type=this.queue.shift(), def=species[type], id=++this.serial;
      const max=Math.round(health(this.wave)*def.hp);
      const e={type,def,id,hp:max,max,travel,index:0,slow:0,flash:0,
        lane:lane??(id*17%5-2)*(def.air?13:6),route:def.air?sky:ground,
        speed:def.speed*(1+(this.wave-1)*.0095)};
      place(e); this.enemies.push(e);
    }
    buy(index,type){
      if(this.towers[index] || !sites[index] || !guns[type] || this.money<guns[type].cost)return false;
      this.towers[index]=newTower(index,type);
      this.money-=guns[type].cost;
      this.notify('build',this.towers[index]); return true;
    }
    upgrade(index){
      const t=this.towers[index];
      if(!t || !t.cost || t.cost>this.money)return false;
      this.money-=t.cost;
      const next=newTower(index,t.type,t.level+1);
      this.towers[index]={...next,wait:Math.min(t.wait,next.time),dir:t.dir,aim:t.aim};
      this.notify('build',next); return true;
    }
    sell(index){
      const t=this.towers[index]; if(!t)return;
      this.money+=t.refund;
      this.towers[index]=null;
      this.notify('sell',{...t,value:t.refund});
    }
    hurt(e,damage){
      if(e.hp<=0)return;
      e.hp-=damage; e.flash=.095;
      if(e.hp<=0){
        this.kills++; this.money+=e.def.bounty;
        this.notify('kill',e);
      }
    }
    orbital(x,y){
      if(this.cooldown>0 || this.phase!=='running')return false;
      this.cooldown=COOLDOWN;
      this.notify('orbital',{x,y});
      for(const e of this.enemies)if(dist(x,y,e)<=BLAST)this.hurt(e,health(this.wave)*3.6);
      return true;
    }
    fire(t,e){
      const dx=e.x-t.x,dy=e.y-t.y+70;
      t.dir=dx>0?-1:1;
      t.aim=clamp(Math.atan2(dy,Math.abs(dx)),-.85,1.1);
      t.side=1-t.side;
      t.wait=t.time; t.flash=.14;
      const mx=t.x+(t.type===2?0:-t.dir*(t.type===1?44:75));
      const my=t.y-([88+t.side*19,93,114,102][t.type])+t.aim*(t.type===2?0:23);
      const targetY=e.y-26;
      const shot={type:t.type,damage:t.damage,sourceX:t.x,x:mx,y:my,tx:e.x,ty:targetY,target:e,age:0,
        duration:t.type===0?.115:t.type===1?.5:t.type===2?.18:.16};
      this.shots.push(shot);
      if(t.type===2){
        shot.chain=[];
        let cur=e;
        for(let n=0;n<3 && cur;n++){
          shot.chain.push(cur); cur.slow=.85;
          this.hurt(cur,t.damage);
          let nearest=179, next=null;
          for(const other of this.enemies){
            if(other.hp<=0 || shot.chain.includes(other))continue;
            const d=dist(cur.x,cur.y,other);
            if(d<nearest){nearest=d;next=other}
          }
          cur=next;
        }
      }else if(t.type===3)this.hurt(e,t.damage);
      this.notify('fire',shot);
    }
    step(dt){
      if(this.phase!=='running')return;
      this.cooldown=Math.max(0,this.cooldown-dt);
      this.spawnTimer-=dt;
      if(this.queue.length && this.spawnTimer<=0){
        this.spawn();
        this.spawnTimer+=Math.max(.31,.77-.01*this.wave)*(this.serial%5===0?1.55:.88);
      }
      for(const e of this.enemies){
        if(e.hp<=0)continue;
        e.flash=Math.max(0,e.flash-dt);
        e.slow=Math.max(0,e.slow-dt);
        e.travel+=dt*e.speed*(e.slow>0?.59:1);
        place(e);
        if(e.progress>=1){
          this.hp=Math.max(0,this.hp-e.def.hit); e.hp=0;
          this.notify('leak',e);
          if(!this.hp){this.phase='lost';this.notify('lost');return}
        }
      }
      for(const t of this.towers){
        if(!t)continue;
        t.wait-=dt; t.flash=Math.max(0,t.flash-dt);
        if(t.wait>0)continue;
        let first=null;
        for(const e of this.enemies){
          if(e.hp>0 && e.x>-10 && (!first || first.progress<e.progress) && dist(t.x,t.y,e)<=t.range)first=e;
        }
        if(first)this.fire(t,first);
      }
      for(const s of this.shots){
        s.age+=dt;
        const e=s.target;
        if(e.hp>0){s.tx=e.x;s.ty=e.y-26}
        if(s.age>=s.duration){
          if(s.type===0)this.hurt(e,s.damage);
          if(s.type===1){
            for(const v of this.enemies)if(dist(s.tx,s.ty+26,v)<123)this.hurt(v,s.damage);
            this.notify('boom',s);
          }
        }
      }
      this.shots=this.shots.filter(s=>s.age<s.duration);
      this.enemies=this.enemies.filter(e=>e.hp>0);
      if(!this.queue.length && !this.enemies.length){
        this.shots=[];
        const prize=45+this.wave;
        this.money+=prize;
        if(this.wave===WAVES){this.phase='won';this.notify('won')}
        else{
          if(this.wave%10===0)this.hp=Math.min(20,this.hp+3);
          this.wave++;this.prepare();this.notify('clear',prize);
        }
      }
    }
  }
  return {W,H,WAVES,MAX_LEVEL,BLAST,COOLDOWN,sites,guns,species,stats,clamp,Battle,fresh,validCheckpoint};
})();
if(typeof module!=='undefined')module.exports=Vega;
