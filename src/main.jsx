import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {createRoot} from 'react-dom/client';
import * as Blockly from 'blockly';
import 'blockly/blocks';
import {Play, Square, RotateCcw, Trash2, ChevronLeft, ChevronRight, Flag, Code2, Trophy, Pause} from 'lucide-react';
import './style.css';

// Maps use row/column coordinates. Black tiles are walkable stepping stones;
// Level 5 is a continuous corridor. Berry coordinates are collectible goals.
const LEVELS = [
 {name:'First Steps', hint:'Help the fox reach the berries.', size:4, start:[1,0], dir:1, path:[[0,0],[0,1],[0,2],[0,3],[1,0],[1,1],[1,2],[1,3],[2,0],[2,1],[2,2],[2,3],[3,0],[3,1],[3,2],[3,3]], berries:[[2,3]], walls:[]},
 {name:'Collect the Berries', hint:'Explore the board and collect the berries.', size:5, start:[4,4], dir:3, path:Array.from({length:25},(_,i)=>[Math.floor(i/5),i%5]), berries:[[0,0],[0,4],[4,0]], walls:[]},
 {name:'Berry Road', hint:'Find a route through the berry field.', size:5, start:[4,0], dir:0, path:Array.from({length:25},(_,i)=>[Math.floor(i/5),i%5]), berries:[[0,0],[0,1],[0,2],[0,3],[0,4]], walls:[]},
 {name:'Avoid the Walls', hint:'Navigate around the brick wall and collect the berries.', size:5, start:[4,2], dir:0, path:Array.from({length:25},(_,i)=>[Math.floor(i/5),i%5]), berries:[[1,0],[1,1],[1,2],[1,3]], walls:[[2,0],[2,1],[2,2],[2,3]]},
 {name:'The Maze', hint:'Use Forever and If Path Right to follow the maze.', size:13, start:[11,1], dir:1,
  path:[[11,1],[11,2],[11,3],[11,4],[11,5],[11,6],[11,7],[11,8],[11,9],[11,10],[11,11],[10,11],[9,11],[8,11],[7,11],[6,11],[5,11],[4,11],[3,11],[2,11],[1,11],[1,10],[1,9],[1,8],[1,7],[1,6],[1,5],[1,4],[1,3],[1,2],[1,1],[2,1],[3,1],[4,1],[5,1],[6,1],[7,1],[8,1],[9,1],[9,2],[9,3],[9,4],[9,5]], berries:[[9,5]], walls:[]}
];

const blockDefs = [
 {type:'fox_move', message0:'Move Forward', previousStatement:null,nextStatement:null,colour:35},
 {type:'fox_left', message0:'Turn Left', previousStatement:null,nextStatement:null,colour:205},
 {type:'fox_right', message0:'Turn Right', previousStatement:null,nextStatement:null,colour:205},
 {type:'fox_repeat', message0:'Repeat %1 times %2', args0:[{type:'field_number',name:'TIMES',value:5,min:1,max:100,precision:1},{type:'input_statement',name:'DO'}],previousStatement:null,nextStatement:null,colour:275},
 {type:'fox_forever', message0:'Forever %1',args0:[{type:'input_statement',name:'DO'}],previousStatement:null,nextStatement:null,colour:275},
 {type:'fox_if_right',message0:'If Path Right %1',args0:[{type:'input_statement',name:'DO'}],previousStatement:null,nextStatement:null,colour:135},
 {type:'fox_if_left',message0:'If Path Left %1',args0:[{type:'input_statement',name:'DO'}],previousStatement:null,nextStatement:null,colour:135}
];
Blockly.defineBlocksWithJsonArray(blockDefs);
const toolbox = {kind:'categoryToolbox',contents:[
 {kind:'category',name:'Movement',colour:'#E9A23B',contents:[{kind:'block',type:'fox_move'},{kind:'block',type:'fox_left'},{kind:'block',type:'fox_right'}]},
 {kind:'category',name:'Loops',colour:'#9B70D0',contents:[{kind:'block',type:'fox_repeat'},{kind:'block',type:'fox_forever'}]},
 {kind:'category',name:'Conditions',colour:'#55A875',contents:[{kind:'block',type:'fox_if_right'},{kind:'block',type:'fox_if_left'}]}
]};

function statements(first, limit={count:0,max:1000}) {
 const out=[]; let b=first;
 while(b && limit.count++ < limit.max) {
  const t=b.type;
  if(t==='fox_move') out.push({op:'move'});
  else if(t==='fox_left') out.push({op:'left'});
  else if(t==='fox_right') out.push({op:'right'});
  else if(t==='fox_repeat') out.push({op:'repeat',n:Math.max(1,Math.min(100,Number(b.getFieldValue('TIMES'))||1)),body:statements(b.getInputTargetBlock('DO'),limit)});
  else if(t==='fox_forever') out.push({op:'forever',body:statements(b.getInputTargetBlock('DO'),limit)});
  else if(t==='fox_if_right') out.push({op:'ifRight',body:statements(b.getInputTargetBlock('DO'),limit)});
  else if(t==='fox_if_left') out.push({op:'ifLeft',body:statements(b.getInputTargetBlock('DO'),limit)});
  b=b.getNextBlock();
 }
 return out;
}
function flatten(program, cap=400) {
 const out=[];
 function walk(nodes, depth=0) { if(depth>12)return; for(const n of nodes){ if(out.length>=cap)return;
  if(n.op==='move'||n.op==='left'||n.op==='right') out.push(n.op);
  else if(n.op==='repeat') for(let i=0;i<n.n && out.length<cap;i++) walk(n.body,depth+1);
  else if(n.op==='forever') { // bounded simulation so an educational infinite loop remains stoppable
    let guard=0; while(guard++<cap && out.length<cap) {const before=out.length; walk(n.body,depth+1); if(out.length===before)break;}
  } else if(n.op==='ifRight'||n.op==='ifLeft') out.push({condition:n.op,body:n.body,depth});
 }}
 walk(program); return out;
}

function App(){
 const [levelIndex,setLevelIndex]=useState(0); const [running,setRunning]=useState(false); const [status,setStatus]=useState('Ready to code'); const [message,setMessage]=useState('Build a program and press Run.');
 const [fox,setFox]=useState(null); const [berries,setBerries]=useState([]); const [visited,setVisited]=useState(0); const [done,setDone]=useState(false); const [speed,setSpeed]=useState(420);
 const wsRef=useRef(null), blockDiv=useRef(null), runRef=useRef(false), timerRef=useRef(null), stateRef=useRef(null);
 const level=LEVELS[levelIndex];
 const passable=useMemo(()=>new Set(level.path.map(([r,c])=>`${r},${c}`)),[level]);
 const walls=useMemo(()=>new Set((level.walls||[]).map(([r,c])=>`${r},${c}`)),[level]);
 const resetBoard=useCallback(()=>{setFox({r:level.start[0],c:level.start[1],dir:level.dir});setBerries(level.berries.map(([r,c])=>`${r},${c}`));setVisited(0);setDone(false);},[level]);
 useEffect(()=>{resetBoard();setStatus('Ready to code');setMessage('Build a program and press Run.');},[levelIndex,resetBoard]);
 useEffect(()=>{
  if(!blockDiv.current)return;
  const ws=Blockly.inject(blockDiv.current,{toolbox,renderer:'zelos',theme:Blockly.Theme?Blockly.Themes.Classic:undefined,trashcan:true,scrollbars:true,move:{scrollbars:true,drag:true,click:true},zoom:{controls:true,wheel:true,startScale:0.9,maxScale:1.35,minScale:0.55}});
  wsRef.current=ws;
  const saved=localStorage.getItem(`fox-workspace-${levelIndex}`); if(saved){try{Blockly.serialization.workspaces.load(JSON.parse(saved),ws);}catch{}}
  ws.addChangeListener(()=>{if(!ws.isDragging())localStorage.setItem(`fox-workspace-${levelIndex}`,JSON.stringify(Blockly.serialization.workspaces.save(ws)));});
  return ()=>{ws.dispose();wsRef.current=null;};
 },[levelIndex]);
 const stop=()=>{runRef.current=false;setRunning(false);if(timerRef.current)clearTimeout(timerRef.current);};
 const clear=()=>{stop();wsRef.current?.clear();localStorage.removeItem(`fox-workspace-${levelIndex}`);resetBoard();setStatus('Workspace cleared');setMessage('Your blocks have been cleared.');};
 const reset=()=>{stop();resetBoard();setStatus('Board reset');setMessage('Fox is back at the starting point.');};
 const run=()=>{
  if(!wsRef.current)return; stop(); resetBoard();
  const program=wsRef.current.getTopBlocks(true).flatMap(b=>statements(b));
  const instructions=flatten(program,400); let pc=0, pos={r:level.start[0],c:level.start[1],dir:level.dir}, collected=level.berries.map(([r,c])=>`${r},${c}`), steps=0;
  runRef.current=true;setRunning(true);setStatus('Running');setMessage('Fox is following your code…');
  const delta=[[ -1,0],[0,1],[1,0],[0,-1]];
  const advance=()=>{
   if(!runRef.current)return;
   if(pc>=instructions.length){finish('Program ended. Try changing your code to reach all berries.');return;}
   let ins=instructions[pc++];
   if(typeof ins==='object' && ins.condition){const d=ins.condition==='ifRight'?(pos.dir+1)%4:(pos.dir+3)%4;const [dr,dc]=delta[d];if(passable.has(`${pos.r+dr},${pos.c+dc}`)&&!walls.has(`${pos.r+dr},${pos.c+dc}`)){const nested=flatten(ins.body,100);instructions.splice(pc,0,...nested);} }
   else if(ins==='left')pos.dir=(pos.dir+3)%4;
   else if(ins==='right')pos.dir=(pos.dir+1)%4;
   else if(ins==='move') {const [dr,dc]=delta[pos.dir],nr=pos.r+dr,nc=pos.c+dc,key=`${nr},${nc}`;if(!passable.has(key)||walls.has(key)){setFox({...pos});finish('Oops! The fox reached an obstacle. Change your code and try again.');return;}pos={...pos,r:nr,c:nc};steps++;collected=collected.filter(x=>x!==key);}
   setFox({...pos});setBerries([...collected]);setVisited(steps);
   if(collected.length===0){setDone(true);finish('Amazing! You collected all the berries!');return;}
   if(steps>=400){finish('Safety limit reached. Check your Forever loop.');return;}
   timerRef.current=setTimeout(advance,speed);
  };
  function finish(msg){runRef.current=false;setRunning(false);setStatus(collected.length===0?'Level completed':'Program stopped');setMessage(msg);if(collected.length===0){setDone(true);localStorage.setItem(`fox-level-${levelIndex}-done`,'true');}}
  stateRef.current={stop};timerRef.current=setTimeout(advance,250);
 };
 const isDone=done||localStorage.getItem(`fox-level-${levelIndex}-done`)==='true';
 return <div className="app-shell">
  <header className="topbar"><div className="brand"><div className="brand-icon">🦊</div><div><b>Fox Code Adventure</b><small>Learn to code, one step at a time</small></div></div><div className="top-actions"><span className="saved"><i/> Progress saved locally</span><button className="icon-btn" onClick={()=>{setLevelIndex(0);}} title="Home"><Flag size={17}/></button></div></header>
  <main className="main">
   <section className="level-strip"><div><div className="eyebrow">YOUR ADVENTURE</div><h1>Choose a level</h1></div><div className="level-buttons">{LEVELS.map((l,i)=><button key={i} className={`level-pill ${levelIndex===i?'active':''} ${localStorage.getItem(`fox-level-${i}-done`)==='true'?'complete':''}`} onClick={()=>{stop();setLevelIndex(i);}}><span>{i+1}</span>Level {i+1}{localStorage.getItem(`fox-level-${i}-done`)==='true'?' ✓':''}</button>)}</div></section>
   <div className="workspace-layout">
    <section className="editor-panel panel"><div className="panel-heading"><div className="heading-icon purple"><Code2 size={18}/></div><div><h2>Code editor</h2><p>Drag blocks and snap them together</p></div><span className="block-count">7 blocks</span></div><div className="blockly-wrap" ref={blockDiv}/><div className="editor-foot"><span>Tip: put actions inside loops and conditions.</span><button className="text-button" onClick={clear}><Trash2 size={14}/> Clear blocks</button></div></section>
    <section className="game-panel panel"><div className="panel-heading"><div className="heading-icon green"><Flag size={18}/></div><div><h2>Level {levelIndex+1}: {level.name}</h2><p>{level.hint}</p></div><span className={`status ${running?'live':isDone?'won':''}`}>{running?'Running':isDone?'Completed':'Ready'}</span></div>
     <div className="game-board" style={{'--grid':level.size}}>{Array.from({length:level.size*level.size},(_,i)=>{const r=Math.floor(i/level.size),c=i%level.size,key=`${r},${c}`,onPath=passable.has(key),wall=walls.has(key),berry=berries.includes(key),isFox=fox?.r===r&&fox?.c===c;return <div key={key} className={`tile ${onPath?'path':''} ${wall?'wall':''}`}>{wall?<span className="brick">▦</span>:null}{berry&&<span className="berry">🫐</span>}{isFox&&<span className="fox" style={{transform:`rotate(${fox.dir*90}deg)`}}>🦊</span>}</div>})}</div>
     <div className="game-controls"><button className="run-btn" onClick={run} disabled={running}><Play size={17} fill="currentColor"/> Run</button><button className="control-btn" onClick={stop} disabled={!running}><Square size={15}/> Stop</button><button className="control-btn" onClick={reset}><RotateCcw size={15}/> Reset</button><label className="speed">Speed <select value={speed} onChange={e=>setSpeed(Number(e.target.value))}><option value="700">Slow</option><option value="420">Normal</option><option value="180">Fast</option></select></label></div>
     <div className={`feedback ${isDone?'success':''}`}><span className="feedback-icon">{isDone?'🏆':running?'🐾':'💡'}</span><div><b>{status}</b><p>{message}</p></div></div>
     <div className="stats"><span>Steps: <b>{visited}</b></span><span>Berries left: <b>{berries.length}</b></span><span>Goal: <b>{level.berries.length} berries</b></span></div>
    </section>
   </div>
   <footer><span>🦊 Fox Code Adventure</span><span>Experiment, make mistakes, and learn!</span></footer>
  </main>
 </div>
}

createRoot(document.getElementById('root')).render(<App/>);
