
const COLORS = { PF:'#2563eb', PI:'#ef4444', F:'#8b5cf6', A:'#f59e0b', D:'#10b981', SR:'#db2777' };
const DOMAINS=[
  {key:'PF', name:'Physical Function', pos:true},
  {key:'PI', name:'Pain Interference', pos:false},
  {key:'F',  name:'Fatigue', pos:false},
  {key:'A',  name:'Anxiety', pos:false},
  {key:'D',  name:'Depression', pos:false},
  {key:'SR', name:'Ability to Participate in Social Roles', pos:true},
];
const $ = s => document.querySelector(s);
function normKey(k){ return (k||'').toString().trim().toUpperCase(); }
function shuffle(a){ return a.map(v=>[Math.random(),v]).sort((x,y)=>x[0]-y[0]).map(p=>p[1]); }
function scaleToT(avg){ return 20 + ((avg - 1) / 4) * 60; }

let CROSSWALK=null;
async function loadCrosswalk(){ const r=await fetch('models/crosswalk.json',{cache:'no-store'}); CROSSWALK=await r.json(); }
function mapT(key, t){
  const m = CROSSWALK.models[key];
  let x = t;
  if (m.reverse_input) x = 100 - x;
  const xs = m.x, ys = m.y;
  if (x<=xs[0]) return ys[0];
  if (x>=xs[xs.length-1]) return ys[ys.length-1];
  let i=0; while(!(x>=xs[i] && x<=xs[i+1])) i++;
  const v = ys[i] + (ys[i+1]-ys[i]) * ((x-xs[i])/(xs[i+1]-xs[i]));
  return Math.max(m.clip_min||20, Math.min(m.clip_max||80, v));
}

// Core bank
const BANK=[
  {d:'PF', t:'Are you able to go up and down stairs at a normal pace?'},
  {d:'PF', t:'Are you able to carry a laundry basket up a flight of stairs?'},
  {d:'PI', t:'In the past 7 days, how much did pain interfere with your day-to-day activities?'},
  {d:'PI', t:'In the past 7 days, how much did pain interfere with your enjoyment of social activities?'},
  {d:'F',  t:'In the past 7 days, how fatigued did you feel?'},
  {d:'F',  t:'In the past 7 days, did you run out of energy?'},
  {d:'F',  t:'In the past 7 days, I felt tired.'},
  {d:'A',  t:'In the past 7 days, I felt fearful.'},
  {d:'A',  t:'In the past 7 days, I felt uneasy.'},
  {d:'A',  t:'In the past 7 days, I felt nervous.'},
  {d:'D',  t:'In the past 7 days, I felt hopeless.'},
  {d:'D',  t:'In the past 7 days, I felt depressed.'},
  {d:'D',  t:'In the past 7 days, I felt sad.'},
  {d:'SR', t:'I was able to keep up with my usual social activities with family and friends.'},
  {d:'SR', t:'I was able to participate in work or school responsibilities as needed.'},
  {d:'SR', t:'I could participate fully in my usual roles at work or school.'}
];

// Router-only candidates (prefer SR first), then symptom domains if needed
const BANK_ROUTER=[
  {d:'SR', t:'I felt confident managing my usual roles at home and work.'},
  {d:'SR', t:'I could meet my usual responsibilities despite health issues.'},
  {d:'PF', t:'Are you able to carry a bag of groceries one block?'},
  {d:'PI', t:'In the past 7 days, how much did pain interfere with your ability to concentrate?'},
  {d:'F',  t:'In the past 7 days, how often did you feel worn out?'},
  {d:'A',  t:'In the past 7 days, I felt worried.'},
  {d:'D',  t:'In the past 7 days, I had little interest in doing things.'}
];

function pickPlan(){
  // Balanced 14 (core)
  const target={A:3,D:3,F:3,PI:2,PF:2,SR:1};
  const by={A:[],D:[],F:[],PI:[],PF:[],SR:[]};
  shuffle(BANK).forEach(q=>{ const dk=normKey(q.d); if(by[dk]) by[dk].push({d:dk, t:q.t}); });
  let out=[]; Object.entries(target).forEach(([k,c])=>out=out.concat((by[k]||[]).slice(0,c)));
  return shuffle(out).slice(0,14);
}

// Scoring & mapping
function computeOurT(resps){
  const by={PF:[],PI:[],F:[],A:[],D:[],SR:[]};
  resps.forEach(r=>{ const k=normKey(r.d); if(by[k]) by[k].push(r.v); });
  const T={};
  DOMAINS.forEach(dom=>{
    const arr=by[dom.key];
    if(!arr.length) T[dom.key]=50;
    else { const avg=arr.reduce((a,b)=>a+b,0)/arr.length; const v=dom.pos?avg:(6-avg); T[dom.key]=scaleToT(v); }
  });
  return T;
}
function computeFinal(resps){
  const ours = computeOurT(resps);
  const final={};
  Object.keys(ours).forEach(k=> final[k] = mapT(k, ours[k]) );
  return final;
}

// --- Adaptive routing ---
function needsMore(domKey, tMapped, count){
  // Add item if count is small OR mapped T is near 50 within ±3 (MCID band)
  if (count <= 2) return true;
  return Math.abs(tMapped - 50) <= 3.0;
}
function chooseAdaptiveAdds(resps, already){
  const interim = computeFinal(resps);
  const counts = {PF:0,PI:0,F:0,A:0,D:0,SR:0};
  resps.forEach(r=>{ const k=normKey(r.d); if(counts[k]!==undefined) counts[k]++; });
  const priority = ['SR','PF','PI','F','A','D'].filter(k=>needsMore(k, interim[k], counts[k]));
  const adds=[];
  for (const key of priority){
    const cand = BANK_ROUTER.find(q => normKey(q.d)===key && !already.has(q.t));
    if (cand){ adds.push(cand); already.add(cand.t); }
    if (adds.length>=2) break;
  }
  return adds;
}

// UI wiring
let plan=[], idx=0, responses=[], added=false;
function renderQ(){
  const q=plan[idx]; 
  if(!q){ finish(); return; }
  $('#qtext').textContent=q.t;
  const ans=$('#answers'); ans.innerHTML='';
  const sets={
    PF:[['Unable',1],['Mostly unable',2],['Sometimes able',3],['Mostly able',4],['Completely able',5]],
    PI:[['Not at all',5],['A little bit',4],['Somewhat',3],['Quite a bit',2],['Very much',1]],
    F:[['Not at all',1],['A little',2],['Somewhat',3],['Quite a bit',4],['Very much',5]],
    A:[['Never',1],['Rarely',2],['Sometimes',3],['Often',4],['Always',5]],
    D:[['Never',1],['Rarely',2],['Sometimes',3],['Often',4],['Always',5]],
    SR:[['Unable',1],['Mostly unable',2],['Sometimes able',3],['Mostly able',4],['Completely able',5]]
  };
  (sets[q.d]||[]).forEach(([label,v])=>{
    const b=document.createElement('button'); b.className='opt'; b.textContent=label;
    b.onclick=()=>{
      responses.push({d:q.d,v});
      idx++;
      if (!added && idx>=10){
        const seen = new Set(plan.map(x=>x.t));
        const extra = chooseAdaptiveAdds(responses, seen);
        if (extra.length){
          const remaining = plan.slice(idx);
          plan = plan.slice(0, idx).concat(extra).concat(remaining).slice(0,16);
        }
        added = true;
      }
      const pct = Math.min(100, Math.round((idx/plan.length)*100));
      $('#prog').textContent=pct+'%';
      if(idx>=plan.length) finish(); else renderQ();
    };
    ans.appendChild(b);
  });
}

function finish(){
  const now=new Date();
  const T = computeFinal(responses);
  const keyHist='promis_history';
  const local=JSON.parse(localStorage.getItem(keyHist)||'[]');
  local.push({t:now.toISOString(), scores:T});
  localStorage.setItem(keyHist, JSON.stringify(local));
  localStorage.setItem('promis_last_result', JSON.stringify({t:now.toISOString(), sid:'PROMIS-'+now.getTime(), scores:T}));
  location.href='results.html';
}

(async function init(){
  await loadCrosswalk();
  plan = pickPlan(); idx=0; responses=[]; added=false;
  document.getElementById('prog').textContent='0%';
  renderQ();
})(); 
