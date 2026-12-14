/* GexVex Alert Studio: every concept in the GexVex app (v5.30, read Dec 13 2026) as an alert block.
   Names are the app's own. st: test = the backfill can test it (0 calls), pull = needs a Massive pull run on Jardey's Mac,
   live = only the bot's live feed has it (alerts can run live; results build from the bot's own log), pine = needs his Pine source.
   paint = paints on the sample chart. real = raw results from the 740-day backfill table. */
"use strict";
const TABS=[
 ['TERMINAL','<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9l3 3-3 3M12 15h5"/>'],
 ['REAPER','<path d="M12 3a8 8 0 0 0-8 8c0 3 1.6 5 3.5 6v3h9v-3c1.9-1 3.5-3 3.5-6a8 8 0 0 0-8-8z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/>'],
 ['TRINITY','<path d="M12 21V6M5 4v5a7 7 0 0 0 14 0V4M12 3l-2 3h4z"/><path d="M8 21h8"/>'],
 ['GHOST','<path d="M5 21V10a7 7 0 0 1 14 0v11l-2.3-1.8L14.3 21 12 19.2 9.7 21l-2.4-1.8z"/>'],
 ['RIPSTER','<path d="M7 18h10.5a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.6 9.1 4.5 4.5 0 0 0 7 18z"/><path d="M12.5 12.5l-2 3h3l-2 3"/>'],
 ['MARTIS','<rect x="3" y="14" width="6" height="6"/><rect x="9" y="9" width="6" height="5"/><rect x="15" y="4" width="6" height="5"/>'],
 ['SCORES','<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'],
 ['RESEARCH','<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/><path d="M7.5 14h9"/>']];
const STS={test:['✓','BACKFILL','The backfill can test it. 0 calls.'],pull:['⬇','PULL','Needs a Massive pull, run on your Mac.'],
 live:['📡','LIVE ONLY','Only the bot\'s live feed has it. It can alert live; results build up from the bot\'s own log.'],pine:['✎','PINE','Needs your Pine source to match it exactly.']};
const R=(k,lab,min,max,step,def,u)=>({t:'r',k,lab,min,max,step,def,u:u||''});
const G=(k,lab,opts,def)=>({t:'g',k,lab,opts,def});
const SIDE3=[['any','Any'],['to','Toward'],['away','Away']];
const B=(o)=>Object.assign({ps:[],paint:false,real:false,tf:'0DTE'},o);
const CAT=[
/* ---------------- TERMINAL ---------------- */
B({id:'king',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'♛ King (0DTE) near / toward',st:'test',paint:1,real:1,src:'TERMINAL › 0DTE MAP',ds:'Price within a distance of the 0DTE King, the biggest |GEX| strike in the nearest expiry. Side says whether the alert points at it or away.',ps:[R('d','Within',0.05,2,0.05,0.5,'%'),G('m','Alert vs King',SIDE3,'to')]}),
B({id:'king_dist',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'King far from spot',st:'test',paint:1,real:1,src:'MY ALERTS · REAPER 👑',ds:'The King sits at least a set distance from spot (MY ALERTS "King far from spot").',ps:[R('d','At least',0.1,3,0.1,0.8,'%')]}),
B({id:'king_move',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'King changes strike',st:'test',paint:1,src:'MY ALERTS',ds:'The King moved to another strike since the last map. Sample maps here change at 10:00, 12:00 and 15:00; the backfill can rebuild them every minute.'}),
B({id:'king_sign',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'King flips +γ / −γ',st:'test',paint:1,src:'MY ALERTS',ds:'The King strike changed sign since the last map.'}),
B({id:'node',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Near a node (+ yellow / − purple)',st:'test',paint:1,src:'TERMINAL › 0DTE MAP',ds:'Any top-5 node, by sign and size against the King.',ps:[R('d','Within',0.05,1,0.05,0.25,'%'),G('s','Sign',[['any','Any'],['pos','+ yellow'],['neg','− purple']],'any'),R('z','Min size vs King',0,1,0.05,0.3,'×')]}),
B({id:'node_grow',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'A node grows fast',st:'test',paint:1,src:'MY ALERTS · % badges',ds:'A big node grew by at least a set % since the last map (the map\'s 10m / 1h % badges).',ps:[R('p','Grows',5,200,5,40,'%')]}),
B({id:'flip',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Price crosses γ flip',st:'test',paint:1,src:'MY ALERTS · CHART flip line',ds:'A close across the zero-gamma flip (the re-priced flip from Dec 11).',ps:[G('m','Direction',[['any','Either'],['up','Up through'],['dn','Down through']],'any')]}),
B({id:'wall',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Near call wall / put wall',st:'test',paint:1,src:'MY ALERTS · CW / PW tags',ds:'Price within a distance of the call wall or put wall.',ps:[G('w','Wall',[['any','Either'],['cw','Call wall'],['pw','Put wall']],'any'),R('d','Within',0.05,1,0.05,0.2,'%')]}),
B({id:'vex',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'VEX King near / cross',st:'test',paint:1,src:'MY ALERTS · VEX king',ds:'Price near the biggest vanna strike.',ps:[R('d','Within',0.05,2,0.05,0.4,'%'),G('m','Alert vs VEX King',SIDE3,'any')]}),
B({id:'ghostk',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Ghost ♔ all-expiry magnet',st:'pull',need:'Every expiry\'s OI. The backfill keeps the 4 nearest, so this is a partial ghost until a pull adds the rest.',paint:1,src:'STRUCTURE · level row',ds:'Price toward or near the all-expiry magnet.',ps:[R('d','Within',0.1,3,0.1,1,'%')]}),
B({id:'em',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Expected move · 1σ / 2σ bands',st:'test',paint:1,src:'0DTE MAP lines',ds:'Price outside the 1σ or 2σ band from the open (ATM IV from the stored chain inputs).',ps:[G('b','Band',[['1','1σ'],['2','2σ']],'1')]}),
B({id:'dp',tab:'TERMINAL',grp:'0DTE MAP · LEVELS',nm:'Dark pool level',st:'live',src:'0DTE MAP level row',ds:'Price at a dark pool level. Only the bot\'s live feed has these.'}),
B({id:'gamma',tab:'TERMINAL',grp:'STRUCTURE',nm:'+GEX / −GEX (net dealer gamma)',st:'test',paint:1,real:1,src:'STRUCTURE chips',ds:'Sign of the map\'s total gamma.',ps:[G('s','Net gamma',[['any','Any'],['pos','+GEX'],['neg','−GEX']],'neg')]}),
B({id:'kq',tab:'TERMINAL',grp:'STRUCTURE',nm:'King size (quintile)',st:'test',paint:1,real:1,src:'research',ds:'King |GEX| ranked against the past 60 sessions at the same time. Q1 small, Q5 big. No look-ahead.',ps:[R('lo','From',1,5,1,4,'Q'),R('hi','To',1,5,1,5,'Q')]}),
B({id:'pinsc',tab:'TERMINAL',grp:'STRUCTURE',nm:'PIN score',st:'test',paint:1,src:'STRUCTURE row',ds:'The STRUCTURE pin score: +γ = 50 + 50 × King share, −γ = 25 × King share.',ps:[R('v','At least',0,100,5,70,'')]}),
B({id:'reg',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'Regime chip',st:'test',paint:1,src:'STRUCTURE chips · REGIME_TIPS',ds:'The map\'s regime: PIN, RANGE, TREND ▲▼, WHIPSAW, RAINBOW.',ps:[G('r','Regime',[['PIN','PIN'],['RANGE','RANGE'],['TREND','TREND'],['WHIPSAW','WHIPSAW'],['RAINBOW','RAINBOW']],'TREND')]}),
B({id:'rug',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'RUG',st:'test',paint:1,bobby:1,src:'Playbook · Bobby',ds:'A positive node just above spot over a big negative node right under it. No longs while it holds; alerts short.'}),
B({id:'revrug',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'REV RUG',st:'test',paint:1,bobby:1,src:'Playbook · Bobby',ds:'The mirror: a negative node just above spot over a big positive one below. Bullish context; alerts long.'}),
B({id:'gate',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'GATEKEEPER + AIR POCKET',st:'test',paint:1,src:'Playbook · Talon card',ds:'One node between spot and the King with little gamma behind it. Fires when price closes through the gatekeeper.'}),
B({id:'newnode',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'NEW / MAG+ / WALL+ / GONE',st:'test',paint:1,src:'Playbook',ds:'A node doubled and held (NEW), a magnet across open space grew (MAG+), a wall next to spot grew (WALL+), or a big node lost most of its value (GONE).',ps:[G('w','Which',[['NEW','NEW'],['MAG','MAG+'],['WALL','WALL+'],['GONE','GONE']],'NEW')]}),
B({id:'chop',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'CHOP (oversized King)',st:'test',paint:1,src:'Playbook · chop guard',ds:'One King holds most of the map. The app says size down or skip 0DTE: use it as a NOT filter.',ps:[G('m','Use as',[['is','Is CHOP'],['not','Is not CHOP']],'not')]}),
B({id:'resh',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'RESHUFFLE ⇧',st:'test',paint:1,src:'Playbook · heat tags',ds:'The King just jumped strikes. The app waits 10 to 15 minutes for it to hold.'}),
B({id:'press',tab:'TERMINAL',grp:'MAP SHAPES · PLAYBOOK',nm:'PRESS ▲▼ · bias arrow',st:'test',paint:1,src:'FlowbyBobby heat tags',ds:'Node growth stacked on one side of spot (PRESS) and the map\'s bias arrow.'}),
B({id:'bpin',tab:'TERMINAL',grp:'BOBBY\'S FIVE SETUPS',nm:'King node pin',st:'test',paint:1,bobby:1,src:'Bobby · research',ds:'After 3:00 PM, +γ map and price within 0.1% of the King: pin into the close. Research: 24.7% vs 26.4% for a fake level.'}),
B({id:'rainbow',tab:'TERMINAL',grp:'BOBBY\'S FIVE SETUPS',nm:'Rainbow road',st:'test',paint:1,bobby:1,src:'Bobby · RAINBOW chip',ds:'Node signs alternate strike after strike with no dominant King. The app says stand aside. Rare: 61 cases in 740 days.'}),
B({id:'beach',tab:'TERMINAL',grp:'BOBBY\'S FIVE SETUPS',nm:'Beach ball',st:'test',bobby:1,src:'Bobby · research',ds:'Tested in the research (44-48% hit, none beat long). Its exact rule sits in the research notes on your Mac, not in this pack, so it doesn\'t paint here yet.'}),
B({id:'rugB',tab:'TERMINAL',grp:'BOBBY\'S FIVE SETUPS',nm:'Rug · reverse rug (Bobby)',st:'test',paint:1,bobby:1,src:'Bobby',ds:'Same shapes as RUG and REV RUG above, scored as Bobby\'s setups (research: rug 47.3%, reverse rug same as long).'}),
B({id:'dflow',tab:'TERMINAL',grp:'FLOW',nm:'DELTA FLOW',st:'live',tf:'0DTE',src:'TERMINAL › FLOW',ds:'The ticker\'s 0DTE OTM dollar delta from $25K+ prints, cumulative.'}),
B({id:'netflow',tab:'TERMINAL',grp:'FLOW',nm:'Net flow passes $',st:'live',src:'MY ALERTS · 0DTE NET FLOW',ds:'Today\'s net options premium passes a dollar level.'}),
B({id:'print',tab:'TERMINAL',grp:'FLOW',nm:'Big opening print',st:'live',src:'MY ALERTS · FLOW',ds:'An opening order at or above a dollar size.'}),
B({id:'bsell',tab:'TERMINAL',grp:'FLOW',nm:'BUY / SELL premium',st:'live',tf:'DAY',src:'FLOW pane',ds:'Calls and puts bought at the ask vs sold at the bid.'}),
B({id:'conf',tab:'TERMINAL',grp:'READS',nm:'🧭 CONFLUENCE label',st:'live',tf:'DAY',src:'MY ALERTS · CONFLUENCE pane',ds:'The bot\'s vote across the tabs turns STACKED, BUILDING or LEANING.',ps:[G('l','Label',[['STACKED','STACKED'],['BUILDING','BUILDING'],['LEANING','LEANING']],'STACKED')]}),
B({id:'bb',tab:'TERMINAL',grp:'READS',nm:'⚖️ BULL / BEAR thesis breaks',st:'test',tf:'SWING',src:'TERMINAL › BULL / BEAR',ds:'A pattern (else a Darvas box) has two theses until price breaks one.'}),
B({id:'vixc',tab:'TERMINAL',grp:'READS',nm:'VIX CRUSH odds',st:'pull',tf:'SWING',need:'VIX and VVIX history (not in the backfill).',src:'TERMINAL with VIX picked',ds:'The VIX crush projection crosses a level.'}),
/* ---------------- REAPER ---------------- */
B({id:'rk_kd',tab:'REAPER',grp:'TRACKS',nm:'👑 King-distance track',st:'test',paint:1,real:1,src:'REAPER 🔔',ds:'Alert when the King is at least $X from spot, one time or recurring, with a cool-down.',ps:[R('d','At least',0.1,3,0.1,0.8,'%')]}),
B({id:'rk_node',tab:'REAPER',grp:'TRACKS',nm:'Track a node',st:'test',paint:1,src:'REAPER › ladder',ds:'A tracked strike becomes King, grows +X%, comes within $X, or shrinks X%.',ps:[G('w','When it',[['king','Becomes King'],['grow','Grows'],['near','Gets near'],['shrink','Shrinks']],'king')]}),
B({id:'rk_wbk',tab:'REAPER',grp:'SCANNER',nm:'🔥 WOULD-BE KINGS',st:'test',paint:1,src:'REAPER strip',ds:'The fastest-growing non-King node passes a share of the King.',ps:[R('s','At least',20,100,5,70,'% of King')]}),
B({id:'rk_grow',tab:'REAPER',grp:'SCANNER',nm:'🔥 GROWING (King growth)',st:'test',paint:1,src:'REAPER filter',ds:'The King\'s growth since the open passes X%.',ps:[R('p','Grown',10,300,10,30,'%')]}),
B({id:'rk_roll',tab:'REAPER',grp:'SCANNER',nm:'⇣ ROLL MODE ceiling / floor',st:'test',src:'REAPER › ROLL (2:30-4:00)',ds:'The rolling ceiling or floor in the last 90 minutes. The backfill can rebuild the map every minute (0 calls); not wired in this mock-up.'}),
B({id:'rk_moves',tab:'REAPER',grp:'SCANNER',nm:'📊 MOVES (node-move log)',st:'test',src:'REAPER › MOVES',ds:'King changes and top-5 climbs, as logged by the bot.'}),
B({id:'rk_award',tab:'REAPER',grp:'SCANNER',nm:'№1 · GREATEST GAINER · HOT DEBUT',st:'pull',need:'Maps for the 0DTE 40 tickers. The backfill has 8.',src:'REAPER award cards',ds:'A ticker takes an award card.'}),
/* ---------------- TRINITY ---------------- */
B({id:'tri_g',tab:'TRINITY',grp:'TRINITY',nm:'🔱 Trinity grade A / B',st:'pull',need:'SPX maps. The backfill has SPY and QQQ but not SPX.',src:'TRINITY · ALERTS HUB',ds:'SPY and QQQ agree with SPX.',ps:[G('g','Grade',[['A','A'],['AB','A or B']],'A')]}),
B({id:'tri_b',tab:'TRINITY',grp:'TRINITY',nm:'Trinity bias + thesis',st:'pull',need:'SPX maps.',src:'TRINITY panel',ds:'Bull or bear thesis with a destination of $4+ in SPY terms.'}),
B({id:'tri_v',tab:'TRINITY',grp:'TRINITY',nm:'SPX veto',st:'pull',need:'SPX maps.',src:'TRINITY panel',ds:'Use as a NOT filter: no alert when SPX disagrees.'}),
B({id:'tri_s',tab:'TRINITY',grp:'TALON-STYLE CARDS',nm:'Gatekeeper → king · Range edge fade · Rug fade · Reverse rug · New-node run · King overshoot reclaim · King reclaim + velocity',st:'test',src:'SCANNERS › SETUPS',ds:'The bot\'s graded map-read cards. Built from 0DTE maps, so the backfill can rebuild them.'}),
B({id:'talon',tab:'TRINITY',grp:'TALON-STYLE CARDS',nm:'Weekly Talon card',st:'pull',tf:'SWING',need:'Weekly OPEX maps: about 12-16k calls (held off).',src:'SCANNERS › SETUPS',ds:'The weekly OPEX card. The swing test lost to holding.'}),
/* ---------------- GHOST ---------------- */
B({id:'g25',tab:'GHOST',grp:'🎯 SWING',nm:'GHOST 25 · №1 magnet',st:'pull',tf:'SWING',need:'Every expiry\'s OI per day.',src:'GHOST › SWING',ds:'Price near or heading to the №1 OTM magnet across expiries.'}),
B({id:'gchg',tab:'GHOST',grp:'🎯 SWING',nm:'GHOST №1 magnet changes',st:'pull',tf:'SWING',need:'Every expiry\'s OI per day.',src:'MY ALERTS',ds:'The №1 magnet moved.'}),
B({id:'gpath',tab:'GHOST',grp:'🎯 SWING',nm:'PATH TO TARGET · NEAR / MID / FAR',st:'pull',tf:'SWING',need:'Every expiry\'s OI per day.',src:'GHOST › SWING MAGNET',ds:'The magnet\'s distance band.'}),
B({id:'gton',tab:'GHOST',grp:'🎯 SWING',nm:'🌙 TONIGHT · γ at close',st:'pull',tf:'SWING',need:'Close-of-day maps across expiries.',src:'GHOST board',ds:'Which tickers suit a long 1-7 DTE call or put tonight.'}),
B({id:'gdamp',tab:'GHOST',grp:'🎯 SWING',nm:'DAMPENERS',st:'pull',tf:'SWING',need:'Every expiry\'s OI per day.',src:'GHOST',ds:'STRONGEST, CLOSEST TO PRICE, MOST BOXED IN.'}),
B({id:'gbld',tab:'GHOST',grp:'⚡ 0DTE',nm:'🔥 BUILDING NOW',st:'pull',need:'Maps for the 0DTE 40 tickers.',src:'GHOST › 0DTE MAGNET · ALERTS HUB',ds:'The fastest-growing strikes across the top 40 tickers by OI.'}),
B({id:'gmulti',tab:'GHOST',grp:'⚡ 0DTE',nm:'BUILDING ON MULTIPLE EXPIRIES',st:'test',src:'GHOST › 0DTE',ds:'A strike building on 2+ of the 4 nearest expiries (the backfill keeps 4).'}),
B({id:'gramp',tab:'GHOST',grp:'⚡ 0DTE',nm:'RAMP timeline',st:'live',src:'GHOST › RAMP',ds:'A node\'s ramp, from the bot\'s live series.'}),
B({id:'ghot',tab:'GHOST',grp:'⚡ 0DTE',nm:'HOT MOVERS',st:'pull',need:'Maps for the 0DTE 40 tickers.',src:'SCANNERS › MARKET SCANNER',ds:'Top 5 per group, up to 2 nodes per ticker.'}),
/* ---------------- RIPSTER ---------------- */
B({id:'c512',tab:'RIPSTER',grp:'☁️ CLOUDS',nm:'5/12 cloud',st:'test',paint:1,tf:'DAY',src:'RIPSTER · TREND',ds:'EMA 5 vs EMA 12 on the bars. Bull when 5 is above 12.',ps:[G('m','Alert vs cloud',[['with','With'],['against','Against']],'with')]}),
B({id:'c3450',tab:'RIPSTER',grp:'☁️ CLOUDS',nm:'34/50 cloud',st:'test',paint:1,tf:'DAY',src:'RIPSTER · TREND',ds:'EMA 34 vs EMA 50: the trend filter.',ps:[G('m','Alert vs cloud',[['with','With'],['against','Against']],'with')]}),
B({id:'datr',tab:'RIPSTER',grp:'☁️ CLOUDS',nm:'5/12 D-ATR (stretch)',st:'test',paint:1,tf:'DAY',src:'TREND · ATR room',ds:'How far price is from the 5/12 cloud in units of the daily ATR(14). Over the setting = stretched: as a NOT filter it skips chasing.',ps:[R('x','Stretch',0.1,1.5,0.05,0.5,'× ATR'),G('m','Use as',[['is','Is stretched'],['not','Is not stretched']],'not')]}),
B({id:'trend',tab:'RIPSTER',grp:'☁️ CLOUDS',nm:'TREND verdict GO',st:'test',paint:1,tf:'DAY',src:'TERMINAL › RIPSTER COMMAND CENTER',ds:'Clouds agree, and room to the next map target is at least 1 ATR.'}),
B({id:'score',tab:'RIPSTER',grp:'☁️ CLOUDS',nm:'☁️ SCORE A+ / A',st:'test',tf:'DAY',src:'RIPSTER › SCORE',ds:'The 9-check grade. 8 checks rebuild from bars and maps; the flow check needs the live feed.'}),
B({id:'dk_curl',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'5/12 Curl',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'The 5/12 cloud turns back the trend\'s way after a pullback, with 34/50 on side.'}),
B({id:'dk_hold',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'5/12 Hold',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'Price dips into the 5/12 cloud and closes back out with the trend.'}),
B({id:'dk_bnc',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'34/50 Bounce',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'Price tags the 34/50 cloud and closes back out.'}),
B({id:'dk_rec',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'34/50 Reclaim',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'Price closes back across the 34/50 cloud after losing it.'}),
B({id:'dk_hl',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'Cloud Hi/Lo',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'A break of the day\'s high or low with the clouds stacked.'}),
B({id:'dk_fail',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'5/12 Fail',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK',ds:'The 5/12 cloud flips against the 34/50 trend.'}),
B({id:'dtype',tab:'RIPSTER',grp:'🖥️ DESK SETUPS',nm:'DAY TYPE',st:'test',paint:1,tf:'DAY',src:'RIPSTER › DESK banner',ds:'TREND UP, TREND DOWN, CHOP or MIXED from the first hour.',ps:[G('t','Day type',[['TU','TREND UP'],['TD','TREND DOWN'],['CH','CHOP'],['MX','MIXED']],'MX')]}),
B({id:'gap',tab:'RIPSTER',grp:'↕️ GAPS · 📅 DAYS',nm:'Gap FILL long / Gap FADE short',st:'test',paint:1,tf:'DAY',src:'RIPSTER › GAPS',ds:'After 9:40 the opening range breaks toward the fill and the 5/12 agrees. None after 11:30.'}),
B({id:'orb',tab:'RIPSTER',grp:'↕️ GAPS · 📅 DAYS',nm:'Opening range break',st:'test',paint:1,tf:'DAY',src:'RIPSTER › GAPS',ds:'A close outside the 9:30-9:40 range.'}),
B({id:'d123',tab:'RIPSTER',grp:'↕️ GAPS · 📅 DAYS',nm:'📅 Day-1 breakout · Day-2 continue · Day-3 dip buy',st:'test',tf:'SWING',src:'RIPSTER › 1·2·3 DAY',ds:'Follow a mover across the week. Daily bars from the backfill.'}),
B({id:'pm',tab:'RIPSTER',grp:'🌅 PRE · NEWS · EARN',nm:'🌅 PM Break (premarket high / low)',st:'pull',tf:'DAY',need:'Extended-hours bars: about 288 calls.',src:'RIPSTER › PRE',ds:'A break of the premarket high or low, gaps opening or filling.'}),
B({id:'news',tab:'RIPSTER',grp:'🌅 PRE · NEWS · EARN',nm:'📰 NEWS catalyst plan',st:'live',tf:'DAY',src:'RIPSTER › NEWS',ds:'Overnight catalyst with a plan: Beat, Miss, Guide ↑↓, Upgrade, Downgrade, Offering and more.'}),
B({id:'earn',tab:'RIPSTER',grp:'🌅 PRE · NEWS · EARN',nm:'📅 EARN run-up / post-earnings',st:'pull',tf:'SWING',need:'Earnings dates and option prices around them.',src:'RIPSTER › EARN',ds:'Run-up before the danger zone, or post-earnings after 10:00 on the reaction day.'}),
B({id:'rot',tab:'RIPSTER',grp:'🔄 ROTATION · SMART $',nm:'🔄 ROTATION turn',st:'pull',tf:'SWING',need:'Daily bars for the theme baskets.',src:'RIPSTER › ROTATION',ds:'A basket turns LEADING, WEAKENING, LAGGING or IMPROVING.'}),
B({id:'smart',tab:'RIPSTER',grp:'🔄 ROTATION · SMART $',nm:'🐋 SMART $',st:'live',tf:'SWING',src:'RIPSTER › SMART $',ds:'Not live in the app yet.'}),
/* ---------------- MARTIS ---------------- */
B({id:'dv5',tab:'MARTIS',grp:'📦 DARVAS',nm:'Darvas breakout (classic)',st:'test',paint:1,tf:'DAY',src:'studio (Dec 13)',ds:'Classic Darvas on the chart\'s timeframe: a top not beaten for N bars, a close outside is the breakout. On 5m it resets each day; on 15m to D it runs across days, like TradingView.',ps:[R('n','Bars to confirm',2,8,1,3,''),G('s','Side',[['any','Either'],['up','Up'],['dn','Down']],'any')]}),
B({id:'dvst',tab:'MARTIS',grp:'📦 DARVAS',nm:'Darvas state (1H · 2H · 4H · D)',st:'test',tf:'SWING',src:'MARTIS › DARVAS',ds:'BREAKOUT, BREAKDOWN, BREAKING OUT, REVERT ↑↓, BREAKOUT WATCH ↑, AT TOP, AT BOTTOM, INSIDE. Rebuilt from the minute bars.'}),
B({id:'dvgv',tab:'MARTIS',grp:'📦 DARVAS',nm:'Box vs gamma: BACKED · CAPPED · AIR POCKET',st:'test',tf:'SWING',src:'MARTIS › DARVAS',ds:'What the gamma map says about the box\'s breakout side.'}),
B({id:'dvx',tab:'MARTIS',grp:'📦 DARVAS',nm:'Your exact Darvas rules',st:'pine',tf:'SWING',need:'Your Darvas Pine script.',src:'Pine',ds:'Match your own indicator\'s box rules.'}),
B({id:'mtbox',tab:'MARTIS',grp:'📐 PATTERNS',nm:'Martis boxes',st:'pine',tf:'SWING',need:'Your Martis Pine script.',src:'MARTIS',ds:'Martis-style boxes.'}),
B({id:'mtline',tab:'MARTIS',grp:'📐 PATTERNS',nm:'Martis trendlines',st:'pine',tf:'SWING',need:'Your Martis Pine script.',src:'MARTIS',ds:'Martis-style trendlines.'}),
B({id:'pat',tab:'MARTIS',grp:'📐 PATTERNS',nm:'Pattern: wedges · triangles · broadening · double top/bottom · H&S',st:'test',tf:'SWING',src:'MARTIS › PATTERNS (12 shapes)',ds:'NECKLINE WATCH, BREAK ↑↓, TARGET HIT or FAILED on the app\'s 12 shapes, with its swing and line-tolerance settings.',ps:[G('p','Shape',[['fw','Falling wedge'],['rw','Rising wedge'],['at','Asc. triangle'],['dt','Desc. triangle'],['st','Sym. triangle'],['br','Broadening'],['db','Double bottom'],['dtp','Double top'],['ihs','Inv. H&S'],['hs','H&S']],'fw')]}),
/* ---------------- SCORES ---------------- */
B({id:'r123',tab:'SCORES',grp:'🧪 PAPER RULES',nm:'R1 · R2 · R3 paper rules',st:'live',src:'SCORES › Paper rules',ds:'Live paper log only (from Dec 14). No pull can backfill them.'}),
B({id:'gofade',tab:'SCORES',grp:'🧪 PAPER RULES',nm:'GO-pick fade',st:'live',src:'paper log',ds:'Live paper log only.'}),
B({id:'mytr',tab:'SCORES',grp:'📌 MY TRADES',nm:'Tracked trade hits T1 / stop',st:'live',src:'📌 MY TRADES',ds:'Your own tracked trades.'}),
/* ---------------- RESEARCH + studio extras ---------------- */
B({id:'band',tab:'RESEARCH',grp:'WHAT HELD',nm:'Range band (gamma map)',st:'test',paint:1,src:'range/findings.md',ds:'Rest-of-day 50% / 80% band from IV, recent range and net gamma share. Fires when price leaves the band. A risk tool, not a direction.',ps:[G('b','Band',[['50','50%'],['80','80%']],'80')]}),
B({id:'lh',tab:'RESEARCH',grp:'WHAT HELD',nm:'Last-half-hour fade',st:'test',paint:1,src:'audit',ds:'At 3:30 PM, fade the day\'s move so far. SPY/QQQ/IWM: 53.2% hit, +0.026% vs +0.003% long.'}),
B({id:'negw',tab:'RESEARCH',grp:'WHAT HELD',nm:'−γ = wider range',st:'test',paint:1,real:1,src:'audit',ds:'Context filter: negative net gamma days run 1.11-1.17× the usual range.'}),
B({id:'snap',tab:'RESEARCH',grp:'TIME',nm:'Snapshot time',st:'test',paint:1,real:1,src:'backfill',ds:'Only at the 10:00, 12:00 or 15:00 map.',ps:[G('t','At',[['all','All three'],['0','10:00'],['1','12:00'],['2','15:00']],'all')]}),
B({id:'time',tab:'RESEARCH',grp:'TIME',nm:'Time window',st:'test',paint:1,src:'studio',ds:'Only between two bar times (ET).',ps:[R('a','From',0,77,1,6,'bar'),R('b','To',0,77,1,72,'bar')]}),
B({id:'vwap',tab:'RESEARCH',grp:'STUDIO EXTRAS',nm:'VWAP side',st:'test',paint:1,src:'studio',ds:'Session VWAP. Not in the app; kept from the Dec 13 studio.',ps:[G('m','Alert vs VWAP',[['with','With'],['against','Against']],'with')]}),
B({id:'vol',tab:'RESEARCH',grp:'STUDIO EXTRAS',nm:'Volume spike',st:'test',paint:1,src:'studio',ds:'Bar volume over the last 20 bars\' average, on the chart\'s timeframe.',ps:[R('x','At least',1,5,0.25,2,'×')]}),
B({id:'pdhl',tab:'RESEARCH',grp:'STUDIO EXTRAS',nm:'Prior-day high / low break',st:'test',paint:1,tf:'DAY',src:'studio',ds:'A close through yesterday\'s high or low.'}),
B({id:'trm',tab:'RESEARCH',grp:'STUDIO EXTRAS',nm:'TRM exhaustion',st:'pine',need:'Your TRM Pine script.',src:'Pine',ds:'Your TRM indicator.'}),
B({id:'hist',tab:'RESEARCH',grp:'DATA',nm:'History Sep 2022 - Dec 2023',st:'pull',need:'About 13-14k calls with the same backfill script.',src:'backfill',ds:'Adds 16 months to every backfill result.'})
];
const CATI={};CAT.forEach(b=>CATI[b.id]=b);
const SIDES=[['dv5','Darvas breakout'],['c512','5/12 cloud'],['dk','DESK setup side'],['gap','Gap side'],['bobby','Map shape side'],['lh','Last-half-hour fade'],['to','Toward the King'],['away','Away from the King'],['band','Fade the band break'],['long','Always long'],['short','Always short']];
const PRESETS={
 headline:{nm:'Darvas + King',side:'dv5',blocks:[['dv5',{}],['king',{m:'to',d:0.8}]]},
 rug:{nm:'Bobby rug',side:'bobby',blocks:[['rug',{}],['chop',{m:'not'}]]},
 curl:{nm:'Ripster 5/12 Curl',side:'dk',blocks:[['dk_curl',{}],['datr',{m:'not'}],['trend',{}]]},
 band:{nm:'Range band break',side:'band',blocks:[['band',{b:'80'}],['gamma',{s:'pos'}]]},
 lh:{nm:'Last-half-hour fade',side:'lh',blocks:[['lh',{}]]},
 kingr:{nm:'King, −γ (results)',side:'to',blocks:[['king',{m:'to',d:0.5}],['gamma',{s:'neg'}]]},
 long:{nm:'Just long',side:'long',blocks:[]}};
if(typeof module!=='undefined')module.exports={CAT,CATI,TABS,STS,SIDES,PRESETS};
