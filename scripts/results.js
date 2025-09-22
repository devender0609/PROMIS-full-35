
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

function yBar(v,h,pt,pb){ return pt + (h-pt-pb)*(1-(v/80)); }
function drawBars(T){
  const keys=DOMAINS.map(d=>d.key), w=1000,h=280,pl=80,pr=20,pt=26,pb=40, step=(w-pl-pr)/keys.length, bw=step*0.62;
  const y=(v)=>yBar(v,h,pt,pb);
  let svg=`<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">`;
  const y53=y(53), y47=y(47);
  svg+=`<rect x="${pl}" y="${y53}" width="${w-pr-pl}" height="${Math.max(1,y47-y53)}" fill="var(--lav)"/>`;
  [50,40,60].forEach((v,i)=>{ const d=i===0?'6,6':'3,6'; const yy=y(v); svg+=`<line x1="${pl}" y1="${yy}" x2="${w-pr}" y2="${yy}" stroke="red" stroke-dasharray="${d}"/>`; });
  keys.forEach((k,i)=>{
    const v=T[k]; const x=pl+i*step+(step-bw)/2; const yy=y(v); const bh=h-pb-yy; const col=COLORS[k];
    svg+=`<rect x="${x}" y="${yy}" width="${bw}" height="${bh}" fill="${col}"/>`;
    svg+=`<text x="${x+bw/2}" y="${yy-8}" text-anchor="middle" font-size="12" fill="#334">${v.toFixed(1)}</text>`;
  });
  svg+='</svg>'; document.getElementById('bars').innerHTML=svg;
}

function drawTrend(hist){
  const w=1000,h=320,pl=70,pr=16,pt=24,pb=44;
  if(!hist.length){ document.getElementById('trend').innerHTML='<div class="caption">No prior surveys.</div>'; document.getElementById('legend').innerHTML=''; return; }
  const labels=hist.map(o=>new Date(o.t).toLocaleDateString());
  const xs=labels.map((_,i)=>pl+i*((w-pl-pr)/Math.max(1,labels.length-1)));
  const y=v=>pt+(h-pt-pb)*(1-(v/80));
  let svg=`<svg id="trendSVG" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" style="touch-action:none">`;
  svg+=`<line x1="${pl}" y1="${h-pb}" x2="${w-pr}" y2="${h-pb}" stroke="#ccc"/>`;
  svg+=`<line x1="${pl}" y1="${pt}" x2="${pl}" y2="${h-pb}" stroke="#ccc"/>`;
  [50,40,60].forEach((v,i)=>{ const d=i===0?'6,6':'3,6'; const yy=y(v); svg+=`<line x1="${pl}" y1="${yy}" x2="${w-pr}" y2="${yy}" stroke="red" stroke-dasharray="${d}"/>`; });
  DOMAINS.forEach(dom=>{
    let path=''; const c=COLORS[dom.key];
    hist.forEach((p,i)=>{ const yy=y(p.scores[dom.key]); const x=xs[i]; path+=(i?'L':'M')+x+','+yy+' '; });
    svg+=`<path d="${path}" fill="none" stroke="${c}" stroke-width="2"/>`;
    hist.forEach((p,i)=>{
      const yy=y(p.scores[dom.key]); const x=xs[i];
      svg+=`<circle class="pt" data-domain="${dom.name}" data-value="${p.scores[dom.key].toFixed(1)}" data-date="${labels[i]}" cx="${x}" cy="${yy}" r="5" fill="${c}"/>`;
    });
  });
  labels.forEach((lb,i)=>{ svg+=`<text x="${xs[i]}" y="${h-10}" font-size="11" fill="#334" text-anchor="middle">${lb}</text>`; });
  svg+='</svg>';
  document.getElementById('trend').innerHTML=svg;
  document.getElementById('legend').innerHTML = DOMAINS.map(d=>`<span><span class="sw" style="background:${COLORS[d.key]}"></span>${d.name}</span>`).join('');

  const tip = document.getElementById('tooltip');
  document.querySelectorAll('#trendSVG .pt').forEach(el=>{
    el.addEventListener('mouseenter', e=>{
      const d = e.target.dataset;
      tip.textContent = `${d.domain}: ${d.value} T on ${d.date}`;
      tip.style.display='block';
    });
    el.addEventListener('mouseleave', ()=>{ tip.style.display='none'; });
    el.addEventListener('mousemove', e=>{
      tip.style.left = e.pageX + 'px';
      tip.style.top  = e.pageY + 'px';
    });
    el.addEventListener('touchstart', e=>{
      const d = e.target.dataset;
      const t = e.touches[0];
      tip.textContent = `${d.domain}: ${d.value} T on ${d.date}`;
      tip.style.left = (t.pageX)+'px';
      tip.style.top  = (t.pageY)+'px';
      tip.style.display='block';
    }, {passive:true});
    el.addEventListener('touchend', ()=>{ tip.style.display='none'; }, {passive:true});
  });
}

function renderResults(){
  const payload = JSON.parse(localStorage.getItem('promis_last_result') || 'null');
  if(!payload){ document.body.innerHTML='<div class="wrap"><section class="card"><p>No recent survey found.</p></section></div>'; return; }
  const {t,sid,scores} = payload;
  document.getElementById('ts').textContent = new Date(t).toLocaleString();
  document.getElementById('sid').textContent = sid;

  const rows=document.getElementById('rows'); rows.innerHTML='';
  DOMAINS.forEach(dom=>{
    const v=scores[dom.key];
    const pos=(dom.key==='PF'||dom.key==='SR');
    let cls='none', cat='None–Mild';
    if (pos){
      if (v>=60){cls='none'; cat='High Function';}
      else if (v>=40){cls='none'; cat='None–Mild';}
      else if (v>=30){cls='mild'; cat='Mild Limitation';}
      else {cls='moderate'; cat='Moderate–Severe Limitation';}
    }else{
      if (v<40){cls='none'; cat='None–Mild';}
      else if (v<60){cls='moderate'; cat='Moderate';}
      else {cls='severe'; cat='Severe';}
    }
    const tr=document.createElement('tr');
    tr.innerHTML=`<td>${dom.name}</td><td><strong>${v.toFixed(1)}</strong></td><td><span class="badge ${cls}">${cat}</span></td><td>PROMIS T-score (mean 50, SD 10). Higher scores indicate ${pos?'BETTER function/ability':'MORE of the symptom/problem'}.</td>`;
    rows.appendChild(tr);
  });

  drawBars(scores);

  const hist = JSON.parse(localStorage.getItem('promis_history')||'[]');
  drawTrend(hist);

  document.getElementById('finishBtn').onclick = ()=> location.href='https://texasspineandscoliosis.com/';
  document.getElementById('emailBtn').onclick = ()=>{
    const lines = Array.from(rows.querySelectorAll('tr'))
      .map(tr=>Array.from(tr.querySelectorAll('td')).slice(0,2).map(td=>td.innerText).join(': ')).join('%0D%0A');
    location.href = `mailto:?subject=PROMIS Results&body=${lines}`;
  };
}

renderResults();
