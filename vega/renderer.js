'use strict';
const VegaArt=(()=>{
  const {W,H,sites,guns,BLAST}=Vega;
  const tau=Math.PI*2;
  const towerRects=[[29,64,573,544],[685,45,524,566],[92,628,474,613],[609,664,616,574]];
  const alienRects=[[0,116,474,343],[430,0,550,461],[997,75,539,374],[0,565,465,391],[442,507,509,470],[954,477,582,500]];
  // Silhouettes interleave slightly at the tips of two wings.
  const masks=[
    [[0,116],[468,116],[415,218],[474,306],[474,459],[0,459]],
    [[430,0],[980,0],[980,461],[482,461],[482,256],[430,217]],
    null,[[0,565],[465,565],[465,777],[439,956],[0,956]],
    [[442,950],[469,735],[469,507],[951,507],[951,977],[442,977]], null
  ];
  function load(src){
    const img=new Image();
    return new Promise((ok,fail)=>{img.onload=()=>ok(img);img.onerror=fail;img.src=src});
  }
  function polygon(ctx,points){
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();
  }
  function crop(img,[x,y,w,h],clip){
    const el=document.createElement('canvas'); el.width=w; el.height=h;
    const c=el.getContext('2d');
    c.translate(-x,-y);
    if(clip){polygon(c,clip);c.clip()}
    c.drawImage(img,0,0);
    return el;
  }
  function split(img,path){
    const rect=[0,0,img.width,img.height];
    const part=crop(img,rect,path),rest=crop(img,rect);
    const c=rest.getContext('2d');
    c.globalCompositeOperation='destination-out';
    c.drawImage(part,0,0);
    return {part,rest};
  }
  async function assets(){
    const [atlas,aliens]=await Promise.all([load('assets/towers.png'),load('assets/aliens.png'),load('assets/vega.png')]);
    const turrets=towerRects.map((r,i)=>crop(atlas,r,i===2?[[92,628],[566,628],[566,1241],[92,1241]]:null));
    const enemies=alienRects.map((r,i)=>crop(aliens,r,masks[i]));
    const wing=split(enemies[1],[[0,0],[385,0],[425,207],[398,236],[358,248],[313,232],[200,242],[163,329],[0,328]]);
    const heads=turrets.map((img,i)=>i===2?null:split(img,[
      [[0,0],[573,0],[573,282],[490,282],[445,315],[368,327],[271,318],[220,290],[0,283]],
      [[0,0],[524,0],[524,284],[463,292],[414,340],[346,349],[305,338],[190,314],[123,278],[0,265]],
      null,
      [[0,0],[616,0],[616,290],[477,307],[411,330],[290,320],[210,273],[0,257]]
    ][i]));
    return {turrets,enemies,wing,heads};
  }
  function card(canvas,img){
    canvas.width=288;canvas.height=236;
    const c=canvas.getContext('2d'), k=Math.min(288/img.width,236/img.height);
    c.imageSmoothingQuality='high';
    c.drawImage(img,(288-img.width*k)/2,(236-img.height*k)/2,img.width*k,img.height*k);
  }
  function renderer(canvas,art){
    const c=canvas.getContext('2d');
    const stars=Array.from({length:80},(_,n)=>({x:(n*319)%1210,y:35+(n*1531)%402,offset:n*3.7})).filter(p=>p.y<440-.21*p.x);
    const effects=[];
    let time=0, tremor=0, alert=0, spriteWidth=1;
    // Preserve sprite proportions on taller maps without moving paths or hit areas.
    function sprite(x,draw,...args){
      if(spriteWidth===1)return draw(...args);
      c.save();c.translate(x,0);c.scale(spriteWidth,1);c.translate(-x,0);
      draw(...args);
      c.restore();
    }
    function oval(x,y,rx,ry,fill,stroke,width=1){
      c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);
      if(fill){c.fillStyle=fill;c.fill()}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
    }
    function line(points,color,width=1){
      c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));
      c.strokeStyle=color;c.lineWidth=width;c.stroke();
    }
    function glow(x,y,r,color,amount=1,scale=1){
      c.save();c.translate(x,y);c.scale(1,scale);
      c.globalCompositeOperation='lighter';c.globalAlpha*=amount;
      const g=c.createRadialGradient(0,0,0,0,0,r);
      g.addColorStop(0,color);g.addColorStop(.32,color+'72');g.addColorStop(1,color+'00');
      c.fillStyle=g;c.fillRect(-r,-r,2*r,2*r);c.restore();
    }
    function shadow(x,y,w){
      c.save();c.translate(x,y);c.scale(1,.37);
      const g=c.createRadialGradient(0,0,w*.23,0,0,w);
      g.addColorStop(0,'#01030af7');g.addColorStop(.57,'#040711ad');g.addColorStop(1,'#02030a00');
      c.fillStyle=g;c.fillRect(-w,-w,w*2,w*2);c.restore();
    }
    function ambience(){
      for(const s of stars){
        const flicker=Math.sin(time*1.6+s.offset);
        if(flicker>.2)glow(s.x,s.y,3+flicker*3,'#66bfff',flicker*.85);
      }
      const pulse=.55+Math.sin(time*2.8)*.28;
      glow(1455,186,84,'#007aff',pulse);
      glow(1452,203,63,'#12cdff',pulse,.23);
      glow(1415,305,70,'#ff9b23',.32+pulse*.24,.45);
      for(const [x,y] of [[1601,46],[1429,68],[1529,106],[1334,113]]){
        glow(x,y,14,'#ff2430',Math.max(0,Math.cos(time*3)));
      }
      for(let i=0;i<7;i++){
        const t=(time*.3+i*.149)%1;
        glow(1449+Math.sin(i*147)*17,209-t*57,3,'#81ecff',Math.sin(t*Math.PI));
      }
      if(alert>0){
        glow(1449,230,280,'#ff2b07',alert*.87,.8);
        c.save();c.globalAlpha=alert;
        c.strokeStyle='#ff523d88';c.lineWidth=19;c.strokeRect(0,0,W,H);c.restore();
      }
    }
    function pad(x,y,active,hover,index){
      const intensity=.58+.17*Math.sin(time*2.5+.5*index)+(active?.21:0);
      const ink=hover?'#f4ffff':active?'#60fff9':'#79e3ff';
      shadow(x+10,y+8,81);
      c.save();c.translate(x,y);c.scale(1,.59);
      const plate=(r,off,color,stroke,lw)=>{
        polygon(c,Array.from({length:12},(_,i)=>[Math.cos((i+.5)*tau/12)*r,off+Math.sin((i+.5)*tau/12)*r]));
        c.fillStyle=color;c.fill();
        if(stroke){c.lineWidth=lw;c.strokeStyle=stroke;c.stroke()}
      };
      const metal=c.createLinearGradient(-32,-55,36,57);
      ['#9caebc','#384661','#122032','#4a657f','#132236'].forEach((v,i)=>metal.addColorStop(i/4,v));
      plate(65,9,'#101725','#080f18',3);
      plate(65,0,metal,'#879bb69c',1.5);
      plate(56,0,'#111d2ad9','#0c1723',3);
      oval(0,0,47,47,'#0c1726ab','#67849e',1.5);
      for(let i=0;i<8;i++){
        c.save();c.rotate(i*tau/8);
        line([[0,-53],[0,-63]],'#000919',3);
        line([[-9,-58],[9,-58]],i%2?'#64829a':'#98eeff',3);
        c.restore();
      }
      c.strokeStyle=ink;c.lineWidth=3;c.globalAlpha=intensity;
      for(let i=0;i<4;i++){
        const a=i*tau/4+time*.33;
        c.beginPath();c.arc(0,0,44,a,a+1.36);c.stroke();
      }
      c.restore();
      glow(x,y-3,54,'#1ebfff',hover?1:active?.77:.32,.72);
      if(active){
        c.save();c.globalAlpha=.6*(1-time%1);
        oval(x,y,64+time%1*20,38+time%1*12,null,ink,2);c.restore();
      }
      c.save();c.translate(x,y-5+Math.sin(time*2)*1.6);c.shadowColor='#00cfff';c.shadowBlur=10;
      c.fillStyle=ink;c.fillRect(-3,-15,6,30);c.fillRect(-15,-3,30,6);c.restore();
    }
    function range(x,y,r,col,aim=false){
      c.save();
      oval(x,y,r,r,col+'17',col+'a8',2);
      c.setLineDash([6,12]);c.lineDashOffset=-time*18;
      oval(x,y,r-6,r-6,null,col+'91',2);c.setLineDash([]);
      if(aim){
        for(let n=0;n<4;n++){
          const a=n*Math.PI/2,l=Math.sin(a),h=Math.cos(a);
          line([[x+(r-20)*h,y+(r-20)*l],[x+(r+14)*h,y+(r+14)*l]],col,3);
        }
        oval(x,y,12,12,null,col,2);
        glow(x,y,16,col,.65);
      }
      c.restore();
    }
    function tower(t,ghost=false){
      const {x,y,level,type,dir}=t;
      const img=art.turrets[type], parts=art.heads[type];
      const [size,ax,ay]=[[157,332,443],[148,272,450],[115,237,510],[168,360,466]][type];
      const s=size/img.width*(1+(level-1)*.026);
      const col=guns[type].color;
      if(!ghost)shadow(x+14,y+11,105);
      c.save();c.translate(x,y);c.scale(dir*s,s);
      if(ghost)c.globalAlpha=.66;
      if(parts){
        c.drawImage(parts.rest,-ax,-ay);
        const recoil=t.flash*95;
        c.translate(recoil,-ay+253);
        c.rotate(-t.aim*.25);
        c.drawImage(parts.part,-ax,-253);
      }else c.drawImage(img,-ax,-ay);
      c.restore();
      if(ghost)return;
      const a=type===2?0:type===1?-47:-76;
      const b=type===2?-107:type===1?-88:type===0?-105:-100;
      glow(x+a*dir,y+b+t.aim*20,type===2?50:34,col,(type===2?.63:.34)+Math.sin(time*3)*.09);
      if(type===2){
        const center=y-106-(level-1)*2.8;
        c.save();
        for(let i=0;i<2;i++){
          const pts=[],angle=time*2.5+i*Math.PI;
          for(let j=0;j<14;j++){
            const theta=angle+j*.14,radius=23+3*Math.sin(time*19+i+13*j);
            pts.push([x+radius*Math.cos(theta),center+radius*Math.sin(theta)]);
          }
          beam(pts,'#b856ff',1.5,.58);
        }
        c.restore();
      }
      if(t.flash>0)glow(x+a*dir,y+b+t.aim*20,62,col,t.flash*6);
      if(level>1){
        const w=level*13+10;
        c.fillStyle='#061020df';c.fillRect(x-w/2,y+17,w,14);
        for(let k=0;k<level;k++){
          const dx=x-w/2+9+k*13;
          line([[dx-4,y+26],[dx,y+21],[dx+4,y+26]],col,2.8);
        }
      }
    }
    function enemy(e){
      const {def,x,y,id,type}=e, img=art.enemies[type];
      const flying=def.air,beat=time*(e.slow?6:12)+id*2.72;
      const bob=flying?Math.sin(beat*.33)*5:Math.sin(beat)*1.8;
      const size=def.size*(flying?1.32:1.16)*(1+.033*Math.sin(id*7)), scale=size/img.width;
      if(!flying)shadow(x+6,y-4,size*.55);
      else if(x>570)shadow(x+24,y+56,size*.42);
      c.save();c.translate(x,y+bob-(flying?18:img.height*scale*.33));
      c.rotate((flying?.13:.43)*e.slope+Math.sin(beat)*.022);
      c.scale(scale,scale);c.translate(-img.width/2,-img.height/2);
      if(e.flash>0)c.filter='brightness(1.85)';
      if(type===1){
        c.drawImage(art.wing.rest,0,0);
        c.save();c.translate(363,225);c.rotate(Math.sin(beat*1.9)*.135);
        c.drawImage(art.wing.part,-363,-225);c.restore();
      }else c.drawImage(img,0,0);
      c.restore();
      glow(x+size*.29,y+bob-27,size*.17,def.color,.48);
      if(e.slow>0)glow(x,y-21,size*.66,'#8952ff',.58,.56);
      if(e.hp<e.max || type===5){
        const w=type===5?120:53, h=type===5?7:5;
        const top=y-(flying?70:size*.72)-7;
        c.fillStyle='#05121a';c.fillRect(x-w/2-2,top-2,w+4,h+4);
        c.fillStyle=e.slow?'#c388ff':type===5?'#f73c27':'#ff664d';
        c.fillRect(x-w/2,top,w*e.hp/e.max,h);
      }
    }
    function beam(pts,col,w,strength=1){
      c.save();c.globalCompositeOperation='lighter';
      c.globalAlpha=strength*.18;line(pts,col,w*5);
      c.globalAlpha=strength*.65;line(pts,col,w*2.1);
      c.globalAlpha=strength;line(pts,'#faffff',w*.65);c.restore();
    }
    function lightning(x,y,tx,ty){
      const points=[[x,y]], n=Math.ceil(Math.hypot(tx-x,ty-y)/20);
      for(let j=1;j<n;j++)points.push([x+(tx-x)*j/n+Math.random()*20-10,y+(ty-y)*j/n+Math.random()*19-9]);
      points.push([tx,ty]);
      beam(points,'#a35aff',3);
    }
    function projectile(s){
      const {sourceX,y,tx,ty,type}=s, f=s.age/s.duration;
      const x=sourceX+(s.x-sourceX)*spriteWidth;
      if(type===2){
        let px=x,py=y;
        for(const e of s.chain){
          lightning(px,py,e.x,e.y-24);
          px=e.x;py=e.y-24;glow(px,py,37,'#a56dff',.68);
        }
      }else if(type===3){
        beam([[x,y],[tx,ty]],'#ff1826',5,1-f*.55);glow(tx,ty,45,'#ff4722');
      }else{
        const arc=type===1?93:0;
        const point=u=>[x+(tx-x)*u,y+(ty-y)*u-arc*Math.sin(Math.PI*u)];
        const [px,py]=point(f);
        if(type===1){
          for(let n=0;n<13;n++){
            const t=f-.02*n;
            if(t>=0){const [sx,sy]=point(t);oval(sx,sy,4+n*.69,4+n*.69,'rgba(210,208,194,'+(.29-n*.022)+')')}
          }
          const [bx,by]=point(f-.06);beam([[bx,by],[px,py]],'#ff7a1b',4);
          glow(px,py,28,'#ff8820');
          c.save();c.translate(px,py);c.rotate(Math.atan2(py-by,px-bx));
          line([[-4,0],[11,0]],'#abb6c8',7);line([[8,0],[14,0]],'#ff3f24',5);c.restore();
        }else{
          beam([point(Math.max(0,f-.35)),[px,py]],'#1dcaff',4);
          glow(px,py,34,'#0bdfff');oval(px,py,6,5,'white');
        }
      }
    }
    function fx(kind,data){
      const add=(type,x,y,color,duration,r,text)=>effects.push({type,x,y,color,duration,r,text,t:0});
      if(kind==='leak')alert=1;
      if(kind==='boom' || kind==='kill' || kind==='orbital'){
        const big=kind==='orbital',kill=kind==='kill';
        const x=data.tx??data.x, y=big?data.y:data.ty??data.y-20;
        const color=big?'#36c6ff':kill?data.def.color:'#ff8421';
        const r=big?BLAST:kill?data.def.size*.53:95;
        add(big?'strike':'burst',x,y,color,big?.85:.42,r);
        for(let n=0;n<(big?44:kill?10:18);n++){
          const a=Math.random()*tau,l=(Math.random()+.4)*r;
          effects.push({type:'spark',x,y,dx:Math.cos(a)*l,dy:Math.sin(a)*l,t:0,duration:.29+Math.random()*.46,color});
        }
        if(kill)add('text',x,y-25,'#ffdd75',.73,0,'+'+data.def.bounty);
        if(!kill)tremor=big?8:2;
      }
      if(kind==='build'||kind==='sell'){
        add('pulse',data.x,data.y,'#5afaff',.6,100);
        if(kind==='sell')add('text',data.x,data.y-52,'#ffdd75',.8,0,'+'+data.value);
      }
    }
    function particles(dt){
      for(let i=effects.length-1;i>=0;i--){
        const e=effects[i];
        e.t+=dt;
        const {type,x,y,r,color,dx,dy}=e,f=e.t/e.duration;
        if(f>=1){effects.splice(i,1);continue}
        c.save();c.globalAlpha=1-f;
        if(type==='text'){
          c.font='bold 22px Oxanium, sans-serif';c.textAlign='center';
          c.strokeStyle='#061322';c.lineWidth=4;c.strokeText(e.text,x,y-f*53);
          c.fillStyle=color;c.fillText(e.text,x,y-f*53);
        }else if(type==='spark'){
          line([[x+dx*f,y+dy*f+f*f*35],[x+dx*(f+.1),y+dy*(f+.1)+f*f*35]],color,3*(1-f));
        }else if(type==='pulse'){
          oval(x,y-90*f,r*.8,r*.39,null,color,4);
          glow(x,y-36,121,color,.5);
        }else{
          const big=type==='strike';
          if(big)beam([[x+250,-120],[x,y]],color,55,1-f);
          oval(x,y,r*Math.sqrt(f),r*(big?.9:.67)*Math.sqrt(f),null,color,5*(1-f));
          glow(x,y,r*(.65+f),color,1,.77);
          glow(x,y,r*.64,'#ffe9c9',.84);
          glow(x,y,r*1.6,color,.62,.1);
        }
        c.restore();
      }
    }
    function draw(b,ui,dt){
      time+=dt;
      tremor=Math.max(0,tremor-28*dt);
      alert=Math.max(0,alert-dt*1.8);
      c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
      spriteWidth=Math.max(1,canvas.height*W/(canvas.width*H));
      c.imageSmoothingQuality='high';
      c.clearRect(0,0,W,H);c.lineJoin='round';c.lineCap='round';
      if(tremor>0 && ui.shake)c.translate(Math.sin(time*129)*tremor,Math.sin(time*173)*tremor);
      ambience();
      const selected=b.towers[ui.selected], over=b.towers[ui.hover];
      if(selected)range(selected.x,selected.y,selected.range,guns[selected.type].color);
      else if(over&&!ui.aiming && ui.build<0)range(over.x,over.y,over.range,guns[over.type].color);
      else if(ui.hover>=0 && !over && ui.build>=0)range(...sites[ui.hover],guns[ui.build].range,guns[ui.build].color);
      sites.forEach(([x,y],i)=>{
        if(!b.towers[i]){
          sprite(x,pad,x,y,ui.build>=0||i===ui.selected,i===ui.hover||i===ui.selected,i);
          if(ui.hover===i && ui.build>=0)sprite(x,tower,{x,y,type:ui.build,level:1,dir:1,aim:0,flash:0},true);
        }
      });
      for(const t of b.towers)if(t)sprite(t.x,tower,t);
      for(const e of b.enemies)if(e.hp>0 && e.x>-90)sprite(e.x,enemy,e);
      for(const s of b.shots)projectile(s);
      particles(dt);
      if(ui.aiming && ui.pointer)range(ui.pointer.x,ui.pointer.y,BLAST,'#63ecff',true);
    }
    return {draw,fx,clear(){effects.length=0;tremor=alert=0}};
  }
  return {assets,card,renderer};
})();
