/* Engine for the Alert Studio. No DOM. Sample days for painting; raw results from the backfill event table (EV). */
"use strict";
const SNAPK=[6,30,66], NB=78; // 10:00, 12:00, 15:00 map bars; 78 five-minute bars 9:30-15:55
const sgn=x=>x>0?1:x<0?-1:0;
const hmOf=k=>{const m=570+5*k;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
function rng(seed){let a=seed>>>0;return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function gauss(r){let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}

/* ---------- sample days: each one shows a map shape from the app's playbook ---------- */
const SCEN=[
 {nm:'PIN day',pc:600.2,gap:0.05,iv:0.13,seed:11,path:k=>({tg:600+(k>40?0:0.6*Math.sin(k/6)),pull:k>48?0.18:0.06,vol:0.16}),
  maps:[{nodes:[[0,1],[2,0.45],[-2,0.4],[4,0.25],[-3,0.2]]},{nodes:[[0,1.4],[2,0.5],[-2,0.45],[3,0.2],[-4,0.18]]},{nodes:[[0,1.9],[1,0.4],[-1,0.35],[3,0.2],[-3,0.15]]}],kingAbs:600},
 {nm:'RUG → TREND ▼',pc:604.0,gap:-0.12,iv:0.19,seed:23,path:k=>({tg:k<14?603.4:k<40?599:596.5,pull:0.05,vol:0.24}),
  maps:[{nodes:[[1,0.55],[-1,-1],[-5,-0.7],[4,0.3],[-3,-0.25]]},{nodes:[[2,0.3],[-1,-0.6],[-3,-1.2],[5,0.25],[1,0.2]]},{nodes:[[3,0.3],[0,-0.5],[-1,-1.3],[-3,-0.6],[2,0.2]]}],rel:1},
 {nm:'RAINBOW',pc:598.5,gap:0.02,iv:0.15,seed:37,path:k=>({tg:598.6+0.9*Math.sin(k/4.5),pull:0.1,vol:0.22}),
  maps:[{nodes:[[1,0.5],[2,-0.48],[3,0.46],[-1,-0.47],[-2,0.45],[4,-0.44]]},{nodes:[[1,-0.5],[2,0.5],[-1,0.48],[-2,-0.47],[3,-0.46],[-3,0.45]]},{nodes:[[1,0.5],[-1,-0.5],[2,-0.49],[-2,0.48],[3,0.47],[-3,-0.46]]}],rel:1},
 {nm:'RANGE',pc:602,gap:0.03,iv:0.14,seed:41,path:k=>({tg:602+1.6*Math.sin(k/9),pull:0.07,vol:0.2}),
  maps:[{nodes:[[2,0.9],[-2,1],[0,0.3],[5,0.3],[-5,0.25]]},{nodes:[[2,1],[-2,0.95],[0,0.2],[4,0.3],[-4,0.3]]},{nodes:[[2,1],[-2,1.05],[1,0.3],[-1,0.25],[4,0.2]]}],rel:1},
 {nm:'REV RUG → GATEKEEPER ▲',pc:597,gap:-0.35,iv:0.18,seed:53,path:k=>({tg:k<16?595.2:k<34?597.8:600.6,pull:0.06,vol:0.22}),
  maps:[{nodes:[[1,-0.55],[-1,1],[5,1.15],[2,0.6],[-4,0.3]]},{nodes:[[3,0.6],[5,1.3],[-1,0.5],[1,0.2],[-3,0.25]]},{nodes:[[1,0.3],[3,1.4],[-2,0.4],[5,0.5],[0,0.25]]}],rel:1},
 {nm:'DARVAS + KING ▲',pc:600,gap:0.08,iv:0.15,seed:67,path:k=>({tg:k<26?600.6:k<30?602.2:k<52?602.8:604.2,pull:0.12,vol:0.14}),
  maps:[{nodes:[[4,1],[-2,0.4],[1,0.35],[6,0.3],[-4,-0.3]]},{nodes:[[2,1.25],[-2,0.35],[4,0.5],[0,0.3],[-4,-0.3]]},{nodes:[[0,1.5],[2,0.6],[-2,0.4],[4,0.3],[-3,-0.25]]}],rel:1}];

function buildDay(sc,di){
  const r=rng(sc.seed),N=NB,o=new Float64Array(N),h=new Float64Array(N),l=new Float64Array(N),c=new Float64Array(N),v=new Float64Array(N);
  let p=sc.pc*(1+sc.gap/100);
  for(let k=0;k<N;k++){const P=sc.path(k),op=p;p=p+P.pull*(P.tg-p)+P.vol*gauss(r);
    o[k]=op;c[k]=p;h[k]=Math.max(op,p)+Math.abs(gauss(r))*P.vol*0.6;l[k]=Math.min(op,p)-Math.abs(gauss(r))*P.vol*0.6;
    v[k]=Math.round((1+1.6*Math.exp(-k/6)+1.2*Math.exp(-(N-1-k)/5))*(0.7+0.6*r())*1e5*(1+(Math.abs(c[k]-o[k])>0.35?1.5:0)))}
  const t0=Date.UTC(2026,11,1+di)/1000, t=Array.from({length:N},(_,k)=>t0+(570+5*k)*60);
  // maps at 10:00/12:00/15:00, strikes $1, node sizes relative, King = biggest |GEX|
  const snaps=sc.maps.map((m,si)=>{const spot=c[SNAPK[si]],base=sc.kingAbs&&si===0?sc.kingAbs:Math.round(spot);
    const rows=[];for(let s=base-12;s<=base+12;s++)rows.push([s,(r()-0.5)*0.08]);
    for(const [off,g] of m.nodes){const s=base+off,q=rows.find(x=>x[0]===s);if(q)q[1]+=g}
    return mapRead(rows,spot,si,sc)});
  for(let si=1;si<3;si++)diffMaps(snaps[si-1],snaps[si]);
  return {nm:sc.nm,di,N,t,o,h,l,c,v,pc:sc.pc,iv:sc.iv,atr:sc.pc*0.006,pdh:sc.pc*1.004,pdl:sc.pc*0.995,snaps};
}
function mapRead(rows,spot,si,sc){
  rows.sort((a,b)=>a[0]-b[0]);
  const gross=rows.reduce((s,x)=>s+Math.abs(x[1]),0),net=rows.reduce((s,x)=>s+x[1],0);
  const byAbs=[...rows].sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]));
  const king=byAbs[0],kg=Math.abs(king[1]);
  const nodes=byAbs.slice(0,5).map(x=>[x[0],x[1]/kg]);
  let cum=0,flip=null;for(let i=0;i<rows.length;i++){const pv=cum;cum+=rows[i][1];if(i&&sgn(pv)!==sgn(cum)&&sgn(pv)!==0){flip=rows[i][0]-0.5}}
  const above=rows.filter(x=>x[0]>spot),below=rows.filter(x=>x[0]<spot);
  const cw=(above.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0]||[null])[0],pw=(below.filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1])[0]||[null])[0];
  const share=net/gross, kshare=kg/gross;
  // shapes, close to the app's map reads
  const near=(d)=>nodes.filter(([s])=>Math.abs(s-spot)/spot*100<=d);
  const up=near(0.35).filter(([s])=>s>spot),dn=near(0.35).filter(([s])=>s<spot);
  const srt=[...nodes].sort((a,b)=>a[0]-b[0]); let alt=0;for(let i=1;i<srt.length;i++)if(sgn(srt[i][1])!==sgn(srt[i-1][1]))alt++;
  const rainbow=alt>=3&&nodes.length>=5&&Math.abs(nodes[4][1])>0.7&&kshare<0.3;
  const rug=!rainbow&&up.some(([,g])=>g>0.2)&&dn.some(([,g])=>g<-0.5), rev=!rainbow&&up.some(([,g])=>g<-0.2)&&dn.some(([,g])=>g>0.5);
  const big=nodes.filter(([,g])=>Math.abs(g)>=0.5),bothSides=big.some(([s])=>s>spot+0.5)&&big.some(([s])=>s<spot-0.5);
  const kd=(king[0]-spot)/spot*100;
  let regime='MIXED',rdir=0;
  if(rainbow)regime='RAINBOW';
  else if(share>0.35&&Math.abs(kd)<0.25&&king[1]>0)regime='PIN';
  else if(bothSides&&share>0)regime='RANGE';
  else if(share<0||king[1]<0){regime='TREND';rdir=sgn(kd)||-1}
  else if(share>0.2&&nodes.some(([s,g])=>g<0&&s>spot+2)&&nodes.some(([s,g])=>g<0&&s<spot-2))regime='WHIPSAW';
  // gatekeeper: one node between spot and King
  let gate=null;const btw=nodes.filter(([s,g])=>s!==king[0]&&Math.abs(g)>=0.25&&(s-spot)*(king[0]-spot)>0&&Math.abs(s-spot)<Math.abs(king[0]-spot));
  if(btw.length===1)gate=btw[0][0];
  const vk=Math.round(spot)+((si*7+(sc.seed||0))%5)-2+0.0, ghost=Math.round(spot)+(sc.seed%2?6:-6);
  return {si,spot,king:king[0],ks:sgn(king[1]),kd,nodes,share,kshare,flip,cw,pw,vk,ghost,regime,rdir,rug,rev,gate,
    chop:kshare>0.42,pinsc:Math.round(share>0?50+50*kshare:25*kshare),kq:kshare>0.42?5:kshare>0.3?4:kshare>0.2?3:2,grow:{},raw:rows};
}
function diffMaps(a,b){
  const ga=Object.fromEntries(a.raw),out={new:[],wall:[],mag:[],gone:[],max:0,up:0,dn:0};
  for(const [s,g] of b.raw){const g0=ga[s]||0,big=Math.abs(g)>=0.25*Math.abs(b.raw.find(x=>x[0]===b.king)[1]);
    const ch=Math.abs(g0)>0.02?(Math.abs(g)-Math.abs(g0))/Math.abs(g0)*100:(big?300:0);
    if(big&&ch>out.max)out.max=ch;
    if(big&&ch>=100)out.new.push(s);
    if(big&&ch>=30){if(Math.abs(s-b.spot)/b.spot*100<0.2&&g>0)out.wall.push(s);else if(Math.abs(s-b.spot)/b.spot*100>0.4)out.mag.push(s);
      if(s>b.spot)out.up+=ch;else out.dn+=ch}
    if(Math.abs(g0)>0.4&&ch<=-60)out.gone.push(s)}
  b.grow=out;b.kmove=b.king!==a.king;b.kflip=b.ks!==a.ks||(b.king===a.king&&false);b.kgrow=(Math.abs(b.raw.find(x=>x[0]===b.king)[1])/Math.abs(a.raw.find(x=>x[0]===a.king)[1])-1)*100;
  b.press=out.up>1.5*out.dn&&out.up>60?1:out.dn>1.5*out.up&&out.dn>60?-1:0;
  b.wbk=Math.max(0,...b.nodes.slice(1).map(([,g])=>Math.abs(g)))*100;
}
function indicators(D){
  const {N,c,h,l,v}=D,ema=(n)=>{const e=new Float64Array(N);let a=c[0];for(let i=0;i<N;i++){a+=(c[i]-a)*2/(n+1);e[i]=a}return e};
  // warm the slow clouds from the prior close so they don't start flat
  const warm=(n)=>{const e=new Float64Array(N);let a=D.pc;for(let i=0;i<N;i++){a+=(c[i]-a)*2/(n+1);e[i]=a}return e};
  D.e5=ema(5);D.e12=ema(12);D.e34=warm(34);D.e50=warm(50);
  const vw=new Float64Array(N),va=new Float64Array(N);let pv=0,vv=0,vs=0;
  for(let i=0;i<N;i++){const tp=(h[i]+l[i]+c[i])/3;pv+=tp*v[i];vv+=v[i];vw[i]=pv/vv;va[i]=i>=20?vs/20:0;vs+=v[i];if(i>=20)vs-=v[i-20]}
  D.vw=vw;D.va=va;
  D.snapAt=Array.from({length:N},(_,k)=>k>=66?2:k>=30?1:k>=6?0:-1);
  D.ORh=Math.max(h[0],h[1]);D.ORl=Math.min(l[0],l[1]);D.gapP=(D.o[0]/D.pc-1)*100;
  // day type from the first hour (known at bar 12)
  const mv=(c[11]-D.o[0])/D.atr, rg=(Math.max(...h.slice(0,12))-Math.min(...l.slice(0,12)))/D.atr;
  D.dtype=mv>0.3?'TU':mv<-0.3?'TD':rg<0.35?'CH':'MX';
  // range band per snapshot (sample: IV-based, shrunk by net gamma share like the frozen model)
  D.band=D.snaps.map((s,si)=>{const left=(NB-SNAPK[si])/NB,sd=D.atr*Math.sqrt(left)*(1-0.13*s.share)*0.9;return {b50:0.67*sd,b80:1.28*sd}});
  D.em=D.atr*0.6; // sample: scaled to the sample days' realized moves
  return D;
}
function darvas(D,n){
  D.dv=D.dv||{};if(D.dv[n])return D.dv[n];
  return D.dv[n]=dvCore(D.h,D.l,D.c,D.N,n);
}
/* classic Darvas on any bar series: a high that holds for n bars sets the top, the low over those bars the bottom,
   and a close outside the box is the breakout */
function dvCore(H,L,C,N,n){
  const brk=new Int8Array(N),boxes=[];let i=0;
  while(i<N){let hi=i,j,ok=false;for(j=i+1;j<N;j++){if(H[j]>H[hi])hi=j;else if(j-hi>=n){ok=true;break}}
    if(!ok)break;let bot=1e12;for(let q=hi;q<=j;q++)bot=Math.min(bot,L[q]);const top=H[hi];
    let m,dir=0;for(m=j+1;m<N;m++){if(C[m]>top){dir=1;break}if(C[m]<bot){dir=-1;break}}
    boxes.push({s:hi,cf:j,e:Math.min(m,N-1),top,bot,dir});if(dir){brk[m]=dir;i=m+1}else break}
  return {brk,boxes};
}
/* desk setups on 5-minute bars (the app runs them on 10-minute bars) */
function desk(D){
  if(D.dk)return D.dk;const {N,c,h,l,e5,e12,e34,e50}=D,out={};
  for(const k of ['curl','hold','bnc','rec','hl','fail'])out[k]=new Int8Array(N);
  let dh=-1e9,dl=1e9;const dst=D.dst,kd=D.kd;
  for(let b=1;b<N;b++){const T=sgn(e34[b]-e50[b]),f=sgn(e5[b]-e12[b]),fp=sgn(e5[b-1]-e12[b-1]);
    const ct=Math.max(e5[b],e12[b]),cb=Math.min(e5[b],e12[b]),st=Math.max(e34[b],e50[b]),sb=Math.min(e34[b],e50[b]);
    if(T&&f===T&&fp!==T)out.curl[b]=T;
    if(T&&f===T&&fp===T&&(T>0?l[b]<=ct&&c[b]>ct:h[b]>=cb&&c[b]<cb))out.hold[b]=T;
    if(T>0&&l[b]<=st&&c[b]>st)out.bnc[b]=1;if(T<0&&h[b]>=sb&&c[b]<sb)out.bnc[b]=-1;
    const wasBelow=[1,2,3,4,5,6].some(q=>b-q>=0&&c[b-q]<Math.min(e34[b-q],e50[b-q])),wasAbove=[1,2,3,4,5,6].some(q=>b-q>=0&&c[b-q]>Math.max(e34[b-q],e50[b-q]));
    if(c[b]>st&&c[b-1]<=Math.max(e34[b-1],e50[b-1])&&wasBelow)out.rec[b]=1;if(c[b]<sb&&c[b-1]>=Math.min(e34[b-1],e50[b-1])&&wasAbove)out.rec[b]=-1;
    if(dst&&dst[b]){dh=-1e9;dl=1e9}else{dh=Math.max(dh,h[b-1]);dl=Math.min(dl,l[b-1])}const into=kd?kd[b]:b;
    if(into>2&&c[b]>dh&&e5[b]>e12[b]&&e12[b]>e34[b]&&e34[b]>e50[b])out.hl[b]=1;if(into>2&&c[b]<dl&&e5[b]<e12[b]&&e12[b]<e34[b]&&e34[b]<e50[b])out.hl[b]=-1;
    if(T&&f===-T&&fp===T)out.fail[b]=-T}
  return D.dk=out;
}
/* ---------- alert evaluation on a sample day ---------- */
const DK_ID={dk_curl:'curl',dk_hold:'hold',dk_bnc:'bnc',dk_rec:'rec',dk_hl:'hl',dk_fail:'fail'};
function sideAt(D,b,cfg,ctx){
  const c=D.c[b],si=D.snapAt[b],s=si>=0?D.snaps[si]:null;
  switch(cfg.side){
    case 'dv5':return ctx.dv?ctx.dv.brk[b]:0;
    case 'c512':return sgn(D.e5[b]-D.e12[b]);
    case 'dk':{for(const blk of cfg.blocks){const k=DK_ID[blk.id];if(k&&blk.on&&ctx.dk[k][b])return ctx.dk[k][b]}return sgn(D.e5[b]-D.e12[b])}
    case 'gap':return Math.abs(D.gapP)>0.15?-sgn(D.gapP):0;
    case 'bobby':if(!s)return 0;if(s.rug)return -1;if(s.rev)return 1;if(s.regime==='TREND')return s.rdir;return sgn(s.king-c);
    case 'lh':return b===72?-sgn(c/D.pc-1):0;
    case 'to':return s?sgn(s.king-c):0;case 'away':return s?-sgn(s.king-c):0;
    case 'band':{if(!s)return 0;const bd=D.band[si].b80,x=c-s.spot;return Math.abs(x)>bd?-sgn(x):0}
    case 'long':return 1;case 'short':return -1}return 0}
const vs=(m,s,dir)=>m==='any'||((m==='to'||m==='with')?s===dir:s===-dir);
function cond(D,blk,b,dir,ctx){
  const p=blk.p,c=D.c[b],si=D.snapAt[b],s=si>=0?D.snaps[si]:null,pct=x=>Math.abs(x-c)/c*100,isSnap=SNAPK.includes(b);
  switch(blk.id){
    case 'king':return !!s&&pct(s.king)<=p.d&&vs(p.m,sgn(s.king-c),dir);
    case 'king_dist':case 'rk_kd':return !!s&&pct(s.king)>=p.d;
    case 'king_move':return !!s&&si>0&&b>=SNAPK[si]&&b<SNAPK[si]+3&&!!s.kmove;
    case 'king_sign':return !!s&&si>0&&b>=SNAPK[si]&&b<SNAPK[si]+3&&!!s.kflip;
    case 'node':return !!s&&s.nodes.some(([k,g])=>pct(k)<=p.d&&Math.abs(g)>=p.z&&(p.s==='any'||(p.s==='pos'?g>0:g<0)));
    case 'node_grow':return !!s&&si>0&&b>=SNAPK[si]&&b<SNAPK[si]+3&&s.grow.max>=p.p;
    case 'flip':{if(!s||s.flip==null||b===0)return false;const x=sgn(c-s.flip),y=sgn(D.c[b-1]-s.flip);return x!==y&&(p.m==='any'||(p.m==='up'?x>0:x<0))}
    case 'wall':return !!s&&((p.w!=='pw'&&s.cw!=null&&pct(s.cw)<=p.d)||(p.w!=='cw'&&s.pw!=null&&pct(s.pw)<=p.d));
    case 'vex':return !!s&&pct(s.vk)<=p.d&&vs(p.m,sgn(s.vk-c),dir);
    case 'ghostk':return !!s&&pct(s.ghost)<=p.d;
    case 'em':return Math.abs(c-D.o[0])>(p.b==='2'?2:1)*D.em;
    case 'gamma':return !!s&&(p.s==='any'||(p.s==='pos'?s.share>0:s.share<0));
    case 'negw':return !!s&&s.share<0;
    case 'kq':return !!s&&s.kq>=p.lo&&s.kq<=p.hi;
    case 'pinsc':return !!s&&s.pinsc>=p.v;
    case 'reg':return !!s&&s.regime===p.r;
    case 'rug':return !!s&&s.rug;case 'revrug':return !!s&&s.rev;case 'rugB':return !!s&&(s.rug||s.rev);
    case 'gate':{if(!s||s.gate==null||b===0)return false;const g=s.gate,dk=sgn(s.king-g);return sgn(c-g)===dk&&sgn(D.c[b-1]-g)!==dk}
    case 'newnode':{if(!s||si===0)return false;const L={NEW:s.grow.new,MAG:s.grow.mag,WALL:s.grow.wall,GONE:s.grow.gone}[p.w]||[];return L.length>0&&b<SNAPK[si]+6}
    case 'chop':return !!s&&(p.m==='is'?s.chop:!s.chop);
    case 'resh':return !!s&&si>0&&!!s.kmove&&b<SNAPK[si]+3;
    case 'press':return !!s&&si>0&&s.press!==0&&s.press===dir;
    case 'bpin':return !!s&&b>=66&&s.share>0&&pct(s.king)<=0.1;
    case 'rainbow':return !!s&&s.regime==='RAINBOW';
    case 'rk_node':{if(!s||si===0)return false;const w=p.w;return w==='king'?!!s.kmove&&b<SNAPK[si]+3:w==='grow'?s.grow.max>=40&&b<SNAPK[si]+3:w==='near'?s.nodes.slice(1).some(([k])=>pct(k)<=0.1):s.grow.gone.length>0&&b<SNAPK[si]+3}
    case 'rk_wbk':return !!s&&si>0&&s.wbk>=p.s&&b<SNAPK[si]+3;
    case 'rk_grow':return !!s&&si>0&&(s.kgrow||0)>=p.p&&b<SNAPK[si]+3;
    case 'c512':return vs(p.m,sgn(D.e5[b]-D.e12[b]),dir);
    case 'c3450':return vs(p.m,sgn(D.e34[b]-D.e50[b]),dir);
    case 'datr':{const st=Math.abs(c-(D.e5[b]+D.e12[b])/2)/D.atr>=p.x;return p.m==='is'?st:!st}
    case 'trend':{const f=sgn(D.e5[b]-D.e12[b]);if(!s||!f||f!==sgn(D.e34[b]-D.e50[b]))return false;return sgn(s.king-c)===f&&Math.abs(s.king-c)>=0.2*D.atr}
    case 'dk_curl':case 'dk_hold':case 'dk_bnc':case 'dk_rec':case 'dk_hl':case 'dk_fail':return ctx.dk[DK_ID[blk.id]][b]!==0;
    case 'dtype':return b>=12&&D.dtype===p.t;
    case 'gap':{if(Math.abs(D.gapP)<0.15||b<2||b>24)return false;const d=-sgn(D.gapP);return (d>0?c>D.ORh:c<D.ORl)&&sgn(D.e5[b]-D.e12[b])===d}
    case 'orb':return b>=2&&(c>D.ORh||c<D.ORl);
    case 'dv5':{const x=ctx.dv.brk[b];return x!==0&&(p.s==='any'||(p.s==='up'?x>0:x<0))}
    case 'band':{if(!s)return false;const bd=p.b==='50'?D.band[si].b50:D.band[si].b80;return Math.abs(c-s.spot)>bd}
    case 'lh':return b===72;
    case 'snap':return p.t==='all'?isSnap:b===SNAPK[+p.t];
    case 'time':return b>=p.a&&b<=p.b;
    case 'vwap':return vs(p.m,sgn(c-D.vw[b]),dir);
    case 'vol':{const T=ctx.tf;if(T){const j=T.cj[b];return j>=0&&T.X.va[j]>0&&T.X.v[j]>=p.x*T.X.va[j]}return D.va[b]>0&&D.v[b]>=p.x*D.va[b]}
    case 'pdhl':return b>0&&((c>D.pdh&&D.c[b-1]<=D.pdh)||(c<D.pdl&&D.c[b-1]>=D.pdl))}
  return null; // not wired yet
}
/* T (optional): the chosen timeframe's view of this day from tfOver(). Darvas, the clouds, desk setups and volume
   then come from that timeframe's candles, and can only be true on the 5-min bar where a candle closes. */
function runDay(D,cfg,okSet,T){
  const dvb=cfg.blocks.find(x=>x.id==='dv5'),dn=dvb?dvb.p.n:3;
  const ctx=T?{dv:{brk:T.brk(dn)},dk:T.dk,tf:T}:{dv:darvas(D,dn),dk:desk(D)};
  if(T){const B=D;D=Object.create(B);D.e5=T.e5;D.e12=T.e12;D.e34=T.e34;D.e50=T.e50}
  const on=cfg.blocks.filter(x=>x.on),wired=on.filter(x=>okSet?okSet.has(x.id):CATI[x.id].paint),fires=[],truth=new Int8Array(D.N);
  let last=-999,n=0;
  for(let b=0;b<D.N;b++){const dir=sideAt(D,b,cfg,ctx);let ok;
    if(!wired.length)ok=false;  // no blocks on: nothing alerts (the side only sets the direction)
    else{const rs=wired.map(x=>cond(D,x,b,dir,ctx));ok=cfg.logic==='all'?rs.every(Boolean):rs.some(Boolean)}
    truth[b]=ok&&dir!==0?1:0;
    if(truth[b]&&!(b&&truth[b-1])&&b-last>=cfg.cool/5&&n<cfg.cap){fires.push({b,dir,px:D.c[b]});last=b;n++}}
  for(const f of fires){f.close=D.c[D.N-1];f.ret=(f.close/f.px-1)*100*f.dir}
  return {fires,ctx,skipped:on.filter(x=>okSet?!okSet.has(x.id):!CATI[x.id].paint)};
}
/* ---------- raw results on the backfill event table (map blocks only) ---------- */
const EV_OK=new Set(['king','king_dist','rk_kd','gamma','negw','kq','snap']), EV_SIDE=new Set(['to','away','long','short']);
function evResults(cfg,tk,reveal){
  const on=cfg.blocks.filter(x=>x.on),miss=on.filter(x=>!EV_OK.has(x.id)).map(x=>CATI[x.id].nm);
  if(!EV_SIDE.has(cfg.side))miss.unshift('side: '+(SIDES.find(s=>s[0]===cfg.side)||[0,cfg.side])[1]);
  if(miss.length)return {miss};
  const E=EV,n=E.d.length,tki=tk==='ALL'?-1:E.tk.indexOf(tk),yrOf=i=>+E.dates[E.d[i]].slice(0,4);
  const mean={};for(let i=0;i<n;i++){const k=E.d[i]*3+E.t[i];(mean[k]=mean[k]||[0,0]);mean[k][0]+=E.ret[i];mean[k][1]++}
  const per={},cnt={};const out={is:null,oos:null};
  const acc=()=>({n:0,hit:0,mv:0,lh:0,lm:0,dr:0,days:{}});const A={is:acc(),oos:acc()};
  for(let i=0;i<n;i++){if(tki>=0&&E.k[i]!==tki)continue;const ds=E.dist[i],sd=sgn(ds);
    const dir=cfg.side==='to'?sd:cfg.side==='away'?-sd:cfg.side==='long'?1:-1;if(!dir)continue;
    const rs=on.map(x=>{const p=x.p;switch(x.id){case 'king':return Math.abs(ds)<=p.d&&(p.m==='any'||(p.m==='to'?sd===dir:-sd===dir));
      case 'king_dist':case 'rk_kd':return Math.abs(ds)>=p.d;case 'gamma':return p.s==='any'||(p.s==='pos'?E.gs[i]>0:E.gs[i]<0);
      case 'negw':return E.gs[i]<0;case 'kq':return E.kq[i]>=p.lo&&E.kq[i]<=p.hi;case 'snap':return p.t==='all'||E.t[i]===+p.t}});
    if(!rs.length||!(cfg.logic==='all'?rs.every(Boolean):rs.some(Boolean)))continue;  // no blocks on: nothing alerts
    const key=E.d[i]*8+E.k[i];if(cfg.cap<3){cnt[key]=(cnt[key]||0)+1;if(cnt[key]>cfg.cap)continue}
    const a=yrOf(i)>=2026?A.oos:A.is,r=E.ret[i],m=mean[E.d[i]*3+E.t[i]];
    a.n++;a.hit+=sgn(r)===dir?1:0;a.mv+=dir*r;a.lh+=r>0?1:0;a.lm+=r;a.dr+=dir*(r-m[0]/m[1]);
    (a.days[E.d[i]]=a.days[E.d[i]]||[0,0]);a.days[E.d[i]][0]+=dir*r;a.days[E.d[i]][1]++}
  const fin=a=>{if(!a.n)return {n:0};const dv=Object.values(a.days).map(x=>x[0]/x[1]),m=dv.reduce((s,x)=>s+x,0)/dv.length,
    sd=Math.sqrt(dv.reduce((s,x)=>s+(x-m)**2,0)/Math.max(1,dv.length-1));
    return {n:a.n,hit:a.hit/a.n*100,mv:a.mv/a.n,lhit:a.lh/a.n*100,lmv:a.lm/a.n,dr:a.dr/a.n,t:sd?m/sd*Math.sqrt(dv.length):0,nd:dv.length}};
  return {is:fin(A.is),oos:reveal?fin(A.oos):{locked:true,n:A.oos.n}};
}
if(typeof module!=='undefined')module.exports={SCEN,buildDay,indicators,runDay,evResults,darvas,desk,hmOf,SNAPK};
