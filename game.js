"use strict";
const $ = id => document.getElementById(id);
const roles = {
  Thrower: ["普通射手", "向右 · 全程"], Short: ["近程射手", "向右 · 0–3 格"],
  Long: ["远程射手", "向右 · 5 格起"], Wall: ["墙蚁", "阻挡 · 4 生命"],
  Double: ["双向射手", "左右各 1 伤害"], Backward: ["后方射手", "向左 · 2 伤害"]
};
const numbers = ["#977553","#2064ad","#268038","#c23a23","#643f97","#a4274e","#107c7a","#673424","#3f3430"];
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';

// Original, articulated vector sprites. Leg and antenna motion stays local to each ant.
function special(kind) {
  const twin = kind === "Double";
  const legs = [28,39,51,61,72].map((x,i) =>
    '<path class="leg l'+(i%2)+'" d="M'+x+' 65l-4 14 5 5"/>').join("");
  const head = '<g class="head"><path class="feel" d="M67 33Q62 12 81 8 M73 34Q81 13 93 17" fill="none"/>'+
    '<path d="M49 52Q46 27 65 24Q88 19 95 44Q102 65 79 69Q54 74 49 52Z"/>'+
    '<path d="M57 36Q64 25 77 29" fill="none" stroke="white" opacity=".6"/>'+
    '<circle cx="74" cy="46" r="11" fill="#fff6cd"/><circle cx="76" cy="47" r="6" fill="#382640"/>'+
    '<circle cx="78" cy="44" r="2.8" fill="white" stroke="none"/><path d="M89 52l9-4-3 9Z" fill="#f59935"/></g>';
  const goggles = '<g class="head"><path d="M48 40L95 32 97 49 52 55Z" fill="#553540"/>'+
    '<rect x="63" y="30" width="31" height="26" rx="9" fill="#3f4755" stroke="#ffcf52"/>'+
    '<path d="M68 48l10-12m0 13 10-12" stroke="#85f8fa"/></g>';
  const body = '<path d="M15 63Q9 38 32 38Q44 39 51 50Q77 48 68 67Q60 78 43 69Q22 78 15 63Z"/>';
  const abdomen = '<path d="M10 66Q0 42 12 34Q31 26 43 51Q46 67 33 72Q18 80 10 66Z"/>'+
    '<path d="M14 36Q9 54 28 73M25 38Q20 54 39 66" stroke="#ffc44c" stroke-width="6" fill="none"/>';
  return '<svg class="special" viewBox="0 0 100 100" aria-hidden="true"><g stroke="#412843" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" fill="'+
    (twin?"#bf89ef":"#fa8657")+'"><g fill="none">'+legs+'</g><g class="bob">'+
    (twin ? body+head+'<g transform="translate(100 0) scale(-1 1)">'+head+'</g>' :
      '<g transform="translate(100 0) scale(-1 1)">'+body+abdomen+head+goggles+'</g>')+
    '</g></g></svg>';
}

function actor(kind) {
  const content = ["Double","Backward"].includes(kind) ? special(kind) :
    '<img draggable="false" src="'+kind+'.gif" alt="">';
  return '<span class="actor">'+content+'</span>';
}

let game, busy=false, marking=false, sound=true, audio, playback=null;
const cells = [];
const grid = $("board");
function tone(freq, duration=.09, end=freq) {
  if (!sound || !audio) return;
  const osc=audio.createOscillator(), gain=audio.createGain(), t=audio.currentTime;
  osc.frequency.setValueAtTime(freq,t);
  osc.frequency.exponentialRampToValueAtTime(end,t+duration);
  gain.gain.setValueAtTime(.048,t);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(t); osc.stop(t+duration);
}
document.addEventListener("pointerdown",()=>{
  if (!audio && window.AudioContext) audio=new AudioContext();
  if (audio?.state==="suspended") audio.resume();
});
$("audio").onclick=()=>{
  sound=!sound;
  $("waves").setAttribute("d",sound?"M22 11q5 5 0 10m4-14q8 9 0 18":"M22 12l7 8m0-8-7 8");
  $("audio").setAttribute("aria-pressed",sound);
  tone(600);
};

function modal(title, content, actions, bee=false) {
  $("title").textContent=title;
  $("crest").src=bee?"Bee.gif":"Thrower.gif";
  $("message").innerHTML=content;
  $("buttons").replaceChildren();
  for (const [index,[label,handler]] of actions.entries()) {
    const btn=document.createElement("button");
    btn.textContent=label;
    if (!index) btn.className="primary";
    btn.onclick=()=>{ $("dialog").close(); handler(); };
    $("buttons").append(btn);
  }
  $("dialog").showModal();
}
$("dialog").oncancel=e=>e.preventDefault();
function restart(level=game?.level || "easy") { return request("new",{level}); }
async function request(action,data={}) {
  if (busy) return;
  busy=true;
  try {
    const result=AntGame.play(action,data);
    const firstVisit=!game;
    game=result;
    if (action==="attack") {
      startBattle();
    } else if (action==="new") {
      resetBoard();
      if (firstVisit) $("intro").showModal();
      tone(420,.12,660);
    } else {
      drawCell(data.cell);
      updateStats();
      if (game.phase==="ready") {
        tone(520,.36,1046);
        modal("找出所有间谍，开始攻击","已找出全部 "+game.total+" 只蜜蜂，误铲 "+mistakes()+" 只蚂蚁。<br>点击 OK 后，剩余蚂蚁将自动守卫蚁巢。",
          [["OK · 开始攻击",()=>request("attack")],["Reset · 重开",()=>restart()]]);
      } else if (action==="flag") {
        tone(550);
        hint(game.flags.includes(data.cell)?"已标记。再次标记或右键可取消，铲子不会挖开旗子。":"已取消标记。");
      } else if (game.found.includes(data.cell)) {
        tone(470,.19,930);
        hint("发现间谍！蜜蜂将保持静止，直到你下令攻击。");
      } else {
        tone(210,.16,68);
        hint("误铲了"+roles[game.roles[data.cell]][0]+"，周围共有 "+game.dug[data.cell]+" 只蜜蜂（含已发现）。");
      }
    }
  } catch(err) {
    modal("对局中断","请重新开局再试。",[["重新开局",()=>restart()]]);
    console.error(err);
  } finally { busy=false; }
}

const mistakes=()=>Object.keys(game.dug).length;
const hint=text=>$("hint").textContent=text;
function tool(flag) {
  marking=flag;
  $("shovel").setAttribute("aria-pressed",!flag);
  $("mark").setAttribute("aria-pressed",flag);
  hint(flag?"点击格子插旗或取消标记。标记不会揭露身份。":"点击铲除，选择「标记」或右键插旗。数字表示周围八格的蜜蜂总数，铲掉的真蚂蚁不会回来。");
}
function resetBoard() {
  playback=null;
  const hard=game.level==="hard";
  document.querySelector("main").classList.toggle("hard",hard);
  document.querySelector(".field").style.setProperty("--safe",game.safe);
  for (const level of ["easy","hard"]) $(level).setAttribute("aria-pressed",game.level===level);
  $("stage").innerHTML=icon("search")+"探查阶段";
  $("play").hidden=true; $("tools").hidden=false;
  $("countLabel").textContent="已找出";
  $("guide").innerHTML=Object.entries(roles).slice(0,hard?6:4).map(([kind,[name,desc]])=>
    '<div class="unit">'+actor(kind)+'<div><b>'+name+'</b><small>'+desc+'</small></div></div>').join("");
  grid.replaceChildren();
  cells.length=0;
  game.roles.forEach((kind,i)=>{
    const tile=document.createElement("button");
    tile.onclick=()=>choose(i,marking);
    tile.oncontextmenu=e=>{e.preventDefault();choose(i,true);};
    grid.append(tile);
    cells.push(tile);
    drawCell(i);
  });
  tool(false); updateStats();
}
function updateStats(){
  $("count").textContent=game.found.length+" / "+game.total;
  $("errors").textContent=mistakes();
}
function choose(i,flag) {
  if (busy || game.phase!=="explore" || game.found.includes(i) || i in game.dug) return;
  if (!flag && game.flags.includes(i)) return hint("这里有旗子。请先用右键或标记工具取消，再使用铲子。");
  request(flag?"flag":"dig",{cell:i});
}
function tileStyle(i) { return "cell"+((Math.floor(i/10)+i)%2?" alt":""); }
function drawCell(i) {
  const tile=cells[i], found=game.found.includes(i), dug=i in game.dug, flag=game.flags.includes(i);
  const name=found?"间谍蜜蜂":dug?"周围有 "+game.dug[i]+" 只蜜蜂":roles[game.roles[i]][0];
  tile.className=tileStyle(i)+(found?" spy":dug?" open":flag?" flagged":"");
  tile.disabled=found||dug;
  tile.setAttribute("aria-label",(Math.floor(i/10)+1)+" 行 "+(i%10+1)+" 列 "+name+(flag?" 已标记":""));
  tile.title=name+(found||dug?"":(i%10<game.safe?" · 安全区":" · 身份未知"));
  const n=game.dug[i];
  tile.innerHTML=dug?'<b style="color:'+numbers[n]+'">'+n+'</b>':actor(found?"Bee":game.roles[i])+
    (flag?'<svg class="flag"><use href="#flag"/></svg>':"");
}
$("shovel").onclick=()=>tool(false);
$("mark").onclick=()=>tool(true);
$("reset").onclick=()=>restart();
for(const level of ["easy","hard"]) $(level).onclick=()=>{ if(game?.level!==level) restart(level); };
const entries = {
  Thrower: {damage:"1", hp:1, skill:"每回合向右投出一片叶子，攻击同一路最近的蜜蜂，也能攻击同格目标。", similar:"豌豆射手"},
  Short: {damage:"1", hp:1, skill:"攻击同格或右侧 3 格内最近的蜜蜂。敌人贴近时，它仍能出手。", similar:"小喷菇"},
  Long: {damage:"1", hp:1, skill:"只攻击右侧至少 5 格外的蜜蜂，优先选择射程内最近的目标。近处的敌人要交给队友。", similar:"豌豆射手（这里有最短射程限制）"},
  Wall: {damage:"0", hp:4, skill:"用砖墙挡住同格的蜜蜂，为同一路的射手争取时间。墙蚁不会主动攻击。", similar:"坚果墙"},
  Double: {damage:"左右各 1", hp:1, hard:true, skill:"左右两侧各攻击最近的一只蜜蜂。同格目标算在右侧，一侧没有目标时也不会向另一侧补射。", similar:"裂荚射手（双向攻击）"},
  Backward: {damage:"2", hp:1, hard:true, skill:"优先攻击同格蜜蜂，否则向左攻击最近的蜜蜂，专门拦截已经绕到防线后方的间谍。", similar:"朝左的双发射手（一次造成 2 点伤害）"},
  Bee: {damage:"1", hp:3, skill:"伪装成蚂蚁，暴露后原地等待。反攻时沿本路向左移动，遇到同格蚂蚁就停下攻击。", similar:"普通僵尸"}
};
const book=$("handbook");
const unitName=kind=>kind==="Bee" ? "普通蜜蜂" : roles[kind][0];
function showEntry(kind) {
  const info=entries[kind];
  for(const btn of $("roster").children) btn.setAttribute("aria-pressed",btn.dataset.kind===kind);
  $("entry").innerHTML='<div class="portrait">'+actor(kind)+'</div><div>'+
    '<h3>'+unitName(kind)+(info.hard?'<small>困难模式</small>':'')+'</h3>'+
    '<div class="values"><b>伤害 '+info.damage+'</b><b>血量 '+info.hp+'</b></div>'+
    '<p><strong>技能</strong>　'+info.skill+'</p>'+
    '<p class="similar">类似《植物大战僵尸》中的'+info.similar+'。</p></div>';
}
for(const kind of Object.keys(entries)) {
  const button=document.createElement("button");
  button.dataset.kind=kind;
  button.innerHTML=actor(kind)+unitName(kind);
  button.onclick=()=>showEntry(kind);
  $("roster").append(button);
}
showEntry("Thrower");
function openBook() {
  if(busy) return;
  const fromIntro=$("intro").open;
  const resume=playback && !playback.paused;
  if(resume) togglePause();
  if(fromIntro) $("intro").close();
  $("book-done").textContent=fromIntro?"直接开始":"返回游戏";
  $("back-to-intro").hidden=!fromIntro;
  book.onclose=()=>{
    if(fromIntro && book.returnValue!=="start") $("intro").showModal();
    if(resume && playback) togglePause();
  };
  book.returnValue="";
  book.showModal();
  book.scrollTop=0;
}
$("begin").onclick=()=>$("intro").close();
$("read").onclick=$("help").onclick=openBook;
$("book-done").onclick=()=>book.close("start");
$("back-to-intro").onclick=()=>book.close("back");

// Only positions between two frames are interpolated.
function health(hp,max) {
  return '<span class="hp"><i style="width:'+100*hp/max+'%"></i></span>';
}
function startBattle(){
  $("play").hidden=false; $("tools").hidden=true;
  $("countLabel").textContent="存活蜜蜂";
  $("pause").textContent="暂停"; $("speed").textContent="1× 速度";
  hint("蚂蚁先攻击，蜜蜂随后向左移动。别让它们进入左边的蚁巢！");
  // Remove every clue and flag before the first volley, including flagged allies.
  for (const [i,tile] of cells.entries()) {
    tile.innerHTML="";
    tile.className=tileStyle(i);
    tile.disabled=true;
    tile.removeAttribute("title");
    tile.setAttribute("aria-label","草坪");
  }
  const p=playback={frames:game.frames, index:0, paused:false, speed:1, elapsed:0,
    last:performance.now(), bees:new Map(), effects:[]};
  applyFrame(p,p.frames[0]);
  prepare(p);
  requestAnimationFrame(t=>tick(p,t));
}
function beeCoords(frame) {
  const result=new Map(), groups=new Map();
  for(const [id,at,hp] of frame.bees) {
    if(!groups.has(at)) groups.set(at,[]);
    groups.get(at).push([id,hp]);
  }
  for(const [at,group] of groups) group.forEach(([id,hp],i)=>{
    const offset=i-(group.length-1)/2;
    result.set(id,{x:at%10+offset*.23, y:Math.floor(at/10)+offset*.18, hp, size:group.length>1 ? .73 : 1});
  });
  if(frame.breach!=null) result.set(frame.breach,{x:-.86,y:Math.floor(frame.breach/10),size:.85});
  return result;
}
function position(el,x,y) {
  el.style.left=x*10+"%"; el.style.top=y*25+"%";
}
function applyFrame(p,frame) {
  const allies=new Map(frame.ants);
  for(const [i,tile] of cells.entries()) {
    if(!allies.has(i)) { tile.replaceChildren(); continue; }
    if(!tile.firstChild) tile.innerHTML=actor(game.roles[i]);
    if(game.roles[i]==="Wall"){
      tile.querySelector(".hp")?.remove();
      tile.insertAdjacentHTML("beforeend",health(allies.get(i),4));
    }
  }
  const coords=beeCoords(frame);
  for(const [id,el] of p.bees) if(!coords.has(id)) {el.remove();p.bees.delete(id);}
  for(const [id,pos] of coords) {
    let el=p.bees.get(id);
    if(!el) {
      el=document.createElement("div");
      el.className="flyer";
      el.innerHTML=actor("Bee");
      grid.append(el);p.bees.set(id,el);
    }
    position(el,pos.x,pos.y);
    el.style.transform="scale("+pos.size+")";
    el.querySelector(".hp")?.remove();
    if(pos.hp) el.insertAdjacentHTML("beforeend",health(pos.hp,3));
    el.classList.toggle("engaged",allies.has(Math.round(pos.y)*10+Math.round(pos.x)));
  }
  $("count").textContent=coords.size+" / "+game.total;
}
function prepare(p) {
  const current=p.frames[p.index], next=p.frames[p.index+1];
  if(!next) return finish(current);
  $("stage").textContent="第 "+next.turn+" 回合";
  p.elapsed=0;
  p.duration=next.step==="shoot"?670:590;
  p.effects=[];
  if(next.step==="shoot"){
    if(next.shots.length) tone(720,.14,230);
    for(const [from,to] of next.shots) {
      const leaf=document.createElement("div");
      leaf.className="leaf";
      grid.append(leaf);
      const shooter=cells[from].firstChild;
      p.effects.push(t=>{
        position(leaf,from%10+(to-from)*t+.42, Math.floor(from/10)+.46-.27*Math.sin(t*Math.PI));
        leaf.style.transform="rotate("+(t*350)+"deg)";
        shooter.style.transform="translateX("+(-Math.sign(to-from)*Math.sin(t*Math.PI)*12)+"%)";
      });
    }
  } else {
    const prev=beeCoords(current), after=beeCoords(next);
    for(const [id,target] of after) {
      const src=prev.get(id), el=p.bees.get(id);
      if(src.x===target.x && src.y===target.y) tone(165,.1,77);
      p.effects.push(t=>{
        const bump=src.x===target.x ? .23*Math.sin(t*Math.PI) : 0;
        position(el,src.x+(target.x-src.x)*t-bump,src.y+(target.y-src.y)*t-.085*Math.sin(t*Math.PI));
      });
    }
  }
  p.effects.forEach(f=>f(0));
}
function tick(p,time) {
  if(playback!==p) return;
  if(!p.paused) {
    p.elapsed+=Math.max(0,Math.min(100,time-p.last))*p.speed;
    const t=Math.min(1,p.elapsed/p.duration);
    p.effects.forEach(f=>f(t));
    if(t===1) {
      grid.querySelectorAll(".leaf").forEach(el=>el.remove());
      applyFrame(p,p.frames[++p.index]);
      prepare(p);
    }
  }
  p.last=time;
  if(playback===p) requestAnimationFrame(t=>tick(p,t));
}
function finish(frame) {
  playback=null;
  $("play").hidden=true;
  const won=game.phase==="won";
  const title=won?"防守成功！":"蚁巢失守";
  const detail=won?"所有间谍已被消灭。":"第 "+(Math.floor(frame.breach/10)+1)+" 路的蜜蜂进入了蚁巢。";
  $("stage").textContent=title;
  hint(detail+" 点击「重新开始」挑战新地图。");
  tone(won?390:320,.55,won?1046:70);
  const ended=game;
  function showResult(){
    if(game!==ended || busy) return;
    if(book.open) {
      book.addEventListener("close",showResult,{once:true});
      return;
    }
    $("dialog").close();
    modal(title,detail+"<br>经历 "+frame.turn+" 回合，误铲 "+mistakes()+" 只，剩余 "+frame.ants.length+" 只蚂蚁。",
      [["再来一局",()=>restart()],["查看战场",()=>{}]],!won);
  }
  setTimeout(showResult,420);
}
function togglePause() {
  if(!playback) return;
  playback.paused=!playback.paused;
  $("pause").textContent=playback.paused?"继续":"暂停";
}
$("pause").onclick=togglePause;
$("speed").onclick=()=>{
  if(!playback) return;
  playback.speed=playback.speed===1?2:1;
  $("speed").textContent=playback.speed+"× 速度";
};
restart();
