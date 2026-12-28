(() => {
  'use strict';
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
  const shell = document.querySelector('.game-shell');
  const $ = (s) => document.querySelector(s);
  const ui = { overlay: $('#overlay'), start: $('#startBtn'), toast: $('#toast'), health: $('#heroHealth'), energy: $('#heroEnergy'), enemyHealth: $('#enemyHealth'), timer: $('#timer'), score: $('#score'), combo: $('#comboLabel'), stage: $('#stageLabel'), wave: $('#waveLabel'), enemyName: $('#enemyName'), heroState: $('#heroState'), enemyState: $('#enemyState'), sound: $('#soundToggle'), pause: $('#pauseBtn'), volume: $('#volume'), volumeValue: $('#volumeValue'), mobile: $('#mobileControls'), stick: $('.stick-base'), knob: $('#stickKnob') };
  const W = 960, H = 540, FLOOR = 421, WORLD = 2750, STAGES = [
    { name: 'DHAKA · OLD TOWN', sky: ['#142c36','#52615a','#bb8052'], ground: '#25382e', light: '#e5b866', target: 3 },
    { name: 'RIVERFRONT · NIGHT', sky: ['#101d37','#344466','#725f64'], ground: '#222b3b', light: '#75d9d2', target: 4 },
    { name: 'IRON MARKET · DAWN', sky: ['#371c24','#894b39','#e1a15e'], ground: '#39292a', light: '#f0ce72', target: 5 }
  ];
  const input = { left:false,right:false,up:false,down:false,block:false,stickX:0,stickY:0 };
  let gameState = 'title', last = 0, elapsed = 0, camera = 0, stage = 0, stageKills = 0, wave = 0, score = 0, combo = 0, comboTimer = 0, timeLeft = 99, audio = null, muted = false, volume = .42, toastTimer = 0, shake = 0, flash = 0, bgTime = 0, waveTransition = false;
  let enemies = [], particles = [], projectiles = [], player;
  const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
  const rand = (a,b) => a + Math.random()*(b-a);
  const rounded = (c,x,y,w,h,r) => { c.beginPath(); c.roundRect(x,y,w,h,r); };

  class Fighter {
    constructor(x, hero=false, boss=false, kind=0) {
      this.x=x; this.y=FLOOR; this.z=0; this.vz=0; this.hero=hero; this.boss=boss; this.kind=kind;
      this.health=hero?100:(boss?180:45+Math.random()*12); this.maxHealth=this.health; this.energy=hero?10:0;
      this.facing=hero?1:-1; this.action='idle'; this.anim=0; this.attackCooldown=0; this.hurt=0; this.invul=0; this.blocking=false; this.stun=0;
      this.speed=hero?192:(boss?70:82+Math.random()*18); this.range=hero?62:(boss?64:52); this.flash=0;
      this.w=hero?50:(boss?64:42); this.color=hero?'#15835c':(boss?'#562b38':['#bb5a43','#58687a','#9d733e'][kind%3]); this.name=hero?'MIMSAD':(boss?['IRON JACKAL','THE WARDEN','ASHEN KING'][stage]:['RAIDER','CUTTER','LOOKOUT'][kind%3]); this.attackType=''; this.guardGlow=0;
    }
  }
  function freshGame(){
    stage=0; stageKills=0; wave=0; score=0; combo=0; comboTimer=0; timeLeft=99; camera=0; shake=0; flash=0; waveTransition=false;
    player=new Fighter(160,true); enemies=[]; particles=[]; projectiles=[]; spawnWave(); updateHud();
  }
  function spawnWave(){
    const boss = wave===STAGES[stage].target;
    if(boss){ enemies.push(new Fighter(Math.max(player.x+350, camera+760),false,true,stage)); showToast(['THE JACKAL IS HERE','THE WARDEN ARRIVES','FACE THE ASHEN KING'][stage]); ui.enemyState.textContent='CHAPTER BOSS'; }
    else {
      const count = Math.min(1 + Math.floor(wave/2), 3);
      for(let i=0;i<count;i++) enemies.push(new Fighter(Math.min(WORLD-170,Math.max(player.x+360,camera+700)+i*100),false,false,Math.floor(Math.random()*3)));
      ui.enemyState.textContent='STREET CREW';
    }
    ui.enemyName.textContent=boss?enemies[0].name:'RAIDER';
    ui.wave.textContent=STAGES[stage].name;
    ui.stage.textContent=`STAGE 0${stage+1}`;
  }
  function begin(){ if(gameState==='playing')return; if(gameState==='paused'){gameState='playing';return} freshGame(); gameState='playing'; ui.overlay.classList.add('hidden'); shell.classList.add('started'); playSound('start'); }
  function pause(){ if(gameState==='playing'){gameState='paused';showToast('PAUSED · PRESS ESC TO RESUME')} else if(gameState==='paused'){gameState='playing';ui.toast.classList.remove('show')} }
  function endGame(won){gameState=won?'won':'lost';ui.overlay.classList.remove('hidden');shell.classList.remove('started');ui.overlay.querySelector('.intro-copy h1').innerHTML=won?'CITY<span>SAFE<br>FOR NOW.</span>':'FALLEN<span>RISE AGAIN,<br>WARRIOR.</span>';ui.overlay.querySelector('.intro-copy p').textContent=won?'The streets remember your name. The legend keeps growing.':'The block is still waiting. Take a breath and get back in there.';ui.start.querySelector('span').textContent=won?'PLAY AGAIN':'RETRY THE FIGHT';ui.overlay.querySelector('.eyebrow').innerHTML='<span class="eyebrow-line"></span> '+(won?'CHAPTERS CLEARED':'FIGHT OVER')+' <span class="eyebrow-line"></span>';}
  function showToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');toastTimer=1.8;}
  function ensureAudio(){if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)();}if(audio.state==='suspended')audio.resume();}
  function playSound(type){if(muted)return;ensureAudio();const now=audio.currentTime, master=audio.createGain();master.gain.value=volume*.22;master.connect(audio.destination);const osc=audio.createOscillator(), gain=audio.createGain();osc.connect(gain);gain.connect(master);let f=180,d=.08,w='triangle';if(type==='hit'){f=rand(90,160);d=.09;w='square'}if(type==='kick'){f=95;d=.13;w='sawtooth'}if(type==='jump'){f=240;d=.09}if(type==='special'){f=rand(180,420);d=.4;w='sawtooth'}if(type==='transform'){f=110;d=.65;w='sawtooth'}if(type==='block'){f=330;d=.07}if(type==='ko'){f=65;d=.5;w='triangle'}if(type==='start'){f=430;d=.18}osc.type=w;osc.frequency.setValueAtTime(f,now);osc.frequency.exponentialRampToValueAtTime(Math.max(35,f*.45),now+d);gain.gain.setValueAtTime(.0001,now);gain.gain.exponentialRampToValueAtTime(1,now+.012);gain.gain.exponentialRampToValueAtTime(.0001,now+d);osc.start(now);osc.stop(now+d+.02);if(type==='special'||type==='transform'){const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.setValueAtTime(55,now);o.frequency.exponentialRampToValueAtTime(280,now+.25);g.gain.setValueAtTime(.0001,now);g.gain.linearRampToValueAtTime(.35,now+.06);g.gain.exponentialRampToValueAtTime(.0001,now+.45);o.connect(g);g.connect(master);o.start(now);o.stop(now+.5)}}
  function setVolume(v){volume=Number(v)/100;ui.volumeValue.textContent=v;if(audio)audio.destination;}
  function updateHud(){if(!player)return;ui.health.style.width=`${clamp(player.health,0,100)}%`;ui.energy.style.width=`${clamp(player.energy,0,100)}%`;ui.score.textContent=String(score).padStart(6,'0');ui.timer.textContent=String(Math.ceil(timeLeft)).padStart(2,'0');ui.combo.textContent=String(combo);ui.combo.classList.toggle('show',combo>=2&&comboTimer>0);ui.heroState.textContent=player.energy>=99?'POWER READY':player.action==='transform'?'AWAKENED':'RISING STAR';let target=enemies[0];if(target){ui.enemyHealth.style.width=`${clamp(target.health/target.maxHealth*100,0,100)}%`;ui.enemyName.textContent=target.boss?target.name:'RAIDER';}else ui.enemyHealth.style.width='0%';}

  function attack(type){if(gameState!=='playing'||player.attackCooldown>0||player.hurt>0)return;if(type==='block'){input.block=true;player.blocking=true;return;}if(type==='jump'){if(player.z<=0){player.vz=475;player.action='jump';player.anim=0;playSound('jump');}return;}if(type==='special'){special();return;}player.blocking=false;player.action=type;player.attackType=type;player.anim=0;player.attackCooldown=type==='punch'?.25:.42;playSound(type==='punch'?'hit':'kick');}
  function special(){if(gameState!=='playing'||player.attackCooldown>.12)return;player.blocking=false;player.action='special';player.anim=0;player.attackCooldown=.55;
    if(player.energy>=99){player.energy=0;player.action='ultimate';player.anim=0;player.invul=1;shake=.45;flash=.8;playSound('special');showToast('IRON FIST · ULTIMATE');for(const e of enemies)if(Math.abs(e.x-player.x)<390)hitEnemy(e,95,true);burst(player.x+player.facing*80,FLOOR-62,'#ffe27c',38,1.3);}
    else if(player.energy>=70){player.energy-=70;playSound('special');showToast('PHOTON BURST');projectiles.push({x:player.x+player.facing*34,y:FLOOR-56,vx:player.facing*540,life:1.6,damage:45,color:'#6ce5e2',radius:22});burst(player.x+player.facing*35,FLOOR-58,'#84ffff',13,.9);}
    else if(player.energy>=43){player.energy-=43;playSound('special');showToast('EMBER VEIL');burst(player.x,FLOOR-40,'#ff815a',26,1);for(const e of enemies)if(Math.abs(e.x-player.x)<125)hitEnemy(e,32,true);}
    else if(player.energy>=22){player.energy-=22;playSound('transform');player.action='focus';player.invul=.9;showToast('FOCUS SIGHT · COUNTER READY');burst(player.x,FLOOR-65,'#71dbe3',20,.9);}
    else {player.energy=Math.min(100,player.energy+12);player.action='transform';player.invul=.7;playSound('transform');showToast('SOLAR RISE · AURA AWAKENED');burst(player.x,FLOOR-45,'#ffd65e',22,1);}
  }
  function hitEnemy(enemy,damage,specialHit=false){if(enemy.health<=0)return;enemy.health-=damage;enemy.hurt=.23;enemy.stun=specialHit?.6:.18;enemy.action='hurt';enemy.facing=player.x<enemy.x?-1:1;enemy.x+=player.x<enemy.x?10:-10;combo++;comboTimer=2;score+=damage*(enemy.boss?3:2);player.energy=clamp(player.energy+(specialHit?3:6),0,100);shake=Math.max(shake,specialHit?.23:.1);burst(enemy.x,enemy.y-45,enemy.boss?'#ffd477':'#f1bd86',specialHit?9:4,.55);playSound('hit');if(enemy.health<=0){enemy.action='ko';enemy.stun=1.2;score+=enemy.boss?1200:350;player.energy=clamp(player.energy+(enemy.boss?20:8),0,100);stageKills++;playSound('ko');}}
  function doHit(){let found=false;const hitRange=player.attackType==='kick'?90:69;for(const e of enemies){if(e.health<=0||Math.abs(e.x-player.x)>hitRange||Math.abs(e.y-player.y)>46)continue;if((e.x-player.x)*player.facing< -4)continue;hitEnemy(e,player.attackType==='kick'?19:13);found=true;}if(found&&combo>0&&combo%5===0)showToast(`${combo} HIT COMBO!`);}
  function enemyAttack(e){if(e.attackCooldown>0||e.health<=0)return;const dx=player.x-e.x,dy=player.y-e.y;e.facing=dx<0?-1:1;if(Math.abs(dx)<e.range+15&&Math.abs(dy)<40){e.action='attack';e.anim=0;e.attackCooldown=e.boss?1.05:1.35;if(player.blocking&&player.facing===-e.facing){player.energy=clamp(player.energy+3,0,100);playSound('block');burst(player.x,FLOOR-38,'#74dfd1',4,.3);}else if(player.invul<=0){player.health-=e.boss?13:8;player.hurt=.22;player.action='hurt';player.stun=.24;player.x+=dx<0?-22:22;combo=0;shake=.15;burst(player.x,FLOOR-42,'#e47859',5,.5);playSound('hit');if(player.health<=0)endGame(false);}}
    else if(e.boss&&Math.abs(dx)<360&&Math.random()<.018){projectiles.push({x:e.x+e.facing*30,y:FLOOR-54,vx:e.facing*260,life:2,damage:11,color:'#ff795a',radius:13,enemy:true});}
  }
  function update(dt){bgTime+=dt;if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('show')}if(shake>0)shake=Math.max(0,shake-dt);if(flash>0)flash=Math.max(0,flash-dt*1.6);if(gameState!=='playing')return;
    elapsed+=dt;timeLeft=Math.max(0,timeLeft-dt);if(timeLeft<=0){player.health-=4;timeLeft=25;showToast('KEEP MOVING · TIME BONUS RESET');}
    if(comboTimer>0){comboTimer-=dt;if(comboTimer<=0)combo=0;}
    player.attackCooldown=Math.max(0,player.attackCooldown-dt);player.hurt=Math.max(0,player.hurt-dt);player.invul=Math.max(0,player.invul-dt);player.stun=Math.max(0,player.stun-dt);player.guardGlow=Math.max(0,player.guardGlow-dt);
    if(player.z>0||player.vz>0){player.z+=player.vz*dt;player.vz-=1100*dt;if(player.z<=0){player.z=0;player.vz=0;if(player.action==='jump')player.action='idle';}}
    const axis=(input.right?1:0)-(input.left?1:0)+input.stickX;const lane=(input.down?1:0)-(input.up?1:0)+input.stickY;
    player.blocking=input.block;
    if(player.stun<=0&&player.hurt<=0){if(axis){player.x+=axis*player.speed*dt*(player.blocking?.45:1);player.facing=axis>0?1:-1;if(player.action==='idle'||player.action==='walk')player.action='walk';}else if(player.action==='walk')player.action='idle';if(lane&&player.z===0)player.y=clamp(player.y+lane*player.speed*.55*dt,FLOOR-25,FLOOR+18);}
    player.x=clamp(player.x,40,WORLD-80);if(player.blocking){player.action='block';player.guardGlow=.2;}else if(player.action==='block'&&player.attackCooldown<=0)player.action='idle';
    if(player.action==='punch'&&player.anim<.13&&player.anim+dt>=.13)doHit();if(player.action==='kick'&&player.anim<.2&&player.anim+dt>=.2)doHit();
    if(['punch','kick','special','transform','focus','ultimate'].includes(player.action)){player.anim+=dt;if(player.anim>(player.action==='ultimate'?.85:.34)&&player.action!=='ultimate'){player.action='idle';}else if(player.action==='ultimate'&&player.anim>.85){player.action='idle';player.invul=0;}}
    for(const e of enemies){e.attackCooldown=Math.max(0,e.attackCooldown-dt);e.hurt=Math.max(0,e.hurt-dt);e.stun=Math.max(0,e.stun-dt);e.flash=Math.max(0,e.flash-dt);if(e.health<=0){e.stun-=dt;continue;}if(e.stun<=0){const dx=player.x-e.x,dy=player.y-e.y;e.facing=dx<0?-1:1;if(Math.abs(dx)>e.range-8){e.x+=Math.sign(dx)*e.speed*dt;e.action='walk';}else enemyAttack(e);if(Math.abs(dy)>5)e.y+=Math.sign(dy)*Math.min(Math.abs(dy),e.speed*.38*dt);e.anim+=dt;}}
    enemies=enemies.filter(e=>e.health>0||e.stun>0);
    for(const p of projectiles){p.x+=p.vx*dt;p.life-=dt;if(!p.enemy){for(const e of enemies)if(e.health>0&&Math.abs(p.x-e.x)<e.w/2+p.radius&&Math.abs(p.y-(e.y-48))<38){hitEnemy(e,p.damage,true);p.life=0;burst(p.x,p.y,p.color,12,.8);break;}}else if(Math.abs(p.x-player.x)<p.radius+20&&Math.abs(p.y-(FLOOR-50))<42){if(!player.blocking&&player.invul<=0){player.health-=p.damage;player.hurt=.2;player.action='hurt';playSound('hit');}p.life=0;}}
    projectiles=projectiles.filter(p=>p.life>0&&p.x>-80&&p.x<WORLD+80);
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=220*dt;p.life-=dt;p.rot+=p.spin*dt;}particles=particles.filter(p=>p.life>0);
    camera=clamp(player.x-W*.36,0,WORLD-W);if(enemies.length===0&&stageKills>wave&&!waveTransition){waveTransition=true;if(wave<STAGES[stage].target){wave++;setTimeout(()=>{if(gameState==='playing')spawnWave();waveTransition=false;},700);}else if(stage<STAGES.length-1){stage++;wave=0;stageKills=0;player.health=Math.min(100,player.health+28);player.energy=Math.min(100,player.energy+28);player.x=camera+80;timeLeft=99;showToast(`CHAPTER ${stage+1} · ${STAGES[stage].name}`);setTimeout(()=>{if(gameState==='playing')spawnWave();waveTransition=false;},1100);}else{endGame(true);}}
    updateHud();
  }
  function burst(x,y,color,n=8,power=1){for(let i=0;i<n;i++){const a=Math.random()*Math.PI*2,s=rand(35,210)*power;particles.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-rand(0,70),life:rand(.22,.62),max:.62,size:rand(2,6)*power,color,rot:rand(0,6),spin:rand(-8,8)});}}

  function draw(){ctx.save();let sx=shake?rand(-shake*24,shake*24):0,sy=shake?rand(-shake*15,shake*15):0;ctx.translate(sx,sy);drawSky();drawBackdrop();drawStreet();drawFighters();drawEffects();ctx.restore();if(flash>0){ctx.fillStyle=`rgba(255,235,156,${flash*.22})`;ctx.fillRect(0,0,W,H);}}
  function drawSky(){const s=STAGES[stage]||STAGES[0],g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,s.sky[0]);g.addColorStop(.58,s.sky[1]);g.addColorStop(1,s.sky[2]);ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    const moonX=690-(camera*.025%180),moonY=116;ctx.fillStyle=s.light+'24';ctx.beginPath();ctx.arc(moonX,moonY,78,0,Math.PI*2);ctx.fill();ctx.fillStyle=s.light+'bb';ctx.beginPath();ctx.arc(moonX,moonY,32,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff4c2';ctx.beginPath();ctx.arc(moonX-7,moonY-8,20,0,Math.PI*2);ctx.fill();
    for(let i=0;i<55;i++){let x=(i*173-camera*.1)%W;if(x<0)x+=W;let y=(i*67%230)+20;ctx.fillStyle=`rgba(255,238,193,${.18+Math.sin(bgTime*1.5+i)*.15})`;ctx.fillRect(x,y,1.5,1.5);}
  }
  function drawBackdrop(){const s=STAGES[stage];ctx.save();ctx.translate(-(camera*.24%460),0);for(let repeat=-1;repeat<4;repeat++){const off=repeat*460;
      // distant skyline silhouettes
      ctx.fillStyle=stage===1?'#182438':'#27302d';ctx.beginPath();ctx.moveTo(off-20,356);for(let x=0;x<480;x+=48){let h=65+(Math.sin(x*2+stage)*.5+.5)*115;ctx.lineTo(off+x,356-h);ctx.lineTo(off+x+34,356-h);ctx.lineTo(off+x+34,356);}ctx.lineTo(off+480,356);ctx.closePath();ctx.fill();
      // warm windows
      for(let i=0;i<19;i++){const x=off+(i*29+11)%455,y=200+(i*41%125);ctx.fillStyle=i%3?'#efc47737':'#7ce4d533';ctx.fillRect(x,y,5,8);}
      if(stage===0){ctx.fillStyle='#30251f';ctx.fillRect(off+95,225,132,132);ctx.fillStyle='#42372a';ctx.beginPath();ctx.moveTo(off+78,231);ctx.lineTo(off+158,173);ctx.lineTo(off+240,231);ctx.closePath();ctx.fill();ctx.fillStyle='#84663b';ctx.fillRect(off+151,193,12,25);ctx.fillRect(off+163,203,26,8);ctx.fillRect(off+125,244,20,25);ctx.fillRect(off+183,244,20,25);ctx.strokeStyle='#c19c60';ctx.lineWidth=2;ctx.strokeRect(off+95,225,132,132);}
      if(stage===1){ctx.fillStyle='#455a71';ctx.fillRect(off+109,161,9,196);ctx.fillRect(off+104,153,19,10);ctx.fillStyle='#d99554';ctx.fillRect(off+92,218,58,7);ctx.fillRect(off+146,218,5,137);ctx.fillStyle='#c0d8d044';ctx.fillRect(off+60,302,340,2);}
      if(stage===2){ctx.fillStyle='#603b35';ctx.fillRect(off+84,230,260,127);ctx.fillStyle='#ad7742';ctx.beginPath();ctx.moveTo(off+70,233);ctx.lineTo(off+210,180);ctx.lineTo(off+356,233);ctx.fill();ctx.fillStyle='#f1c365';for(let i=0;i<5;i++)ctx.fillRect(off+112+i*43,274,19,26);}
    }ctx.restore();
    // telephone wires, cables and rain
    ctx.strokeStyle='#111b1a99';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,109);ctx.quadraticCurveTo(470,155,960,90);ctx.moveTo(0,118);ctx.quadraticCurveTo(470,163,960,99);ctx.stroke();
    if(stage===1){ctx.strokeStyle='#a5dce21c';ctx.lineWidth=1;for(let i=0;i<42;i++){let x=(i*31+bgTime*180)%W,y=(i*79+bgTime*310)%H;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-3,y+11);ctx.stroke();}}
  }
  function drawStreet(){const s=STAGES[stage];ctx.fillStyle='#1b2524';ctx.fillRect(0,356,W,H-356);ctx.fillStyle=s.ground;ctx.fillRect(0,FLOOR,W,H-FLOOR);const grad=ctx.createLinearGradient(0,FLOOR,0,H);grad.addColorStop(0,s.ground);grad.addColorStop(1,'#0c1412');ctx.fillStyle=grad;ctx.fillRect(0,FLOOR,W,H-FLOOR);
    // sidewalk curb
    ctx.fillStyle='#a2875b';ctx.fillRect(0,355,W,7);ctx.fillStyle='#d0b77a';ctx.fillRect(0,355,W,2);ctx.fillStyle='#17211e';ctx.fillRect(0,362,W,10);
    ctx.strokeStyle='#d8c18732';ctx.lineWidth=1;for(let x=-((camera*1.1)%110);x<W;x+=110){ctx.beginPath();ctx.moveTo(x,FLOOR+12);ctx.lineTo(x+65,FLOOR+12);ctx.stroke();ctx.beginPath();ctx.moveTo(x+65,FLOOR+12);ctx.lineTo(x+100,H);ctx.stroke();}
    // debris, lantern pools
    for(let i=0;i<9;i++){let x=(i*139-camera*.85)%W;if(x<0)x+=W;ctx.fillStyle='#d8c18724';ctx.beginPath();ctx.ellipse(x,FLOOR+60,randDet(i,12,28),5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#c0a76b';ctx.fillRect(x,FLOOR-8,5,2);}
    ctx.fillStyle='#e6c26116';ctx.beginPath();ctx.ellipse(145-camera*.7%960,374,130,13,0,0,Math.PI*2);ctx.fill();
  }
  function randDet(i,a,b){return a+((i*73)%100)/100*(b-a)}
  function drawFighters(){const all=[...enemies,player].sort((a,b)=>a.y-b.y);for(const f of all)drawFighter(f);}
  function drawFighter(f){const x=f.x-camera,y=f.y-f.z;if(x<-110||x>W+110)return;const hero=f.hero,boss=f.boss,sc=boss?1.3:(hero?1:.92),walk=f.action==='walk',swing=(f.action==='punch'||f.action==='kick'||f.action==='attack'),atk=f.attackType||'punch',t=f.anim;const bob=walk?Math.sin(bgTime*12+(hero?0:1))*3:Math.sin(bgTime*2+(hero?0:1))*1.3;const hit=f.hurt>0;
    ctx.save();ctx.globalAlpha=f.health<=0?clamp(f.stun,0,1):1;
    // Grounding shadow and landing ripple
    ctx.fillStyle='#0009';ctx.beginPath();ctx.ellipse(x,f.y+3,29*sc*(1-f.z/650),7*sc,0,0,Math.PI*2);ctx.fill();
    if(hero&&f.energy>13){ctx.globalAlpha=.2+Math.sin(bgTime*7)*.07;ctx.strokeStyle=f.energy>70?'#f4cb63':'#49e9ba';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,f.y-49,31+Math.sin(bgTime*9)*4,48+Math.sin(bgTime*7)*5,0,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}
    ctx.translate(x,f.y+bob);ctx.scale(f.facing*sc,sc);
    const skin=hero?'#d79e78':boss?'#ba8060':['#b7775a','#c58a67','#9e6854'][f.kind%3], green=hero?'#16865e':f.color, gold=hero?'#dfbd58':boss?'#d28747':'#282e33', dark=hero?'#10241f':boss?'#281c25':'#211f22';
    if(hero&&(f.action==='transform'||f.action==='ultimate'||f.action==='focus')){ctx.globalAlpha=.38;ctx.strokeStyle=f.action==='focus'?'#8ff5ff':'#ffe276';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,-54,42+Math.sin(t*35)*8,0,Math.PI*2);ctx.stroke();ctx.globalAlpha=1;}
    // Cape/scarf
    if(hero){ctx.fillStyle='#17231f';ctx.beginPath();ctx.moveTo(-13,-100);ctx.lineTo(-34,-92+Math.sin(bgTime*8)*5);ctx.lineTo(-27,-43);ctx.lineTo(-8,-62);ctx.closePath();ctx.fill();ctx.strokeStyle='#a77c3e';ctx.lineWidth=2;ctx.stroke();}
    // legs
    const stride=walk?Math.sin(bgTime*12+(hero?0:2))*8:0;
    ctx.fillStyle=dark;rounded(ctx,-13,-43,12,38+stride,4);ctx.fill();rounded(ctx,3,-43,12,38-stride,4);ctx.fill();
    ctx.fillStyle=gold;ctx.fillRect(-15,-12,16,5);ctx.fillRect(1,-12,16,5);
    ctx.fillStyle=hero?'#20231f':dark;rounded(ctx,-17,-8,22,10,3);ctx.fill();rounded(ctx,1,-8,22,10,3);ctx.fill();
    // torso
    ctx.fillStyle=green;ctx.beginPath();ctx.moveTo(-18,-92);ctx.lineTo(13,-93);ctx.lineTo(20,-51);ctx.lineTo(12,-39);ctx.lineTo(-16,-39);ctx.lineTo(-22,-53);ctx.closePath();ctx.fill();
    ctx.strokeStyle=gold;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-17,-88);ctx.lineTo(13,-88);ctx.lineTo(17,-54);ctx.lineTo(-15,-54);ctx.stroke();ctx.beginPath();ctx.moveTo(-3,-90);ctx.lineTo(3,-55);ctx.stroke();
    if(hero){ctx.fillStyle='#f3d16a';ctx.font='bold 8px sans-serif';ctx.textAlign='center';ctx.fillText('MIMSAD',0,-70);}
    else if(boss){ctx.fillStyle='#e6aa50';ctx.fillRect(-7,-80,14,7);}
    // neck and head
    ctx.fillStyle=skin;rounded(ctx,-7,-104,14,16,4);ctx.fill();ctx.beginPath();ctx.ellipse(0,-115,boss?14:12,15,0,0,Math.PI*2);ctx.fill();
    // hair / head wrap
    ctx.fillStyle=hero?'#121816':boss?'#1a1319':'#312520';ctx.beginPath();ctx.moveTo(-12,-116);ctx.lineTo(-14,-126);ctx.lineTo(-7,-122);ctx.lineTo(-4,-132);ctx.lineTo(1,-124);ctx.lineTo(7,-131);ctx.lineTo(10,-122);ctx.lineTo(14,-125);ctx.lineTo(13,-112);ctx.lineTo(7,-117);ctx.lineTo(-7,-116);ctx.fill();
    if(!hero&&f.kind===1&&!boss){ctx.fillStyle='#dab557';ctx.fillRect(-14,-121,28,5);}
    ctx.fillStyle='#191b18';ctx.fillRect(4,-116,5,2);ctx.fillStyle=hero?'#f0d978':'#d8765e';ctx.fillRect(6,-116,2,1.5);
    // arms and gloves
    const armAngle=swing?Math.sin(Math.min(1,t/(atk==='kick'?.3:.18))*Math.PI)*-.7:0;
    ctx.save();ctx.translate(-15,-86);ctx.rotate(-.16+armAngle*.25);ctx.fillStyle=skin;rounded(ctx,-5,0,11,34,5);ctx.fill();ctx.fillStyle=gold;rounded(ctx,-6,25,13,12,4);ctx.fill();ctx.restore();
    ctx.save();ctx.translate(13,-85);ctx.rotate(swing?(atk==='kick'?.8:-1.12* Math.sin(Math.min(1,t/.17)*Math.PI)):(f.blocking?-.65:.1));ctx.fillStyle=skin;rounded(ctx,-5,0,11,swing?30:34,5);ctx.fill();ctx.fillStyle=gold;rounded(ctx,-7,swing?22:25,15,12,5);ctx.fill();ctx.restore();
    if(swing&&atk==='kick'){ctx.save();ctx.translate(7,-55);ctx.rotate(-.8);ctx.fillStyle=skin;rounded(ctx,0,0,11,38,5);ctx.fill();ctx.fillStyle=dark;rounded(ctx,-1,30,17,10,3);ctx.fill();ctx.restore();}
    if(f.blocking){ctx.strokeStyle='#8effd3aa';ctx.lineWidth=3;ctx.beginPath();ctx.arc(16,-77,23,-1.7,.3);ctx.stroke();}
    if(hit){ctx.globalAlpha=.7;ctx.fillStyle='#fff';ctx.fillRect(-19,-127,39,88);}
    if(boss){ctx.fillStyle='#efcf86';ctx.fillRect(-14,-140,28,3);ctx.fillStyle='#e54e42';ctx.fillRect(-13,-140,26*clamp(f.health/f.maxHealth,0,1),2);}
    ctx.restore();
  }
  function drawEffects(){for(const p of projectiles){ctx.save();ctx.translate(p.x-camera,p.y);ctx.globalAlpha=clamp(p.life*2,0,1);ctx.shadowBlur=22;ctx.shadowColor=p.color;ctx.fillStyle=p.color;ctx.beginPath();ctx.ellipse(0,0,p.radius*1.5,p.radius*.7,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#fff6d5';ctx.beginPath();ctx.arc(0,0,p.radius*.42,0,Math.PI*2);ctx.fill();ctx.restore();}for(const p of particles){ctx.save();ctx.globalAlpha=clamp(p.life/p.max,0,1);ctx.translate(p.x-camera,p.y);ctx.rotate(p.rot);ctx.fillStyle=p.color;ctx.fillRect(-p.size/2,-p.size/2,p.size,p.size);ctx.restore();}}

  function loop(now){const dt=Math.min(.033,(now-last)/1000||0);last=now;update(dt);draw();requestAnimationFrame(loop);}
  function pressed(code){if(code==='ArrowLeft'||code==='KeyA')input.left=true;if(code==='ArrowRight'||code==='KeyD')input.right=true;if(code==='ArrowUp'||code==='KeyW')input.up=true;if(code==='ArrowDown'||code==='KeyS')input.down=true;if(code==='KeyL'||code==='ShiftLeft')input.block=true;}
  function released(code){if(code==='ArrowLeft'||code==='KeyA')input.left=false;if(code==='ArrowRight'||code==='KeyD')input.right=false;if(code==='ArrowUp'||code==='KeyW')input.up=false;if(code==='ArrowDown'||code==='KeyS')input.down=false;if(code==='KeyL'||code==='ShiftLeft'){input.block=false;if(player&&player.action==='block')player.action='idle';}}
  addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space'].includes(e.code))e.preventDefault();if(e.repeat)return;if(e.code==='Enter'){if(gameState==='title'||gameState==='won'||gameState==='lost')begin();else if(gameState==='paused')pause();return;}if(e.code==='Escape'){pause();return;}pressed(e.code);if(e.code==='KeyW'||e.code==='ArrowUp'||e.code==='Space')attack('jump');if(e.code==='KeyJ')attack('punch');if(e.code==='KeyK')attack('kick');if(e.code==='KeyU')attack('special');if(e.code==='KeyL'||e.code==='ShiftLeft')attack('block');});
  addEventListener('keyup',e=>released(e.code));addEventListener('blur',()=>{input.left=input.right=input.up=input.down=input.block=false;if(gameState==='playing')pause()});
  ui.start.addEventListener('click',begin);ui.pause.addEventListener('click',pause);ui.sound.addEventListener('click',()=>{muted=!muted;ui.sound.classList.toggle('active',muted);ui.sound.innerHTML=muted?'♫ <span>MUTED</span>':'♫ <span>SOUND</span>';if(!muted)ensureAudio()});ui.volume.addEventListener('input',e=>setVolume(e.target.value));
  const actionButtons=document.querySelectorAll('.touch-btn');for(const b of actionButtons){const act=b.dataset.action;b.addEventListener('pointerdown',e=>{e.preventDefault();b.classList.add('pressed');b.setPointerCapture(e.pointerId);if(act==='block'){input.block=true;attack('block')}else attack(act)});const release=()=>{b.classList.remove('pressed');if(act==='block'){input.block=false;if(player&&player.action==='block')player.action='idle'}};b.addEventListener('pointerup',release);b.addEventListener('pointercancel',release);}
  let stickId=null;ui.stick.addEventListener('pointerdown',e=>{e.preventDefault();stickId=e.pointerId;ui.stick.setPointerCapture(stickId);moveStick(e)});ui.stick.addEventListener('pointermove',e=>{if(e.pointerId===stickId)moveStick(e)});function moveStick(e){const r=ui.stick.getBoundingClientRect(),dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2),lim=r.width*.31,len=Math.hypot(dx,dy),scale=len>lim?lim/len:1;ui.knob.style.transform=`translate(${dx*scale}px,${dy*scale}px)`;input.stickX=Math.abs(dx)<9?0:clamp(dx/lim,-1,1);input.stickY=Math.abs(dy)<9?0:clamp(dy/lim,-1,1);if(input.stickY<-.68&&player&&player.z===0)attack('jump')}
  ui.stick.addEventListener('pointerup',resetStick);ui.stick.addEventListener('pointercancel',resetStick);function resetStick(){stickId=null;input.stickX=input.stickY=0;ui.knob.style.transform='translate(0,0)'}
  // Adapt drawing buffer to viewport and device pixel ratio while keeping the game world fixed.
  function resize(){const dpr=Math.min(window.devicePixelRatio||1,1.5),r=canvas.getBoundingClientRect();const w=Math.round(r.width*dpr),h=Math.round(r.height*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;ctx.setTransform(w/W,0,0,h/H,0,0);}}
  new ResizeObserver(resize).observe(canvas);resize();
  player=new Fighter(180,true);spawnWave();gameState='title';
  requestAnimationFrame(loop);
})();
