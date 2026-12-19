/* 🧪 Alert Studio (v5.31, v6.10-6.11 ▴ MINIMIZE folds): two layouts (1 terminal panes, 2 iPad tabs) over one engine. Network: the chart library and this folder's bar files only. */
"use strict";
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const DAYS=SCEN.map((s,i)=>indicators(buildDay(s,i)));
/* real bars: MODE turns 'real' once SPY's bars load; the made-up days stay only as a fallback */
let MODE='sample';
const isReal=()=>MODE==='real';
const ctk=()=>S.tk!=='ALL'&&(RB[S.tk]||!isReal())?S.tk:'SPY'; // the chart shows SPY for ALL, and while a ticker loads
/* BACKTEST 12M (calendar 2025, the default) or 2Y (2024-25). 2026 stays the locked hold-out either way. */
const spanFrom=()=>S.span==='12m'?'2025-01-01':'0000';
const yrLab=()=>S.span==='12m'?'2025':'2024-25';
const vDays=()=>{const B=RB[ctk()],f=spanFrom();return B?B.days.filter(D=>(D.yr<2026||S.reveal)&&D.date>=f):[]};
function curD(){if(!isReal())return DAYS[S.day];const B=RB[ctk()];const i=B&&B.byDate[S.date];return i!=null?B.days[i]:vDays().slice(-1)[0]}
const endOf=D=>S.rp?Math.min(S.cur,D.N-1):D.N-1;
/* the chosen timeframe's view of a day of the chart ticker (null on 5m and on the sample days) */
const tfOn=()=>isReal()&&S.tf!=='5'&&!!TFN[S.tf];
const tfOv=(D,tk)=>tfOn()&&RB[tk||ctk()]?tfOver(RB[tk||ctk()],D,S.tf):null;
const okSet=()=>isReal()?REAL_OK:null;
const canRun=id=>isReal()?REAL_OK.has(id):!!CATI[id].paint;
const LAYS=[['A','1 · TERMINAL PANES','desktop · library | chart | builder'],['B','2 · iPAD TABS','one column · bottom nav']];
const STEPS=[['PICK BLOCKS','Add any block from the library with + to your alert.'],['BUILD THE ALERT','ON/OFF or SOLO a block to compare.'],['REPLAY A DAY','Step through real days, or jump to the next day with an alert.'],['READ THE RESULT','🔔 marks show each alert. Below: hit rate vs just being long.']];
const DT={TU:'TREND UP',TD:'TREND DOWN',CH:'CHOP',MX:'MIXED'};
const TABI=Object.fromEntries(TABS.map(([n,p])=>[n,p]));
const svg=p=>'<svg viewBox="0 0 24 24">'+p+'</svg>';
/* stored results from the research notes, raw direction first */
const REF={dv5:'Research, SPY 2024-25: Darvas + King 688 alerts, 52.2% hit vs 54.4% just long.',
 lh:'Research: last-half-hour fade 53.2% hit, +0.026% a trade vs +0.003% just long.',
 rug:'Research: rug 47.3% hit.',rugB:'Research: rug 47.3% hit. Reverse rug 63%, the same as just long.',
 revrug:'Research: reverse rug 63% hit, the same as just long.',bpin:'Research: King node pin 24.7% vs 26.4% on the mirror test.',
 rainbow:'Research: rainbow road had 61 cases, too few to call.',beach:'Research: beach ball 44-48% hit, no edge.',
 band:'Research: the range band has no direction edge. −γ days run 1.11-1.17× wider.'};
const defP=id=>Object.fromEntries(CATI[id].ps.map(x=>[x.k,x.def]));
const S={span:'12m',full:false,how:true,lay:'A',day:5,date:null,loading:'',loadErr:'',tk:'SPY',preset:'headline',cfg:null,sel:null,rp:false,cur:77,play:null,spd:1,reveal:false,
 fst:'all',ftf:'all',paint:false,q:'',open:{},ftab:'TERMINAL',fold:{},ov:{map:1,cl:1,band:1,dv:1,vw:0},tf:'10'};  // opens on 10m every time
function loadPreset(k){const P=PRESETS[k];S.preset=k;S.cfg={logic:'all',side:P.side,cool:30,cap:3,
  blocks:P.blocks.map(([id,pp])=>({id,on:true,p:Object.assign(defP(id),pp)}))};S.sel=S.cfg.blocks[0]?S.cfg.blocks[0].id:null}
loadPreset('headline');
/* v6.10: ▴ MINIMIZE on the top bars (panes, how it works, results on), the block library and the build/results column.
   Every fold (and each pane's HIDE) stays as you left it on this device. */
const FOLD_KEY='gexvex.studio.fold';
try{const o=JSON.parse(localStorage.getItem(FOLD_KEY)||'null');if(o){if(o.fold&&typeof o.fold==='object')Object.assign(S.fold,o.fold);if(typeof o.how==='boolean')S.how=o.how}}catch(_){}
function saveFold(){try{localStorage.setItem(FOLD_KEY,JSON.stringify({fold:S.fold,how:S.how}))}catch(_){}}
const minB=(k,a,attr)=>`<button class="minb" ${attr||`data-min="${k}"`} title="Minimize">${a||'▴'}<small>MINIMIZE</small></button>`;

/* ---------------- runs ---------------- */
let RUN=null,RUNC=null,EVR=null;
function runAll(){
  const on=S.cfg.blocks.filter(b=>b.on),wired=on.filter(b=>canRun(b.id));
  if(isReal()){const D=curD();RUN=null;RUNC=runDay(D,S.cfg,REAL_OK,tfOv(D));if((on.length&&!wired.length)||!REAL_SIDE.has(S.cfg.side))RUNC.fires=[];
    EVR=barResults(S.cfg,S.tk,S.reveal,{tf:S.tf,from:spanFrom()});return}
  RUN=DAYS.map(D=>{const r=runDay(D,S.cfg);if(on.length&&!wired.length)r.fires=[];return r});RUNC=RUN[S.day];
  EVR=evResults(S.cfg,S.tk,S.reveal);
}
/* days with an alert for the chart's ticker, for the jump buttons */
const AD_CACHE=new Map();
function alertDays(){const B=RB[ctk()];if(!B)return [];const AF=allFires();return [...AF.keys()].sort((x,y)=>x-y).map(di=>B.days[di].date)}
/* ---------------- small builders ---------------- */
const stB=st=>`<span class="st ${st}">${STS[st][0]} ${STS[st][1]}</span>`;
const ptB=b=>isReal()?(REAL_OK.has(b.id)?'<span class="pt" title="Runs on your real bars">◉ RUNS</span>':'<span class="pt off" title="Needs per-strike maps or IV">○</span>'):b.paint?'<span class="pt" title="Paints on the sample chart">◉ PAINTS</span>':'<span class="pt off">○</span>';
const inCfg=id=>S.cfg.blocks.some(b=>b.id===id);
function filt(b){
  if(S.fst!=='all'&&b.st!==S.fst)return false;if(S.ftf!=='all'&&b.tf!==S.ftf)return false;if(S.paint&&!canRun(b.id))return false;
  if(S.q){const q=S.q.toLowerCase();if(!(b.nm+' '+b.ds+' '+b.src+' '+b.grp).toLowerCase().includes(q))return false}return true}
function libRow(b){
  const o=S.open[b.id];
  return `<div class="lr${o?' open':''}" data-open="${b.id}"><div class="nm">${esc(b.nm)}<small>${esc(b.src)} · ${b.tf}</small></div>
   <div style="display:flex;gap:4px;align-items:center">${ptB(b)}${stB(b.st)}</div>
   <button class="add${inCfg(b.id)?' in':''}" data-add="${b.id}" title="${inCfg(b.id)?'In the alert':'Add to the alert'}">${inCfg(b.id)?'✓':'+'}</button></div>`+
   (o?`<div class="lr-d">${esc(b.ds)}${b.need?`<br><b>Needs:</b> ${esc(b.need)}`:''}${REF[b.id]?`<br><b>Stored:</b> ${esc(REF[b.id])}`:''}<br><span class="note">${STS[b.st][2]}</span></div>`:'');
}
/* v6.11: every library tab (TERMINAL, REAPER…) and every group under it (0DTE MAP · LEVELS…) folds with one tap; a search shows all matches */
const fb=(k,f)=>`<button class="minb fb${f?' un':''}" data-min="${k}" title="${f?'Show':'Minimize'}">${f?'▾':'▴'}<small>${f?'SHOW':'MINIMIZE'}</small></button>`;
const fOn=k=>!S.q&&!!S.fold[k];
function libTab(tab,withHead){
  const bs=CAT.filter(b=>b.tab===tab&&filt(b));if(!bs.length)return withHead?'':'<div class="empty-msg">Nothing here matches the filters.</div>';
  const tk='t:'+tab,tf=withHead&&fOn(tk);
  let h=withHead?`<div class="section-head lth${tf?' folded':''}" data-min="${esc(tk)}"><span>${svg(TABI[tab])}${tab}</span><span class="shr"><span class="sub">${bs.length}</span>${fb(tk,tf)}</span></div>`:'',g=null;
  if(tf)return h;
  let gf=false;
  for(const b of bs){if(b.grp!==g){g=b.grp;const gk='g:'+tab+'|'+g;gf=fOn(gk);const n=bs.filter(x=>x.grp===g).length;
      h+=`<div class="grp${gf?' folded':''}" data-min="${esc(gk)}"><span>${gf?'▸':'▾'} ${esc(g)} <em>${n}</em></span>${fb(gk,gf)}</div>`}
    if(!gf)h+=libRow(b)}return h}
/* fold or open every library tab at once (layout 1) */
function foldAllTabs(on){TABS.forEach(([t])=>{S.fold['t:'+t]=on;if(!on)Object.keys(S.fold).forEach(k=>{if(k.startsWith('g:'+t+'|'))S.fold[k]=false})})}
function filters(opts){
  const sb=(k,l)=>`<button class="${S.fst===k?'on':''}" data-fst="${k}">${l}</button>`;
  let h=`<div class="g-fil">${sb('all','ALL')}${sb('test','✓ BACKFILL')}${sb('pull','⬇ PULL')}${sb('live','📡 LIVE')}${sb('pine','✎ PINE')}
   <button class="${S.paint?'on':''}" data-paint="1">${isReal()?'◉ RUNS':'◉ PAINTS'}</button>`;
  if(opts&&opts.tf){h+='<small>TF</small>'+['all','0DTE','DAY','SWING'].map(t=>`<button class="${S.ftf===t?'on':''}" data-ftf="${t}">${t==='all'?'ALL':t}</button>`).join('')}
  if(opts&&opts.tf)h+=`<span class="fall"><button class="fa" data-fall="1">▴ FOLD ALL</button><button class="fa" data-fall="0">▾ OPEN ALL</button></span>`;
  return h+`<input id="q" placeholder="search blocks" value="${esc(S.q)}"></div>`}
function ruleCard(){
  const on=S.cfg.blocks.filter(b=>b.on),j=S.cfg.logic==='all'?' <b>AND</b> ':' <b>OR</b> ';
  const side=(SIDES.find(s=>s[0]===S.cfg.side)||[0,''])[1];
  const txt=on.length?on.map(b=>esc(CATI[b.id].nm)).join(j):'';
  const E=EVR,nd=RUNC.fires.length,nf=isReal()?null:RUN.reduce((t,r)=>t+r.fires.length,0);
  const live=E.loading?'loading bars…':E.miss?(isReal()?'backfill needs per-strike maps':'backfill needs the bar files'):E.is.n?`${yrLab()}: <b>${E.is.hit.toFixed(1)}%</b> hit, ${pc(E.is.mv,3)}% vs long ${E.is.lhit.toFixed(1)}%, ${pc(E.is.lmv,3)}% (${E.is.n})`:`${yrLab()}: no alerts`;
  const head=on.length?`🔔 When ${txt}<br>→ alert on <b>${esc(side)}</b>`:'🔕 No blocks are on, so nothing alerts.<br>Add one with + in the library to start.';
  return `<div class="rule"><div class="tx">${head}<small>Cool-down ${S.cfg.cool} min · max ${S.cfg.cap} a day · ${PRESETS[S.preset]?esc(PRESETS[S.preset].nm):'custom'}</small><span class="live">LIVE CHECK · this day 🔔${nd}${nf==null?'':` · 6 sample days 🔔${nf}`} · ${live}</span></div><button data-act="clear" title="Clear blocks">✕</button></div>`}
function topCtl(){
  const seg=(k,vals,cur,w)=>`<span class="seg${w?' wrap':''}">${vals.map(([v,l])=>`<button class="${String(cur)===String(v)?'on':''}" data-cfg="${k}" data-v="${v}">${esc(l)}</button>`).join('')}</span>`;
  return `<div class="bld-top">
   <div class="row"><label>PRESET</label><span class="seg wrap">${Object.entries(PRESETS).map(([k,p])=>`<button class="${S.preset===k?'on':''}" data-pre="${k}">${esc(p.nm)}</button>`).join('')}</span></div>
   <div class="row"><label>MATCH</label>${seg('logic',[['all','ALL must be true'],['any','ANY one is enough']],S.cfg.logic)}</div>
   <div class="row"><label>ALERT SIDE</label>${seg('side',SIDES,S.cfg.side,1)}</div>
   <div class="row"><label>COOL-DOWN</label>${seg('cool',[[5,'5m'],[15,'15m'],[30,'30m'],[60,'1h'],[240,'4h']],S.cfg.cool)}<label style="min-width:auto">MAX A DAY</label>${seg('cap',[[1,'1'],[2,'2'],[3,'3'],[5,'5']],S.cfg.cap)}</div></div>`}
/* value chips for a number: about five stops, always including the default and the current value */
function stops(x,v){const raw=(x.max-x.min)/8,e=10**Math.floor(Math.log10(raw)),g=Math.max(x.step,[1,2,2.5,5,10].map(k=>k*e).find(k=>k>=raw)),
  r=n=>+(Math.round(n/g)*g).toFixed(4),out=new Set([x.min,x.max,x.def,v]);
  for(const f of [0.25,0.5,0.75])out.add(r(x.min+(x.max-x.min)*f));return [...out].map(Number).sort((a,b)=>a-b)}
function prm(b,x){
  const v=b.p[x.k];
  const opts=x.t==='r'?stops(x,v).map(n=>[n,n+x.u]):x.opts;
  return `<div class="prm"><span>${esc(x.lab)}</span><span class="seg wrap">${opts.map(([ov,l])=>`<button class="${String(v)===String(ov)?'on':''}" data-blk="${b.id}" data-k="${x.k}" data-v="${ov}" data-n="${x.t==='r'?1:''}">${esc(l)}</button>`).join('')}</span></div>`}
function blkCard(b,i){
  const c=CATI[b.id];
  return (i?`<div class="join">${S.cfg.logic==='all'?'AND':'OR'}</div>`:'')+`<div class="bk${b.on?'':' off'}${S.sel===b.id?' sel':''}" data-sel="${b.id}">
   <div class="bk-h">${stB(c.st)}<span class="nm">${esc(c.nm)}</span><button class="tg${b.on?' on':''}" data-tog="${b.id}" title="Turn this block on or off">${b.on?'ON':'OFF'}</button><button data-solo="${b.id}" title="Test this block alone">SOLO</button><button data-rm="${b.id}" title="Remove">✕</button></div>
   ${c.ps.length?`<div class="ps">${c.ps.map(x=>prm(b,x)).join('')}</div>`:''}
   ${canRun(b.id)?(isReal()&&b.id==='band'?'<div class="warn">On the backfill the band uses ATR in place of IV, since the bars carry no IV.</div>':''):`<div class="warn">${isReal()?'Can\'t run on your real bars yet.':'Doesn\'t paint on the sample chart.'} ${esc(c.need||STS[c.st][2])}</div>`}</div>`}
function builder(){const n=S.cfg.blocks.length,on=S.cfg.blocks.filter(x=>x.on).length;return topCtl()+(n?`<div class="bk-sum"><span>${on} of ${n} blocks on</span><button data-allon="1">ALL ON</button></div>`:'')+(n?S.cfg.blocks.map(blkCard).join(''):'<div class="empty-msg">No blocks yet. Add one with + in the library.</div>')}
const pc=(x,d=1)=>(x>=0?'+':'')+x.toFixed(d);
function results(){
  const D=curD(),R=RUNC,end=endOf(D);
  let h=`<div class="rs-h"><span>${isReal()?`THIS DAY · <b>${ctk()} ${esc(D.nm)}</b>`:`THIS SAMPLE DAY · <b>${esc(D.nm)}</b>`}</span><span>${R.fires.filter(f=>f.b<=end).length} alert(s)</span></div>`;
  const fs=R.fires.filter(f=>f.b<=end);
  if(!fs.length)h+='<div class="empty-msg">No alert on this day'+(S.rp?' yet':'')+'.</div>';
  const nx=tfOn()&&TF_NEXT.has(S.tf),live=S.rp&&end<D.N-1,B=RB[ctk()],Dn=nx&&!live&&B?B.days[D.di+1]:null;
  for(const f of fs){const px=Dn?Dn.c[Dn.N-1]:D.c[end],r=(px/f.px-1)*100*f.dir;
    h+=`<div class="fire" data-go="${f.b}"><b>${hmOf(f.b)}</b><span class="${f.dir>0?'u':'d'}">${f.dir>0?'▲':'▼'}</span><span>${f.px.toFixed(2)} → ${live?'now':Dn?'next close':'close'} ${px.toFixed(2)}</span><b class="${r>=0?'u':'d'}">${pc(r,2)}%</b></div>`}
  if(R.skipped.length)h+=`<div class="rs-line">Left out here: ${R.skipped.map(x=>esc(CATI[x.id].nm)).join(', ')}.</div>`;
  h+=isReal()?`<div class="rs-h" style="margin-top:6px"><span>BACKFILL · REAL ${tfOn()?TFI[S.tf].l+' CANDLES':'5-MIN BARS'} · <b>${S.tk==='ALL'?'ALL 8':S.tk}</b></span><span>${!tfOn()?'alert bar → close':TF_NEXT.has(S.tf)?'candle close → next day\'s close':'candle close → day\'s close'}</span></div>`
    :`<div class="rs-h" style="margin-top:6px"><span>BACKFILL · 740 DAYS · <b>${S.tk}</b></span><span>10:00 · 12:00 · 15:00 maps → close</span></div>`;
  const E=EVR;
  if(E.loading){h+=`<div class="empty-msg">Loading ${esc(S.loading||'the bars')}…</div>`}
  else if(E.miss&&isReal()){
    h+=`<div class="empty-msg">Can't run on the backfill yet. These need your per-strike maps or IV, which aren't in this project:<br>${E.miss.map(esc).join(' · ')}</div>`;
    const refs=S.cfg.blocks.filter(b=>REF[b.id]&&!REAL_OK.has(b.id)).map(b=>REF[b.id]);
    if(refs.length)h+=`<div class="rs-line">${refs.map(esc).join('<br>')}</div>`;
  }else if(E.miss){
    h+=`<div class="empty-msg">These need the 5-minute bar files, which aren't in this project, so there's no backfill result yet:<br>${E.miss.map(esc).join(' · ')}</div>`;
    const refs=S.cfg.blocks.filter(b=>REF[b.id]).map(b=>REF[b.id]);
    if(refs.length)h+=`<div class="rs-line">${refs.map(esc).join('<br>')}</div>`;
  }else{
    const row=(l,a)=>a&&a.n?`<tr><td>${l}</td><td class="m">${a.n}</td><td class="${a.hit>=a.lhit?'g':'r'}">${a.hit.toFixed(1)}%</td><td class="${a.mv>=a.lmv?'g':'r'}">${pc(a.mv,3)}%</td><td>${a.lhit.toFixed(1)}%</td><td>${pc(a.lmv,3)}%</td></tr>`:`<tr><td>${l}</td><td class="m" colspan="5">no alerts</td></tr>`;
    h+=`<table class="rtab"><tr><th></th><th>N</th><th>HIT</th><th>AVG</th><th>LONG HIT</th><th>LONG AVG</th></tr>${row(yrLab(),E.is)}${E.oos.locked?'':row('2026',E.oos)}</table>`;
    if(E.is.n)h+=`<div class="rs-line">Drift removed${E.real?' (vs the average move from the same time of day)':''}: ${pc(E.is.dr,3)}% a trade · t ${E.is.t.toFixed(2)} over ${E.is.nd} days.</div>`;
    if(E.mirror&&E.mirror.n)h+=`<div class="rs-line">Fake-King check (same distance, other side of price): ${E.mirror.hit.toFixed(1)}% hit, ${pc(E.mirror.mv,3)}% a trade (${E.mirror.n}).</div>`;
    if(E.oos.locked)h+=`<button class="lock" data-act="reveal">🔒 2026 LOCKED (${E.oos.n} alerts) · SHOW 2026</button>`;
  }
  return h+addsTable()}
/* what each block adds: the same alert with one block turned off */
function fireCount(cfg){if(isReal()){const r=barResults(cfg,S.tk,false,{tf:S.tf,from:spanFrom()});return r.is?r.is.n:null}
  const on=cfg.blocks.filter(b=>b.on),w=on.filter(b=>CATI[b.id].paint);if(on.length&&!w.length)return null;
  return DAYS.reduce((t,D)=>t+runDay(D,cfg).fires.length,0)}
function addsTable(){
  const on=S.cfg.blocks.filter(b=>b.on);if(!on.length)return '';
  const res=cfg=>isReal()?barResults(cfg,S.tk,false,{tf:S.tf,from:spanFrom()}):evResults(cfg,S.tk,false);
  const cell=E=>E.loading?'<td class="m" colspan="2">loading</td>':E.miss?`<td class="m" colspan="2">${isReal()?'needs maps':'needs bar files'}</td>`:E.is.n?`<td class="${E.is.hit>=E.is.lhit?'g':'r'}">${E.is.hit.toFixed(1)}%</td><td class="${E.is.mv>=E.is.lmv?'g':'r'}">${pc(E.is.mv,3)}%</td>`:'<td class="m" colspan="2">no alerts</td>';
  const cnt=n=>n==null?'<td class="m">—</td>':`<td>${n}</td>`;
  let h=`<div class="rs-h" style="margin-top:6px"><span>WHAT EACH BLOCK ADDS · <b>${S.tk}</b></span><span></span></div>
   <table class="rtab adds"><tr><th>ALERT</th><th>${isReal()?'🔔 ALERTS':'🔔 6 DAYS'}</th><th>HIT</th><th>AVG</th></tr><tr class="base"><td>As built</td>${cnt(fireCount(S.cfg))}${cell(EVR)}</tr>`;
  for(const b of on){const cfg=Object.assign({},S.cfg,{blocks:S.cfg.blocks.map(x=>Object.assign({},x,{on:x.on&&x.id!==b.id}))});
    h+=`<tr data-tog="${b.id}"><td>without ${esc(CATI[b.id].nm)}${S.cfg.side===b.id?' <small>(it still sets the alert side)</small>':''}</td>${cnt(fireCount(cfg))}${cell(res(cfg))}</tr>`}
  const off=S.cfg.blocks.filter(b=>!b.on);
  for(const b of off)h+=`<tr data-tog="${b.id}" class="offrow"><td>${esc(CATI[b.id].nm)} is off</td><td></td><td></td><td></td></tr>`;
  return h+`</table><div class="rs-line">${isReal()?'ALERTS, HIT and AVG are '+yrLab()+' on the real bars, raw direction. Compare with LONG HIT and LONG AVG above. "Needs maps" means a block left in the alert needs per-strike maps.':'HIT and AVG are 2024-25, raw direction, against just long in the line above. "Needs bar files" means a block left in the alert can\'t run on the backfill yet.'}</div>`}
function keyPane(){
  return `<div class="key">${Object.entries(STS).map(([k,v])=>`<div class="r">${stB(k)}<span>${esc(v[2])}</span></div>`).join('')}
   ${isReal()?`<div class="r"><span class="pt">◉ RUNS</span><span>Runs on your real 5-minute bars and the King rows from the backfill.</span></div>
   <div class="r"><span class="pt off">REAL</span><span>Backtest on ${S.span==='12m'?'the last 12 months before the lock (2025)':'2024 to 2025'}. 2026 stays locked until SHOW 2026. NVDA before Jun 10 2024 is split-adjusted.</span></div>`
   :`<div class="r"><span class="pt">◉ PAINTS</span><span>Drawn on the sample chart.</span></div>
   <div class="r"><span class="pt off">SAMPLE</span><span>${S.loadErr?'Your bars didn\'t load here, so these are made-up days shaped like each map read.':'Made-up days while your bars load.'}</span></div>`}
   <div class="cnt">${Object.keys(STS).map(k=>`${stB(k)} <b>${CAT.filter(b=>b.st===k).length}</b>`).join(' ')} · <b>${CAT.filter(b=>canRun(b.id)).length}</b> ${isReal()?'run':'paint'} · ${CAT.length} blocks</div></div>`}
function pane(id,title,body,sid){const f=S.fold[id];
  return `<div class="pane-head"${sid?` id="${sid}"`:''} data-fold="${id}"><b>${title}</b><div class="sec-ctl"><button class="fold${f?' show':''}">${f?'SHOW':'HIDE'}</button></div></div>${f?'':`<div>${body}</div>`}`}
function readChips(){
  const D=curD(),b=endOf(D),si=D.snapAt[b],s=si>=0?D.snaps[si]:null;
  if(!s)return '<span class="heat-tag">map prints at 10:00</span>';
  if(s.real)return [`<span class="heat-tag">♛ ${s.king} ${s.ks>0?'+γ':'−γ'}</span>`,`<span class="heat-tag">NET γ ${s.gs>0?'+':'−'}</span>`,`<span class="heat-tag">KQ ${s.kq}</span>`,
   b>=11?`<span class="heat-tag">${DT[D.dtype]}</span>`:'',`<span class="heat-tag">GAP ${pc(D.gapP,2)}%</span>`].join('');
  return [`<span class="heat-tag reg-${s.regime}">${s.regime}${s.rdir?(s.rdir>0?' ▲':' ▼'):''}</span>`,s.rug?'<span class="heat-tag rug">RUG</span>':'',s.rev?'<span class="heat-tag rev">REV RUG</span>':'',
   s.chop?'<span class="heat-tag chop">CHOP</span>':'',`<span class="heat-tag">♛ ${s.king} ${s.ks>0?'+γ':'−γ'}</span>`,s.gate?`<span class="heat-tag">GATE ${s.gate}</span>`:'',
   b>=11?`<span class="heat-tag">${DT[D.dtype]}</span>`:'',`<span class="heat-tag">GAP ${pc(D.gapP,2)}%</span>`].join('')}
function ctool(compact){
  const ov=(k,l)=>`<label><input type="checkbox" data-ov="${k}"${S.ov[k]?' checked':''}>${l}</label>`;
  return `<div class="ctool"><span class="tfs" title="Chart timeframe">${TFS.map(([k,l])=>`<button class="tfb${S.tf===k?' on':''}" data-tf="${k}">${l}</button>`).join('')}</span><span class="chips">${readChips()}</span><span class="hsp"></span>${ov('map','map')}${ov('cl','clouds')}${ov('band','band')}${ov('dv','darvas')}${compact?'':ov('vw','vwap')}<button class="fullb${S.full?' on':''}" data-full="1" title="${S.full?'Exit full screen':'Chart full screen'}">${S.full?'✕ EXIT FULL':'⛶ FULL'}</button></div>`}
function dayChips(){if(isReal())return dayNav();return `<div class="days" id="step3"><span class="stepn">③ PICK A DAY</span>${DAYS.map((D,i)=>{const r=(D.c[D.N-1]/D.o[0]-1)*100,n=RUN[i].fires.length;
  return `<button class="rp-dy${S.day===i?' on':''}" data-day="${i}"><b>${esc(D.nm)}</b> <span class="${r>=0?'g':'r'}">${pc(r,2)}%</span> · 🔔${n}</button>`}).join('')}</div>`}
function dayNav(){
  const V=vDays(),D=curD(),i=V.indexOf(D),AD=alertDays().filter(d=>d<='2025-12-31'||S.reveal),r=(D.c[D.N-1]/D.o[0]-1)*100;
  const pa=[...AD].reverse().find(d=>d<D.date),na=AD.find(d=>d>D.date),wd=['SUN','MON','TUE','WED','THU','FRI','SAT'][new Date(D.date+'T12:00:00Z').getUTCDay()];
  const bt=(lab,date,tip)=>`<button class="rp-dy"${date?` data-date="${date}"`:' disabled'} title="${tip}">${lab}</button>`;
  return `<div class="days" id="step3"><span class="stepn">③ PICK A DAY</span>${bt('⏮',V[0]&&V[0].date,'First day')}${bt('◀ DAY',i>0&&V[i-1].date,'Day before')}
   <span class="rp-dy on"><b>${ctk()} ${wd} ${D.date}</b> <span class="${r>=0?'g':'r'}">${pc(r,2)}%</span> · 🔔${RUNC.fires.length}</span>${bt('DAY ▶',i>=0&&i<V.length-1&&V[i+1].date,'Next day')}
   ${bt('◀ 🔔',pa,'Day before with an alert')}${bt('🔔 ▶',na,'Next day with an alert')}${bt('⏭',V.length&&V[V.length-1].date,'Last day')}
   <span class="nt">${AD.length} alert days${S.reveal?'':' in '+yrLab()}</span></div>`}
function dock(){const D=curD();return `<div class="dock"><span class="tag">REPLAY</span><button data-rp="start">⏮</button><button data-rp="back">◀</button>
  <button data-rp="play" class="${S.play?'on':''}">${S.play?'❚❚':'▶'}</button><button data-rp="fwd">▶|</button><button data-rp="end">⏭</button>
  <button data-rp="spd">${S.spd}×</button><span class="clk">${hmOf(endOf(D))}</span><span class="bar"><i style="width:${endOf(D)/(D.N-1)*100}%"></i></span>
  <span class="nt">Maps show from their print time. No look-ahead.</span></div>`}
const chartSlot=()=>`<div class="cslot" style="flex:1;display:flex;min-height:0"></div>`;

/* ---------------- layouts ---------------- */
function layA(){const lf=S.fold.lib,rf=S.fold.rc;return `<div id="L-A" class="${lf?'libfold':''}${rf?' rfold':''}">
 ${lf?`<section class="rail"><button class="railb" data-min="lib" title="Show the block library">▸ ① PICK BLOCKS · ${CAT.length}</button></section>`
  :`<section><div class="section-head" id="step1"><span>① PICK BLOCKS</span><span class="shr"><span class="sub">${CAT.length} blocks</span>${minB('lib','◂')}</span></div>${filters({tf:1})}
  <div class="scroll">${TABS.map(([t])=>libTab(t,true)).join('')}</div></section>`}
 <section class="chartcol" style="min-width:0">${ctool()}${chartSlot()}${dock()}${dayChips()}</section>
 ${rf?`<section class="rail"><button class="railb" data-min="rc" title="Show the alert builder and results">◂ ② BUILD · ④ RESULT</button></section>`
  :`<section class="right"><div class="section-head colh"><span>② BUILD · ④ RESULT</span>${minB('rc','▸')}</div>${pane('alert','② BUILD THE ALERT',ruleCard()+builder(),'step2')}${pane('res','④ READ THE RESULT',results(),'step4')}${pane('key','🔑 STATUS KEY',keyPane())}</section>`}</div>`}
function layB(){
  const sel=S.cfg.blocks.find(b=>b.id===S.sel);
  const chips=S.cfg.blocks.map((b,i)=>(i?`<span class="logic">${S.cfg.logic==='all'?'AND':'OR'}</span>`:'')+`<button class="chipb${S.sel===b.id?' sel':''}${b.on?'':' off'}" data-sel="${b.id}">${STS[CATI[b.id].st][0]} ${esc(CATI[b.id].nm)}</button>`).join('');
  const cnt=t=>CAT.filter(b=>b.tab===t&&inCfg(b.id)).length;
  return `<div id="L-B"><div class="top chartcol">${ctool(1)}${chartSlot()}${dock()}${dayChips()}</div>
  <div class="scroll"><div class="pane-head" id="step2"><b>② BUILD THE ALERT</b><span></span></div>${ruleCard()}${builder()}${pane('bres','④ READ THE RESULT',results(),'step4')}
   <div class="section-head" id="step1" style="margin-top:6px"><span>① PICK BLOCKS · ${svg(TABI[S.ftab])}${S.ftab}</span><span class="shr"><span class="sub">${CAT.filter(b=>b.tab===S.ftab).length}</span>${S.fold.lib?`<button class="minb un" data-min="lib" title="Show the block library">▾<small>SHOW</small></button>`:minB('lib')}</span></div>${S.fold.lib?'':filters()+libTab(S.ftab,false)}
   ${pane('bkey','🔑 STATUS KEY',keyPane())}</div>
  <nav>${TABS.map(([t,p])=>`<button class="${S.ftab===t?'active':''}" data-ftab="${t}">${svg(p)}${t}${cnt(t)?`<em>${cnt(t)}</em>`:''}</button>`).join('')}</nav></div>`}
/* ---------------- chart ---------------- */
const CH={};
function initChart(){
  const el=document.createElement('div');el.className='chart';el.id='chartEl';
  el.innerHTML='<div class="wm"></div><div class="attrib">charts by <a href="https://www.tradingview.com/" target="_blank" rel="noopener">TradingView</a></div>';
  CH.el=el;
  if(!window.LightweightCharts){el.querySelector('.wm').innerHTML='<b>Chart library didn\'t load.</b>';return}
  const c=LightweightCharts.createChart(el,{autoSize:true,layout:{background:{type:'solid',color:'#000000'},textColor:'#94a3b8',fontFamily:'Roboto Mono',fontSize:10,attributionLogo:false},
    grid:{vertLines:{color:'#0f172a'},horzLines:{color:'#0f172a'}},rightPriceScale:{borderColor:'#1d283b'},timeScale:{borderColor:'#1d283b',timeVisible:true,secondsVisible:false,rightOffset:4},
    crosshair:{mode:0},handleScroll:true,handleScale:true});
  CH.c=c;
  CH.k=c.addCandlestickSeries({upColor:'#22c55e',downColor:'#ef4444',wickUpColor:'#22c55e',wickDownColor:'#ef4444',borderVisible:false,priceLineVisible:false});
  const L=(o)=>c.addLineSeries(Object.assign({lineWidth:1,priceLineVisible:false,lastValueVisible:false,crosshairMarkerVisible:false},o));
  CH.e5=L({color:'rgba(74,222,128,.75)'});CH.e12=L({color:'rgba(248,113,113,.75)'});CH.e34=L({color:'rgba(96,165,250,.6)'});CH.e50=L({color:'rgba(129,140,248,.6)'});
  CH.vw=L({color:'#e5e7eb',lineStyle:2});
  CH.nd=[1,2,3,4].map(()=>L({lineType:1,lineWidth:2}));
  CH.king=L({lineType:1,lineWidth:3,lastValueVisible:true,title:'♛'});
  CH.vex=L({lineType:1,color:'#22d3ee',lineStyle:2,lineWidth:2});CH.flip=L({lineType:1,color:'#ffffff',lineStyle:1});
  CH.cw=L({lineType:1,color:'#4ade80',lineStyle:2});CH.pw=L({lineType:1,color:'#fb7185',lineStyle:2});CH.gh=L({lineType:1,color:'#c4b5fd',lineStyle:3,lineWidth:2});
  CH.b=[0,1,2,3].map(i=>L({lineType:1,color:i<2?'rgba(250,204,21,.45)':'rgba(250,204,21,.8)',lineStyle:1}));
  CH.k.attachPrimitive(DVP);
  c.timeScale().subscribeVisibleLogicalRangeChange(()=>drawOv());  // Darvas boxes are painted by the chart in the same frame as the candles: no lag on resize, pan or zoom
}
/* timeframes, TradingView style: one tap each. Candles are built from the 5-min bars (the smallest the studio has),
   anchored at 9:30 ET like TradingView's US session bars. Darvas, the clouds, desk setups and volume run on the chosen
   timeframe (tfOver in real.js); map blocks, times and day levels stay on the 5-min clock. */
const TFS=[['5','5m',1,1],['10','10m',2,2],['15','15m',3,2],['30','30m',6,4],['60','1H',12,8],['240','4H',48,30],['D','D',1e9,180]];
const TFI=Object.fromEntries(TFS.map(([k,l,n,d])=>[k,{l,n,d}]));
const emaOf=(xs,p)=>{let a=null;return xs.map(x=>a=a==null?x:a+(x-a)*2/(p+1))};
/* 🔔 every alert on every day of the chart ticker (2026 only after SHOW 2026), worked out the same way as the backtest */
const AF_CACHE=new Map();
function allFires(){
  const tk=ctk(),B=RB[tk];if(!isReal()||!B)return new Map();
  const key=JSON.stringify([S.cfg,tk,S.tf,S.reveal,S.span]);if(AF_CACHE.has(key))return AF_CACHE.get(key);
  const on=S.cfg.blocks.filter(b=>b.on),out=new Map();
  if(REAL_SIDE.has(S.cfg.side)&&!(on.length&&!on.some(b=>REAL_OK.has(b.id))))
    for(const D of vDays()){const f=runDay(D,S.cfg,REAL_OK,tfOv(D,tk)).fires;if(f.length)out.set(D.di,f)}
  if(AF_CACHE.size>40)AF_CACHE.clear();AF_CACHE.set(key,out);return out}
/* the chart: every day of the ticker as one continuous run of candles (overnight gaps closed up). In replay it stops at
   the replay bar, so nothing after it shows. Candles are built from the 5-min bars, anchored at 9:30 ET. */
const candleT=(X,k,n)=>{const b=n>=1e6?0:Math.floor(k/n);return X.t[Math.min(X.N-1,b*n)]||X.t[0]};
const CV_CACHE=new Map();
/* capped at ~12,000 candles so phones stay quick: 5m about 150 days, 10m about 300, 15m and up everything. The window
   follows the picked day (a quarter of it after the day); the backtest still uses every day. */
const CANDLE_CAP=12000;
function chartDays(D){if(!isReal())return [D];const V=vDays(),i=V.indexOf(D);if(i<0)return [D];
  const tf=TFI[S.tf]||TFI['5'],cpd=tf.n>=1e6?1:Math.ceil(78/tf.n),cap=Math.max(20,Math.floor(CANDLE_CAP/cpd));
  if(S.rp)return V.slice(Math.max(0,i-cap+1),i+1);
  const hi=Math.min(V.length,Math.max(i+1+Math.floor(cap/4),cap)),lo=Math.max(0,hi-cap);return V.slice(lo,hi)}
function tfView(D,end){
  const tf=TFI[S.tf]||TFI['5'],n=tf.n>=1e6?1e6:tf.n,days=chartDays(D);
  // the finished days are cached; only the replay day is rebuilt as the replay moves
  const full=days.filter(X=>!(S.rp&&X===D)),key=[ctk(),S.tf,S.reveal,full.length,full.length?full[full.length-1].di:-1,isReal()?'':S.day].join('|');
  let base=CV_CACHE.get(key);
  const roll=(X,last,K,own,VW)=>{let cur=null;
    for(let k=0;k<=last;k++){const t=candleT(X,k,n);
      if(!cur||cur.time!==t){cur={time:t,open:X.o[k],high:X.h[k],low:X.l[k],close:X.c[k]};K.push(cur);own.push(X);VW.push({time:t,value:X.vw?X.vw[k]:null})}
      else{cur.high=Math.max(cur.high,X.h[k]);cur.low=Math.min(cur.low,X.l[k]);cur.close=X.c[k];VW[VW.length-1].value=X.vw?X.vw[k]:null}}};
  if(!base){base={K:[],own:[],VW:[]};for(const X of full)roll(X,X.N-1,base.K,base.own,base.VW);if(CV_CACHE.size>8)CV_CACHE.clear();CV_CACHE.set(key,base)}
  let K=base.K,own=base.own,VW=base.VW;
  if(S.rp&&days.includes(D)){K=K.map(x=>x);own=own.slice();VW=VW.slice();roll(D,end,K,own,VW)}
  const C=K.map(x=>x.close),ln=arr=>K.map((x,i)=>({time:x.time,value:arr[i]}));
  let d0=own.indexOf(D),d1=own.lastIndexOf(D);if(d0<0){d0=0;d1=K.length-1}
  return {n,days,K,own,d0,d1,tb:t=>candleT(D,Math.max(0,Math.round((t-D.t[0])/300)),n),
    cl:{e5:ln(emaOf(C,5)),e12:ln(emaOf(C,12)),e34:ln(emaOf(C,34)),e50:ln(emaOf(C,50))},
    vw:S.tf==='D'?[]:VW.filter(x=>x.value!=null)}
}
/* send a line to the chart only when it changed: unchanged data is skipped, and in replay only the newest point is
   updated (a full setData of 20-40k points costs ~50 ms a line) */
function feed(name,se,data,key){
  CH.fed=CH.fed||{};const p=CH.fed[name],n=data.length;
  if(p&&p.key===key&&p.data===data)return;
  if(p&&p.key===key&&n>=p.n&&n-p.n<=3&&p.n>0){try{for(let i=p.n-1;i<n;i++)se.update(data[i]);CH.fed[name]={key,n,data};return}catch(_){}}
  se.setData(data);CH.fed[name]={key,n,data}}
function drawChart(fit){
  if(!CH.c)return;const D=curD(),end=endOf(D),V=tfView(D,end),n=V.n,day=S.tf==='D';CH.tb=V.tb;CH.V=V;
  const tl=TFI[S.tf]?TFI[S.tf].l:'5m',nd=V.days.length;
  CH.el.querySelector('.wm').innerHTML=isReal()?`<b>${ctk()} · ${tl} · ${esc(D.date)}</b><br>${nd>1?`${nd} days on one chart: scroll or drag left for earlier days (◀ DAY or ⏮ to go further back). `:''}${S.tf==='5'?'Your 5-min bars.':`${tl} candles built from your 5-min bars.`} ${day?'Map lines show on 5m to 4H.':'♛ is the King from the 10:00 / 12:00 / 15:00 backfill maps.'}${ctk()==='NVDA'?' NVDA before Jun 10 2024 is split-adjusted.':''}`
    :`<b>SAMPLE DAY · ${esc(D.nm)} · ${tl}</b><br>Made-up 5-min candles shaped like this map read.${S.loading?' Loading your bars…':''}`;
  // the same series as last time (ticker, timeframe, 2026 lock, replay day) only grows; anything else is sent in full
  const sk=[ctk(),S.tf,S.reveal,S.rp?'rp'+D.di:'w'+V.days[0].di+'-'+V.days[V.days.length-1].di,isReal()?'':S.day].join('|');
  feed('k',CH.k,V.K,sk);
  feed('e5',CH.e5,S.ov.cl?V.cl.e5:[],sk+S.ov.cl);feed('e12',CH.e12,S.ov.cl?V.cl.e12:[],sk+S.ov.cl);feed('e34',CH.e34,S.ov.cl?V.cl.e34:[],sk+S.ov.cl);feed('e50',CH.e50,S.ov.cl?V.cl.e50:[],sk+S.ov.cl);
  feed('vw',CH.vw,S.ov.vw?V.vw:[],sk+S.ov.vw);
  // map lines and the band on every day: one point per candle from the map in force at its last 5-min bar; a gap before each day's 10:00 map
  const pts={king:[],vex:[],flip:[],cw:[],pw:[],gh:[],nd:[[],[],[],[]],b:[[],[],[],[]]};
  if(!day&&(S.ov.map||S.ov.band))for(const X of V.days){if(!X.snapAt)continue;const last=X===D?end:X.N-1;
    for(let k=0;k<=last;k++){const t=candleT(X,k,n);if(k<last&&candleT(X,k+1,n)===t)continue;
      const si=X.snapAt[k],s=si>=0?X.snaps[si]:null,P=(arr,v)=>arr.push(v==null?{time:t}:typeof v==='object'?Object.assign({time:t},v):{time:t,value:v});
      if(S.ov.map){P(pts.king,s&&{value:s.king,color:s.ks>0?'#facc15':'#a855f7'});
        for(let r=0;r<4;r++){const q=s&&s.nodes[r+1];P(pts.nd[r],q?{value:q[0],color:q[1]>0?`rgba(234,179,8,${Math.min(1,0.3+Math.abs(q[1]))})`:`rgba(168,85,247,${Math.min(1,0.3+Math.abs(q[1]))})`}:null)}
        P(pts.vex,s&&s.vk);P(pts.flip,s&&s.flip);P(pts.cw,s&&s.cw);P(pts.pw,s&&s.pw);P(pts.gh,s&&s.ghost)}
      if(S.ov.band){const bd=s&&X.band&&X.band[si];['b50','b50','b80','b80'].forEach((kk,r)=>P(pts.b[r],bd?s.spot+(r%2?-1:1)*bd[kk]:null))}}}
  const mk2=sk+S.ov.map,bk=sk+S.ov.band;
  feed('king',CH.king,pts.king,mk2);CH.nd.forEach((se,r)=>feed('nd'+r,se,pts.nd[r],mk2));feed('vex',CH.vex,pts.vex,mk2);feed('flip',CH.flip,pts.flip,mk2);
  feed('cw',CH.cw,pts.cw,mk2);feed('pw',CH.pw,pts.pw,mk2);feed('gh',CH.gh,pts.gh,mk2);CH.b.forEach((se,r)=>feed('b'+r,se,pts.b[r],bk));
  // 🔔 every alert on the chart, each on the candle whose close set it off; the replay day shows only what has fired so far
  const AF=isReal()?allFires():new Map([[D.di,RUNC.fires]]),mk=[];
  for(const X of V.days){const fs=X===D?RUNC.fires:(AF.get(X.di)||[]);
    for(const f of fs){if(X===D&&f.b>end)continue;mk.push({time:candleT(X,f.b,n),position:f.dir>0?'belowBar':'aboveBar',color:f.dir>0?'#4ade80':'#f87171',shape:f.dir>0?'arrowUp':'arrowDown',text:'🔔 '+hmOf(f.b)})}}
  mk.sort((a,b)=>a.time-b.time);CH.k.setMarkers(mk);
  // the view jumps to the picked day when the day, ticker or timeframe changes; otherwise it stays where you scrolled
  const vk=[ctk(),S.tf,D.date,S.reveal,S.rp].join('|');
  if(fit||CH.vk!==vk){CH.vk=vk;const span=TFI[S.tf]?TFI[S.tf].d:1,cpd=n>=1e6?1:Math.ceil(78/n),to=S.rp?V.K.length-1+Math.max(0,cpd-(V.d1-V.d0+1)):V.d1;
    CH.c.timeScale().setVisibleLogicalRange({from:Math.max(-1,to-span*cpd+1-(span>1?0:1)),to:to+3})}
  drawOv();
}
/* Darvas boxes as a chart primitive (lightweight-charts 4.1+): the chart calls draw() whenever it repaints,
   with its own up-to-date size and scales, so the boxes never trail the candles. Only boxes on screen are drawn. */
const DVP={attached(p){this.req=p.requestUpdate},detached(){this.req=null},updateAllViews(){},
  paneViews(){return DVP.views},views:[{zOrder:()=>'top',renderer:()=>({draw(t){t.useMediaCoordinateSpace(({context:g})=>paintDarvas(g))}})}]};
function paintDarvas(g){
  if(!S.ov.dv||!CH.c||!CH.V)return;const V=CH.V,n=V.n,D=curD(),end=endOf(D),dvb=S.cfg.blocks.find(x=>x.id==='dv5'),dn=dvb?dvb.p.n:3,ts=CH.c.timeScale();
  const vr=ts.getVisibleRange();if(!vr)return;const lo=vr.from,hi=vr.to;
  const box=(t0,t1,top,bot,live,dir)=>{if(t1<lo||t0>hi)return;const x0=ts.timeToCoordinate(Math.max(t0,lo)),x1=ts.timeToCoordinate(Math.min(t1,hi)),y0=CH.k.priceToCoordinate(top),y1=CH.k.priceToCoordinate(bot);
    if(x0==null||x1==null||y0==null||y1==null)return;const col=live?'148,163,184':dir>0?'74,222,128':'248,113,113';
    g.fillStyle=`rgba(${col},.08)`;g.strokeStyle=`rgba(${col},.8)`;g.lineWidth=1;g.fillRect(x0,y0,x1-x0+4,y1-y0);g.strokeRect(x0,y0,x1-x0+4,y1-y0)};
  const lastDay=V.days[V.days.length-1],eb=lastDay===D?end:lastDay.N-1;
  if(tfOn()&&RB[ctk()]){ // boxes on the chosen timeframe's candles; they can carry across days; nothing the replay hasn't reached
    const B=RB[ctk()],X=tfSeries(B,S.tf),dv=X.dv(dn),last=X.ds[lastDay.di]+(X.n>=1e6?0:Math.floor(eb/X.n));
    const done=j=>X.day[j]<lastDay.di||(X.day[j]===lastDay.di&&X.l5[j]<=eb),tm=j=>B.days[X.day[j]].t[X.f5[j]];
    for(const bx of dv.boxes){if(bx.cf>last||!done(bx.cf))continue;const e=Math.min(bx.e,last);
      box(tm(bx.s),tm(e),bx.top,bx.bot,bx.e>last||!bx.dir||!done(bx.e),bx.dir)}
    return}
  for(const X of V.days){if(X.t[X.N-1]<lo||X.t[0]>hi)continue;const e5=X===D?end:X.N-1,dv=darvas(X,dn);
    for(const bx of dv.boxes){if(bx.cf>e5)continue;const e=Math.min(bx.e,e5);box(X.t[bx.s],X.t[e],bx.top,bx.bot,bx.e>e5||!bx.dir,bx.dir)}}
}
function drawOv(){if(DVP.req)DVP.req()}
/* ⛶ FULL: the chart column (toolbar, chart, replay dock, day picker) fills the screen. Where the browser allows it
   (desktop, iPad) the page also goes true full screen; on iPhone the studio frame already covers the app. */
function setFull(on){
  S.full=on;document.body.classList.toggle('cfull',on);
  const de=document.documentElement,fs=document.fullscreenElement||document.webkitFullscreenElement;
  try{if(on&&!fs){const rq=de.requestFullscreen||de.webkitRequestFullscreen;if(rq){const r=rq.call(de);if(r&&r.catch)r.catch(()=>{})}}
      else if(!on&&fs){const ex=document.exitFullscreen||document.webkitExitFullscreen;if(ex){const r=ex.call(document);if(r&&r.catch)r.catch(()=>{})}}}catch(_){}
  const b=$('.fullb');if(b){b.classList.toggle('on',on);b.textContent=on?'✕ EXIT FULL':'⛶ FULL';b.title=on?'Exit full screen':'Chart full screen'}
}
['fullscreenchange','webkitfullscreenchange'].forEach(ev=>document.addEventListener(ev,()=>{if(!(document.fullscreenElement||document.webkitFullscreenElement)&&S.full)setFull(false)}));
/* ---------------- render ---------------- */
function render(fit){
  runAll();
  document.body.classList.toggle('rp',S.rp);
  $('#mtabs').innerHTML=LAYS.map(([k,l,sub])=>`<button class="${S.lay===k?'on':''}" data-lay="${k}">${l}<small>${sub}</small></button>`).join('')+'<button class="phx" data-phx="1">🧪 MODULE BACKTESTS<small>🔥 PHOENIX · ☠ REAPER · ☁️ RIPSTER · backtest any day · arm live</small></button>'
  +'<button class="phx" data-phx="auto">⚡ AUTO TEST<small>every entry + up to 2 filters · TP steps hit · same day and 2 days</small></button>'+minB('mt');
  document.body.classList.toggle('f-mt',!!S.fold.mt);document.body.classList.toggle('f-tk',!!S.fold.tk);
  $('#unf').innerHTML=(S.fold.mt?'<button class="hbtn un" data-min="mt" title="Show the panes bar">▾ PANES</button>':'')+(S.fold.tk?`<button class="hbtn un" data-min="tk" title="Show the results-on bar">▾ RESULTS · ${esc(S.tk)}</button>`:'');
  $('#rpbtn').classList.toggle('on',S.rp);
  $('#tkpills').innerHTML='<span class="lbl">RESULTS ON</span>'+['ALL',...EV.tk].map(t=>`<button class="pill${S.tk===t?' active':''}" data-tk="${t}">${t}</button>`).join('')+`<span class="lbl">BACKTEST</span>`+[['12m','12 MONTHS'],['2y','2 YEARS']].map(([k,l])=>`<button class="pill${S.span===k?' active':''}" data-span="${k}">${l}</button>`).join('')+(S.loading?`<span class="lbl">loading ${esc(S.loading)}…</span>`:isReal()?`<span class="lbl">chart: ${ctk()}</span>`:'')+minB('tk');
  const qf=document.activeElement&&document.activeElement.id==='q',qs=qf?document.activeElement.selectionStart:0;
  const sc={};document.querySelectorAll('#app .scroll,#app .right,#app .board').forEach((e,i)=>sc[i]=e.scrollTop);
  document.body.classList.toggle('nohow',!S.how);
  $('#howto').innerHTML=S.how?'<span class="howlbl">HOW IT WORKS</span>'+STEPS.map(([t,x],i)=>`<button data-step="${i+1}"><b>${'①②③④'[i]} ${t}</b><small>${x}</small></button>`).join('')+minB('how','▴','data-how="0"'):'';
  const hb=$('#howbtn');hb.classList.toggle('on',S.how);hb.classList.toggle('un',!S.how);hb.textContent=S.how?'? HOW':'▾ HOW';
  $('#app').innerHTML=S.lay==='A'?layA():layB();
  document.querySelectorAll('#app .scroll,#app .right,#app .board').forEach((e,i)=>{if(sc[i])e.scrollTop=sc[i]});
  $('#app .cslot').appendChild(CH.el);
  if(qf){const q=$('#q');if(q){q.focus();q.setSelectionRange(qs,qs)}}
  try{drawChart(fit)}catch(err){const w=CH.el.querySelector('.wm');if(w)w.innerHTML='<b>The chart hit an error:</b> '+esc(err&&err.message);console.error(err)}
}
function soft(){ // refresh panes that change while replaying, without rebuilding the library
  runAll();drawChart();
  const d=$('.dock');if(d)d.outerHTML=dock();
  const ct=$('.ctool .chips');if(ct)ct.innerHTML=readChips();
  document.querySelectorAll('[data-fold="res"],[data-fold="bres"],[data-fold="cr"]').forEach(h=>{const n=h.nextElementSibling;if(n&&!S.fold[h.dataset.fold])n.innerHTML=results()});
}
function setCur(k){const D=curD();S.cur=Math.max(0,Math.min(D.N-1,k));soft()}
function stopPlay(){if(S.play){clearInterval(S.play);S.play=null}}
/* v6.06: ▶ play skips its ticks while the Studio sheet is closed or the app is in the background */
function offScreen(){if(document.hidden)return true;try{for(let w=window;w.frameElement;w=w.parent)if(!w.frameElement.getClientRects().length)return true}catch(_){}return false}
function custom(){S.preset='custom'}
/* ---------------- events ---------------- */
document.addEventListener('click',e=>{
  let t=e.target.closest('button,[data-open],[data-sel],[data-fold],[data-go],tr[data-tog],[data-min]');if(!t)return;if(t.classList.contains('fold'))t=t.closest('[data-fold]');const d=t.dataset;
  if(d.phx){stopPlay();location.href=d.phx==='auto'?'suite.html?m=ripster&mode=auto':'suite.html?m=phoenix';return}  // v5.81/5.82 module backtest pages
  if(d.full){setFull(!S.full);return}
  if(d.tf){S.tf=d.tf;render(1);return}
  if(d.span){S.span=d.span;stopPlay();fixDate();render(1);return}
  if(d.how!=null){S.how=d.how==='1';saveFold();render();return}
  if(d.min){S.fold[d.min]=!S.fold[d.min];saveFold();render();return}
  if(d.fall!=null){foldAllTabs(d.fall==='1');saveFold();render();return}
  if(d.step){const n=+d.step;if(n===1&&S.fold.lib){S.fold.lib=false;saveFold();render()}if((n===2||n===4)&&(S.fold.rc||S.fold[n===2?'alert':'res'])){S.fold.rc=false;S.fold[n===2?'alert':'res']=false;saveFold();render()}if(n===3&&!S.rp){S.rp=true;stopPlay();S.cur=12;render(1)}const el=document.getElementById('step'+n);if(el){el.scrollIntoView({block:'start',behavior:'smooth'});el.classList.remove('flash');void el.offsetWidth;el.classList.add('flash')}return}
  if(d.lay){S.lay=d.lay;try{history.replaceState(null,'','#layout-'+d.lay.toLowerCase())}catch(_){}render(1);window.scrollTo(0,0);return}
  if(d.add){if(inCfg(d.add))S.cfg.blocks=S.cfg.blocks.filter(b=>b.id!==d.add);else{S.cfg.blocks.push({id:d.add,on:true,p:defP(d.add)});S.sel=d.add}custom();render();return}
  if(d.solo){const only=S.cfg.blocks.every(x=>x.on===(x.id===d.solo));S.cfg.blocks.forEach(x=>x.on=only?true:x.id===d.solo);custom();render();return}
  if(d.allon){S.cfg.blocks.forEach(x=>x.on=true);custom();render();return}
  if(d.tog){const b=S.cfg.blocks.find(x=>x.id===d.tog);b.on=!b.on;custom();render();return}
  if(d.rm){S.cfg.blocks=S.cfg.blocks.filter(x=>x.id!==d.rm);if(S.sel===d.rm)S.sel=S.cfg.blocks[0]?S.cfg.blocks[0].id:null;custom();render();return}
  if(d.blk&&d.v!=null){const b=S.cfg.blocks.find(x=>x.id===d.blk);b.p[d.k]=d.n?+d.v:d.v;custom();render();return}
  if(d.cfg){S.cfg[d.cfg]=isNaN(+d.v)?d.v:+d.v;custom();render();return}
  if(d.fst){S.fst=d.fst;render();return}if(d.ftf){S.ftf=d.ftf;render();return}if(d.paint){S.paint=!S.paint;render();return}
  if(d.ftab){S.ftab=d.ftab;if(S.fold.lib){S.fold.lib=false;saveFold()}render();const s=$('#L-B .scroll');if(s){const h=s.querySelectorAll('.section-head');if(h.length)h[h.length-1].scrollIntoView({block:'start'})}return}
  if(d.tk){S.tk=d.tk;if(isReal())ensure(S.tk==='ALL'?TKS:[S.tk]).then(()=>{fixDate();render(1)});render();return}
  if(d.date){S.date=d.date;stopPlay();if(S.rp)S.cur=0;render(1);return}if(d.pre){loadPreset(d.pre);render();return}
  if(d.day){S.day=+d.day;stopPlay();if(S.rp)S.cur=0;render(1);return}
  if(d.go){if(!S.rp){S.rp=true}S.cur=+d.go;render();return}
  if(d.rp){const D=curD();
    if(d.rp==='start')setCur(0);else if(d.rp==='end')setCur(D.N-1);else if(d.rp==='back')setCur(S.cur-1);else if(d.rp==='fwd')setCur(S.cur+1);
    else if(d.rp==='spd'){S.spd=S.spd===1?4:1;soft()}
    else if(d.rp==='play'){if(S.play)stopPlay();else{if(S.cur>=D.N-1)S.cur=0;S.play=setInterval(()=>{if(offScreen())return;if(S.cur>=curD().N-1){stopPlay();soft();return}setCur(S.cur+1)},S.spd===1?350:90)}soft()}return}
  if(d.act==='reveal'){S.reveal=true;render();return}
  if(d.act==='clear'){S.cfg.blocks=[];S.sel=null;custom();render();return}
  if(d.fold){if(e.target.closest('.sec-ctl')||t.classList.contains('pane-head')||t.classList.contains('hub-h')){S.fold[d.fold]=!S.fold[d.fold];saveFold();render()}return}
  if(d.open&&!e.target.closest('[data-add]')){S.open[d.open]=!S.open[d.open];render();return}
  if(d.sel&&!e.target.closest('button[data-tog],button[data-rm],button[data-blk],input')){if(S.sel!==d.sel){S.sel=d.sel;render()}return}
});
document.addEventListener('input',e=>{const t=e.target;
  if(t.id==='q'){S.q=t.value;render();return}
  if(t.dataset.blk&&t.type==='range'){const b=S.cfg.blocks.find(x=>x.id===t.dataset.blk);b.p[t.dataset.k]=+t.value;custom();
    const lab=t.parentElement.querySelector('b'),x=CATI[b.id].ps.find(p=>p.k===t.dataset.k);if(lab)lab.textContent=t.value+x.u;runAll();drawChart();
    document.querySelectorAll('[data-fold="res"],[data-fold="bres"],[data-fold="cr"]').forEach(h=>{const n=h.nextElementSibling;if(n&&!S.fold[h.dataset.fold])n.innerHTML=results()});
    const dc=$('.days');if(dc)dc.outerHTML=dayChips();const rc=$('.rule');if(rc)rc.outerHTML=ruleCard()}
});
document.addEventListener('change',e=>{const t=e.target;
  if(t.id==='preset'&&PRESETS[t.value]){loadPreset(t.value);render();return}
  if(t.id==='side'){S.cfg.side=t.value;custom();render();return}
  if(t.dataset.ov){S.ov[t.dataset.ov]=t.checked;drawChart();return}
  if(t.dataset.blk&&t.type==='range')render();
});
$('#rpbtn').onclick=()=>{S.rp=!S.rp;stopPlay();if(S.rp)S.cur=12;render(1)};
/* ← GEXVEX: inside the app the studio is a full-screen frame, so ask the app to close it; opened on its own, go to the app */
function goBack(){stopPlay();if(S.full)setFull(false);if(window.parent!==window){try{window.parent.postMessage({gexvex:'studio-close'},location.origin);return}catch(_){}}location.href='../'}
$('#backbtn').onclick=goBack;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.tagName!=='INPUT'){if(S.full){setFull(false);return}goBack();return}if(!S.rp||e.target.tagName==='INPUT')return;if(e.key==='ArrowRight')setCur(S.cur+1);else if(e.key==='ArrowLeft')setCur(S.cur-1)});
const fromHash=()=>{const m=/^#(?:layout|mockup)-([ab])$/.exec(location.hash);return m?m[1].toUpperCase():null};
S.lay=fromHash()||(innerWidth<1100?'B':'A');
addEventListener('hashchange',()=>{const l=fromHash();if(l&&l!==S.lay){S.lay=l;render(1)}});
/* loading the real bars */
async function ensure(tks){const need=tks.filter(t=>!RB[t]);if(!need.length)return;S.loading=need.length>2?need.length+' tickers':need.join(' ');render();
  try{await Promise.all(need.map(loadBars))}finally{S.loading=''}}
function fixDate(){const V=vDays();if(!V.length)return;const B=RB[ctk()];if(S.date&&B.byDate[S.date]!=null&&(S.reveal||S.date<'2026')&&S.date>=spanFrom())return;
  const AD=alertDays().filter(d=>d<'2026');S.date=AD.length?AD[AD.length-1]:V[V.length-1].date}
try{initChart();render(1)}catch(err){$('#app').innerHTML='<div class="crash">The studio hit an error while drawing: '+esc(err&&err.message)+'</div>';throw err}
ensure([ctk()]).then(()=>{MODE='real';S.cur=Math.min(S.cur,77);fixDate();render(1)}).catch(err=>{S.loadErr=String(err&&err.message||err);console.error(err);render()});
