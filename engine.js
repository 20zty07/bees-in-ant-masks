"use strict";
// Browser-only version of the local game. Each tab owns its board and playback.
const AntGame = (() => {
  const cells = Array.from({length:40}, (_,i)=>i);
  const row = i=>Math.floor(i/10);
  const nearby = cells.map(i=>cells.filter(j=>i!==j && Math.abs(i%10-j%10)<=1 && Math.abs(row(i)-row(j))<=1));
  const cost = {Long:1, Wall:2, Short:3, Thrower:4, Backward:5, Double:6};
  const pick = array=>array[Math.floor(Math.random()*array.length)];
  const standard = ["Thrower","Short","Long","Wall"];
  const special = ["Double","Backward"];
  let current;

  function fight({roles,spies}, dug={}, frames=null) {
    const hp=roles.map((kind,i)=>spies.has(i)||i in dug ? 0 : kind==="Wall"?4:1);
    const bees=cells.filter(i=>spies.has(i)).map(i=>({origin:i,at:i,hp:3}));
    const groups=cells.map(()=>[]);
    for(const bee of bees) groups[bee.at].push(bee);
    let turn=0, shots=[];
    function record(step,breach=null) {
      if(!frames) return;
      const living=groups.flat().filter(b=>b.hp>0).map(b=>[b.origin,b.at,b.hp]);
      frames.push({step,turn,shots,breach,bees:living,ants:cells.filter(i=>hp[i]).map(i=>[i,hp[i]])});
      shots=[];
    }
    function fire(i,direction,min,max,damage) {
      for(let distance=min;distance<=max;distance++) {
        const at=i+direction*distance;
        if(row(at)!==row(i)) break;
        const target=groups[at].find(b=>b.hp>0);
        if(!target) continue;
        target.hp-=damage;
        if(frames) shots.push([i,at]);
        break;
      }
    }
    record("start");
    while(bees.some(b=>b.hp>0)) {
      turn++;
      for(const i of cells) {
        if(!hp[i]) continue;
        const role=roles[i];
        if(role==="Wall") continue;
        if(role==="Backward") fire(i,-1,0,9,2);
        else fire(i,1,role==="Long"?5:0,role==="Short"?3:9,1);
        if(role==="Double") fire(i,-1,1,9,1);
      }
      record("shoot");
      if(!bees.some(b=>b.hp>0)) return true;
      for(const bee of bees) {
        if(bee.hp<=0) continue;
        const at=bee.at;
        if(hp[at]) { hp[at]--; continue; }
        groups[at].splice(groups[at].indexOf(bee),1);
        if(at%10===0) { record("move",bee.origin); return false; }
        groups[--bee.at].push(bee);
      }
      record("move");
    }
    return true;
  }

  // Probe the layout using only revealed numbers and the apparent ant types.
  function probe(board,area) {
    const unknown=new Set(area), found=new Set(), dug={};
    while(found.size<board.total) {
      const certain=new Set();
      for(const i in dug) {
        const remaining=dug[i]-nearby[i].filter(j=>found.has(j)).length;
        const choices=nearby[i].filter(j=>unknown.has(j));
        if(!remaining) choices.forEach(j=>unknown.delete(j));
        else if(remaining===choices.length) choices.forEach(j=>certain.add(j));
      }
      if(certain.size) {
        certain.forEach(j=>{unknown.delete(j);found.add(j);});
        continue;
      }
      let cell, best=Infinity;
      for(const i of unknown) {
        const score=cost[board.roles[i]]*10-nearby[i].filter(j=>unknown.has(j)).length;
        if(score<best) {best=score;cell=i;}
      }
      unknown.delete(cell);
      if(board.spies.has(cell)) found.add(cell);
      else dug[cell]=nearby[cell].filter(j=>board.spies.has(j)).length;
    }
    return dug;
  }

  function generate(level) {
    const hard=level==="hard", safe=hard?1:4, total=hard?8:6;
    const area=cells.filter(i=>i%10>=safe);
    const empty=Object.fromEntries(area.map(i=>[i,0]));
    for(let attempt=0;attempt<500;attempt++) {
      const roles=cells.map(i=>pick(hard && i%10>=2 && i%10<=4 && Math.random()<.65 ? special : standard));
      if(hard && !special.every(r=>roles.includes(r))) continue;
      const spies=new Set();
      while(spies.size<total) spies.add(pick(area));
      if(current && (cells.every(i=>roles[i]===current.roles[i]) ||
         cells.every(i=>spies.has(i)===current.spies.has(i)))) continue;
      const board={level,safe,total,roles,spies,flags:[],found:[],dug:{},phase:"explore"};
      if(fight(board) && !fight(board,empty) && fight(board,probe(board,area))) return board;
    }
    throw Error("请重新开局");
  }

  function play(action,{level,cell}={}) {
    if(action==="new") current=generate(level);
    const board=current;
    if(action==="attack" && board.phase==="ready") {
      board.frames=[];
      board.phase=fight(board,board.dug,board.frames)?"won":"lost";
    } else if(board.phase==="explore" && cells.includes(cell) &&
              !(cell in board.dug) && !board.found.includes(cell)) {
      const flagged=board.flags.indexOf(cell);
      if(action==="flag") {
        if(flagged<0) board.flags.push(cell);
        else board.flags.splice(flagged,1);
      } else if(action==="dig" && flagged<0) {
        if(board.spies.has(cell)) {
          board.found.push(cell);
          if(board.found.length===board.total) board.phase="ready";
        } else board.dug[cell]=nearby[cell].filter(i=>board.spies.has(i)).length;
      }
    }
    const {spies,...visible}=board;
    return visible;
  }
  return {play};
})();
