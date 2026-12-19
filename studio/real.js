/* Real 5-minute bars (Jardey's studio_bars pull) and backfill results on them. No look-ahead: every value at bar b uses bars up to b,
   the King from the map printed at 10:00 / 12:00 / 15:00, and ATR / prior-day levels from earlier days only. */
"use strict";
const TKS=['SPY','QQQ','IWM','NVDA','TSLA','AAPL','MSFT','SMH'];
/* blocks and sides that run on real bars plus the backfill King rows; the rest need per-strike maps or IV */
const REAL_OK=new Set(['king','king_dist','rk_kd','king_move','king_sign','gamma','negw','kq','trend',
 'c512','c3450','datr','dk_curl','dk_hold','dk_bnc','dk_rec','dk_hl','dk_fail','dtype','gap','orb','dv5','band','lh','snap','time','vwap','vol','pdhl']);
const REAL_SIDE=new Set(['dv5','c512','dk','gap','lh','to','away','band','long','short']);
const KING_USE=new Set(['king','king_dist','rk_kd','trend']);
const RB={};
function packToDays(J){
  const days=[],nd=J.d.length;let p=0,cum=0,a5=null,a12,a34,a50,prev=null,rma=null;const trs=[];
  const mean={is:new Float64Array(80*2),oos:new Float64Array(80*2)};
  for(let di=0;di<nd;di++){
    const n=J.n[di];let N=0;for(let j=p;j<p+n;j++)N=Math.max(N,J.k[j]+1);
    const o=new Float32Array(N),h=new Float32Array(N),l=new Float32Array(N),c=new Float32Array(N),v=new Float32Array(N),have=new Uint8Array(N);
    for(let j=p;j<p+n;j++){cum+=J.c[j];const k=J.k[j],cc=cum;c[k]=cc/100;o[k]=(cc+J.o[j])/100;h[k]=(cc+J.h[j])/100;l[k]=(cc+J.l[j])/100;v[k]=J.v[j]*100;have[k]=1}
    p+=n;
    for(let k=0;k<N;k++)if(!have[k]){const x=k?c[k-1]:o[k+1]||c[k+1];o[k]=h[k]=l[k]=c[k]=x;v[k]=0}
    const e5=new Float32Array(N),e12=new Float32Array(N),e34=new Float32Array(N),e50=new Float32Array(N);
    if(a5==null){a5=a12=a34=a50=c[0]}
    for(let k=0;k<N;k++){a5+=(c[k]-a5)*2/6;a12+=(c[k]-a12)*2/13;a34+=(c[k]-a34)*2/35;a50+=(c[k]-a50)*2/51;e5[k]=a5;e12[k]=a12;e34[k]=a34;e50[k]=a50}
    let dh=-1e9,dl=1e9;for(let k=0;k<N;k++){dh=Math.max(dh,h[k]);dl=Math.min(dl,l[k])}
    const ds=J.d[di],yr=+ds.slice(0,4);
    if(prev){
      // v6.17 daily ATR = Ripster's (TradingView ta.rma(ta.tr(true),14) on daily bars) through the day before: Wilder RMA,
      // seeded with the plain average of the first 14 ranges (fewer: their average)
      const atr=rma!=null?rma:trs.reduce((s,x)=>s+x,0)/trs.length;
      const t0=Date.UTC(+ds.slice(0,4),+ds.slice(5,7)-1,+ds.slice(8,10))/1000;
      const D={nm:ds,date:ds,yr,di:days.length,N,t:Array.from({length:N},(_,k)=>t0+(570+5*k)*60),o,h,l,c,v,e5,e12,e34,e50,
        pc:prev.c,atr,pdh:prev.h,pdl:prev.l,real:true,tk:J.t};
      // the King at each print, from the backfill events
      let last=null;D.snaps=[0,1,2].map(si=>{const x=J.sn[di][si],b=SNAPK[si];if(!x||b>=N)return null;
        const spot=c[b],king=x[0]/100,s={si,spot,king,kingM:2*spot-king,ks:x[1],share:x[2]*0.5,gs:x[2],kq:x[3],gex:x[4],nodes:[[king,x[1]]],real:true,grow:{}};
        s.kd=(king-spot)/spot*100;if(last){s.kmove=Math.abs(king-last.king)>1e-6;s.kflip=s.ks!==last.ks}last=s;return s});
      realInd(D);days.push(D);
      // average move to the close from each bar, by period, for the drift-removed line
      const M=yr>=2026?mean.oos:mean.is;for(let k=0;k<N;k++){M[k*2]+=(c[N-1]/c[k]-1)*100;M[k*2+1]++}
    }
    const pcl=prev?prev.c:o[0],tr=Math.max(dh,pcl)-Math.min(dl,pcl);trs.push(tr);
    if(rma!=null)rma=(rma*13+tr)/14;else if(trs.length===14)rma=trs.reduce((s,x)=>s+x,0)/14;
    prev={c:c[N-1],h:dh,l:dl};
  }
  return {tk:J.t,days,mean,split:J.split,byDate:Object.fromEntries(days.map((D,i)=>[D.date,i]))};
}
function realInd(D){
  const {N,c,h,l,v}=D,vw=new Float32Array(N),va=new Float32Array(N);let pv=0,vv=0,vs=0;
  for(let i=0;i<N;i++){const tp=(h[i]+l[i]+c[i])/3;pv+=tp*v[i];vv+=v[i];vw[i]=vv?pv/vv:c[i];va[i]=i>=20?vs/20:0;vs+=v[i];if(i>=20)vs-=v[i-20]}
  D.vw=vw;D.va=va;
  // the newest print that exists at this bar (a missing print falls back to the one before)
  D.snapAt=Array.from({length:N},(_,k)=>{for(let q=k>=66?2:k>=30?1:k>=6?0:-1;q>=0;q--)if(D.snaps[q])return q;return -1});
  D.ORh=Math.max(h[0],h[1]);D.ORl=Math.min(l[0],l[1]);D.gapP=(D.o[0]/D.pc-1)*100;
  const e=Math.min(11,N-1),mv=(c[e]-D.o[0])/D.atr;let hi=-1e9,lo=1e9;for(let i=0;i<=e;i++){hi=Math.max(hi,h[i]);lo=Math.min(lo,l[i])}
  D.dtype=mv>0.3?'TU':mv<-0.3?'TD':(hi-lo)/D.atr<0.35?'CH':'MX';
  // range band stand-in: ATR scaled to the time left, shrunk on +γ like the frozen model (no IV in the bars)
  D.band=D.snaps.map((s,si)=>{if(!s)return null;const left=(NB-SNAPK[si])/NB,sd=D.atr*Math.sqrt(left)*(1-0.13*s.share)*0.9;return {b50:0.67*sd,b80:1.28*sd}});
  D.em=D.atr*0.6;
  return D;
}
async function loadBars(tk){
  if(RB[tk])return RB[tk];
  const r=await fetch('bars/'+tk+'.json');if(!r.ok)throw new Error('bars '+tk+' '+r.status);
  return RB[tk]=packToDays(await r.json());
}
/* v6.07 map pack (studio/maps/<TICKER>.json, built from the 2024-26 backfill by gexvex-research/module-plan/scripts/build_maps.py):
   per day the 0DTE and all-expiry gamma signs at 10:00 / 12:00 / 3:00, the expected move, and the top 10 strikes by |net GEX|
   (4 expiries) at each print. attachMaps puts D.mp = {g, em, s: [[{k, w (net GEX, ‰ of the print's biggest, signed),
   z (0DTE share of the strike, ‰)}], ...]} on each day. No pack (or no server copy yet) = no D.mp. */
const RM={};
async function loadMaps(tk){
  if(tk in RM)return RM[tk];
  try{const r=await fetch('maps/'+tk+'.json');RM[tk]=r.ok?await r.json():null}catch(e){RM[tk]=null}
  return RM[tk];
}
function attachMaps(B,J){
  if(!J||B.mpOn)return;B.mpOn=true;
  const at=new Map(J.d.map((d,i)=>[d,i]));
  for(const D of B.days){const i=at.get(D.date);if(i==null)continue;
    D.mp={g:J.g[i],em:J.em[i]?J.em[i]/100:null,s:J.s[i].map(f=>{if(!f)return null;const o=[];for(let j=0;j+2<f.length;j+=3)o.push({k:f[j]/100,w:f[j+1],z:f[j+2]});return o})}}
}
/* ---------- timeframes: the 5-min bars rolled up into 15m, 30m, 1H, 4H or D candles, one series per ticker ----------
   Candles are anchored at 9:30 ET like TradingView's US session bars. The averages and Darvas run on the whole series,
   so a box or a cloud can carry from one day into the next. */
const TFN={'10':2,'15':3,'30':6,'60':12,'240':48,'D':1e6};
function tfSeries(B,tf){
  B.tfs=B.tfs||{};if(B.tfs[tf])return B.tfs[tf];
  const n=TFN[tf],o=[],h=[],l=[],c=[],v=[],day=[],f5=[],l5=[],kd=[],dst=[],ds=[];
  for(const D of B.days){let j=-1;ds[D.di]=c.length;
    for(let k=0;k<D.N;k++){const b=n>=1e6?0:Math.floor(k/n);
      if(b!==j){j=b;o.push(D.o[k]);h.push(D.h[k]);l.push(D.l[k]);c.push(D.c[k]);v.push(D.v[k]);day.push(D.di);f5.push(k);l5.push(k);kd.push(b);dst.push(b?0:1)}
      else{const q=c.length-1;if(D.h[k]>h[q])h[q]=D.h[k];if(D.l[k]<l[q])l[q]=D.l[k];c[q]=D.c[k];v[q]+=D.v[k];l5[q]=k}}}
  const N=c.length,ema=p=>{const e=new Float64Array(N);let a=c[0];for(let i=0;i<N;i++){a+=(c[i]-a)*2/(p+1);e[i]=a}return e};
  const va=new Float64Array(N);let vs=0;for(let i=0;i<N;i++){va[i]=i>=20?vs/20:0;vs+=v[i];if(i>=20)vs-=v[i-20]}
  const X={tf,n,N,o,h,l,c,v,va,day,f5,l5,kd,dst,ds,e5:ema(5),e12:ema(12),e34:ema(34),e50:ema(50),dvs:{}};
  desk(X);X.dv=m=>X.dvs[m]||(X.dvs[m]=dvCore(h,l,c,N,m));
  return B.tfs[tf]=X;
}
/* one day seen from a timeframe: at each 5-min bar, the last closed candle (no look-ahead), and which bars close one */
function tfOver(B,D,tf){
  const X=tfSeries(B,tf),N=D.N,s=X.ds[D.di],e5=new Float64Array(N),e12=new Float64Array(N),e34=new Float64Array(N),e50=new Float64Array(N),cj=new Int32Array(N).fill(-1);
  let j=s;
  for(let k=0;k<N;k++){while(X.l5[j]<k&&X.day[j+1]===D.di)j++;const closed=X.l5[j]===k?j:j-1,q=Math.max(0,closed);
    if(X.l5[j]===k)cj[k]=j;e5[k]=X.e5[q];e12[k]=X.e12[q];e34[k]=X.e34[q];e50[k]=X.e50[q]}
  const at=a=>{const r=new Int8Array(N);for(let k=0;k<N;k++)if(cj[k]>=0)r[k]=a[cj[k]];return r};
  const dk={};for(const key in X.dk)dk[key]=at(X.dk[key]);
  return {X,cj,e5,e12,e34,e50,dk,brk:m=>at(X.dv(m).brk)};
}
/* 4H and D candles close late in the day or at the bell, so their alerts are held to the next day's close */
const TF_NEXT=new Set(['240','D']);
function meanNext(B){
  if(B.mnx)return B.mnx;const M={is:new Float64Array(80*2),oos:new Float64Array(80*2)};
  for(let i=0;i+1<B.days.length;i++){const D=B.days[i],cl=B.days[i+1].c[B.days[i+1].N-1],A=D.yr>=2026?M.oos:M.is;
    for(let k=0;k<D.N;k++){A[k*2]+=(cl/D.c[k]-1)*100;A[k*2+1]++}}
  return B.mnx=M;
}
/* backfill on real bars: every alert counted once, return from the alert bar to the close */
const BR_CACHE=new Map();
function realMiss(cfg){
  const on=cfg.blocks.filter(x=>x.on),miss=on.filter(x=>!REAL_OK.has(x.id)).map(x=>CATI[x.id].nm);
  if(!REAL_SIDE.has(cfg.side))miss.unshift('side: '+(SIDES.find(s=>s[0]===cfg.side)||[0,cfg.side])[1]);return miss}
function barResults(cfg,tk,reveal,opt){
  opt=opt||{};const miss=realMiss(cfg);if(miss.length)return {miss};
  const tks=tk==='ALL'?TKS:[tk];if(tks.some(t=>!RB[t]))return {loading:true};
  const tf=opt.tf&&opt.tf!=='5'&&TFN[opt.tf]?opt.tf:'5',nx=TF_NEXT.has(tf);
  const from=opt.from||'0000',key=JSON.stringify([cfg,tk,!!reveal,!!opt.mirror,tf,from]);if(BR_CACHE.has(key))return BR_CACHE.get(key);
  const acc=()=>({n:0,hit:0,mv:0,lh:0,lm:0,dr:0,days:new Map()}),A={is:acc(),oos:acc()},alertDays={};
  if(opt.mirror)swapKings(tks);
  try{
    for(const t of tks){const B=RB[t],ad=alertDays[t]=[];
      for(const D of B.days){if(D.date<from)continue;const R=runDay(D,cfg,REAL_OK,tf==='5'?null:tfOver(B,D,tf));if(!R.fires.length)continue;ad.push(D.di);
        const Dn=B.days[D.di+1];if(nx&&!Dn)continue;
        const a=D.yr>=2026?A.oos:A.is,MM=nx?meanNext(B):B.mean,M=D.yr>=2026?MM.oos:MM.is,cl=nx?Dn.c[Dn.N-1]:D.c[D.N-1],dk=t+D.di;
        for(const f of R.fires){if(tf!=='5'&&!nx&&f.b===D.N-1)continue; // the day's last candle has nothing left to measure
          const r=(cl/f.px-1)*100,dir=f.dir,m=M[f.b*2]/M[f.b*2+1];
          a.n++;a.hit+=Math.sign(r)===dir?1:0;a.mv+=dir*r;a.lh+=r>0?1:0;a.lm+=r;a.dr+=dir*(r-m);
          const x=a.days.get(dk)||[0,0];x[0]+=dir*(r-m);x[1]++;a.days.set(dk,x)}}}
  }finally{if(opt.mirror)swapKings(tks)}
  // t is on the drift-removed average, with day-clustered errors, so several alerts on one day count as one piece of evidence
  const fin=a=>{if(!a.n)return {n:0};const m=a.dr/a.n;let v=0;for(const [s,k] of a.days.values())v+=(s-k*m)**2;
    const se=Math.sqrt(v)/a.n;return {n:a.n,hit:a.hit/a.n*100,mv:a.mv/a.n,lhit:a.lh/a.n*100,lmv:a.lm/a.n,dr:a.dr/a.n,t:se?m/se:0,nd:a.days.size}};
  const out={is:fin(A.is),oos:reveal?fin(A.oos):{locked:true,n:A.oos.n},alertDays,real:true};
  if(!opt.mirror&&(cfg.blocks.some(x=>x.on&&KING_USE.has(x.id))||cfg.side==='to'||cfg.side==='away'))out.mirror=barResults(cfg,tk,false,{mirror:true,tf,from}).is;
  if(BR_CACHE.size>300)BR_CACHE.clear();BR_CACHE.set(key,out);return out;
}
/* fake-level check: the King moved to the same distance on the other side of price */
function swapKings(tks){for(const t of tks)for(const D of RB[t].days)for(const s of D.snaps)if(s){const k=s.king;s.king=s.kingM;s.kingM=k;s.kd=-s.kd}}
if(typeof module!=='undefined')module.exports={TKS,REAL_OK,REAL_SIDE,RB,packToDays,barResults,realMiss,tfSeries,tfOver};
