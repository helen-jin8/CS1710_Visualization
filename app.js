(() => {
'use strict';
const stage = document.getElementById('stage');
// The whole site is laid out at a fixed 1600x900 design size and scaled to fit the window (like a slide),
// so nothing overlaps on smaller screens.
const DESIGN_W=1600, DESIGN_H=900;
// A dark band of at least SIDE_GUTTER px is kept on each side of the stage; the right one holds the page squares (#side-pager).
const SIDE_GUTTER=64;
function fitStage(){
 const k=Math.max(0.05, Math.min((window.innerWidth-2*SIDE_GUTTER)/DESIGN_W, window.innerHeight/DESIGN_H));
 stage.style.setProperty('--stage-scale', k);
 document.documentElement.style.setProperty('--side-gutter', Math.max(SIDE_GUTTER,(window.innerWidth-DESIGN_W*k)/2)+'px');
 return k;
}
function stageScale(){ return parseFloat(stage.style.getPropertyValue('--stage-scale'))||1; }
fitStage(); window.addEventListener('resize', fitStage);
let DATA=null;
const families=[
  'Data Science & Analytics','AI & Machine Learning','Data Engineering & Architecture',
  'Software Engineering','Systems, Cloud & Security','Data & Technology Management'
];
const meta={
  'Data Science & Analytics':{key:'dot',name:'Dot',color:'#efadc2',tag:'Patterns, evidence, decisions'},
  'AI & Machine Learning':{key:'nova',name:'Nova',color:'#bda4ec',tag:'Models, research, intelligent systems'},
  'Data Engineering & Architecture':{key:'pip',name:'Pip',color:'#efcc63',tag:'Pipelines, platforms, data architecture'},
  'Software Engineering':{key:'pixel',name:'Pixel',color:'#8fcf9f',tag:'Applications, systems, software products'},
  'Systems, Cloud & Security':{key:'nimbus',name:'Nimbus',color:'#9db8e8',tag:'Infrastructure, networks, security'},
  'Data & Technology Management':{key:'kit',name:'Kit',color:'#f29b6b',tag:'Teams, governance, technical delivery'}
};
const shortName={
  'Data Science & Analytics':'Data Science & Analytics','AI & Machine Learning':'AI & ML','Data Engineering & Architecture':'Data Engineering & Arch.',
  'Software Engineering':'Software Engineering','Systems, Cloud & Security':'Systems, Cloud & Security','Data & Technology Management':'Data & Tech Management'
};
// the short career names used on every career button and in the charts (DATA SCIENCE, AI & ML, DATA ENG, SOFTWARE,
// CLOUD & SEC, MANAGEMENT); the full name (shortName) is the button's hover tooltip. Defined as DOOR_SHORT further down.
function careerShort(f){ return DOOR_SHORT[families.indexOf(f)]; }
const state={page:0, targetSalary:null, selectedFamily:families[0], selectedState:null, storyOpen:null, unlocked:false, summaryCompare:null};
const TOTAL=15;
function esc(s){return String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));}
function money(v){ if(v==null||!isFinite(v)) return 'N/A'; return '$'+Math.round(v/1000)+'k'; }
function pct(v,d=1){return v==null||!isFinite(v)?'N/A':(+v).toFixed(d)+'%';}
function careerColor(f){return meta[f]?.color||'#cdbcf3'}
/* ---------- D3 ----------
   Every chart and picture on the site is drawn with D3 v7 (lib/d3.v7.min.js): d3.create builds each SVG, data joins make
   one element per data item, D3 scales turn values into positions, and D3 shape tools (d3.pie, d3.line, d3.path,
   d3.pointRadial) draw the shapes. Chart animations run on d3.timer with D3 easings; the salary line uses d3.drag.
   The page around a chart is still an HTML template string. Where a D3 chart belongs, the string holds a placeholder
   (d3Slot), and mountD3 swaps the D3-built nodes in as soon as the HTML is on the page (setHtml does both), so each chart
   sits exactly where it belongs from the first frame. */
const d3Pending=new Map(); let d3SlotN=0;
function d3Slot(sel){ const id=String(++d3SlotN); d3Pending.set(id,sel.nodes?sel.nodes():[sel]); return `<i data-d3-slot="${id}"></i>`; }
function mountD3(root){ root.querySelectorAll('[data-d3-slot]').forEach(el=>{ const id=el.dataset.d3Slot, nodes=d3Pending.get(id)||[]; d3Pending.delete(id); el.replaceWith(...nodes); }); return root; }
function setHtml(el,html){ el.innerHTML=html; mountD3(el); }
// pixel art: one crisp <rect> per cell {x,y,w,h, fill or cls}, made by a D3 data join (appended after what is already there)
function d3Rects(sel,cells){
 return sel.selectAll(null).data(cells).join('rect').attr('class',d=>d.cls??null)
  .attr('x',d=>d.x).attr('y',d=>d.y).attr('width',d=>d.w).attr('height',d=>d.h).attr('fill',d=>d.fill??null);
}
// an SVG frame for pixel art: viewBox, optional fixed size and class, crisp edges, hidden from screen readers
function d3PixelSvg(vb,{w,h,cls,par}={}){
 return d3.create('svg').attr('class',cls??null).attr('viewBox',vb).attr('width',w??null).attr('height',h??null)
  .attr('preserveAspectRatio',par??null).attr('shape-rendering','crispEdges').attr('aria-hidden','true');
}
// Vertical page squares in the dark band to the right of the stage (outside #stage, so they are not scaled or re-rendered with the page).
// Each square jumps straight to its page.
let sidePager=null, pagerJump=false;   // pagerJump: the page change comes from the side pager
function updateSidePager(){
 if(!sidePager){
  sidePager=document.createElement('nav'); sidePager.id='side-pager'; sidePager.setAttribute('aria-label','Pages');
  sidePager.innerHTML='<div class="sp-title" aria-hidden="true">PAGES</div>'+Array.from({length:TOTAL},(_,i)=>`<button type="button" data-goto="${i}" title="Page ${i+1}" aria-label="Go to page ${i+1}"></button>`).join('')+'<div class="sp-count"></div>'
   +'<button type="button" class="sp-restart" title="Start over" aria-label="Start over from the cover"><i>↺</i><span>START<br>OVER</span></button>';
  sidePager.querySelector('.sp-restart').addEventListener('click',restartStory);
  sidePager.querySelectorAll('[data-goto]').forEach(b=>b.addEventListener('click',()=>{ pagerJump=true; setPage(+b.dataset.goto); pagerJump=false; }));
  (document.getElementById('viewport')||document.body).appendChild(sidePager);
 }
 sidePager.querySelectorAll('[data-goto]').forEach(b=>{const on=+b.dataset.goto===state.page; b.classList.toggle('active',on); if(on)b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');});
 sidePager.querySelector('.sp-count').innerHTML=`${String(state.page+1).padStart(2,'0')}<span>/${TOTAL}</span>`;
 // START OVER keeps its place in the column (so the page squares never move) and fades: in after the cover, out on the
 // last page (which has its own Start over button)
 sidePager.querySelector('.sp-restart').classList.toggle('off',state.page===0||state.page===TOTAL-1);
}
// o.hideNext: start with Next hidden (the page reveals it itself, e.g. the race page after the first race)
// o.showNext: always show Next (a page story, even on pages that otherwise hide it)
// Arriving by Back or the side pager (state.arrivedBack) also shows Next, except on the welcome page (its own I'm ready! button)
// o.restart: a START OVER button in place of Next (the last page)
// o.story: the page's story (the explanation before its chart): the button reads "Show me"; on the pages themselves it
// reads "Continue" (the cover: "Start Exploring")
function nav(o={}){
 if(o.restart) return `<div class="navbar"><button class="nav-btn" data-nav="back">← Back</button><button type="button" class="nav-btn next" data-restart>↺ Start over</button></div>`;
 return `<div class="navbar"><button class="nav-btn" data-nav="back" ${state.page===0?'disabled':''}>← Back</button><button class="nav-btn next" data-nav="next" ${state.page===TOTAL-1?'disabled':''} ${state.page===TOTAL-1||(!o.showNext&&(NO_NEXT_BUTTON.has(state.page)||o.hideNext)&&!(state.arrivedBack&&state.page!==1))?'hidden':''}>${state.page===0?'Start Exploring':o.story?'Show me':'Continue'} →</button></div>`;
}
// Page changes: no overlays. Going forward, the new page opens with a title intro:
// only the title shows, centred on the stage; it glides up into its place, then the rest of the page fades in.
function playTransition(from,to){
 // The career picked on the cover is "home". Switching career inside a page only affects that page:
 // every page you arrive at starts again on the home career.
 if(from===0) state.homeFamily=state.selectedFamily;
 resetToHomeFamily();
 // a story page opens on its story when you arrive going forward; coming back from a later page shows the page itself
 state.storyOpen = to>from && PAGE_STORIES[to] ? to : null;
 // arriving by Back or by the side pager (either direction): pages that make you finish something first (coin game,
 // level game, race, the door) show Next at once. Only stepping forward with Next makes you finish them.
 state.arrivedBack = to<from || pagerJump;
 // the key-and-door page: arriving going forward, you open the door again; coming back from a later page, it is open
 if(to===UNLOCK_PAGE){ state.unlocked = to<from; state.summaryCompare=null; }
 // the level-up game always starts at ENTRY; coming back from a later page (already cleared), Next is shown right away
 if(to===LEVEL_PAGE) state.levelDone = to<from;
 if(to===WHY_PAGE) state.whyPick=null;   // the reasons page starts with the reader's own career
 // the pay-and-people ring: going forward, the blocks grow out to their pay again; coming back, it shows them grown
 if(to===LVMAP_PAGE){ state.lvmStep = to<from ? 2 : 1; state.lvmAnim=false; state.lvmPick=null; }
 // the workday page: going forward, the fellow falls in and the bubbles rise again (first question); coming back, it shows them settled
 if(to===FEEL_PAGE){ state.feelStep = to<from ? 2 : 1; state.feelAnim=false; if(to>from||!FEEL_Q[state.feelQ]) state.feelQ='overtime'; }
 // the openings split page: going forward it builds up again (step 1 → 2); coming back, it shows the finished chart
 state.page=to; render({intro: to>from && to>0 && !NO_TITLE_INTRO.has(to)});
}
function resetToHomeFamily(){
 const f=state.homeFamily||state.selectedFamily;
 state.selectedFamily=f;
}
// pages (0-based) that appear directly, without the centred-title intro: 6 = "Which mountain do you land on?" (comes straight after the coin game),
// 11 = "Which door stays open in 2035?" (its own entrance is the fellows running in)
const NO_TITLE_INTRO=new Set([6,11]);
// pages (0-based) without a Next button: 1 = the welcome page (its "I'm ready!" button moves on), 5 = the coin game (you move on by grabbing the coin)
const NO_NEXT_BUTTON=new Set([1,5]);
// Pages (0-based) that open with a short story under the title: a bridge from the last page, what this page shows,
// how to read it and why it matters. The story page carries the page's own title, so when the first Next fades the
// story out and renders the page itself, the title stays put; the next Next moves on. (Texts: "Page stories" below.)
const PAGE_STORIES={
 2:{title:'What responsibility to land on?',html:()=>treeStoryHtml()},
 3:{title:'What place to land on?',html:()=>placeStoryHtml()},
 4:{title:'What kind of workday to land on?',html:()=>feelStoryHtml()},
 5:{title:'What salary to land on?',html:()=>salaryStoryHtml()},
 7:{title:'Which industry pays the most, year by year?',html:()=>galaxyStoryHtml()},
 8:{title:'Level up: from Entry to Executive',html:()=>levelStoryHtml()},
 9:{title:'Where is the pay, and where are the people?',html:()=>lvmStoryHtml()},
 10:{title:'Race to 2035: which career opens the most doors?',html:()=>raceStoryHtml()},
 12:{title:'Why do some careers open more doors?',html:()=>whyStoryHtml()}
};
// the story always shows its "Show me" button, even on pages that hide theirs (the coin game, the race)
function storyPageHtml(p){const s=PAGE_STORIES[p]; return `<section class="page piles-page story-page"><h1 class="px-title">${esc(s.title)}</h1>${s.html()}${nav({showNext:true,story:true})}</section>`;}
let storyLeaving=false;
// can be set by a page that animates before leaving (no page uses it now); returns true when it handles Next itself
let nextHook=null;
function openStoryPage(){
 if(storyLeaving) return; storyLeaving=true;            // a double click must not skip straight to the next page
 const go=()=>{ storyLeaving=false; if(state.storyOpen!==state.page) return;   // left the page (Back) during the fade
  state.storyOpen=null; render();
  // fade in everything under the title (the navbar stays as it is)
  const sec=stage.querySelector('.page'); if(sec) [...sec.children].forEach(el=>{ if(el.tagName!=='H1'&&!el.classList.contains('navbar')) el.animate([{opacity:0},{opacity:1}],{duration:500,easing:'ease-out'}); });
 };
 const s=stage.querySelector('.page-story');
 if(s) s.animate([{opacity:1},{opacity:0}],{duration:250,easing:'ease-in',fill:'forwards'}).finished.then(go,go); else go();
}
let introToken=0;
function playTitleIntro(){
 const sec=stage.querySelector('.page'); const h1=sec&&sec.querySelector('h1');
 if(!sec||!h1) return false;
 const token=++introToken;
 // everything except the title: siblings of every node on the path title -> page
 const others=[]; for(let n=h1;n&&n!==sec;n=n.parentElement){ for(const sib of n.parentElement.children){ if(sib!==n) others.push(sib); } }
 others.forEach(el=>{el.style.opacity='0'});
 sec.classList.add('intro-hold');                       // freezes the page's CSS animations (falling fellows etc.) until reveal
 const k=stageScale(), st=stage.getBoundingClientRect(), r=h1.getBoundingClientRect();
 // stage-local coordinates (the stage is scaled; a fixed element inside it is positioned relative to the stage, in unscaled px)
 const W=h1.offsetWidth, H=h1.offsetHeight, X=(r.left+r.width/2-st.left)/k-W/2, Y=(r.top+r.height/2-st.top)/k-H/2;   // un-rotated box of the real title
 const home=getComputedStyle(h1).transform, homeT=home==='none'?'none':home;
 // a stand-in title (same parent => same styles) that is only as wide as its text, so it can sit centred
 const c=h1.cloneNode(true); c.removeAttribute('id'); c.setAttribute('aria-hidden','true');
 Object.assign(c.style,{position:'fixed',margin:'0',boxSizing:'border-box',left:X+'px',top:Y+'px',width:'max-content',maxWidth:'none',zIndex:'50',pointerEvents:'none'});
 h1.parentElement.appendChild(c);
 const w0=Math.min(c.offsetWidth, DESIGN_W*0.8), h0=c.offsetHeight; c.style.width=w0+'px';
 h1.style.visibility='hidden';
 const L0=(DESIGN_W-w0)/2, T0=DESIGN_H*0.45-h0/2;
 const centre={left:L0+'px',top:T0+'px',width:w0+'px',transform:'scale(1.15)'};
 const fly=c.animate([{...centre,opacity:0},{...centre,opacity:1,offset:.18},{...centre,opacity:1,offset:.5},{left:X+'px',top:Y+'px',width:W+'px',transform:homeT,opacity:1}],
   {duration:1700,easing:'cubic-bezier(.55,0,.25,1)',fill:'forwards'});
 fly.finished.then(()=>{
  h1.style.visibility=''; c.remove();
  if(token!==introToken||!stage.contains(sec)) return;
  sec.classList.remove('intro-hold'); bind();             // start the page's own animations/timers in sync with the reveal
  others.forEach(el=>{ el.animate([{opacity:0},{opacity:1}],{duration:650,easing:'ease-out'}).finished.then(()=>{el.style.opacity=''}); el.style.opacity='1'; });
 }).catch(()=>{});
 return true;
}
function setPage(n){n=Math.max(0,Math.min(TOTAL-1,n)); if(n===state.page)return; playTransition(state.page,n)}
// START OVER (side pager, and the button on the last page): back to the cover, where a career can be picked again
function restartStory(){ pagerJump=true; setPage(0); pagerJump=false; }
function selectedData(){return DATA.familyData[state.selectedFamily]}
function renderCover(){
 if(window.renderCoverV16) return window.renderCoverV16({state,families,meta,shortName,esc,total:TOTAL,d3Slot});
 return `<section class="page cover-page"><button data-nav="next">Start</button></section>`;
}
/* ---------- Page 2: Welcome — the fellow picked on the cover congratulates you, says what the job is, and maps the journey ---------- */
// One job title + a plain-language description per career (the family is a group of BLS occupations; the title is
// the role most people in it would recognise).
const WELCOME={
 'Data Science & Analytics':{role:'Data Scientist',what:'Data scientists turn messy data into evidence people can act on. You will frame questions, clean and explore data, build statistical and machine-learning models, and explain what the numbers mean.'},
 'AI & Machine Learning':{role:'Machine Learning Engineer',what:'Machine learning engineers and AI researchers build systems that learn from data. You will train and test models, then turn them into products that can predict, see, read or talk.'},
 'Data Engineering & Architecture':{role:'Data Engineer',what:'Data engineers build the pipelines and platforms everything else runs on. You will collect data from many sources, clean and store it, and keep it flowing reliably to the people and apps that need it.'},
 'Software Engineering':{role:'Software Engineer',what:'Software engineers design, build, test and maintain the software people use every day, from apps and websites to the systems running behind them.'},
 'Systems, Cloud & Security':{role:'Cloud & Security Engineer',what:'Cloud and security engineers keep technology running. You will set up servers, networks and cloud platforms, and protect them from outages and attacks.'},
 'Data & Technology Management':{role:'Data & Tech Manager',what:'Data and technology managers lead the people and the plan. You will set priorities, coordinate teams, look after budgets and data rules, and make sure projects get delivered.'}
};
// The stops of the story, in page order (the first is the next page, "What responsibility to land on?")
const JOURNEY=[
 ['Jobs','which job titles you could land on'],
 ['Places','where in the U.S. the jobs are'],
 ['Workday','hours, deadlines, people'],
 ['Pay','guess your salary, then compare careers'],
 ['Industries','which industry pays the most'],
 ['Levels','pay and people, Entry to Executive'],
 ['2035','whose jobs grow, which doors stay open'],
 ['Summary','unlock your career summary']
];
function renderWelcome(){
 const f=state.homeFamily||state.selectedFamily, m=meta[f], w=WELCOME[f];
 // --d = when each line appears; the CSS animations are paused during the title intro, so they start after it
 const stops=JOURNEY.map(([t,s],i)=>`<li style="--d:${(2+i*.18).toFixed(2)}s"><span class="wj-n"></span><b>${esc(t)}</b><small>${esc(s)}</small></li>`).join('');
 return `<section class="page piles-page welcome-page" style="--c:${careerColor(f)}"><h1 class="px-title">Welcome to the world of ${esc(f)}!</h1>`
  +`<div class="welcome-layout"><div class="welcome-hero"><div class="welcome-stack" role="img" aria-label="${esc(m.name)}"><img class="ws-props" src="assets/cover/${m.key}-props.webp" alt=""><img class="ws-person" src="assets/cover/${m.key}-person.webp" alt=""></div><div class="welcome-tag"><b>${esc(m.name)}</b><span>${esc(shortName[f])}</span></div></div>`
  +`<div class="welcome-talk"><div class="welcome-bubble"><p class="wl" style="--d:.2s"><span class="wl-hi">Hi, I'm ${esc(m.name)}!</span> From today, you're a <mark>${esc(w.role)}</mark>.</p><p class="wl" style="--d:.8s">${esc(w.what)}</p><p class="wl" style="--d:1.3s">We'll make ${['zero','one','two','three','four','five','six','seven','eight','nine','ten'][JOURNEY.length]||JOURNEY.length} stops together. Our first stop: <b>What responsibility to land on?</b></p></div>`
  +`<div class="welcome-journey"><div class="wj-title wl" style="--d:1.8s">The journey ahead</div><ol class="wj-path" style="--n:${JOURNEY.length}">${stops}</ol></div>`
  +`<div class="welcome-ready wl" style="--d:3.4s"><div class="wr-ask">Are you ready for it?</div><button class="nav-btn next welcome-go" data-nav="next">I'm ready! →</button></div></div></div>${nav()}</section>`;
}
/* ---------- Page: What responsibility to land on? (falling fellows) ---------- */
// Every career gets 100 fellows, split across its 10 most common job titles in proportion to their salary records,
// so one fellow ≈ 1% of those titles and no raw counts are needed. Largest-remainder rounding keeps the total at
// exactly 100; a title too small to round to one fellow still gets one (taken from the biggest pile).
const PILE_TOTAL=100;
function pileCounts(roles){
 const tot=roles.reduce((s,r)=>s+(r.records||0),0)||1;
 const exact=roles.map(r=>(r.records||0)/tot*PILE_TOTAL), n=exact.map(Math.floor);
 const left=PILE_TOTAL-n.reduce((s,x)=>s+x,0);
 exact.map((x,i)=>({i,r:x-n[i]})).sort((a,b)=>b.r-a.r).slice(0,left).forEach(o=>n[o.i]++);
 n.forEach((x,i)=>{ if(x===0&&(roles[i].records||0)>0){ n[i]=1; n[n.indexOf(Math.max(...n))]--; } });
 return n;
}
const pileShare=(roles,i)=>{const tot=roles.reduce((s,r)=>s+(r.records||0),0)||1, p=(roles[i].records||0)/tot*100; return p<1?'under 1%':Math.round(p)+'%';};
function pileLayout(n){ // rows of 4 from the bottom up; the top row holds whatever is left, centred
 const out=[]; let left=n, row=0;
 while(left>0){ const cols=Math.min(4,left); for(let c=0;c<cols;c++) out.push({row,col:c,cols}); left-=cols; row++; }
 return out;
}
function seeded(i){const x=Math.sin(i*9973.1)*10000;return x-Math.floor(x)}
// The job title picked on this page (index in the career's top 10), null until the first click. Like the state on the
// map page, it stays picked when you leave the page and come back (the career itself resets to the cover choice).
state.treeRole=null;
// the right-hand panel: what the job title is, what the work involves day to day, and its key skills. The two sections
// sit in .role-body, which spreads them evenly over the panel's height (cover.css)
function treeInfoHtml(role){
 const duties=(role.responsibilities||[]).map(x=>`<li>${esc(x)}</li>`).join('');
 const about=role.description||duties?`<div class="role-sec"><h3>About this role</h3>${role.description?`<p class="role-intro">${esc(role.description)}</p>`:''}${duties?`<ul class="role-duties">${duties}</ul>`:''}</div>`:'';
 return `<div class="px-side-title role-name">${esc(role.title)}</div><div class="role-body">${about}<div class="role-sec"><h3>Key skills</h3><div class="role-skills">${role.skills.map(x=>`<span>${esc(x)}</span>`).join('')}</div></div></div>`;
}
// the panel before any job title is picked (first visit): a prompt and the pixel arrow, as on the map page
function treePromptHtml(){
 return `<div class="px-side-title">Peek at a job title</div>
 <div class="place-prompt"><div class="place-stat">Click any fellow or job title to see what the job is, what you'd do day to day, and its key skills.</div>
 <div class="place-hint">${placeArrowSvg()}<span>CLICK TO PEEK</span></div></div>`;
}
// the career switch sits in its own small panel under the role panel (as on the map page)
function treeFamilyHtml(){
 return `<h3>Compare another career</h3><div class="family-switch">${families.map(f=>`<button data-tree-family="${esc(f)}" class="${f===state.selectedFamily?'active':''}" title="${esc(shortName[f])}">${esc(careerShort(f))}</button>`).join('')}</div>`;
}
// A unit chart drawn with D3: one pile (button) per job title, one fellow (span) per 1% of the career's top-10 titles.
function pilesHtml(){
 const roles=selectedData().roles.slice(0,10), counts=pileCounts(roles), key=meta[state.selectedFamily].key;
 let k=0;
 const piles=roles.map((r,i)=>{
   const n=counts[i]; let firstLand=9;
   const cells=pileLayout(n).map(c=>{const idx=k++; const x=(c.col-(c.cols-1)/2)*17+(seeded(idx)-.5)*3+(c.row%2?2:-2); const rot=(seeded(idx+7)-.5)*16; const delay=+(c.row*0.1+seeded(idx+3)*0.05).toFixed(2);   /* row by row, bottom first: jitter (<0.05s) is smaller than the row gap (0.1s), so nobody lands on thin air */ if(c.row===0) firstLand=Math.min(firstLand,delay);
     return {x,rot,delay,row:c.row};});
   return {r,i,n,rows:Math.ceil(n/4),cells,firstLand};
 });
 const pile=d3.create('div').selectAll('button').data(piles).join('button')
  .attr('class',p=>`pile ${state.treeRole===p.i?'active':''}`).attr('data-role',p=>p.i).attr('data-rows',p=>p.rows).style('left',p=>`${6.5+p.i*9.7}%`)
  .attr('aria-label',p=>`${p.r.title}: ${p.n} of 100 fellows, ${pileShare(roles,p.i)} of this career's top job titles`);
 const stack=pile.append('span').attr('class','pile-stack');
 const fellow=stack.selectAll('span').data(p=>p.cells).join('span').attr('class','fellow')
  .style('left',c=>`calc(50% + ${c.x.toFixed(1)}px)`).style('bottom',c=>`calc(${c.row} * var(--rstep,32px))`).style('--d',c=>`${c.delay}s`);
 fellow.append('img').attr('class','f1').attr('src',`assets/fellows/${key}-fall.webp`).attr('alt','').style('transform',c=>`rotate(${c.rot.toFixed(1)}deg)`);
 fellow.append('img').attr('class','f2').attr('src',`assets/fellows/${key}-land.webp`).attr('alt','');
 stack.append('span').attr('class','puff').style('--d',p=>`${(p.firstLand+0.75).toFixed(2)}s`)
  .selectAll('img').data([0,1,2]).join('img').attr('src',j=>`assets/fellows/dust${j}.webp`).attr('alt','');
 pile.append('span').attr('class','pile-label').text(p=>p.r.title);
 return d3Slot(pile);
}
/* ---------- Page stories (PAGE_STORIES): read under the title before the page itself ----------
   Each is: a lead line (bridge from the last page), 2-3 short paragraphs (what / how to read it / why it matters) and a
   closing question in red. Lines appear one by one; the CSS animations wait for the title intro (.intro-hold). */
function storyHtml(lead,paras,ask){
 const D=[.2,.9,1.7,2.5,3.3,4.1]; let i=0; const p=(cls,h)=>`<p class="${cls}wl" style="--d:${D[i++]}s">${h}</p>`;
 return `<div class="page-story" style="--c:${careerColor(state.selectedFamily)}">${p('ps-lead ',lead)}${paras.map(h=>p('',h)).join('')}${p('ps-ask ',ask)}</div>`;
}
function treeStoryHtml(){
 const f=state.selectedFamily, m=meta[f], t=selectedData().roles.slice(0,3).map(r=>`<b>${esc(r.title)}</b>`);
 return storyHtml(`Our first stop starts with a surprise:<br><mark>one career, many jobs.</mark>`,[
  `${esc(m.name)} and 99 friends all work in <b>${esc(f)}</b>, yet they don't share one job title. They get hired as ${t[0]}, ${t[1]}, ${t[2]} and more, and each title means different work every day. When you look for a job, these titles are what you'll search for.`,
  `Next, all 100 fellows drop onto the 10 most common job titles in your career. Each fellow is about 1% of the people holding those titles in our salary data, so the taller the pile, the more common the job.`],
  `Before they fall: where do you think most of them will land?`);
}
function placeStoryHtml(){
 const f=state.selectedFamily, m=meta[f], s=shortName[f];
 return storyHtml(`You know the jobs. Now, <mark>where</mark> are they?`,[
  `${esc(m.name)}'s friends don't all live in one place. <b>${esc(s)}</b> jobs are spread unevenly across the U.S.: a few states hold a big share of them, while others have only a handful. And more jobs nearby means more employers to choose from.`,
  `Next, the fellows drop onto the map. The darker a state, the bigger its share of all U.S. ${esc(s)} jobs. Click any state to see how the six careers split there.`],
  `Before they land: which state do you think has the most?`);
}
function salaryStoryHtml(){
 const f=state.selectedFamily, m=meta[f];
 return storyHtml(`Now, let's talk <mark>money</mark>.`,[
  `You know what you'd do and where. Next comes the question everyone wonders about but rarely asks out loud: <b>how much could you earn as a ${esc(WELCOME[f].role)}?</b>`,
  `First, a quick game. Help ${esc(m.name)} run with <b>← →</b>, jump with <b>↑</b> or <b>space</b>, and grab the coin. Then tell us the salary you'd like to earn each year, and on the next page see how it compares with about 19,000 real 2024 U.S. salaries.`],
  `Ready? Go grab that coin!`);
}
function galaxyStoryHtml(){
 const f=state.selectedFamily, r=WELCOME[f].role;
 return storyHtml(`Same job, different <mark>industry</mark>, different pay.`,[
  `You've seen what each career pays. But a ${esc(r)} can work almost anywhere: a bank, a hospital, a tech company, even the government. <b>The industry you pick changes both how many jobs there are and how much they pay.</b>`,
  `Next, each dot is one career inside one industry. The higher the dot, the more it pays; the further right, the more people it hires. Press PLAY to watch 2015 to 2025 unfold, or click an industry to follow it across all six careers.`],
  `Guess: does the biggest employer also pay the most?`);
}
function raceStoryHtml(){
 const m=meta[state.selectedFamily];
 return storyHtml(`Now, let's look ahead to <mark>2035</mark>.`,[
  `So far, everything has been about jobs today. But you're choosing a career for the next ten years. <b>Which career will open the most doors for newcomers like you?</b>`,
  `Next is a race. Bet on a career, then watch the six fellows run. Each runner's speed is its <b>job openings</b>: how many jobs open up each year for every 1,000 jobs, from 2025 to 2035 (official U.S. government projections). A job opens up when the career grows, or when someone retires or switches careers.`],
  `Place your bet: will ${esc(m.name)} win the race?`);
}
function renderTree(){
 const fd=selectedData(); const roles=fd.roles.slice(0,10); const role=state.treeRole==null?null:roles[state.treeRole]||roles[0];
 // nothing picked yet: the panel shows the prompt and no pile is highlighted (no-pick keeps every pile in full colour)
 return `<section class="page piles-page tree-page"><h1 class="px-title">What responsibility to land on?</h1><div class="piles-layout"><div class="piles-canvas${role?'':' no-pick'}" id="pilesCanvas"><div class="piles-ground"></div><div class="piles-note">EACH CAREER = 100 FELLOWS<br>1 FELLOW ≈ 1% OF ITS TOP 10 JOB TITLES</div>${pilesHtml()}</div><div class="place-right tree-right"><aside class="px-side" id="treeInfo">${role?treeInfoHtml(role):treePromptHtml()}</aside><aside class="px-side px-mini">${treeFamilyHtml()}</aside></div></div>${nav()}</section>`;
}
function fitPiles(){
 const cv=stage.querySelector('#pilesCanvas'); if(!cv) return;
 const H=cv.clientHeight, FELLOW=40, TOP=12, GROUND0=120, LABEL_ROOM=88, STEP0=32;
 // same ground for every career: size everything for the tallest pile across ALL careers
 const rows=Math.max(1,...families.map(f=>Math.max(...pileCounts(DATA.familyData[f].roles.slice(0,10)).map(n=>Math.ceil(n/4)))));
 const need=(rows-1)*STEP0+FELLOW;
 let ground=GROUND0, step=STEP0;
 if(H-ground-TOP<need) ground=Math.max(LABEL_ROOM, H-TOP-need);                         // 1) lower the line
 if(H-ground-TOP<need) step=Math.max(10,(H-ground-TOP-FELLOW)/Math.max(1,rows-1));      // 2) still too tall: stack a bit tighter
 cv.style.setProperty('--ground',ground+'px'); cv.style.setProperty('--rstep',step.toFixed(2)+'px');
}
function bindTreeFamilyButtons(){
 // another career: once a title has been picked, the panel shows the new career's top title; before that, the prompt stays
 stage.querySelectorAll('[data-tree-family]').forEach(btn=>btn.addEventListener('click',()=>{state.selectedFamily=btn.dataset.treeFamily;if(state.treeRole!=null)state.treeRole=0;render()}));
}
function updateTreeRole(i){
 const roles=selectedData().roles.slice(0,10); const role=roles[i]; if(!role)return; state.treeRole=i;
 stage.querySelector('#pilesCanvas')?.classList.remove('no-pick');
 stage.querySelectorAll('[data-role]').forEach((b,j)=>b.classList.toggle('active',j===i));
 const info=stage.querySelector('#treeInfo'); if(!info)return;
 info.animate([{opacity:.55,transform:'translateX(8px)'},{opacity:1,transform:'none'}],{duration:220,easing:'ease-out'});
 setHtml(info,treeInfoHtml(role));
}
const AI_FAM='AI & Machine Learning', DS_FAM='Data Science & Analytics';
const AI_RESEARCH_TITLES=new Set(['Research Scientist','Research Engineer','Research Analyst','Machine Learning Researcher']);
function adjustAiGeography(d){
 if(!d||!d.geography||d.meta?.aiGeoAdjust) return d;
 const ai=d.familyData[AI_FAM], ds=d.familyData[DS_FAM];
 const research=ai.roles.filter(r=>AI_RESEARCH_TITLES.has(r.title)).reduce((s,r)=>s+(r.records||0),0);
 const applied=ai.n-research, alpha=applied/(applied+ds.n);
 const aiRows=d.geography[AI_FAM]; let moved=0;
 d.geography[DS_FAM].forEach(r=>{
   if(r.employment==null) return;
   const mv=Math.round(r.employment*alpha); r.employment-=mv; moved+=mv;   // DS location quotient is unchanged by a uniform scale
   let a=aiRows.find(x=>x.state===r.state);
   if(!a){a={state:r.state,name:r.name,employment:0,wageIndicator:null,locationQuotient:null}; aiRows.push(a);}
   a.employment=(a.employment||0)+mv; a.locationQuotient=null;                  // AI LQ no longer valid after the merge
 });
 d.meta.aiGeoAdjust={alpha,applied,dsRecords:ds.n,moved};
 return d;
}
function stateMix(abbr){
 const rows=families.map(f=>{
   const r=DATA.geography[f].find(x=>x.state===abbr); return {family:f,employment:r?.employment??null,wage:r?.wageIndicator??null,lq:r?.locationQuotient??null};
 });
 const total=rows.reduce((s,r)=>s+(r.employment||0),0); rows.forEach(r=>r.share=r.employment==null?null:(total?100*r.employment/total:0)); return rows;
}
function stateName(abbr){return DATA.states.find(s=>s.abbr===abbr)?.name||abbr}
/* ---------- Page: What place to land on? (fellows fall onto a choropleth map) ---------- */
function stateShares(){ // share of national employment for the selected family, by state
 const rows=DATA.geography[state.selectedFamily]||[]; const total=rows.reduce((s,r)=>s+(r.employment||0),0)||1;
 const m={}; rows.forEach(r=>{m[r.state]=(r.employment||0)/total}); return {m,total};
}
function hexToRgb(h){const n=parseInt(h.slice(1),16);return [(n>>16)&255,(n>>8)&255,n&255]}
function mixHex(a,b,t){const A=hexToRgb(a),B=hexToRgb(b);return '#'+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,'0')).join('')}
// the state's share of the career's U.S. jobs, as a fraction of the top state's, in 5 quantized steps
const placeBucket=d3.scaleThreshold().domain([.05,.15,.35,.65]).range([0,1,2,3,4]);
function shareBucket(share,max){ if(share==null) return -1; return placeBucket(share/max); }
function placeFill(bucket){ const c=careerColor(state.selectedFamily); if(bucket<0) return '#ececea'; return mixHex('#ffffff',mixHex(c,'#2b2140',.25),[.12,.32,.55,.78,1][bucket]); }
// the choropleth: one path per state (D3 data join over the state outlines), coloured by its bucket
function placeMapSvg(){
 const {m}=stateShares(); const max=Math.max(...Object.values(m),0.0001), f=state.selectedFamily;
 const svg=d3.create('svg').attr('class','map-svg place-map').attr('viewBox',`0 0 ${DATA.statePaths.width} ${DATA.statePaths.height}`)
  .attr('aria-label',`U.S. map coloured by where ${shortName[f]} jobs are`);
 svg.append('defs').append('pattern').attr('id','selHatch').attr('width',5).attr('height',5).attr('patternUnits','userSpaceOnUse').attr('patternTransform','rotate(45)')
  .append('rect').attr('width',2).attr('height',5).attr('fill','#2b2140').attr('opacity','.6');
 svg.selectAll('path.map-state').data(Object.entries(DATA.statePaths.paths)).join('path')
  .attr('class',([abbr])=>`map-state ${abbr===state.selectedState?'selected':''}`).attr('data-state',([abbr])=>abbr)
  .attr('data-bucket',([abbr])=>shareBucket(m[abbr],max)).style('--c',([abbr])=>placeFill(shareBucket(m[abbr],max))).attr('d',([,d])=>d)
  .append('title').text(([abbr])=>`${stateName(abbr)}${m[abbr]!=null?' · '+(m[abbr]*100).toFixed(1)+'% of '+shortName[f]:''}`);
 // selected state = data colour + dark hatching on top (works with every career palette)
 svg.append('path').attr('class','sel-overlay').attr('id','selOverlay').attr('d',DATA.statePaths.paths[state.selectedState]||'');
 return d3Slot(svg);
}
function placeLegend(){
 const lg=d3.create('div').attr('class','place-legend');
 lg.append('span').text('fewer');
 lg.selectAll('i').data([0,1,2,3,4]).join('i').style('background',b=>placeFill(b));
 lg.append('span').text(`more ${shortName[state.selectedFamily]} jobs`);
 return d3Slot(lg);
}
// The state's six-career split as a pie (d3.pie for the angles, d3.path for each slice: from the centre out along the
// slice's first edge, round its arc, and back), the picked career's slice pulled out, and its legend.
function piePanelHtml(abbr){
 const mix=stateMix(abbr).filter(r=>r.employment!=null); const total=mix.reduce((s,r)=>s+r.employment,0)||1;
 const {m}=stateShares(); const natShare=m[abbr];
 const ranked=Object.entries(m).filter(([,v])=>v!=null).sort((x,y)=>y[1]-x[1]); const rank=ranked.findIndex(([a])=>a===abbr)+1;
 // the ranking includes DC (not a state) whenever it has a number: "of 50 states + DC"
 const rankOf=ranked.some(([a])=>a==='DC')?`${ranked.length-1} states + DC`:`${ranked.length} states`;
 const R=80, isSel=r=>r.family===state.selectedFamily, frac=r=>r.employment/total;
 const pie=d3.pie().sort(null).value(r=>r.employment), cx=100, cy=100;   // d3.pie angles: 0 = 12 o'clock, clockwise
 const slice=a=>{ const p=d3.pathRound(1);
  if(frac(a.data)>=.999) p.arc(cx,cy,R,Math.PI,3*Math.PI);   // (nearly) all of it: a full disc
  else { p.moveTo(cx,cy); p.arc(cx,cy,R,a.startAngle-Math.PI/2,a.endAngle-Math.PI/2); }
  p.closePath(); return p.toString(); };
 const svg=d3.create('svg').attr('class','place-pie').attr('viewBox','-12 -12 224 224');
 svg.selectAll('path').data(pie(mix)).join('path')
  .attr('d',slice)
  .attr('transform',a=>{ const off=isSel(a.data)&&frac(a.data)<.999?9:0, mid=(a.startAngle+a.endAngle)/2;   // pull the selected slice out
    return `translate(${(off*Math.sin(mid)).toFixed(1)} ${(-off*Math.cos(mid)).toFixed(1)})`; })
  .attr('fill',a=>careerColor(a.data.family)).attr('stroke','#2b2140').attr('stroke-width',a=>isSel(a.data)?4:2).attr('class',a=>isSel(a.data)?'pie-sel':null)
  .append('title').text(a=>`${shortName[a.data.family]}: ${(frac(a.data)*100).toFixed(1)}%`);
 const legend=d3.create('div').attr('class','pie-legend');
 const row=legend.selectAll('div').data([...mix].sort((x,y)=>y.employment-x.employment)).join('div')
  .attr('class',r=>`pie-row ${isSel(r)?'sel':''}`).attr('title',r=>shortName[r.family]);
 row.append('i').style('background',r=>careerColor(r.family));
 row.append('span').text(r=>DOOR_SHORT[families.indexOf(r.family)]);
 row.append('b').text(r=>`${(frac(r)*100).toFixed(0)}%`);
 const selRow=mix.find(isSel); const pct=selRow?(selRow.employment/total*100):null;
 return `<div class="px-side-title">${esc(stateName(abbr))}</div>
 <div class="place-stat">${pct==null?`<b>No report</b> for ${esc(shortName[state.selectedFamily])} jobs in ${esc(stateName(abbr))}`:`<b>${pct.toFixed(0)}%</b> of ${esc(stateName(abbr))}'s six-career jobs are <b>${esc(shortName[state.selectedFamily])}</b>`}</div>
 ${d3Slot(svg)}
 ${d3Slot(legend)}
 <div class="place-stat small">${natShare==null?'No report for this state.':`<b>${(natShare*100).toFixed(1)}%</b> of all U.S. ${esc(shortName[state.selectedFamily])} jobs are here${rank?` · <b>#${rank}</b> of ${rankOf}`:''}`}</div>`;
}
// the side panel before any state is picked (first visit): a prompt and a pixel arrow pointing left at the map
function placePromptHtml(){
 return `<div class="px-side-title">Peek at a state</div>
 <div class="place-prompt"><div class="place-stat">Click any state on the map to see how its jobs split across the six careers, and its share of all U.S. <b>${esc(shortName[state.selectedFamily])}</b> jobs.</div>
 <div class="place-hint">${placeArrowSvg()}<span>CLICK TO PEEK</span></div></div>`;
}
// a pixel arrow pointing left at the map: the cover's stair-stepped arrowhead (8 rows: 1,2,3,4,4,3,2,1 cells) plus a 2-cell shaft
function placeArrowSvg(){
 const cells=[]; for(let y=0;y<8;y++){ const w=y<4?y+1:8-y; for(let x=4-w;x<4;x++) cells.push([x,y]); }
 for(let x=4;x<12;x++) cells.push([x,3],[x,4]);
 const svg=d3PixelSvg('0 0 12 8',{cls:'place-arrow'}); d3Rects(svg,cells.map(([x,y])=>({x,y,w:1,h:1})));
 return d3Slot(svg);
}
function renderMap(){
 return `<section class="page piles-page place-page"><h1 class="px-title">What place to land on?</h1><div class="piles-layout"><div class="place-canvas" id="placeCanvas">${placeMapSvg()}${placeLegend()}<div class="place-fellows" id="placeFellows"></div></div><div class="place-right"><aside class="px-side" id="placeInfo">${state.selectedState?piePanelHtml(state.selectedState):placePromptHtml()}</aside><aside class="px-side px-mini"><h3>Switch career</h3><div class="family-switch">${families.map(f=>`<button data-place-family="${esc(f)}" class="${f===state.selectedFamily?'active':''}" title="${esc(shortName[f])}">${esc(DOOR_SHORT[families.indexOf(f)])}</button>`).join('')}</div></aside></div></div>${nav()}</section>`;
}
function updateMapState(abbr){
 state.selectedState=abbr;
 d3.select(stage).selectAll('.map-state').classed('selected',([a])=>a===abbr);
 d3.select(stage).select('#selOverlay').attr('d',DATA.statePaths.paths[abbr]||'');
 const t=stage.querySelector('#placeInfo'); if(t){setHtml(t,piePanelHtml(abbr)); t.animate([{opacity:.4},{opacity:1}],{duration:220});}
}
function bindPlaceFall(){
 const canvas=stage.querySelector('#placeCanvas'); if(!canvas) return;
 const svg=canvas.querySelector('svg'); const layer=canvas.querySelector('#placeFellows'); const key=meta[state.selectedFamily].key;
 const {m}=stateShares(); const entries=Object.entries(m).filter(([a])=>DATA.statePaths.paths[a]); const sum=entries.reduce((s,[,v])=>s+v,0)||1;
 const pick=()=>{let r=Math.random()*sum; for(const [a,v] of entries){r-=v; if(r<=0) return a;} return entries[0][0];};
 const vb=svg.viewBox.baseVal; const W=vb.width,H=vb.height;
 const order=Object.keys(DATA.statePaths.paths).sort(()=>Math.random()-.5); const N=order.length;
 // one fellow per state, dropped at the middle of the state's outline (as % of the map), one after another
 const drops=order.map((abbr,i)=>{const p=svg.querySelector(`[data-state="${abbr}"]`); if(!p) return null; const bb=p.getBBox(); return {abbr,x:(bb.x+bb.width/2)/W*100,y:(bb.y+bb.height/2)/H*100,d:(i*0.03).toFixed(2)};}).filter(Boolean);
 const fel=d3.select(layer).selectAll('span').data(drops).join('span').attr('class','fellow drop').attr('data-target',o=>o.abbr)
  .style('left',o=>`${o.x.toFixed(1)}%`).style('top',o=>`${o.y.toFixed(1)}%`).style('--d',o=>`${o.d}s`);
 fel.append('img').attr('class','f1').attr('src',`assets/fellows/${key}-fall.webp`).attr('alt','');
 fel.append('img').attr('class','f2').attr('src',`assets/fellows/${key}-land.webp`).attr('alt','');
 fel.append('img').attr('class','pf').attr('src','assets/fellows/dust1.webp').attr('alt','');
 // states light up as fellows land
 drops.forEach(o=>{ setTimeout(()=>{ d3.select(svg).select(`[data-state="${o.abbr}"]`).classed('lit',true); },parseFloat(o.d)*1000+780); });
 setTimeout(()=>{svg.classList.add("all-lit")}, N*30+1600);
 setTimeout(()=>{ if(document.body.contains(layer)) layer.innerHTML=""; }, N*30+2400);   // clear the fellows once all have landed and faded
}

/* ---------- Page 5: What kind of workday to land on? (after the map) ----------
   One career at a time. A dashed line splits the canvas: left = the people who answer yes to the picked question,
   right = everyone else. 100 bubbles (1 bubble = 1 person) rise out of the ground at the foot of the line and float
   to their side, and the two percentages count up as they arrive. The questions and the career switch sit on the right.
   Opening the page: the canvas is empty; the fellow falls in and lands at the foot of the line, the line is drawn down
   its fall path, then the bubbles rise. Picking another question: the fellow and the line stay, the bubbles fade out
   and new ones rise. Switching career: the bubbles fade, the fellow jumps and vanishes, the line goes back up after
   it, then the page re-renders and the new fellow falls in.
   Data: window.WORK_FEEL (data/work-feel.js, built by data/build_work_feel.py from O*NET 31.0 Work Context). */
const FEEL_PAGE=4;   // 0-based index in render()'s list
const FEEL={W:1100,H:640,mid:550,ground:560,top:22,lx:282,rx:818,cy:350,r:12.5,step:15.5};
const FEEL_Q={
 overtime:{chip:'Overtime',L:'Over 40 hours a week',R:'40 hours or less',yes:d=>d.hours[2]},
 contact:{chip:'Always with people',L:'With people all the time',R:'Not all the time',yes:d=>d.contact[4]},
 deadlines:{chip:'Deadlines',L:'Deadlines every week',R:'Less often',yes:d=>d.pressure[3]+d.pressure[4]},
 facetime:{chip:'Talk in person',L:'Talk in person every day',R:'Less often',yes:d=>d.facetime[4]}
};
function feelYes(f,q){ const d=window.WORK_FEEL&&WORK_FEEL.families[f]; return d?FEEL_Q[q].yes(d):0; }
// a round cloud of n bubbles (sunflower packing) around (cx,cy)
function feelCloud(n,cx,cy){ const ga=Math.PI*(3-Math.sqrt(5)), out=[]; for(let k=0;k<n;k++){ const r=FEEL.step*Math.sqrt(k+.5), a=k*ga; out.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]); } return out; }
function feelRng(seed){ return ()=>{ seed=seed+0x6D2B79F5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
// the two side headings (yes / no) and the two percentages under them, (re)drawn into the D3 selection g
function feelHeads(g){
 const q=FEEL_Q[state.feelQ], {lx,rx}=FEEL;
 g.selectChildren().remove();
 g.selectAll(null).data([[lx,q.L,'feel-h'],[rx,q.R,'feel-h no']]).join('text').attr('class',d=>d[2]).attr('x',d=>d[0]).attr('y',72).attr('text-anchor','middle').text(d=>d[1].toUpperCase());
 g.selectAll(null).data([[lx,'feelNL','feel-n'],[rx,'feelNR','feel-n no']]).join('text').attr('class',d=>d[2]).attr('id',d=>d[1]).attr('x',d=>d[0]).attr('y',132).attr('text-anchor','middle').text('0%');
}
function feelSvg(f){
 const {W,H,mid,ground,top}=FEEL;
 const svg=d3.create('svg').attr('class','feel-svg').attr('id','feelSvg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMax meet');
 svg.append('g').attr('id','feelHeads').call(feelHeads);
 svg.append('line').attr('class','feel-line').attr('id','feelLine').attr('x1',mid).attr('y1',top).attr('x2',mid).attr('y2',ground);
 svg.append('g').attr('id','feelBubbles');   // the 100 bubbles (bindFeel)
 // the ground is in front of the bubbles, so they come up out of it
 svg.append('rect').attr('class','feel-ground').attr('x',-400).attr('y',ground).attr('width',W+800).attr('height',H-ground);
 svg.append('rect').attr('class','feel-ground-line').attr('x',-400).attr('y',ground).attr('width',W+800).attr('height',4);
 svg.append('g').attr('id','feelFel').append('image').attr('class','lvm-fellow').attr('href',`assets/fellows/${meta[f].key}-idle.webp`)
  .attr('x',mid-38).attr('y',ground-74).attr('width',76).attr('height',76);
 svg.append('text').attr('class','feel-name').attr('id','feelName').attr('x',mid).attr('y',ground+46).attr('text-anchor','middle').text(DOOR_SHORT[families.indexOf(f)]);
 return d3Slot(svg);
}
function renderFeel(){
 const f=state.selectedFamily; if(!FEEL_Q[state.feelQ]) state.feelQ='overtime';
 const qs=Object.entries(FEEL_Q).map(([k,q])=>`<button type="button" data-feel-q="${k}" class="${k===state.feelQ?'active':''}">${q.chip}</button>`).join('');
 const fams=families.map(ff=>`<button type="button" data-feel-family="${esc(ff)}" class="${ff===f?'active':''}" title="${esc(shortName[ff])}">${esc(careerShort(ff))}</button>`).join('');
 return `<section class="page piles-page feel-page"><h1 class="px-title">What kind of workday to land on?</h1><div class="piles-layout">`
  +`<div class="feel-canvas">${feelSvg(f)}</div>`
  +`<div class="place-right feel-right"><aside class="px-side" id="feelInfo"><div class="px-side-title">Pick a question</div><div class="family-switch feel-qs">${qs}</div>`
  +`<div class="feel-how">1 bubble = 1 person, 100 in all. Left of the line: yes.</div></aside>`
  +`<aside class="px-side px-mini"><h3>Switch career</h3><div class="family-switch">${fams}</div></aside></div></div>${nav()}</section>`;
}
function bindFeel(){
 const root=stage.querySelector('.feel-page'); if(!root) return;
 const svg=root.querySelector('#feelSvg'), f=state.selectedFamily, key=meta[f].key, alive=()=>document.body.contains(root);
 const fel=svg.querySelector('#feelFel'), img=fel.querySelector('image'), name=svg.querySelector('#feelName');
 const line=svg.querySelector('#feelLine'), heads=svg.querySelector('#feelHeads'), layer=svg.querySelector('#feelBubbles');
 const src=fr=>`assets/fellows/${key}-${fr}.webp`;
 ['fall','land2','jump'].forEach(fr=>{ const i=new Image(); i.src=src(fr); });
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const {mid,ground,top}=FEEL;
 let leaving=false, ready=false, run=0, timer=null, qToken=0;
 // the line, drawn from the top (p=0: nothing) down to the ground (p=1), the way the fellow fell
 const lineY=d3.scaleLinear().domain([0,1]).range([top,ground]);
 const setLine=p=>d3.select(line).attr('y2',lineY(p).toFixed(1));
 const lineAt=()=>lineY.invert(+line.getAttribute('y2'));
 const drawLine=(to,ms)=>new Promise(res=>{ if(reduce){ setLine(to); return res(); }
  const from=lineAt();
  const t=d3.timer(el=>{ if(!alive()){ t.stop(); return res(); } const q=Math.min(1,el/ms); setLine(from+(to-from)*d3.easeQuadOut(q)); if(q>=1){ t.stop(); res(); } }); });
 const fadeHeads=to=>{ heads.getAnimations().forEach(a=>a.cancel()); heads.style.opacity=to; if(reduce) return Promise.resolve();
  return heads.animate([{opacity:1-to},{opacity:to}],{duration:240,easing:'steps(3)'}).finished.catch(()=>{}); };
 // the 100 bubbles of the picked question: they rise from the foot of the line in a random left/right order and the
 // percentages count up as they arrive; once in place they float gently. animate=false puts them straight in place.
 const bubbles=animate=>{
  const my=++run; if(timer) timer.stop();
  const yes=feelYes(f,state.feelQ), L=feelCloud(yes,FEEL.lx,FEEL.cy), R=feelCloud(100-yes,FEEL.rx,FEEL.cy);
  const rnd=feelRng(families.indexOf(f)*131+Object.keys(FEEL_Q).indexOf(state.feelQ)*17+5);
  const list=[...L.map(t=>({t,side:0})),...R.map(t=>({t,side:1}))];
  for(let k=list.length-1;k>0;k--){ const j=Math.floor(rnd()*(k+1)); [list[k],list[j]]=[list[j],list[k]]; }   // a random left/right order (seeded per career and question)
  const fill=`color-mix(in srgb,${careerColor(f)} 80%,#fff)`;
  // one bubble per person: a D3 data join, drawn afresh for every question
  d3.select(layer).selectChildren().remove();
  const els=d3.select(layer).selectAll('g.feel-b').data(list).join(enter=>{ const g=enter.append('g').attr('class','feel-b');
   g.append('circle').attr('r',FEEL.r).style('fill',fill); g.append('rect').attr('x',-6).attr('y',-7).attr('width',4).attr('height',4).attr('fill','#fff'); return g; });
  const nL=d3.select(svg).select('#feelNL'), nR=d3.select(svg).select('#feelNR');
  const place=()=>els.attr('transform',b=>`translate(${b.x.toFixed(1)},${b.y.toFixed(1)})`);
  if(!animate||reduce){ list.forEach(b=>{ b.x=b.t[0]; b.y=b.t[1]; }); place(); nL.text(yes+'%'); nR.text((100-yes)+'%'); return; }
  list.forEach((b,k)=>{ b.x0=mid+(rnd()-.5)*30; b.y0=ground+34; b.start=k*24; b.dur=1000+rnd()*500; b.wob=(rnd()-.5)*60; b.ph=rnd()*6.28; b.x=b.x0; b.y=b.y0; });
  place();
  let cL=0, cR=0; nL.text('0%'); nR.text('0%');
  const tm=timer=d3.timer(t=>{ if(!alive()||my!==run){ tm.stop(); return; }
   list.forEach(b=>{ const p=(t-b.start)/b.dur; let x=b.x0, y=b.y0;
    if(p>=1){ if(!b.done){ b.done=1; if(b.side===0) nL.text((++cL)+'%'); else nR.text((++cR)+'%'); }
     x=b.t[0]+Math.sin(t/900+b.ph)*1.5; y=b.t[1]+Math.cos(t/1100+b.ph)*2; }     // a gentle float once in place
    else if(p>0){ const e=d3.easeCubicOut(p); x=b.x0+(b.t[0]-b.x0)*e+Math.sin(p*Math.PI)*b.wob; y=b.y0+(b.t[1]-b.y0)*e; }   // rise fast, slow down near its place
    b.x=x; b.y=y; });
   place(); });
 };
 const fadeBubbles=()=>{ run++; if(timer) timer.stop();
  if(reduce||!layer.children.length){ d3.select(layer).selectChildren().remove(); return Promise.resolve(); }
  const a=layer.animate([{opacity:1},{opacity:0}],{duration:260,easing:'ease-in',fill:'forwards'});
  return a.finished.then(()=>{ d3.select(layer).selectChildren().remove(); a.cancel(); },()=>{}); };
 // the fellow falls from above the canvas and lands at the foot of the line (as on the pay-and-people ring page)
 const drop=()=>new Promise(res=>{
  if(reduce){ fel.style.visibility=''; name.style.opacity=1; return res(); }
  img.setAttribute('href',src('fall')); fel.style.visibility='';
  fel.animate([{transform:`translateY(${-(ground+40)}px)`},{transform:'translateY(0px)'}],{duration:620,easing:'cubic-bezier(.5,0,.85,.55)'}).finished.then(()=>{
   if(!alive()||leaving) return res();
   img.setAttribute('href',src('land2'));
   fel.animate([{transform:'translateY(0px)'},{transform:'translateY(-10px)'},{transform:'translateY(0px)'}],{duration:220,easing:'steps(4)'});
   setTimeout(()=>{ if(alive()&&!leaving) img.setAttribute('href',src('idle')); },200);
   name.style.opacity=1; name.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'});
   setTimeout(res,260);
  },()=>res());
 });
 // switching career: the fellow jumps and vanishes at the top of the jump; its name fades too
 const leave=()=>new Promise(res=>{
  fel.getAnimations().forEach(a=>a.cancel()); name.getAnimations().forEach(a=>a.cancel());
  if(reduce||fel.style.visibility==='hidden'){ fel.style.visibility='hidden'; return res(); }
  name.animate([{opacity:getComputedStyle(name).opacity},{opacity:0}],{duration:280,easing:'steps(3)',fill:'forwards'});
  img.setAttribute('href',src('jump'));
  fel.animate([{transform:'translateY(0px)',opacity:1},{transform:'translateY(-36px)',opacity:1,offset:.62},{transform:'translateY(-44px)',opacity:0}],{duration:400,easing:'ease-out',fill:'forwards'}).finished.then(res,res);
 });
 if(state.feelStep===2&&!state.feelAnim){ ready=true; bubbles(false); }   // coming back from a later page: all in place
 else {
  fel.style.visibility='hidden'; name.style.opacity=0; heads.style.opacity=0; setLine(0);
  // on opening, wait for the page to fade in first; after a career switch, start right away
  setTimeout(()=>{ if(!alive()||leaving) return;
   drop().then(()=>!alive()||leaving?null:drawLine(1,520)).then(()=>{ if(!alive()||leaving) return;
    fadeHeads(1); ready=true; state.feelStep=2; bubbles(true); });
  }, state.feelAnim?60:450);
 }
 state.feelAnim=false;
 // another question: the chip lights up at once; the fellow and the line stay, the bubbles fade out and new ones rise
 root.querySelectorAll('[data-feel-q]').forEach(b=>b.addEventListener('click',()=>{ const k=b.dataset.feelQ; if(k===state.feelQ||leaving) return;
  state.feelQ=k; root.querySelectorAll('[data-feel-q]').forEach(x=>x.classList.toggle('active',x===b));
  if(!ready){ feelHeads(d3.select(heads)); return; }   // still opening: the bubbles that are about to rise use the new question
  const my=++qToken;
  Promise.all([fadeBubbles(),fadeHeads(0)]).then(()=>{ if(!alive()||leaving||my!==qToken) return;
   feelHeads(d3.select(heads)); fadeHeads(1); bubbles(true); });
 }));
 // another career: the bubbles fade, the fellow jumps away, the line goes back up after it, then the new career falls in
 root.querySelectorAll('[data-feel-family]').forEach(b=>b.addEventListener('click',()=>{ const ff=b.dataset.feelFamily; if(ff===state.selectedFamily||leaving) return; leaving=true;
  root.querySelectorAll('[data-feel-family]').forEach(x=>x.classList.toggle('active',x===b));
  fadeBubbles(); fadeHeads(0);
  leave().then(()=>drawLine(0,300)).then(()=>{ if(!alive()) return; state.selectedFamily=ff; state.feelAnim=true; render(); });
 }));
}
function feelStoryHtml(){
 const m=meta[state.homeFamily||state.selectedFamily];
 return storyHtml(`You know the jobs and where they are.<br><mark>But what does a workday feel like?</mark>`,[
  `Some careers mean long weeks; others mean talking with people all day. A U.S. Department of Labor survey asked workers and job experts how they work: how many hours a week, how often deadlines come, and how much time they spend with people.`,
  `Next, ${esc(m.name)} and 99 friends answer one question at a time. <b>Each bubble is one person</b>: watch which side of the line it floats to. Pick another question or career on the right.`],
  `Guess: which career works the most overtime?`);
}

/* ---------- Page: What salary to land on? (coin mini-game) ---------- */
function salaryPercentile(f,v){const h=DATA.familyData[f].hist; const n=DATA.familyData[f].n||h.reduce((s,b)=>s+b.count,0); let below=0; for(const b of h){ if(v>=b.hi) below+=b.count; else if(v>b.lo){ below+=b.count*(v-b.lo)/(b.hi-b.lo); break;} else break;} return Math.max(0,Math.min(100,100*below/n));}
function renderSalaryGame(){
 const f=state.selectedFamily, key=meta[f].key;
 // Full-width game area. The controls are shown right around the fellow after it lands, and fade away once it moves.
 const hints=`<div class="game-hints" id="gameHints" aria-hidden="true"><span class="gh gh-up"><kbd>↑</kbd> or <kbd>space</kbd> jump</span><span class="gh gh-left"><kbd>←</kbd></span><span class="gh gh-right"><kbd>→</kbd> run</span></div><div class="gh gh-coin" id="gameCoinHint" aria-hidden="true">grab the coin!</div>`;
 return `<section class="page piles-page game-page"><h1 class="px-title">What salary to land on?</h1><div class="piles-layout game-layout"><div class="game-canvas" id="gameCanvas" aria-label="${esc(meta[f].name)}'s turn: use the left and right arrow keys to run, up arrow or space to jump, and grab the coin."><div class="game-ground"></div><div class="game-coin" id="gameCoin"><img src="assets/fellows/coin0.webp" alt="coin"></div><div class="game-hero" id="gameHero"><img src="assets/fellows/${key}-fall.webp" alt=""></div>${hints}<div class="game-spark" id="gameSpark" hidden></div>
 <div class="game-modal" id="gameModal" hidden><div class="game-box"><div class="game-q">How much do you want to earn a year?</div><div class="game-input"><span>$</span><input id="gameSalary" type="text" inputmode="numeric" placeholder="120,000" autocomplete="off"></div><div class="game-presets">${[80000,120000,160000,200000,300000].map(v=>`<button data-preset="${v}">${money(v)}</button>`).join('')}</div><button class="game-go" id="gameGo">Lock it in →</button></div></div></div></div>${nav()}</section>`;
}
function bindSalaryGame(){
 const root=stage.querySelector('.game-page'); if(!root) return;
 const canvas=root.querySelector('#gameCanvas'), hero=root.querySelector('#gameHero'), heroImg=hero.querySelector('img'), coin=root.querySelector('#gameCoin'), coinImg=coin.querySelector('img'), spark=root.querySelector('#gameSpark'), modal=root.querySelector('#gameModal'), input=root.querySelector('#gameSalary');
 const key=meta[state.selectedFamily].key; const src=fr=>`assets/fellows/${key}-${fr}.webp`;
 ['idle','run1','run2','run3','jump','land2','fall'].forEach(fr=>{const i=new Image(); i.src=src(fr)});
 let W=canvas.clientWidth, H=canvas.clientHeight; const GROUND=120, SZ=96;
 const g={x:170,y:-200,vx:0,vy:0,onGround:false,facing:1,t:0,alive:true,caught:false,frame:'fall'};
 const keys={};
 const coinX=W*0.52, coinY=H-GROUND-140; coin.style.left=coinX+'px'; coin.style.top=coinY+'px';
 const hintsEl=root.querySelector('#gameHints'), coinHint=root.querySelector('#gameCoinHint'); coinHint.style.left=coinX+'px'; coinHint.style.top=(coinY-52)+'px';
 let hintsShown=false, hintsGone=false;
 const showHints=()=>{ if(hintsShown||hintsGone) return; hintsShown=true; hintsEl.style.left=g.x+'px'; hintsEl.style.top=g.y+'px'; hintsEl.classList.add('show'); coinHint.classList.add('show'); };
 const hideHints=()=>{ if(hintsGone) return; hintsGone=true; hintsEl.classList.remove('show'); coinHint.classList.remove('show'); hintsEl.classList.add('gone'); coinHint.classList.add('gone'); };
 let coinF=0, coinT=0;
 const setFrame=fr=>{ if(g.frame!==fr){g.frame=fr; heroImg.src=src(fr);} };
 const onKey=e=>{ if(!document.body.contains(root)){window.removeEventListener('keydown',onKey);window.removeEventListener('keyup',onKey);return;} if(!modal.hidden) return; if(['ArrowLeft','ArrowRight','ArrowUp',' '].includes(e.key)){e.preventDefault(); keys[e.key]=e.type==='keydown'; if(e.type==='keydown'){ hideHints(); if(e.key==='ArrowUp'||e.key===' ') g.wantJump=true; } } };
 window.addEventListener('keydown',onKey); window.addEventListener('keyup',onKey);
 function catchCoin(){ g.caught=true; coin.hidden=true; spark.hidden=false; spark.style.left=coinX+'px'; spark.style.top=coinY+'px'; let i=0; spark.innerHTML=`<img src="assets/fellows/spark0.webp" alt="">`; const sp=setInterval(()=>{i++; if(i>3){clearInterval(sp); spark.hidden=true; return;} spark.firstChild.src=`assets/fellows/spark${i}.webp`;},70);
   setTimeout(()=>{ canvas.classList.add('frozen'); modal.hidden=false; input.value=''; input.focus(); },260); }
 let last=performance.now();
 function loop(now){ if(!document.body.contains(root)) return; const dt=Math.min(32,now-last)/16.67; last=now; W=canvas.clientWidth; H=canvas.clientHeight; const floor=H-GROUND-SZ;
   if(!canvas.classList.contains('frozen')){
     coinT+=dt; if(coinT>5){coinT=0; coinF=(coinF+1)%6; coinImg.src=`assets/fellows/coin${coinF}.webp`;} coin.style.transform=`translate(-50%,-50%) translateY(${Math.sin(now/400)*6}px)`;
     if(g.caught){g.vx*=0.85;} else if(keys.ArrowLeft){g.vx=-5;g.facing=-1} else if(keys.ArrowRight){g.vx=5;g.facing=1} else g.vx*=0.7;
     if(g.wantJump){ if(g.onGround){g.vy=-17;g.onGround=false;} g.wantJump=false; }
     g.vy+=0.8*dt; g.x+=g.vx*dt; g.y+=g.vy*dt; g.x=Math.max(10,Math.min(W-SZ-10,g.x));
     if(g.y>=floor){ if(!g.onGround&&g.vy>6){setFrame('land2'); g.t=8;} g.y=floor; g.vy=0; if(!g.onGround&&g.exitOnLand){g.exitOnLand=false; setTimeout(()=>{ if(document.body.contains(root)){ playTransition(state.page,state.page+1); } },260);} g.onGround=true; showHints(); }
     if(!g.onGround) setFrame(g.vy<0?'jump':'fall'); else if(g.t>0){g.t-=dt;} else if(Math.abs(g.vx)>0.6){ setFrame(['run1','run2','run3'][Math.floor(now/110)%3]); } else setFrame('idle');
     hero.style.transform=`translate(${g.x}px,${g.y}px) scaleX(${g.facing})`;
     if(!g.caught){ const cx=g.x+SZ/2, cy=g.y+SZ/2; if(Math.hypot(cx-coinX,cy-coinY)<56) catchCoin(); }
   }
   requestAnimationFrame(loop); }
 requestAnimationFrame(loop);
 const commit=()=>{ const v=parseInt(String(input.value).replace(/[^0-9]/g,''),10); if(!v||v<10000){input.classList.add('bad'); setTimeout(()=>input.classList.remove('bad'),400); return;} state.targetSalary=Math.min(Math.max(v,RIDGE.lo),RIDGE.hi);
   modal.hidden=true; canvas.classList.remove('frozen'); keys.ArrowLeft=keys.ArrowRight=false; if(g.onGround){ setTimeout(()=>{ if(document.body.contains(root)){ playTransition(state.page,state.page+1); } },300);} else g.exitOnLand=true;
   /* (side panel removed) */ };
 root.querySelector('#gameGo').addEventListener('click',commit);
 input.addEventListener('keydown',e=>{ if(e.key==='Enter'){e.preventDefault();commit();} e.stopPropagation(); });
 // the salary stays within page 7's salary axis ($20k–$420k, RIDGE.lo / RIDGE.hi), so the line there always matches the number:
 // typing more than the top turns into the top right away
 input.addEventListener('input',()=>{ const v=input.value.replace(/[^0-9]/g,''); input.value=v?Math.min(Number(v),RIDGE.hi).toLocaleString():''; });
 root.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>{input.value=Number(b.dataset.preset).toLocaleString(); input.focus();}));
 const rs=root.querySelector('[data-game-reset]'); if(rs) rs.addEventListener('click',()=>{state.targetSalary=null; render();});
}

/* ---------- Page: Which mountain do you land on? — six salary mountains in rows (ridgeline) ----------
   The career you are looking at is the front mountain; picking another career brings its mountain to the front. */
const RIDGE={lo:20000,hi:420000,W:1200,H:700,padL:310,padR:40,front:600,step:72,peak:175};
// salary → x, shared by all six mountains (D3 linear scale, clamped to $20k–$420k)
const ridgeXScale=d3.scaleLinear().domain([RIDGE.lo,RIDGE.hi]).range([RIDGE.padL,RIDGE.W-RIDGE.padR]).clamp(true);
function ridgeX(v){ return ridgeXScale(v); }
function ridgeModel(){ // one shared scale for all six mountains (fair comparison)
 const S=families.map(f=>{const h=DATA.familyData[f].hist; const n=h.reduce((s,b)=>s+b.count,0)||1; return {f,bins:h.map(b=>b.lo),v:h.map(b=>b.count/n)};});   // raw shares, no smoothing
 const maxV=Math.max(...S.flatMap(r=>r.v)); const binW=20000;
 const y=d3.scaleLinear().domain([0,maxV]).range([0,-RIDGE.peak]);   // share of the career's records → height (the tallest bin of all six = peak)
 const xs=S[0].bins.map(b=>ridgeX(b+binW/2));
 return {S,xs,scale:RIDGE.peak/maxV,ys:S.map(r=>r.v.map(y))};   // ys are relative to each row's own baseline (0)
}
function ridgeSlots(selIdx){ // slot 0 = front. The others keep their usual order behind it.
 const order=[selIdx,...families.map((_,i)=>i).filter(i=>i!==selIdx)]; const slot={}; order.forEach((i,s)=>slot[i]=s); return slot;
}
function ridgeBase(slot){ return RIDGE.front-slot*RIDGE.step; }
function ridgeTopAt(model,i,x){ const {xs}=model, ys=model.ys[i]; const j=xs.findIndex(v=>v>=x); if(j===0) return ys[0]; if(j<0) return ys[ys.length-1]; const t=(x-xs[j-1])/(xs[j]-xs[j-1]); return ys[j-1]+(ys[j]-ys[j-1])*t; }
// a closed outline through [x,y] points (d3.line); the points are rounded where the drawing wants 0.1 steps
const ridgeOutline=d3.line().curve(d3.curveLinearClosed).digits(null), r1=v=>+v.toFixed(1);
// one mountain row, drawn with D3 into the row's <g> (its datum is the career index i)
function ridgeRow(g,model,i,slot,sel,sal){
 const f=families[i], c=careerColor(f), base=ridgeBase(slot); const xs=model.xs, ys=model.ys[i];
 const mx=ridgeX(DATA.familyData[f].median);
 // sharp ridgeline: straight segments between the salary bins (same data, mountain-like silhouette)
 const x0=ridgeX(RIDGE.lo), x1=ridgeX(RIDGE.hi);
 const d=ridgeOutline([[r1(x0),0],...xs.map((x,j)=>[r1(x),r1(ys[j])]),[r1(x1),0]]);
 let pk=0; ys.forEach((y,j)=>{ if(y<ys[pk]) pk=j; }); const px=xs[pk], py=ys[pk];
 // snow cap: the top ~22% of this mountain, with a jagged lower edge
 const snowY=py*0.80, zig=[]; for(let x=x1+12, k=0; x>=x0-12; x-=11, k++) zig.push([r1(x),r1(snowY+(k%2?6:-3))]);
 const snow=ridgeOutline([[x0-12,py-12],[x1+12,py-12],...zig]);
 const shade=ridgeOutline([[r1(px),r1(py-14)],[RIDGE.W,r1(py-14)],[RIDGE.W,2],[r1(px-py*0.55),2]]);   // shadow face: right of a slope running from the summit down to the right
 const cid=`rclip${i}`, med=DATA.familyData[f].median;
 g.attr('class',`rrow ${sel?'sel':''}`).attr('data-ridge',i).attr('data-slot',slot)
  .style('transform',`translateY(${base}px)`).style('--c',c).style('--cd',mixHex(c,'#2b2140',.45));
 g.append('clipPath').attr('id',cid).append('path').attr('d',d);
 g.append('path').attr('class','rfill').attr('d',d).append('title').text(`${shortName[f]} · median ${money(med)}`);
 const clip=g.append('g').attr('clip-path',`url(#${cid})`).attr('pointer-events','none');
 clip.append('path').attr('class','rshade').attr('d',shade);
 clip.append('path').attr('class','rsnow').attr('d',snow);
 g.append('path').attr('class','rline').attr('d',d);
 g.append('line').attr('class','rbase').attr('x1',RIDGE.padL).attr('y1',0).attr('x2',RIDGE.W-RIDGE.padR).attr('y2',0);
 g.append('text').attr('class','rname').attr('x',RIDGE.padL-16).attr('y',-24).attr('text-anchor','end').text(shortName[f]);
 g.append('text').attr('class','rpct').attr('x',RIDGE.padL-16).attr('y',-5).attr('text-anchor','end').text(`you beat ${salaryPercentile(f,sal).toFixed(0)}%`);
 g.append('polygon').attr('class','rmed').attr('points',[[mx-6,0],[mx+6,0],[mx,-10]].join(' '));
 g.append('text').attr('class','rmedlbl').attr('x',mx-10).attr('y',-8).attr('text-anchor','end').text(`median ${money(med)}`);
}
function ridgeSideHtml(f,sal){
 return `<div class="px-side-title" id="ridgeTitle">${esc(shortName[f])}</div>
 <div class="game-stat small" id="ridgeHover">Drag the dashed line to change your salary. Click a mountain to bring it to the front.</div>
 <h3>Switch career</h3><div class="family-switch">${families.map(ff=>`<button data-ridge-family="${esc(ff)}" class="${ff===f?'active':''}" title="${esc(shortName[ff])}">${esc(careerShort(ff))}</button>`).join('')}</div>`;
}
function renderQuartiles(){
 const f=state.selectedFamily; const sal=state.targetSalary??DATA.familyData[f].median;
 return `<section class="page piles-page ridge-page"><h1 class="px-title">Which mountain do you land on?</h1><div class="piles-layout"><div class="ridge-canvas" id="ridgeCanvas">${d3Slot(ridgeSvg(f,sal))}</div><aside class="px-side ridge-side" id="ridgeInfo">${ridgeSideHtml(f,sal)}</aside></div>${nav()}</section>`;
}
// the six salary mountains (ridgeline), the salary axis, the result banner, the draggable salary line and the fellow
function ridgeSvg(f,sal){
 const k=families.indexOf(f), key=meta[f].key;
 const model=ridgeModel(); const slot=ridgeSlots(k); const {W,H,front}=RIDGE;
 const svg=d3.create('svg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet').attr('id','ridgeSvg');
 [50000,100000,150000,200000,250000,300000,350000,400000].forEach(v=>{
  svg.append('line').attr('x1',ridgeX(v)).attr('y1',front+6).attr('x2',ridgeX(v)).attr('y2',front+14).attr('stroke','#2b2140').attr('stroke-width',3);
  svg.append('text').attr('x',ridgeX(v)).attr('y',front+38).attr('text-anchor','middle').text(money(v)); });
 svg.append('text').attr('x',W-RIDGE.padR).attr('y',front+66).attr('text-anchor','end').attr('class','lbl ridge-axis').text('ANNUAL SALARY');
 // one row per career (data = career index), back rows first, front row painted last
 svg.append('g').attr('id','ridgeRows').selectAll('g').data(families.map((_,i)=>i).sort((a,b)=>slot[b]-slot[a])).join('g')
  .each(function(i){ ridgeRow(d3.select(this),model,i,slot[i],i===k,sal); });
 const x=ridgeX(sal), y=front+ridgeTopAt(model,k,x); const lineTop=ridgeBase(families.length-1)-RIDGE.peak-6;
 const bn=svg.append('foreignObject').attr('class','rb-slot').attr('x',10).attr('y',8).attr('width',RIDGE.padL-50).attr('height',190)
  .append('xhtml:div').attr('class','ridge-banner rb-fixed').attr('id','ridgeBanner').attr('hidden','');
 bn.append('div').attr('class','rb-top').text('★ RESULT ★');
 bn.append('div').attr('class','rb-sal').attr('id','rbSal').text(money(sal));
 bn.append('div').attr('class','rb-line').text('YOU OUT-EARN');
 bn.append('div').attr('class','rb-pct').attr('id','rbPct').text(salaryPercentile(f,sal).toFixed(0)+'%');
 bn.append('div').attr('class','rb-line').text('OF ').append('span').attr('id','rbFam').text(shortName[f].toUpperCase());
 const dg=svg.append('g').attr('class','ridge-dragger').attr('id','ridgeDrag').attr('opacity',0).attr('transform',`translate(${x},0)`);
 dg.append('line').attr('x1',0).attr('y1',lineTop).attr('x2',0).attr('y2',front).attr('stroke','#2b2140').attr('stroke-width',2).attr('stroke-dasharray','4 6');
 dg.append('rect').attr('x',-14).attr('y',lineTop).attr('width',28).attr('height',front-lineTop).attr('fill','transparent');
 dg.append('rect').attr('class','ridge-knob').attr('x',-10).attr('y',front-10).attr('width',20).attr('height',20).attr('fill','#f2c84b').attr('stroke','#2b2140').attr('stroke-width',3);
 svg.append('image').attr('class','ridge-hero').attr('id','ridgeHero').attr('href',`assets/fellows/${key}-fall.webp`).attr('x',x-36).attr('y',-90).attr('width',72).attr('height',72).attr('data-y',y);
 svg.append('text').attr('class','ridge-tag').attr('id','ridgeTag').attr('x',x).attr('y',lineTop-10).attr('text-anchor','middle').attr('opacity',0).text(money(sal));
 return svg;
}
function bindRidge(){
 const root=stage.querySelector('.ridge-page'); if(!root) return; const svg=root.querySelector('#ridgeSvg'), rowsG=svg.querySelector('#ridgeRows');
 const hero=root.querySelector('#ridgeHero'), drag=svg.querySelector('#ridgeDrag'), tag=svg.querySelector('#ridgeTag'), banner=root.querySelector('#ridgeBanner'), hov=root.querySelector('#ridgeHover');
 const model=ridgeModel();
 const rows=()=>d3.select(rowsG).selectAll('.rrow');   // the six mountain rows; each row's datum is its career index
 let curSal=state.targetSalary??DATA.familyData[state.selectedFamily].median;   // stays put when you switch career
 const sal=()=>curSal;
 const defaultHint='Drag the dashed line to change your salary. Click a mountain to bring it to the front.';
 // the fellow drops onto the front mountain at your salary, then slides down and fades
 function dropHero(){
  const k=families.indexOf(state.selectedFamily), key=meta[state.selectedFamily].key, x=ridgeX(sal()), y=RIDGE.front+ridgeTopAt(model,k,x);
  hero.getAnimations().forEach(a=>a.cancel()); hero.style.display=''; hero.setAttribute('x',x-36); hero.setAttribute('href',`assets/fellows/${key}-fall.webp`);
  const a1=hero.animate([{transform:'translateY(0)',opacity:1},{transform:`translateY(${y-72+90}px)`,opacity:1}],{duration:650,easing:'cubic-bezier(.4,.7,.5,1.15)',fill:'forwards'});
  a1.onfinish=()=>{ hero.setAttribute('href',`assets/fellows/${key}-land2.webp`); drag.setAttribute('opacity','1'); tag.setAttribute('opacity','1'); banner.hidden=false;
   setTimeout(()=>{ if(!hero.isConnected||a1.playState!=='finished') return; hero.setAttribute('href',`assets/fellows/${key}-fall.webp`); const a2=hero.animate([{transform:`translateY(${y-72+90}px)`,opacity:1},{transform:`translateY(${y-72+90+RIDGE.peak/3}px)`,opacity:0}],{duration:520,easing:'ease-in',fill:'forwards'}); a2.onfinish=()=>{hero.style.display='none'}; },500); };
 }
 function refreshNumbers(){
  const v=sal(), x=ridgeX(v); d3.select(drag).attr('transform',`translate(${x},0)`); d3.select(tag).attr('x',x).text(money(v));
  rows().select('.rpct').text(i=>'you beat '+salaryPercentile(families[i],v).toFixed(0)+'%');
  d3.select(root).select('#rbSal').text(money(v)); d3.select(root).select('#rbPct').text(salaryPercentile(state.selectedFamily,v).toFixed(0)+'%'); d3.select(root).select('#rbFam').text(shortName[state.selectedFamily].toUpperCase());
 }
 // bring a career's mountain to the front: rows glide to their new slots (FLIP), the chosen one is painted on top
 function bringFront(i){
  const f=families[i]; if(f===state.selectedFamily) return;
  state.selectedFamily=f;   // this page only; the next page resets to the cover choice
  const slot=ridgeSlots(i);
  rows().each(function(j){ const from=ridgeBase(+this.dataset.slot), to=ridgeBase(slot[j]);
    d3.select(this).attr('data-slot',slot[j]).classed('sel',j===i).style('transform',`translateY(${to}px)`);
    if(from!==to) this.animate([{transform:`translateY(${from}px)`},{transform:`translateY(${to}px)`}],{duration:650,easing:'cubic-bezier(.5,0,.2,1)'}); });
  rows().sort((a,b)=>slot[b]-slot[a]);   // paint order: front last
  root.querySelector('#ridgeTitle').textContent=shortName[f];
  root.querySelectorAll('[data-ridge-family]').forEach(b=>b.classList.toggle('active',b.dataset.ridgeFamily===f));
  refreshNumbers(); setTimeout(dropHero,450);
 }
 rows().on('click',(e,i)=>{ e.stopPropagation(); bringFront(i); })
  .on('mouseenter',function(e,i){ const ff=families[i]; d3.select(this).classed('hov',true); hov.innerHTML=`<b>${esc(shortName[ff])}</b> · median ${money(DATA.familyData[ff].median)} · ${money(sal())} out-earns <b>${salaryPercentile(ff,sal()).toFixed(0)}%</b> of them`; })
  .on('mouseleave',function(){ d3.select(this).classed('hov',false); hov.textContent=defaultHint; });
 root.querySelectorAll('[data-ridge-family]').forEach(b=>b.addEventListener('click',()=>bringFront(families.indexOf(b.dataset.ridgeFamily))));
 // drag the salary line (d3.drag; the pointer's x in the chart's own units → salary, through the same scale)
 const setSal=v=>{ curSal=state.targetSalary=Math.round(Math.max(RIDGE.lo,Math.min(RIDGE.hi,v))/1000)*1000; refreshNumbers(); };
 d3.select(drag).call(d3.drag().container(svg).on('drag',e=>setSal(ridgeXScale.invert(e.x)))).on('click',e=>e.stopPropagation());
 dropHero();
}
/* ---------- Page 9: Level up! (the level-up potion shop, after the industry page) ----------
   The reader's fellow walks into a potion shop (drawn like the other pages: dotted white wall, cream floor). Four potions stand on the shelf: ENTRY, MID, SENIOR and EXECUTIVE,
   each tagged with that level's median salary in the reader's career. The fellow starts as Entry (that bottle is already
   empty); the others unlock in order. Click the next potion: the fellow drinks it and grows (its height is proportional to
   the level's median salary), and its salary counter rolls up. After the Executive potion, Next appears.
   Salaries: median by experience level for the reader's career, 2024 U.S. salary sample (DATA.familyData[f].experience). */
const LEVEL_PAGE=8;   // 0-based index in render()'s list
const LV_NAMES=['ENTRY','MID','SENIOR','EXECUTIVE'];
const LV_COLORS=['#8fc9e0','#f2b58a','#9a86c4','#3d4385'];   // potion colours, low to high: the sky from day to night
function levelSalaries(f){ const e=DATA.familyData[f].experience||[]; return ['EN','MI','SE','EX'].map(c=>{const x=e.find(z=>z.code===c); return x?x.median:null;}); }
// a pixel map (rows of characters, '.' = empty) drawn with D3 as crisp svg squares `px` wide (runs of one colour
// become one rect); returns the D3 selection of the new svg
function pxMapSvg(rows,colors,px,cls=''){
 const w=rows[0].length*px, h=rows.length*px, cells=[];
 rows.forEach((r,y)=>{ let x=0; while(x<r.length){ const ch=r[x]; let n=1; while(x+n<r.length&&r[x+n]===ch) n++;
  if(ch!=='.'&&colors[ch]) cells.push({x:x*px,y:y*px,w:n*px,h:px,fill:colors[ch]}); x+=n; } });
 const svg=d3PixelSvg(`0 0 ${w} ${h}`,{w,h,cls:cls||null}); d3Rects(svg,cells);
 return svg;
}
// a potion bottle in colour `c` (cork, glass neck, round flask with liquid, a highlight and bubbles); `empty`: no liquid left
const PS_BOTTLE=['.....####.....','....#cccc#....','....#cCCc#....','...########...','....#gwgg#....','....#gwgg#....','...##gggg##...',
 '..#gggggggg#..','.#gwgggggggg#.','#gwLLLLLLLLLg#','#wllllllllllg#','#wlllllllllll#','#llllllllllll#','#lllbllllllll#',
 '#llllllllblll#','#lllllllllllD#','#llllllllllDD#','.#llllllllDD#.','..#DDDDDDDD#..','...########...'];
const PS_PX=7;   // bottle pixel size: 14×20 pixels → 98×140 px
function psPotionSvg(c,empty=false,open=false){
 const glass='#eef6f9', rows=open?PS_BOTTLE.map((r,i)=>i<3?'.'.repeat(r.length):r):PS_BOTTLE;
 return pxMapSvg(rows,{'#':'#2b2140',c:'#c99059',C:'#9a6534',g:glass,w:'#ffffff',
  L:empty?glass:mixHex(c,'#ffffff',.45),l:empty?glass:c,D:empty?mixHex(c,'#ffffff',.55):mixHex(c,'#2b2140',.3),b:empty?glass:mixHex(c,'#ffffff',.75)},PS_PX);
}
const psCorkSvg=px=>pxMapSvg(['.####.','#cccc#','#cCCc#','######'],{'#':'#2b2140',c:'#c99059',C:'#9a6534'},px);   // the cork, popped off before drinking
const psLockSvg=()=>pxMapSvg(['..####..','.#....#.','.#....#.','########','#yyyyyy#','#yy##yy#','#yy##yy#','#yyyyyy#','########'],{'#':'#2b2140',y:'#f2c14e'},5);
function renderLevel(){
 const f=state.homeFamily||state.selectedFamily, sal=levelSalaries(f), m0=v=>v==null?'N/A':money(v);
 const slots=LV_NAMES.map((n,k)=>`<div class="ps-slot"><span class="ps-drink" hidden>DRINK ME ▼</span>`
  +`<button type="button" class="ps-potion" data-k="${k}" aria-label="${n} potion: ${k===0?`starting pay ${m0(sal[k])} a year`:'effect unknown until you drink it'}">${d3Slot(psPotionSvg(LV_COLORS[k],k===0))}</button>`
  +`<span class="ps-lock" hidden>${d3Slot(psLockSvg())}</span>`
  // the tag shows the potion's EFFECT, not a price: Entry is the START pay; a later level's effect reads ??? until its
  // potion is drunk, then "pay → $117k" (that level's median salary; bindLevel's showEffect reveals it with the +$ pop)
  +`<div class="ps-tag"><b><i style="background:${LV_COLORS[k]}"></i>${n}</b><em>${k===0?'START':'EFFECT'}</em><span${k===0?' data-known="1"':''}>${k===0?m0(sal[k]):'???'}</span><small></small></div></div>`).join('');
 return `<section class="page piles-page level-page" style="--c:${careerColor(f)}"><h1 class="px-title">Level up: from Entry to Executive</h1>`
  +`<div class="ps-shop" id="psShop"><div class="ps-floor"></div>`
  +`<div class="ps-sign"><b>LEVEL-UP POTIONS</b><span>EACH POTION'S EFFECT = THAT LEVEL'S MEDIAN SALARY</span></div>`
  +`<div class="ps-cab"><div class="ps-slots">${slots}</div></div>`
  +`<div class="ps-hud" id="psHud"></div><div class="ps-fellow" id="psFellow"><img src="assets/fellows/${meta[f].key}-idle.webp" alt="${esc(meta[f].name)}"></div>`
  +`<div class="ps-bubble" id="psBubble" hidden></div></div>${nav({hideNext:!state.levelDone})}</section>`;
}
function bindLevel(){
 const root=stage.querySelector('.level-page'); if(!root) return;
 const shop=root.querySelector('#psShop'), hud=root.querySelector('#psHud'), fel=root.querySelector('#psFellow'), img=fel.querySelector('img'),
  bubble=root.querySelector('#psBubble'), next=root.querySelector('.navbar [data-nav="next"]'), slots=[...root.querySelectorAll('.ps-slot')];
 const alive=()=>document.body.contains(root), f=state.homeFamily||state.selectedFamily, key=meta[f].key, sal=levelSalaries(f);
 const m0=v=>v==null?'N/A':money(v);
 const H0=112, CX=290, FLOOR=66;   // the fellow's height as Entry, its centre and the floor line (px)
 const hScale=d3.scaleLinear().domain([0,sal[0]||1]).range([0,H0]);   // height ∝ the level's median salary (Entry = H0)
 const size=k=>Math.round(sal[k]&&sal[0]?hScale(sal[k]):H0*(1+k*.25));
 let lvl=0, busy=false, shownSal=sal[0]||0;
 ['jump','land2','run1','run2','run3'].forEach(fr=>{const i=new Image(); i.src=`assets/fellows/${key}-${fr}.webp`;}); [0,1,2,3].forEach(i=>{const im=new Image(); im.src=`assets/fellows/spark${i}.webp`;});
 const place=h=>{ fel.style.width=fel.style.height=h+'px'; fel.style.left=(CX-h/2)+'px'; fel.style.bottom=FLOOR+'px'; };
 const setHud=()=>{ hud.innerHTML=`<b>${LV_NAMES[lvl]}</b><span>Your salary: ${m0(Math.round(shownSal/100)*100)} / yr</span><small>${esc(shortName[f])} · median</small>`; };
 // the shelf: drunk bottles are empty, the next one can be bought ("DRINK ME"), later ones are locked
 const paint=()=>slots.forEach((s,k)=>{ const pot=s.querySelector('.ps-potion'), can=k===lvl+1&&!busy, locked=k>lvl+1;
  pot.classList.toggle('can',can); pot.classList.toggle('locked',locked); pot.disabled=!can;
  s.querySelector('.ps-lock').hidden=!locked; s.querySelector('.ps-drink').hidden=!can;
  s.querySelector('.ps-tag small').textContent=k===lvl?'✓ YOU ARE HERE':k<lvl?'✓ DONE':k===lvl+1?'CLICK TO DRINK':`LOCKED · AFTER ${LV_NAMES[k-1]}`; });
 // a potion's effect stays ??? until it has been drunk; grow() then shows the new pay on its tag (a short fade) at the
 // same moment as the "+$… MID" pop above the fellow
 const showEffect=k=>{ const s=slots[k], tag=s.querySelector('.ps-tag span'); if(tag.dataset.known==='1') return; tag.dataset.known='1';
  tag.textContent=`pay → ${m0(sal[k])}`; tag.animate([{opacity:0},{opacity:1}],{duration:240,easing:'steps(3)'});
  s.querySelector('.ps-potion').setAttribute('aria-label',`${LV_NAMES[k]} potion: effect, pay becomes ${m0(sal[k])} a year`); };
 const spark=h=>[[-.42,.8],[.42,.55],[0,1.08]].forEach(([dx,dy],i)=>{ const s=document.createElement('img'); s.className='ps-spark'; s.alt=''; s.src='assets/fellows/spark0.webp';
  s.style.left=(CX+dx*h-48)+'px'; s.style.bottom=(FLOOR+dy*h-48)+'px'; s.style.visibility='hidden'; shop.appendChild(s); let j=0;
  setTimeout(()=>{ s.style.visibility=''; const t=setInterval(()=>{ j++; if(j>3||!alive()){ clearInterval(t); s.remove(); return; } s.src=`assets/fellows/spark${j}.webp`; },90); },i*120); });
 const popUp=(big,small)=>{ const p=document.createElement('div'); p.className='ps-pop'; p.innerHTML=`${big}<small>${small}</small>`; p.style.left=CX+'px'; p.style.bottom=(FLOOR+size(lvl)+14)+'px'; shop.appendChild(p);
  p.animate([{transform:'translate(-50%,10px)',opacity:0},{transform:'translate(-50%,0)',opacity:1,offset:.15},{transform:'translate(-50%,-28px)',opacity:1,offset:.8},{transform:'translate(-50%,-36px)',opacity:0}],{duration:1600,easing:'steps(12)',fill:'forwards'}).finished.then(()=>p.remove(),()=>{}); return new Promise(res=>setTimeout(res,1650)); };
 const finish=()=>{ state.levelDone=true; const h=size(3), x=sal[0]&&sal[3]?(sal[3]/sal[0]).toFixed(1):null;
  bubble.innerHTML=`<p><b>Executive!</b> The median salary is now <b>${m0(sal[3])}</b> a year${x?`, <b>${x}×</b> the Entry salary`:''}.</p><button type="button" id="psAgain">↺ START OVER</button>`;
  bubble.style.bottom=(FLOOR+h+34)+'px'; bubble.style.setProperty('--tail',(CX-40-16)+'px'); bubble.hidden=false;
  bubble.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'});
  bubble.querySelector('#psAgain').addEventListener('click',()=>render());   // start again as Entry; Next stays (already cleared)
  if(next&&next.hidden){ next.hidden=false; next.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'}); } };
 // drinking: the fellow grows to the new level's height in pixel steps, hops, and the salary counter rolls up
 const grow=k=>{ const h0=size(lvl), h1=size(k), from=shownSal, to=sal[k]||from; lvl=k;
  img.src=`assets/fellows/${key}-jump.webp`; place(h1); spark(h1);
  const sc=t=>`scale(${(h0+(h1-h0)*t)/h1})`;
  fel.animate([{transform:sc(0)},{transform:sc(1/3),offset:.33},{transform:sc(2/3),offset:.66},{transform:sc(1)}],{duration:600,easing:'steps(1,end)'});
  setTimeout(()=>{ if(!alive()) return; img.src=`assets/fellows/${key}-land2.webp`; fel.animate([{transform:'translateY(0)'},{transform:'translateY(-18px)'},{transform:'translateY(0)'}],{duration:320,easing:'steps(4)'});
   setTimeout(()=>{ if(alive()) img.src=`assets/fellows/${key}-idle.webp`; },340); },620);
  const roll=d3.timer(el=>{ if(!alive()){ roll.stop(); return; } const p=Math.min(1,el/700); shownSal=from+(to-from)*p; setHud(); if(p>=1) roll.stop(); });
  const popped=popUp(`+${m0(to-from)}`,LV_NAMES[k]); showEffect(k); paint();   // the pop, the tag's effect and its "✓ YOU ARE HERE" appear together
  setTimeout(()=>{ if(!alive()) return; busy=false; paint(); },950);
  if(k===3) popped.then(()=>{ if(alive()) finish(); });   // the closing bubble comes once the +$ pop has gone
 };
 // buying and drinking: the bottle leaves the shelf and flies over to the fellow, shrinking to its size, and stops upright
 // beside its mouth; pop! the cork flies off; the bottle tips up with its neck at the mouth; three sips (glug glug glug),
 // the bottle is empty, it fades away and the empty one is back on the shelf, corked again. Then the fellow grows.
 const drink=k=>{ if(busy||k!==lvl+1||!alive()) return; busy=true; paint();
  const pot=slots[k].querySelector('.ps-potion'), sr=shop.getBoundingClientRect(), pr=pot.getBoundingClientRect(), z=sr.width/shop.offsetWidth;   // the stage is scaled
  const BW=14*PS_PX, BH=20*PS_PX, x0=(pr.left-sr.left)/z, y0=(pr.top-sr.top)/z, c=LV_COLORS[k];
  const fly=document.createElement('div'); fly.className='ps-fly'; fly.replaceChildren(psPotionSvg(c).node()); fly.style.left=x0+'px'; fly.style.top=y0+'px'; shop.appendChild(fly);
  pot.style.visibility='hidden';
  // the drinking pose: half size, tipped up by A degrees, so the neck (top centre) points down-left into the mouth
  const h=size(lvl), mx=CX+6, my=shop.offsetHeight-FLOOR-h*.55, S=.5, A=-115, r=A*Math.PI/180;
  const nx=BH/2*S*Math.sin(r), ny=-BH/2*S*Math.cos(r);   // the neck tip, from the bottle's centre, once turned
  const cx=mx-nx, cy=my-ny, dx=cx-(x0+BW/2), dy=cy-(y0+BH/2);   // the bottle's centre stays put while it turns
  const T=(x,y,a,sc)=>`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${a}deg) scale(${sc})`;
  const up=T(dx,dy,0,S), sip=T(dx+3,dy-3,A-10,S), rest=T(dx,dy,A,S), done=f=>f.finished.catch(()=>{});
  done(fly.animate([{transform:T(0,0,0,1)},{transform:T(dx*.55,dy-150,-20,.7),offset:.6},{transform:up}],{duration:750,easing:'ease-in-out',fill:'forwards'})).then(()=>{
   if(!alive()) return;
   // pop! the cork flies off, up and to the right
   fly.replaceChildren(psPotionSvg(c,false,true).node());
   const ck=document.createElement('div'); ck.className='ps-cork'; ck.replaceChildren(psCorkSvg(Math.round(PS_PX*S)).node());
   const cw=6*Math.round(PS_PX*S), chh=4*Math.round(PS_PX*S);
   ck.style.left=(cx-cw/2)+'px'; ck.style.top=(cy-BH/2*S-chh/2+2)+'px'; shop.appendChild(ck);
   ck.animate([{transform:'translate(0,0) rotate(0)',opacity:1},{transform:'translate(14px,-46px) rotate(120deg)',opacity:1,offset:.55},{transform:'translate(30px,-20px) rotate(260deg)',opacity:0}],{duration:650,easing:'ease-out',fill:'forwards'}).finished.then(()=>ck.remove(),()=>{});
   return done(fly.animate([{transform:up},{transform:T(dx,dy,6,S)},{transform:T(dx,dy,-6,S)},{transform:up}],{duration:300,easing:'steps(3)',fill:'forwards'}));
  }).then(()=>{ if(!alive()) return;
   return done(fly.animate([{transform:up},{transform:rest}],{duration:300,easing:'ease-in-out',fill:'forwards'}));   // tip it up to the mouth
  }).then(()=>{ if(!alive()) return;
   setTimeout(()=>{ if(alive()) fly.replaceChildren(psPotionSvg(c,true,true).node()); },600);   // drained by the last sip (still open)
   return done(fly.animate([{transform:rest},{transform:sip},{transform:rest},{transform:sip},{transform:rest},{transform:sip},{transform:rest}],{duration:900,easing:'steps(6)',fill:'forwards'}));
  }).then(()=>{ if(!alive()) return;
   done(fly.animate([{opacity:1,transform:rest},{opacity:0,transform:T(dx+24,dy-16,-40,S)}],{duration:300,easing:'steps(3)',fill:'forwards'})).then(()=>fly.remove());
   pot.replaceChildren(psPotionSvg(c,true).node()); pot.style.visibility=''; pot.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'});
   grow(k); }); };
 slots.forEach(s=>{ const pot=s.querySelector('.ps-potion'); pot.addEventListener('click',()=>drink(+pot.dataset.k)); });
 root._ps={drink,get lvl(){return lvl;}};   // for testing
 // the fellow walks in from the left; the potions can be bought once it has arrived
 const h=size(0); place(h); setHud(); busy=true; paint();
 let fr=0; const run=setInterval(()=>{ if(!alive()){ clearInterval(run); return; } fr=fr%3+1; img.src=`assets/fellows/${key}-run${fr}.webp`; },90);
 fel.animate([{transform:`translateX(${-(CX+h)}px)`},{transform:'translateX(0)'}],{duration:1100,easing:'linear'}).finished.then(()=>{
  clearInterval(run); if(!alive()) return; img.src=`assets/fellows/${key}-idle.webp`; busy=false; paint(); },()=>clearInterval(run));
}
// Page 9's story
function levelStoryHtml(){
 const f=state.homeFamily||state.selectedFamily, m=meta[f];
 return storyHtml(`Every career has <mark>levels</mark>.`,[
  `From <b>Entry</b> to <b>Mid</b>, <b>Senior</b> and <b>Executive</b>: the more experience you gain, the more you earn, so your first salary is only the starting point.`,
  `Next, ${esc(m.name)} walks into a potion shop. Each potion takes you up one level, but its effect is a mystery: drink it to find out that level's <b>median salary</b> in ${esc(shortName[state.homeFamily||state.selectedFamily])}. Drink them in order, all the way to Executive!`],
  `Ready? Let's level up!`);
}
/* ---------- Page: Where is the pay, and where are the people? (right after the potion shop) ----------
   One ring for both, one career at a time (the cover career first; the chips switch).
   The ring is 100 blocks = 100 people (1 block = 1 in 100 of the career's salary records), coloured by level and in
   level order clockwise from 12 o'clock: Entry → Mid → Senior → Executive. Each block reaches outward from the inner
   circle ($0: every pay is measured from zero, as the user requires) to the median pay of its level; dashed circles
   mark $50k, $100k, $150k and $200k, labelled in the gap at the top. The ring is as big as the canvas allows and the
   centre hole small, so the blocks are long and how far they reach from the centre stays close to their true pay ratio.
   How many blocks = how many people; how far they reach = how much they earn. Executive reaches farthest, with only a
   few blocks. The centre shows the career's fellow with the career's short name under it.
   Opening the page: the fellow falls from above into the middle of the ring and lands (name fades in), then
   the blocks grow from zero out to their pay. Switching career: the old fellow jumps and vanishes at the top while the old ring
   sweeps back to zero; then the page re-renders and the new fellow falls in and its ring grows.
   Data: DATA.familyData[f].experience, the same as the potion shop. */
const LVMAP_PAGE=9;   // 0-based index in render()'s list
const LVM={W:1100,H:640,cx:365,cy:322,r0:74,rMax:314,top:225000,gap:18,few:50};
const LV_WORDS=['Entry','Mid','Senior','Executive'];
function lvmPoints(f){ const e=DATA.familyData[f].experience||[]; return ['EN','MI','SE','EX'].map((c,k)=>{ const x=e.find(z=>z.code===c)||{}; return {k,share:x.share||0,median:x.median||0,n:x.n||0}; }); }
// 100 people: the shares rounded with the largest-remainder method, so they add up to exactly 100
function lvmPeople(f){ const s=lvmPoints(f).map(p=>p.share), n=s.map(Math.floor), left=100-n.reduce((a,b)=>a+b,0);
 s.map((v,i)=>[v-n[i],i]).sort((a,b)=>b[0]-a[0]).slice(0,Math.max(0,left)).forEach(([,i])=>n[i]++); return n; }
const lvmLevelOf=(n,i)=>{ let acc=0; for(let k=0;k<4;k++){ acc+=n[k]; if(i<acc) return k; } return 3; };
const lvmReach=d3.scaleLinear().domain([0,LVM.top]).range([LVM.r0,LVM.rMax]);   // radius for a pay; the inner circle is $0
// block i of 100, from the inner circle out to radius R: an annular sector drawn with d3.path around the ring's centre
// (outer arc clockwise, in to the inner circle, inner arc back); angles are clockwise from 12 o'clock. The blocks share
// the ring minus a gap at 12 o'clock (for the $ labels).
function lvmBlockPath(i,R){
 const span=(360-LVM.gap)/100, a0=LVM.gap/2+i*span+.45, a1=LVM.gap/2+(i+1)*span-.45, toRad=a=>(a-90)*Math.PI/180, {cx,cy,r0}=LVM;
 const p=d3.pathRound(1); p.arc(cx,cy,R,toRad(a0),toRad(a1)); p.arc(cx,cy,r0,toRad(a1),toRad(a0),true); p.closePath();
 return p.toString();
}
function lvmSvg(f){
 const {W,H,cx,cy,r0}=LVM, n=lvmPeople(f), p=lvmPoints(f);
 const svg=d3.create('svg').attr('class','lvm-svg').attr('id','lvmSvg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet');
 // dashed $ circles behind the blocks; their labels go on top of the blocks, below
 const grid=[50000,100000,150000,200000];
 svg.append('g').attr('class','lvm-scale').style('opacity',0)
  .selectAll('circle').data(grid).join('circle').attr('cx',cx).attr('cy',cy).attr('r',v=>lvmReach(v).toFixed(1));
 // 100 blocks = 100 people, in level order clockwise (data: block i and its level k); they start at zero length
 svg.append('g').attr('class','lvm-blocks')
  .selectAll('path').data(d3.range(100).map(i=>({i,k:lvmLevelOf(n,i)}))).join('path')
  .attr('class',b=>`lvm-b${p[b.k].n<LVM.few?' few':''}`).attr('data-k',b=>b.k).attr('fill',b=>LV_COLORS[b.k]).attr('d',b=>lvmBlockPath(b.i,r0))
  .append('title').text(b=>{ const x=p[b.k]; return `${LV_WORDS[b.k]} · ${n[b.k]} of 100 people · median pay ${money(x.median)}${x.n<LVM.few?` · only ${x.n} records: read with care`:''}`; });
 // the $ labels sit in the gap at the top; "$0" marks the inner circle, where every block starts
 const lab=svg.append('g').attr('class','lvm-scale').style('opacity',0);
 lab.append('text').attr('class','lvm-zero halo').attr('x',cx).attr('y',(cy-r0+6).toFixed(1)).attr('text-anchor','middle').text('$0');
 lab.selectAll(null).data(grid).join('text').attr('class','halo').attr('x',cx).attr('y',v=>(cy-lvmReach(v)+6).toFixed(1)).attr('text-anchor','middle').text(v=>money(v));
 svg.append('g').attr('class','lvm-fel').attr('id','lvmFel').append('image').attr('class','lvm-fellow').attr('href',`assets/fellows/${meta[f].key}-idle.webp`)
  .attr('x',cx-38).attr('y',cy-58).attr('width',76).attr('height',76);
 svg.append('text').attr('class','pf lvm-name').attr('id','lvmName').attr('x',cx).attr('y',cy+40).attr('text-anchor','middle').text(DOOR_SHORT[families.indexOf(f)]);
 // how to read it, and one small button per level (right), centred on the ring: pressing one highlights that level (see bindLvmap).
 // Each button: swatch + level name and its pay on the first line; people out of 100 and the raise from the level below on the second.
 // A level with fewer than 50 records has a pale swatch (as its blocks are pale), explained by an extra how-to line only when one exists.
 const lx=760, bx=746, bw=304, bh=62, few=p.some(x=>x.n<LVM.few);
 const read=['■ 1 block = 1 person (100 in all)','↗ longer block = more pay'].concat(few?['░ pale = only a few records']:[]);
 const ty=cy-(36+read.length*26+24+3*76+bh)/2;   // top of the legend block
 svg.append('text').attr('class','pf').attr('x',lx).attr('y',ty+12).text('HOW TO READ IT');
 svg.selectAll(null).data(read).join('text').attr('class','lvm-how').attr('x',lx).attr('y',(t,i)=>ty+40+i*26).text(t=>t);
 const by=ty+36+read.length*26+24, xr=bx+bw-14;
 svg.selectAll('g.lvm-row').data(p).join('g').attr('class','lvm-row').attr('data-k',x=>x.k).attr('role','button').attr('tabindex',0).attr('aria-pressed','false')
  .attr('aria-label',x=>`Highlight ${LV_WORDS[x.k]}: ${n[x.k]} of 100 people, median pay ${money(x.median)}`)
  .each(function(x){ const k=x.k, y=by+k*76, row=d3.select(this);
   row.append('rect').attr('class','lvm-sh').attr('x',bx+3).attr('y',y+3).attr('width',bw).attr('height',bh);
   const face=row.append('g').attr('class','lvm-face');
   face.append('rect').attr('class','lvm-btn').attr('x',bx).attr('y',y).attr('width',bw).attr('height',bh);
   face.append('rect').attr('x',bx+14).attr('y',y+12).attr('width',16).attr('height',16).attr('fill',LV_COLORS[k]).attr('fill-opacity',x.n<LVM.few?.5:1).attr('stroke','#2b2140').attr('stroke-width',3);
   face.append('text').attr('class','pf').attr('x',bx+40).attr('y',y+26).text(LV_NAMES[k]);
   face.append('text').attr('class','lvm-pay lvm-big').attr('x',xr).attr('y',y+28).attr('text-anchor','end').text(money(x.median));
   const ppl=face.append('text').attr('class','lvm-ppl').attr('x',bx+40).attr('y',y+51);
   ppl.append('tspan').attr('class','b').text(n[k]); ppl.node().append(' of 100 people');
   if(k) face.append('text').attr('class','lvm-pay lvm-up').attr('x',xr).attr('y',y+51).attr('text-anchor','end').text(`+${money(x.median-p[k-1].median)}`); });
 return d3Slot(svg);
}
function lvmNote(f){
 const p=lvmPoints(f), n=lvmPeople(f), by=[0,1,2,3].sort((a,b)=>n[b]-n[a]), tie=n[by[0]]===n[by[1]]||Math.abs(p[by[0]].share-p[by[1]].share)<1;
 const most=tie?`<b>${LV_WORDS[Math.min(by[0],by[1])]}</b> and <b>${LV_WORDS[Math.max(by[0],by[1])]}</b> (${n[by[0]]} of 100 each)`:`<b>${LV_WORDS[by[0]]}</b> (${n[by[0]]} of 100), reaching ${money(p[by[0]].median)}`;
 const rank=families.map(ff=>lvmPoints(ff)[0].share).sort((a,b)=>b-a).indexOf(p[0].share)+1, where=rank===1?'the most of the six careers':rank===6?'the fewest of the six careers':`#${rank} of the six careers`;
 return `Most people are ${most}. <b>Executive</b> reaches the farthest (${money(p[3].median)}), but only <b>${n[3]} of 100</b> get there.<span>Entry: ${n[0]} of 100, ${where}.</span>`;
}
function lvmSideHtml(f){
 return `<div class="px-side-title">${esc(shortName[f])}</div><div class="game-stat small lvm-note">${lvmNote(f)}</div>`
  +`<h3>Switch career</h3><div class="family-switch">${families.map(ff=>`<button type="button" data-lvm-family="${esc(ff)}" class="${ff===f?'active':''}" title="${esc(shortName[ff])}">${esc(careerShort(ff))}</button>`).join('')}</div>`;
}
function renderLvmap(){
 const f=state.selectedFamily;
 return `<section class="page piles-page lvm-page"><h1 class="px-title">Where is the pay, and where are the people?</h1><div class="piles-layout"><div class="lvm-canvas">${lvmSvg(f)}</div><aside class="px-side lvm-side">${lvmSideHtml(f)}</aside></div>${nav()}</section>`;
}
function bindLvmap(){
 const root=stage.querySelector('.lvm-page'); if(!root) return;
 const svg=root.querySelector('#lvmSvg'), f=state.selectedFamily, key=meta[f].key, p=lvmPoints(f), alive=()=>document.body.contains(root);
 const blocks=[...svg.querySelectorAll('.lvm-b')], scales=[...svg.querySelectorAll('.lvm-scale')], pays=[...svg.querySelectorAll('.lvm-pay')];
 const fel=svg.querySelector('#lvmFel'), img=fel.querySelector('image'), name=svg.querySelector('#lvmName');
 const src=fr=>`assets/fellows/${key}-${fr}.webp`;
 ['fall','land2','jump'].forEach(fr=>{ const i=new Image(); i.src=src(fr); });
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 // u[i] in 0..1: how far block i has grown, from zero length to its full pay; the $ circles and "reach" lines fade with it
 const u=new Array(blocks.length).fill(0);
 const blockSel=d3.select(svg).selectAll('.lvm-b');   // data: {i,k} (lvmSvg)
 const paint=()=>{ blockSel.attr('d',b=>lvmBlockPath(b.i,LVM.r0+(lvmReach(p[b.k].median)-LVM.r0)*u[b.i]));
  const m=(d3.mean(u)).toFixed(3); d3.selectAll(scales).style('opacity',m); d3.selectAll(pays).style('opacity',m); };
 let token=0, leaving=false;
 // the blocks grow out (to=1, clockwise from Entry) or sweep back in (to=0, from Executive), from wherever they are now
 const sweep=(to,D,STAG)=>new Promise(res=>{ const my=++token, from=u.slice();
  if(reduce){ u.fill(to); paint(); return res(); }
  const tm=d3.timer(t=>{ if(!alive()||my!==token){ tm.stop(); return res(); } let done=true;
   for(let i=0;i<u.length;i++){ const j=to>0?i:u.length-1-i, q=Math.min(1,Math.max(0,(t-j*STAG)/D)); if(q<1) done=false; u[i]=from[i]+(to-from[i])*d3.easeCubicOut(q); }
   paint(); if(done){ tm.stop(); res(); } }); });
 // the fellow falls from above (through the gap at the top of the ring) and lands in the middle
 const drop=()=>new Promise(res=>{
  if(reduce){ fel.style.visibility=''; name.style.opacity=1; return res(); }
  img.setAttribute('href',src('fall')); fel.style.visibility='';
  fel.animate([{transform:`translateY(${-(LVM.cy+30)}px)`},{transform:'translateY(0px)'}],{duration:560,easing:'cubic-bezier(.5,0,.85,.55)'}).finished.then(()=>{
   if(!alive()||leaving) return res();
   img.setAttribute('href',src('land2'));
   fel.animate([{transform:'translateY(0px)'},{transform:'translateY(-10px)'},{transform:'translateY(0px)'}],{duration:220,easing:'steps(4)'});
   setTimeout(()=>{ if(alive()&&!leaving) img.setAttribute('href',src('idle')); },200);
   name.style.opacity=1; name.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'});
   setTimeout(res,260);
  },()=>res());
 });
 // switching away: the old fellow jumps and vanishes at the top of the jump (it does not come back down); its name fades too
 const leave=()=>new Promise(res=>{
  fel.getAnimations().forEach(a=>a.cancel()); name.getAnimations().forEach(a=>a.cancel());
  if(reduce||fel.style.visibility==='hidden'){ fel.style.visibility='hidden'; return res(); }
  name.animate([{opacity:getComputedStyle(name).opacity},{opacity:0}],{duration:280,easing:'steps(3)',fill:'forwards'});
  img.setAttribute('href',src('jump'));
  fel.animate([{transform:'translateY(0px)',opacity:1},{transform:'translateY(-36px)',opacity:1,offset:.62},{transform:'translateY(-44px)',opacity:0}],{duration:400,easing:'ease-out',fill:'forwards'}).finished.then(res,res);
 });
 if(state.lvmStep===2&&!state.lvmAnim){ u.fill(1); paint(); }   // coming back from a later page: already grown
 else {
  paint(); fel.style.visibility='hidden'; name.style.opacity=0;
  // on opening, wait for the page to fade in first; after a career switch, start right away
  setTimeout(()=>{ if(!alive()||leaving) return;
   drop().then(()=>{ if(!alive()||leaving) return; sweep(1,650,8).then(()=>{ if(alive()&&!leaving) state.lvmStep=2; }); });
  }, state.lvmAnim?60:450);
 }
 state.lvmAnim=false;
 // pressing a level button (or clicking a block of the ring) highlights that level: its button turns yellow and the
 // other levels' blocks fade. Pressing the same level again shows all levels. The pick stays when you switch career.
 const rowSel=d3.select(svg).selectAll('.lvm-row');   // data: the level's point {k,…}
 const pick=k=>{ state.lvmPick=k; d3.select(svg).classed('focus',k!=null);
  blockSel.classed('on',b=>b.k===k);
  rowSel.classed('on',x=>x.k===k).attr('aria-pressed',x=>x.k===k); };
 const toggle=k=>pick(state.lvmPick===k?null:k);
 pick(state.lvmPick??null);
 blockSel.on('click',(e,b)=>toggle(b.k));
 rowSel.on('click',(e,x)=>toggle(x.k)).on('keydown',(e,x)=>{ if(e.key==='Enter'||e.key===' '){ e.preventDefault(); toggle(x.k); } });
 // switch career: the chip lights up at once; the old fellow leaves and the ring sweeps back, then the new career drops in
 root.querySelectorAll('[data-lvm-family]').forEach(b=>b.addEventListener('click',()=>{ const ff=b.dataset.lvmFamily; if(ff===state.selectedFamily||leaving) return; leaving=true;
  root.querySelectorAll('[data-lvm-family]').forEach(x=>x.classList.toggle('active',x===b));
  Promise.all([leave(),sweep(0,380,2)]).then(()=>{ if(!alive()) return; state.selectedFamily=ff; state.lvmAnim=true; render(); }); }));
}
function lvmStoryHtml(){
 const m=meta[state.homeFamily||state.selectedFamily];
 return storyHtml(`Higher level, higher pay. <mark>But how many people get there?</mark>`,[
  `In the potion shop, ${esc(m.name)}'s pay grew with every level. Now let's count the people too: out of every 100 people in the salary data, how many are at each level?`,
  `Next is a ring of <b>100 blocks: one block is one person</b>, coloured by level. Then each block grows outward to the <b>median pay</b> of its level: the more blocks, the more people; the farther they reach, the more that level earns.`],
  `Where do most people stand?`);
}
/* ---------- Page: Who reaches 2035 first? (race game, between the mountain and the doors) ----------
   Bet on one of the six fellows, then all six run from 2025 to 2035. Each runs at a constant speed proportional to a
   BLS 2025–35 measure, so when the leader reaches 2035 every other runner has covered (its value ÷ the leader's value)
   of the track — the stopping positions are a bar chart. One race, on the same measure as page 12 ("Which door stays
   open"): job openings a year per 1,000 jobs, 2025–35 (growth plus people retiring or switching careers). Page 12 then
   compares it with the previous ten years. bet → race → result; PLAY AGAIN runs it again. */
const RACE_SZ=72;
const RACE_RULE={openings:'SPEED = JOB OPENINGS A YEAR PER 1,000 JOBS, 2025→2035'};
const RACE_FMT={openings:v=>`${Math.round(v)} per 1,000`};
// what the race measures, said up front (the title alone does not tell you it is about future jobs)
const RACE_EXPLAIN={openings:'Each runner\'s speed = how many jobs open up each year for every 1,000 jobs in that career, 2025–2035 (new jobs plus people retiring or switching careers).'};
const RACE_ROUND={openings:'JOB OPENINGS'};
const RACE_ASK={openings:'BET ON THE CAREER WITH THE MOST JOB OPENINGS'};
const raceMsg=(metric,main,sub)=>`<div class="race-intro"><div class="race-prompt"><span class="race-round ${metric}">${RACE_ROUND[metric]}</span>${main}</div><div class="race-sub">${sub}</div></div>`;
const raceBetMsg=metric=>raceMsg(metric,`<span class="race-ask">${RACE_ASK[metric]}</span>`,RACE_EXPLAIN[metric]+' Click a runner to place your bet.');
// what each fellow calls out before a bet is placed (lane order = families order)
const RACE_SAY=['PICK ME!','ME! ME!','PICK ME!','OVER HERE!','PICK ME!','BET ON ME!'];
// one lane per career (D3 data join): name tag, then the track with its runner, its call-out and its result box
function raceLanes(){
 const lane=d3.create('div').selectAll('button').data(families).join('button').attr('type','button').attr('class','race-lane').attr('data-race-lane',(f,i)=>i)
  .style('--c',f=>careerColor(f)).attr('aria-label',f=>`Bet on ${shortName[f]} (${meta[f].name})`);
 const tag=lane.append('span').attr('class','rl-name');
 tag.append('i'); tag.append('b').text((f,i)=>DOOR_SHORT[i]); tag.append('small').text(f=>meta[f].name); tag.append('em').attr('class','rl-bet').text('YOUR BET');
 const track=lane.append('span').attr('class','rl-track');
 track.append('span').attr('class','rl-runner').append('img').attr('src',f=>`assets/fellows/${meta[f].key}-idle.webp`).attr('alt','');
 track.append('span').attr('class','rl-say').attr('aria-hidden','true').text((f,i)=>RACE_SAY[i]);
 track.append('span').attr('class','rl-val');
 return d3Slot(lane);
}
function renderRace(){
 const lanes=raceLanes();
 return `<section class="page piles-page race-page"><h1 class="px-title">Race to 2035: which career opens the most doors?</h1><div class="race-layout"><div class="race-head"><div class="race-msg" id="raceMsg" aria-live="polite">${raceBetMsg('openings')}</div><button type="button" class="race-go pxbox" id="raceGo" disabled>START THE RACE ▶</button></div><div class="race-lanes">${lanes}<div class="race-count" id="raceCount" aria-hidden="true"></div></div><div class="race-foot"><div><span>2025</span><span class="race-rule" id="raceRule">${RACE_RULE.openings}</span><span>2035</span></div></div></div>${nav({hideNext:true})}</section>`;
}
function bindRace(){
 const root=stage.querySelector('.race-page'); if(!root) return;
 const lanes=[...root.querySelectorAll('[data-race-lane]')], go=root.querySelector('#raceGo'), msg=root.querySelector('#raceMsg'), count=root.querySelector('#raceCount'), rule=root.querySelector('#raceRule'), next=root.querySelector('.navbar [data-nav="next"]');
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const alive=()=>document.body.contains(root);
 const R={bet:null,metric:'openings',phase:'bet'};   // phase: bet → racing → done
 const runners=lanes.map((l,i)=>({lane:l,el:l.querySelector('.rl-runner'),img:l.querySelector('.rl-runner img'),val:l.querySelector('.rl-val'),key:meta[families[i]].key,frame:'idle',x:0}));
 runners.forEach(r=>['run1','run2','run3','jump','land2'].forEach(fr=>{const im=new Image(); im.src=`assets/fellows/${r.key}-${fr}.webp`;}));
 const setFrame=(r,fr)=>{if(r.frame!==fr){r.frame=fr; r.img.src=`assets/fellows/${r.key}-${fr}.webp`;}};
 // big pixel text over the track: the 3-2-1 countdown, GO!, and NAILED IT! / SO CLOSE! / SURPRISE! after each race
 const show=(t,cls='')=>{count.className='race-count'+(cls?' '+cls:''); count.textContent=t; void count.offsetWidth; count.classList.add('pop');};
 const results=metric=>{const vals=families.map(f=>Math.max(0,DOOR_METRICS[metric].val(f))||0); const max=Math.max(...vals)||1; const order=vals.map((v,i)=>i).sort((a,b)=>vals[b]-vals[a]); return {vals,max,order,rank:i=>order.indexOf(i)+1};};
 // a hop: jump frame up and down, a landing frame, then idle again (ok() = still allowed to change the frame)
 const hop=(r,ok)=>{ setFrame(r,'jump'); r.img.animate([{transform:'translateY(0)'},{transform:'translateY(-22px)'},{transform:'translateY(0)'}],{duration:420,easing:'ease-out'});
  setTimeout(()=>{ if(!ok()) return; setFrame(r,'land2'); setTimeout(()=>{ if(ok()) setFrame(r,'idle'); },180); },420); };
 // Before a bet: the fellows take turns hopping and calling PICK ME! in a wave down the lanes, again every few
 // seconds (each bubble stays up about 2.6s). The mouse does not touch it: hovering a lane neither starts, hides nor
 // skips a bubble. Placing a bet stops it. Reduced motion: the bubbles just stay up, no hops. nagId cancels an older
 // wave when a new round starts.
 const says=lanes.map(l=>l.querySelector('.rl-say'));
 let nagId=0;
 const say=i=>{ const b=says[i]; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); };
 function startNag(){
  const id=++nagId, ok=()=>id===nagId&&alive()&&R.phase==='bet'&&R.bet==null;
  if(reduce){ says.forEach(b=>b.classList.add('stay')); return; }
  const wave=()=>{ if(!ok()) return;
   runners.forEach((r,i)=>setTimeout(()=>{ if(ok()){ say(i); hop(r,ok); } },i*260));
   setTimeout(wave,6000); };
  setTimeout(wave,700);
 }
 function stopNag(){ nagId++; says.forEach(b=>b.classList.remove('on','stay')); runners.forEach(r=>setFrame(r,'idle')); }
 lanes.forEach((l,i)=>l.addEventListener('click',()=>{
  if(R.phase!=='bet') return;
  stopNag();
  R.bet=i; lanes.forEach(x=>x.classList.toggle('bet',x===l));
  // the fellow you bet on hops
  if(!reduce) hop(runners[i],()=>alive()&&R.phase==='bet');
  msg.innerHTML=raceMsg(R.metric,`YOUR BET: <b>${esc(DOOR_SHORT[i])}</b> · ${esc(meta[families[i]].name.toUpperCase())} — PRESS START`,RACE_EXPLAIN[R.metric]);
  go.disabled=false;
 }));
 startNag();
 go.addEventListener('click',()=>{
  if(R.phase==='bet'){ if(R.bet==null) return; lanes.forEach(l=>{l.classList.add('locked'); l.setAttribute('aria-disabled','true'); l.tabIndex=-1;}); start(); }
  else if(R.phase==='done') enterBet('openings');   // PLAY AGAIN: back to betting
 });
 // back to the betting stage for a round: runners walk back to the start line, the old bet is cleared, the top says what this round measures
 function enterBet(metric){
  R.metric=metric; R.bet=null; R.phase='bet'; count.textContent='';
  rule.textContent=RACE_RULE[metric]; rule.classList.remove('flash'); void rule.offsetWidth; rule.classList.add('flash');
  runners.forEach(r=>{
   r.val.classList.remove('show'); r.lane.classList.remove('winner','bet','locked'); r.lane.removeAttribute('aria-disabled'); r.lane.removeAttribute('tabindex');
   if(!reduce&&r.x>0) r.el.animate([{transform:`translateX(${r.x}px)`},{transform:'translateX(0px)'}],{duration:560,easing:'steps(8)'});
   r.x=0; r.el.style.transform='translateX(0px)'; setFrame(r,'idle');
  });
  msg.innerHTML=raceBetMsg(metric);
  go.textContent='START THE RACE ▶'; go.disabled=true;
  startNag();
 }
 function start(){
  R.phase='racing'; go.disabled=true;
  const res=results(R.metric);
  msg.innerHTML=raceMsg(R.metric,`YOUR BET: <b>${esc(DOOR_SHORT[R.bet])}</b> · ON YOUR MARKS…`,RACE_EXPLAIN[R.metric]);
  const steps=reduce?[]:['3','2','1'];
  let k=0;
  const tick=()=>{ if(!alive()) return;
   if(k<steps.length){ show(steps[k++]); setTimeout(tick,520); return; }
   if(!reduce){ show('GO!'); setTimeout(()=>{ if(alive()&&count.textContent==='GO!') count.textContent=''; },600); }
   run(res);
  };
  tick();
 }
 function run(res){
  const T=reduce?700:4600, trackW=runners[0].lane.querySelector('.rl-track').clientWidth, span=Math.max(40,trackW-RACE_SZ-22);
  // where each runner stops when the leader reaches 2035: distance ∝ its value (D3 linear scale, the leader = the full track)
  const x=d3.scaleLinear().domain([0,res.max]).range([0,span]);
  const runnerSel=d3.selectAll(runners.map(r=>r.el));
  const tm=d3.timer(el=>{ if(!alive()){ tm.stop(); return; }
   const u=Math.min(1,el/T);
   runners.forEach((r,i)=>{ const ratio=res.vals[i]/res.max; r.x=x(res.vals[i])*u;
    // faster runners also cycle their run frames faster
    if(ratio<0.005) setFrame(r,'idle'); else { const per=Math.min(320,Math.max(100,110/ratio)); setFrame(r,['run1','run2','run3'][Math.floor(el/per+i)%3]); } });
   runnerSel.style('transform',(_,i)=>`translateX(${runners[i].x}px)`);
   if(u>=1){ tm.stop(); finish(res,trackW); }
  });
 }
 function finish(res,trackW){
  // Order at the finish line: the winner hops → NAILED IT! / SO CLOSE! / SURPRISE! together with the red result banner (top left)
  // → once the big text clears, the result boxes beside every runner and the winner's red lane outline appear, and the
  // buttons come back.
  const w=res.order[0], fmt=RACE_FMT[R.metric], S=i=>esc(DOOR_SHORT[i]), metric=R.metric;
  runners.forEach((r,i)=>{
   setFrame(r,'idle');
   const p=res.vals[i]/res.max;
   r.val.innerHTML=`<b>#${res.rank(i)}</b>${fmt(res.vals[i])}`;
   // label after the runner, or in front of it when the runner is close to the finish line
   if(p>0.72){ r.val.style.left='auto'; r.val.style.right=(trackW-r.x+8)+'px'; } else { r.val.style.right='auto'; r.val.style.left=(r.x+RACE_SZ+8)+'px'; }
  });
  const win=runners[w]; setFrame(win,'jump');
  win.img.animate([{transform:'translateY(0)'},{transform:'translateY(-24px)'},{transform:'translateY(0)'}],{duration:440,easing:'ease-out'});
  setTimeout(()=>{ if(!alive())return; setFrame(win,'land2'); setTimeout(()=>{ if(alive()) setFrame(win,'idle'); },200); },440);
  const betLine=R.bet===w?'YOUR BET WON!':`YOUR BET ${S(R.bet)}: #${res.rank(R.bet)}`;
  const top='★ FINISH ★', line1=`${S(w)} HAS THE MOST OPENINGS · ${fmt(res.vals[w])} JOBS A YEAR`, line2=betLine;
  const showResults=()=>{ if(!alive()) return;
   R.phase='done';
   runners.forEach((r,i)=>setTimeout(()=>{ if(alive()) r.val.classList.add('show'); },140*(res.rank(i)-1)));
   win.lane.classList.add('winner');
   go.textContent='PLAY AGAIN ▶';
   go.disabled=false;
   // Next appears once the race has been run
   if(next&&next.hidden){ next.hidden=false; next.animate([{opacity:0},{opacity:1}],{duration:300,easing:'steps(3)'}); }
  };
  // The bet's result in the countdown's big text, by the bet's rank: #1 NAILED IT!, #2 SO CLOSE!, #3–6 SURPRISE!
  // (no "you lose": a career that is not #1 still opens doors). The red result banner shows at the same moment; the
  // boxes beside the runners follow once the big text has cleared.
  const br=res.rank(R.bet), t=br===1?'NAILED IT!':br===2?'SO CLOSE!':'SURPRISE!';
  // shown the moment the winner hops at the finish line
  show(t,br===1?'win':br===2?'close':'surprise');
  msg.innerHTML=`<div class="race-banner"><div class="rb-top">${top}</div><div class="rb-line">${line1}</div><div class="rb-line">${line2}</div></div>`;
  setTimeout(()=>{ if(!alive()) return; if(count.textContent===t) count.textContent=''; showResults(); },1100);
 }
}

/* ---------- Page: Which door stays open in 2035? (openings slope chart + alluvial flow) ---------- */
const DOOR={W:1060,H:680,xL:300,xR:740,barW:30,barH:70,top:80,bottom:70,gap:14};   // barH: every career's bar is this tall
// One fixed view: both columns rank the careers by the same BLS measure — annual job openings per 1,000 jobs —
// left for the past ten years (2016–26, ending now), right for the next ten (2025–35).
// Left data: BLS Employment Projections 2016–26, Table 1.10 (bls.gov/emp/data/projections-archive.htm):
// [code, title, 2016 employment (thousands), occupational openings 2016–26 annual average (thousands)].
// That release used the 2010 SOC: data scientists, database architects and software QA testers were not yet separate
// occupations, so Data Science = operations research analysts + statisticians + math science "all other",
// Data Eng = database administrators, Software = programmers + application and systems software developers.
const BLS_2016_26={
 'Data Science & Analytics':[['15-2031','Operations research analysts',114.0,10.7],['15-2041','Statisticians',37.2,4.4],['15-2099','Mathematical science occupations, all other',2.2,0.2]],
 'AI & Machine Learning':[['15-1111','Computer and information research scientists',27.9,2.5]],
 'Data Engineering & Architecture':[['15-1141','Database administrators',119.5,9.3]],
 'Software Engineering':[['15-1131','Computer programmers',294.9,15.7],['15-1132','Software developers, applications',831.3,85.9],['15-1133','Software developers, systems software',425.0,33.0]],
 'Systems, Cloud & Security':[['15-1121','Computer systems analysts',600.5,45.2],['15-1122','Information security analysts',100.0,10.4],['15-1143','Computer network architects',162.7,11.7],['15-1142','Network and computer systems administrators',391.3,27.0]],
 'Data & Technology Management':[['11-3021','Computer and information systems managers',367.6,32.5]]
};
const DOOR_PAST={label:'OPENINGS PER 1,000 JOBS (2016–26)',val:f=>{const o=BLS_2016_26[f]; return o.reduce((s,x)=>s+x[3],0)/o.reduce((s,x)=>s+x[2],0)*1000;},fmt:v=>v.toFixed(0)+' per 1,000'};
const DOOR_SHORT=['DATA SCIENCE','AI & ML','DATA ENG','SOFTWARE','CLOUD & SEC','MANAGEMENT'];
const DOOR_METRICS={
 openings:{label:'OPENINGS PER 1,000 JOBS (2025–35)',val:f=>DATA.blsFamily[f].openingsPer1000,fmt:v=>v.toFixed(0)+' per 1,000'}
};
function doorLayout(arr,top,bottom,gap){const tot=arr.reduce((s,a)=>s+a.h,0)+gap*(arr.length-1); let y=top+(bottom-top-tot)/2; arr.forEach(a=>{a.y=y; y+=a.h+gap;}); return arr;}
function doorFlowSvg(){
 const {W,H,xL,xR,barW,barH,top,bottom,gap}=DOOR; const M=DOOR_METRICS.openings; const ML=DOOR_PAST;
 const L=doorLayout(families.map((f,i)=>({i,f,v:ML.val(f),h:barH})).sort((a,b)=>b.v-a.v),top,H-bottom,gap);
 const R=doorLayout(families.map((f,i)=>({i,f,v:M.val(f),h:barH})).sort((a,b)=>b.v-a.v),top,H-bottom,gap);
 const svg=d3.create('svg').attr('class','door-svg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet');
 // grouped so the entrance can show them in order: fellows run in first, then labels, bars, ribbons (see runDoorFellows)
 // a ribbon joins a career's left bar to its right bar: top edge curve, down the right bar, bottom edge curve back (d3.path)
 const x0=xL+barW, x1=xR, c=(x0+x1)/2;
 const ribbon=({l,r})=>{ const p=d3.path(); p.moveTo(x0,l.y); p.bezierCurveTo(c,l.y,c,r.y,x1,r.y); p.lineTo(x1,r.y+r.h); p.bezierCurveTo(c,r.y+r.h,c,l.y+l.h,x0,l.y+l.h); p.closePath(); return p.toString(); };
 svg.append('g').attr('class','door-ribbons').selectAll('path').data(families.map((f,i)=>({f,i,l:L.find(a=>a.i===i),r:R.find(a=>a.i===i)}))).join('path')
  .attr('class','door-ribbon').attr('data-door',d=>d.i).attr('d',ribbon).style('--c',d=>careerColor(d.f))
  .append('title').text(d=>`${shortName[d.f]}: openings rank #${L.indexOf(d.l)+1} in 2016–26 → #${R.indexOf(d.r)+1} in 2025–35`);
 // every bar has the same height (it does not show how many jobs a career has), split by dashed lines into its
 // occupations, each segment as tall as its share of the career's jobs; the bar and the segments carry their own tooltips
 const barsG=svg.append('g').attr('class','door-bars');
 const bars=(arr,x,key)=>{arr.forEach(a=>{const occ=DATA.blsFamily[a.f].occupations; const tot=occ.reduce((s,o)=>s+o[key],0)||1; let y=a.y;
   barsG.append('rect').attr('class','door-bar').attr('data-door',a.i).attr('x',x).attr('y',a.y).attr('width',barW).attr('height',a.h).attr('fill',careerColor(a.f)).attr('stroke','#2b2140').attr('stroke-width',3)
    .append('title').text(`${shortName[a.f]} · ${(a.h?Math.round((key==='employment'?DATA.blsFamily[a.f].employment:DATA.blsFamily[a.f].employment2035)/1000):0)}k jobs`);
   occ.forEach((o,k)=>{const h=a.h*o[key]/tot;
    if(k>0) barsG.append('line').attr('x1',x).attr('y1',y.toFixed(1)).attr('x2',x+barW).attr('y2',y.toFixed(1)).attr('stroke','#2b2140').attr('stroke-width',1.5).attr('stroke-dasharray','2 2');
    barsG.append('rect').attr('class','door-bar-seg').attr('data-door',a.i).attr('x',x).attr('y',y.toFixed(1)).attr('width',barW).attr('height',h.toFixed(1)).attr('fill','transparent')
     .append('title').text(`${o.name} · ${Math.round(o[key]/1000)}k · ${o.growth>=0?'+':''}${o.growth}%`); y+=h;});});};
 bars(L,xL,'employment'); bars(R,xR,'employmentFuture');
 // each career is marked by its pixel fellow (the same sprites as the race page), facing the ribbons; right-column fellows are
 // mirrored. One face per career and column (D3 data join): tooltip, fellow, rank + name and value.
 const SZ=56;
 const faces=(arr,side,M0,period)=>svg.selectAll(null).data(arr).join('g').attr('class','door-face').attr('data-door',a=>a.i).each(function(a,rank){
  const g=d3.select(this), cy=a.y+a.h/2, px=side==='L'?xL-40:xR+barW+40, k=meta[a.f].key, tx=side==='L'?px-34:px+34, anchor=side==='L'?'end':null;
  g.append('title').text(`${shortName[a.f]} · ${period}: about ${Math.round(a.v)} job openings a year for every 1,000 jobs — roughly 1 in ${Math.round(1000/a.v)}`);
  g.append('g').attr('class','door-fellow').attr('data-side',side).attr('data-key',k).attr('data-px',px).attr('data-rank',rank)
   .append('image').attr('href',`assets/fellows/${k}-idle.webp`).attr('x',px-SZ/2).attr('y',(cy-SZ/2).toFixed(1)).attr('width',SZ).attr('height',SZ)
   .attr('transform',side==='R'?`matrix(-1 0 0 1 ${2*px} 0)`:null);
  const t=g.append('g').attr('class','door-txt');
  t.append('text').attr('x',tx).attr('y',cy-4).attr('text-anchor',anchor).attr('class','pf door-big').text(`#${rank+1} ${DOOR_SHORT[a.i]}`);
  t.append('text').attr('x',tx).attr('y',cy+20).attr('text-anchor',anchor).attr('class','door-val').text(M0.fmt(a.v)); });
 faces(L,'L',ML,'past 10 years (2016–26)'); faces(R,'R',M,'next 10 years (2025–35)');
 const head=svg.append('g').attr('class','door-head');
 [[xL,'PAST 10 YEARS · 2016–26','OPENINGS A YEAR PER 1,000 JOBS'],[xR,'NEXT 10 YEARS · 2025–35','OPENINGS A YEAR PER 1,000 JOBS']].forEach(([x,a,b])=>{
  head.append('text').attr('x',x+barW/2).attr('y',top-46).attr('text-anchor','middle').attr('class','pf').style('font-size','13px').text(a);
  head.append('text').attr('x',x+barW/2).attr('y',top-26).attr('text-anchor','middle').attr('class','lbl door-sub').text(b); });
 return d3Slot(svg);
}
// Left panel: the ribbons made concrete — a slope chart of the actual values. Left axis = past 10 years (2016–26),
// right axis = next 10 years (2025–35); each career is a line from its past value to its next value, in its ribbon colour.
// Value labels are nudged apart where careers sit close together.
function doorOpenSvg(){
 const W=460,H=680,xa=92,xb=262,yt=168,yb=588,lo=45,hiV=105;
 const y=d3.scaleLinear().domain([lo,hiV]).range([yb,yt]);   // openings per 1,000 jobs → height
 const P=DOOR_PAST, N=DOOR_METRICS.openings;
 const rows=families.map((f,i)=>({i,f,p:Math.round(P.val(f)),n:Math.round(N.val(f))}));
 const spread=(arr,gap)=>{const a=arr.map(o=>({...o})).sort((p,q)=>p.y-q.y); for(let k=1;k<a.length;k++) if(a[k].y<a[k-1].y+gap) a[k].y=a[k-1].y+gap; const over=a[a.length-1].y-(yb+10); if(over>0) a.forEach(o=>o.y-=over); return a.reduce((m,o)=>(m[o.i]=o.y,m),{});};
 const yl=spread(rows.map(r=>({i:r.i,y:y(r.p)})),24), yr=spread(rows.map(r=>({i:r.i,y:y(r.n)})),24);
 const svg=d3.create('svg').attr('class','door-svg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet');
 const label=(x,yy,cls,css,txt,anchor='middle')=>svg.append('text').attr('x',x).attr('y',yy).attr('text-anchor',anchor).attr('class',cls).attr('style',css).text(txt);
 label(W/2,36,'pf','font-size:17px','JOB OPENINGS EACH YEAR');
 label(W/2,62,'lbl','font-size:13px','FOR EVERY 1,000 JOBS · HOVER OR CLICK A LINE');
 label(W/2,86,'lbl','font-size:13px;fill:#2b2140','E.G. 100 = 1 IN 10 JOBS OPENS UP EACH YEAR');
 [[xa,'PAST 10 YRS','2016–26'],[xb,'NEXT 10 YRS','2025–35']].forEach(([x,a,b])=>{
  label(x,yt-50,'pf','font-size:12px',a); label(x,yt-31,'lbl','font-size:13px',b);
  svg.append('line').attr('x1',x).attr('y1',yt-20).attr('x2',x).attr('y2',yb+20).attr('stroke','#2b2140').attr('stroke-width',2).attr('stroke-dasharray','3 5').attr('opacity','.45');});
 // one slope line per career (D3 data join): past value on the left axis, next value on the right
 svg.selectAll('g.door-pay').data(rows).join('g').attr('class','door-pay').attr('data-door',r=>r.i).each(function(r){
  const g=d3.select(this), c=careerColor(r.f), y1=y(r.p).toFixed(1), y2=y(r.n).toFixed(1), d=r.n-r.p;
  const seg=()=>g.append('line').attr('x1',xa).attr('y1',y1).attr('x2',xb).attr('y2',y2);
  g.append('title').text(`${shortName[r.f]}: ${r.p} → ${r.n} openings a year per 1,000 jobs (${d>=0?'+':'−'}${Math.abs(d)})`);
  seg().attr('stroke','transparent').attr('stroke-width',18);
  seg().attr('stroke','#2b2140').attr('stroke-width',8).attr('stroke-linecap','square');
  seg().attr('stroke',c).attr('stroke-width',5).attr('stroke-linecap','square');
  g.append('rect').attr('x',xa-7).attr('y',y1-7).attr('width',14).attr('height',14).attr('fill',c).attr('stroke','#2b2140').attr('stroke-width',2.5);
  g.append('rect').attr('x',xb-7).attr('y',y2-7).attr('width',14).attr('height',14).attr('fill',c).attr('stroke','#2b2140').attr('stroke-width',2.5);
  g.append('text').attr('x',xa-14).attr('y',(yl[r.i]+7).toFixed(1)).attr('text-anchor','end').style('font-size','23px').text(r.p);
  g.append('text').attr('x',xb+14).attr('y',(yr[r.i]+7).toFixed(1)).style('font-size','23px').text(r.n);
  g.append('text').attr('x',xb+46).attr('y',(yr[r.i]+6).toFixed(1)).attr('class','pf').style('font-size','11.5px').text(DOOR_SHORT[r.i]); });
 label(W/2,yb+44,'lbl','font-size:17px;fill:#2b2140','LINE GOES DOWN =');
 label(W/2,yb+68,'lbl','font-size:17px;fill:#2b2140','FEWER OPENINGS EACH YEAR');
 return d3Slot(svg);
}
function renderFlower(){
 return `<section class="page piles-page door-page door-intro door-locked"><h1 class="px-title">Which door stays open in 2035?</h1><div class="door-layout"><div class="door-left">${doorOpenSvg()}</div><div class="door-right" id="doorRight">${doorFlowSvg()}</div></div><div class="ridge-banner door-banner" id="doorBanner" hidden><span class="rb-top">★ PLOT TWIST ★</span><span class="rb-line" id="doorBannerText"></span></div>${nav()}</section>`;
}
function bindDoors(){
 const root=stage.querySelector('.door-page'); if(!root) return;
 const hi=i=>{ d3.select(root).selectAll('[data-door]').classed('dim',function(){ return i!=null&&+this.dataset.door!==i; }).classed('hi',function(){ return i!=null&&+this.dataset.door===i; }); };
 const home=families.indexOf(state.homeFamily||state.selectedFamily);   // the career picked on the cover (page 1)
 const alive=()=>document.body.contains(root);
 const bn=root.querySelector('#doorBanner'), bt=root.querySelector('#doorBannerText'), bTop=root.querySelector('#doorBanner .rb-top');
 // banner: what happened to the selected career's rank — remains at / rises to / drops to
 const L=families.map(f=>({f,v:DOOR_PAST.val(f)})).sort((a,b)=>b.v-a.v).map(x=>x.f), R=families.map(f=>({f,v:DOOR_METRICS.openings.val(f)})).sort((a,b)=>b.v-a.v).map(x=>x.f);
 const setBanner=i=>{ const f=families[i], was=L.indexOf(f)+1, now=R.indexOf(f)+1, name=DOOR_SHORT[i];
  if(bt) bt.textContent=now===was?`${name} REMAINS AT #${now}`:now<was?`${name} RISES FROM #${was} TO #${now}`:`${name} DROPS FROM #${was} TO #${now}`;
  if(bTop) bTop.textContent=now===was?'★ STEADY ★':'★ PLOT TWIST ★'; };
 // the highlighted career: the cover career at first, then whichever career the reader clicks. Hovering previews
 // another career; leaving goes back to the selected one. The banner always describes the selected career.
 let sel=null;
 // hover and click do nothing until the entrance is over (fellows in place and everything faded in), so moving the
 // mouse while the fellows run does not dim or highlight anything. `door-locked` (CSS pointer-events:none on both
 // charts) also keeps the native <title> tooltips from popping up over invisible bars/labels during the entrance.
 let ready=false;
 const select=i=>{ sel=i; hi(i); setBanner(i); if(bn) bn.hidden=false; };
 // mouseover (not mouseenter) so a cursor already resting on a career reacts as soon as it moves after the entrance
 d3.select(root).selectAll('.door-pay,.door-face,.door-ribbon,.door-bar,.door-bar-seg')
  .on('mouseover',function(){ if(ready) hi(+this.dataset.door); }).on('mouseleave',()=>{ if(ready) hi(sel); })
  .on('click',function(){ if(!ready) return; const i=+this.dataset.door; select(i); hopDoorFellows(root,i); });
 setBanner(home);
 // after the fellows have run in: labels, bars, ribbons and the left chart fade in (CSS, ~1.4s); then hover/click are
 // switched on, and a moment later the cover career is highlighted and the banner appears (unless already clicked)
 const reveal=()=>{ if(!alive()) return; root.classList.remove('door-intro');
  setTimeout(()=>{ if(alive()){ ready=true; root.classList.remove('door-locked'); } },1400);
  setTimeout(()=>{ if(alive()&&sel==null) select(home); },1700);
 };
 if(root.classList.contains('door-intro')) runDoorFellows(root,alive,reveal); else reveal();
}
// Clicking a career (its fellow, ribbon, bar or line on the left chart) makes its two fellows hop, left and right column.
function hopDoorFellows(root,i){
 root.querySelectorAll(`.door-face[data-door="${i}"] .door-fellow`).forEach(g=>{
  const img=g.querySelector('image'), key=g.dataset.key, src=fr=>`assets/fellows/${key}-${fr}.webp`;
  g.getAnimations().forEach(a=>a.cancel()); clearTimeout(g._hopT); clearTimeout(g._hopT2);
  img.setAttribute('href',src('jump'));
  g.animate([{transform:'translate(0px,0px)'},{transform:'translate(0px,-26px)',offset:.45},{transform:'translate(0px,0px)'}],{duration:460,easing:'ease-out'});
  g._hopT=setTimeout(()=>{ img.setAttribute('href',src('land2')); g._hopT2=setTimeout(()=>img.setAttribute('href',src('idle')),170); },440);
 });
}
// Entrance: the 12 fellows run in from the box edges (left column from the left, right column from the right, each on its
// own row) and stop at their rank, staggered by rank; then `done` reveals everything else.
function runDoorFellows(root,alive,done){
 const fellows=[...root.querySelectorAll('.door-fellow')];
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 if(reduce||!fellows.length){ fellows.forEach(el=>{el.style.visibility='visible';}); done(); return; }
 const SPEED=230;   // viewBox units per second
 const runs=fellows.map(el=>{const side=el.dataset.side, px=+el.dataset.px, rank=+el.dataset.rank, key=el.dataset.key;
  ['run1','run2','run3','land2'].forEach(fr=>{const im=new Image(); im.src=`assets/fellows/${key}-${fr}.webp`;});
  const dist=side==='L'?px+70:DOOR.W-px+70, start=side==='L'?-dist:dist;
  el.setAttribute('transform',`translate(${start},0)`); el.style.visibility='visible';
  return {el,img:el.querySelector('image'),key,start,delay:rank*110+(side==='R'?60:0),dur:dist/SPEED*1000*(0.92+seeded(rank*7+(side==='R'?3:0))*0.16),frame:'idle',landed:false};});
 const setFrame=(r,fr)=>{ if(r.frame!==fr){ r.frame=fr; r.img.setAttribute('href',`assets/fellows/${r.key}-${fr}.webp`); } };
 // constant running speed, easing off over the last stretch
 const ease=u=>u<0.85?u/0.85*0.92:0.92+0.08*(1-Math.pow(1-(u-0.85)/0.15,2));
 const total=Math.max(...runs.map(r=>r.delay+r.dur));
 const tm=d3.timer(el=>{ if(!alive()){ tm.stop(); return; } const t=Math.max(0,el);
  runs.forEach((r,i)=>{ if(r.landed) return; const u=Math.min(1,Math.max(0,(t-r.delay)/r.dur));
   d3.select(r.el).attr('transform',`translate(${(r.start*(1-ease(u))).toFixed(1)},0)`);
   if(u>0&&u<1) setFrame(r,['run1','run2','run3'][Math.floor(t/100+i)%3]);
   else if(u>=1){ r.landed=true; setFrame(r,'land2'); setTimeout(()=>{ if(alive()) setFrame(r,'idle'); },160); } });
  if(t>=total){ tm.stop(); setTimeout(done,320); }
 });
}

/* ---------- Page: Which industry pays the most, year by year? (BLS OEWS industry galaxy) ---------- */
// Same galaxy as the earlier H-1B employer version, with industries (NAICS sectors) in place of employers.
// Data: window.OEWS_IND (data/oews-industry.js, built by data/build_oews_industry.py from BLS OEWS national
// industry-specific estimates, May 2015–May 2025; 2015–2020 use the closest older SOC codes, see the build script).
// One bubble = one industry × one career in one year:
// x = jobs (log), y = median annual wage. For careers made of several occupations the median is the job-weighted
// average of the BLS occupation medians (≈). Per career the same industries are shown in every year (galSet): only
// industries with BLS data (jobs and a median) in all 11 years 2015–2025, the GAL.top with the most jobs over those years.
// The internal names galEmployer / data-emp are kept from the employer version; they now hold a NAICS sector code.
const GAL={W:1060,H:680,x0:90,x1:1020,y0:600,y1:60,years:[2015,2016,2017,2018,2019,2020,2021,2022,2023,2024,2025],top:10};
const GAL_SHORT=['DATA SCIENCE','AI & ML','DATA ENG','SOFTWARE','CLOUD & SEC','MANAGEMENT'];
// short sector names for bubble labels, the list and the banner (tooltips and the pinned title use the longer OEWS_IND name)
const GAL_IND={'11':'Agriculture','21':'Mining','22':'Utilities','23':'Construction','31-33':'Manufacturing','42':'Wholesale','44-45':'Retail','48-49':'Transport','51':'Information','52':'Finance','53':'Real Estate','54':'Prof. Services','55':'Mgmt of Cos.','56':'Admin Support','61':'Education','62':'Health Care','71':'Arts & Rec.','72':'Hotels & Food','81':'Other Services','99':'Government'};
state.galYear=state.galYear||2025; state.galEmployer=state.galEmployer||null;
if(state.galCareer===undefined) state.galCareer=null;   // career filter: index into families, or null = all careers
function galShort(n){return GAL_IND[n]||(window.OEWS_IND&&OEWS_IND.sectors[n]&&OEWS_IND.sectors[n].short)||n}
function galLong(n){return (window.OEWS_IND&&OEWS_IND.sectors[n]&&OEWS_IND.sectors[n].short)||galShort(n)}
function galCell(y,n,k){const d=OEWS_IND.data[y], c=d&&d[n]&&d[n][families[k]]; return c&&c.emp>0&&c.median?c:null}
function galAll(y,k){return OEWS_IND.national[y][families[k]]}
// A career's industries, fixed across the years so no bubble pops in or out during PLAY: an industry BLS suppresses (or
// does not report) for that career in any year from 2015 to 2025 is left out entirely. Ranked by total jobs over the years.
let galSetCache=null;
function galSet(k){
 if(!galSetCache) galSetCache=families.map((f,i)=>Object.keys(OEWS_IND.data[GAL.years[GAL.years.length-1]])
  .filter(n=>GAL.years.every(y=>galCell(y,n,i)))
  .map(n=>({n,t:GAL.years.reduce((s,y)=>s+galCell(y,n,i).emp,0)})).sort((a,b)=>b.t-a.t).slice(0,GAL.top).map(o=>o.n));
 return galSetCache[k];
}
// allCareers: ignore the career filter (PLAY animates every career and only shows/hides them)
function galPoints(year,allCareers){const pts=[]; if(!window.OEWS_IND||!OEWS_IND.data[year]) return pts; families.forEach((f,k)=>{if(!allCareers&&state.galCareer!=null&&k!==state.galCareer) return; const all=galAll(year,k); galSet(k).map(n=>({n,c:galCell(year,n,k)})).filter(o=>o.c).sort((a,b)=>b.c.emp-a.c.emp).slice(0,GAL.top).forEach(({n,c})=>pts.push({id:('i'+k+'_'+n).replace(/[^a-z0-9_]/gi,'_'),e:n,s:galShort(n),m:c.median,c:c.emp,k,all:all.median,tot:all.emp}));}); return pts;}
// jobs axis: D3 log scale from ~32 jobs (10^1.5) to 1,000,000 (fewer than 30 jobs count as 30)
const galXScale=d3.scaleLog().domain([10**1.5,1e6]).range([GAL.x0,GAL.x1]);
function galX(c){ return galXScale(Math.max(30,c)); }
// wage axis $60k–$210k: the shown medians run from about $62k to $201k (2015–2025), so the top point nearly reaches the top
const galYScale=d3.scaleLinear().domain([60000,210000]).range([GAL.y0,GAL.y1]).clamp(true);
function galY(m){ return galYScale(m); }
// every dot is the same size: jobs are already shown by the x position, so a size encoding would only repeat it
function galR(){return 9}
function galaxySvg(){
 const {W,H,x0,x1,y0,y1}=GAL; const pts=galPoints(state.galYear); pts.forEach(p=>{p.x=galX(p.c);p.y=galY(p.m);p.r=galR(p.c)});
 const svg=d3.create('svg').attr('class','gal-svg').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet');
 const grid=sel=>sel.attr('stroke','#2b2140').attr('stroke-dasharray','3 5').attr('opacity','.22');
 [100,300,1000,3000,10000,30000,100000,300000].forEach(v=>{ grid(svg.append('line').attr('x1',galX(v)).attr('y1',y1).attr('x2',galX(v)).attr('y2',y0));
  svg.append('text').attr('x',galX(v)).attr('y',y0+26).attr('text-anchor','middle').text(v.toLocaleString()); });
 [80000,120000,160000,200000].forEach(v=>{ grid(svg.append('line').attr('x1',x0).attr('y1',galY(v)).attr('x2',x1).attr('y2',galY(v)));
  svg.append('text').attr('x',x0-10).attr('y',galY(v)+5).attr('text-anchor','end').text(money(v)); });
 svg.append('line').attr('x1',x0).attr('y1',y0).attr('x2',x1).attr('y2',y0).attr('stroke','#2b2140').attr('stroke-width',3);
 svg.append('line').attr('x1',x0).attr('y1',y0).attr('x2',x0).attr('y2',y1).attr('stroke','#2b2140').attr('stroke-width',3);
 // axis titles, same format: title + arrow (both arrows in one font), then the red note for that corner
 const ya=svg.append('text').attr('x',x0-60).attr('y',y1-20).attr('class','gal-axis').text('MEDIAN ANNUAL WAGE ');
 ya.append('tspan').attr('class','gal-arr').text('↑'); ya.append('tspan').attr('class','gal-quad').attr('dx',22).text('TOP-LEFT = PAYS A LOT, HIRES FEW');
 const xa=svg.append('text').attr('x',(x0+x1)/2).attr('y',y0+62).attr('text-anchor','middle').attr('class','gal-axis').text('JOBS IN THAT CAREER, ');
 xa.append('tspan').attr('class','gal-axis-year').text(state.galYear); xa.node().append(' (LOG SCALE) ');
 xa.append('tspan').attr('class','gal-arr').text('→'); xa.append('tspan').attr('class','gal-quad').attr('dx',22).text('BOTTOM-RIGHT = HIRES MANY, PAYS LESS');
 svg.append('text').attr('class','gal-yearbig').attr('x',x1-10).attr('y',y1+70).attr('text-anchor','end').text(state.galYear);   // the current year; PLAY swaps it for "2015 → 2016"…
 const byE={}; pts.forEach(p=>(byE[p.e]=byE[p.e]||[]).push(p));
 // an industry's bubbles are joined left to right by thin lines (one line per pair of neighbours)
 const links=[]; Object.values(byE).filter(a=>a.length>1).forEach(a=>{a.sort((p,q)=>p.x-q.x); for(let i=1;i<a.length;i++) links.push([a[i-1],a[i]]);});
 svg.selectAll('line.gal-link').data(links).join('line').attr('class','gal-link').attr('data-emp',([,b])=>b.e)
  .attr('x1',([a])=>a.x).attr('y1',([a])=>a.y).attr('x2',([,b])=>b.x).attr('y2',([,b])=>b.y);
 // one bubble per industry × career (big employers first, so small ones are drawn on top)
 svg.selectAll('g.gal-b').data(pts.slice().sort((a,b)=>b.c-a.c)).join('g').attr('class','gal-b')
  .attr('data-emp',p=>p.e).attr('data-k',p=>p.k).attr('data-id',p=>p.id).attr('data-m',p=>p.m).attr('data-c',p=>p.c).attr('data-all',p=>p.all).attr('data-tot',p=>p.tot).attr('data-s',p=>p.s)
  .append('circle').attr('cx',p=>p.x).attr('cy',p=>p.y).attr('r',p=>p.r).attr('fill',p=>careerColor(families[p.k]))
  .append('title').text(p=>`${galLong(p.e)} · ${GAL_SHORT[p.k]} · ≈${money(p.m)} · ${p.c.toLocaleString()} jobs`);
 // two label sets per bubble, both hidden by default, so only one industry's labels are ever visible together:
 // .gal-lab = industry name, shown while its industry is hovered; .gal-clab = career name, shown while its industry
 // is pinned (CSS .gal-pinned). Each set avoids collisions within its industry and falls back to the right of the bubble.
 const labels=[];
 const place=(a,txt,cls)=>{const placed=a.map(q=>({x:q.x-q.r,y:q.y-q.r,w:2*q.r,h:2*q.r}));   // the industry's own bubbles are obstacles too
  const fits=bx=>!placed.some(o=>!(bx.x+bx.w<o.x||o.x+o.w<bx.x||bx.y+bx.h<o.y||o.y+o.h<bx.y))&&bx.x>x0&&bx.x+bx.w<x1+36&&bx.y>y1-20&&bx.y+bx.h<y0;
  a.forEach(p=>{const s=txt(p), w=s.length*8.3+4,h=15; /* measured: the 12px pixel font is ~8.3 units per character */ const cands=[[p.x+p.r+4,p.y-6],[p.x-p.r-4-w,p.y-6],[p.x-w/2,p.y-p.r-17],[p.x-w/2,p.y+p.r+3],[p.x+p.r*.7+2,p.y-p.r*.7-15],[p.x+p.r*.7+2,p.y+p.r*.7],[p.x-p.r*.7-2-w,p.y-p.r*.7-15],[p.x-p.r*.7-2-w,p.y+p.r*.7]]; const [lx,ly]=cands.find(([cx,cy])=>fits({x:cx,y:cy,w,h}))||cands[0]; placed.push({x:lx,y:ly,w,h}); labels.push({cls,p,s,x:lx+2,y:ly+11});});};
 Object.values(byE).forEach(a=>{place(a,p=>p.s,'gal-lab'); place(a,p=>GAL_SHORT[p.k],'gal-clab');});
 svg.selectAll('text.gal-label').data(labels).join('text').attr('class',l=>l.cls).attr('data-emp',l=>l.p.e).attr('data-k',l=>l.p.k).attr('x',l=>l.x).attr('y',l=>l.y).text(l=>l.s);
 state._galByE=byE;
 return svg;
}
function galaxySide(){
 const y=state.galYear; const byE=state._galByE||{}; const sel=state.galEmployer&&byE[state.galEmployer]?state.galEmployer:null; const car=state.galCareer;
 // One panel for every state, so neither list ever disappears: career buttons filter the chart, industry buttons pin
 // an industry; both toggle off when clicked again. With an industry pinned, each career row shows that industry's
 // median next to the all-industry median (otherwise just the all-industry median).
 const careers=families.map((f,k)=>`<button class="gal-row gal-car${car===k?' on':''}" data-gal-career="${k}" style="border-left-color:${careerColor(f)}" title="${esc(shortName[f])}"><span>${GAL_SHORT[k]}</span></button>`).join('');
 // the industry list keeps its 2015 order in every year (careers in it, then 2015 jobs), so rows never swap places
 const ref=galGroup(galPoints(GAL.years[0])), jobs15=e=>(ref[e]||[]).reduce((s,p)=>s+p.c,0);
 const inds=Object.entries(byE).sort((a,b)=>b[1].length-a[1].length||jobs15(b[0])-jobs15(a[0]));
 return `<div class="px-side-title">Careers · ${y}</div><div class="game-stat small">Click a career to show only its dots.</div><div class="gal-list gal-cars">${careers}</div><div class="px-side-title gal-sub">Industries</div><div class="gal-list gal-inds">${inds.map(([e,a])=>`<button class="gal-row${sel===e?' on':''}" data-gal-emp="${esc(e)}"><span>${esc(galShort(e))}</span><span>${a.sort((p,q)=>p.k-q.k).map(p=>`<i style="background:${careerColor(families[p.k])}"></i>`).join('')}</span></button>`).join('')}</div><div class="game-stat small">Click an industry to pin it, again to unpin. ≈ = job-weighted median.</div>`;
}
function renderGalaxy(){
 if(!window.OEWS_IND) return `<section class="page piles-page"><h1 class="px-title">Which industry pays the most, year by year?</h1><div class="game-stat">data/oews-industry.js not loaded.</div>${nav()}</section>`;
 const chips=`<button data-gal-play class="gal-play">▶ PLAY</button>`+GAL.years.map(y=>`<button data-gal-year="${y}" class="${y===state.galYear?'active':''}">${y}</button>`).join('');
 return `<section class="page piles-page gal-page"><h1 class="px-title">Which industry pays the most, year by year?</h1><div class="piles-layout gal-layout"><div class="gal-main"><div class="gal-canvas" id="galCanvas">${d3Slot(galaxySvg())}<div class="gal-tip" id="galTip" hidden></div></div><div class="door-chips gal-chips">${chips}</div></div><aside class="px-side" id="galInfo">${galaxySide()}</aside></div>${nav()}</section>`;
}
// Tooltip for one bubble (static or moving): p = {e,k,m,c,all,tot}
function galTipHtml(p,year){const k=p.k, diff=p.m-p.all; return `<div class="gt-name" style="border-color:${careerColor(families[k])}">${esc(galLong(p.e))}</div><div class="gt-row"><span>career</span><b>${GAL_SHORT[k]} · ${year}</b></div><div class="gt-row"><span>median wage</span><b>≈${money(p.m)}</b></div><div class="gt-row"><span>vs all industries</span><b style="color:${diff>=0?'#2f8f5b':'#d9343b'}">${diff>=0?'+':'−'}${money(Math.abs(diff))}</b> <small>(all industries ≈${money(p.all)})</small></div><div class="gt-row"><span>jobs</span><b>${p.c.toLocaleString()}</b> <small>= ${(100*p.c/p.tot).toFixed(1)}% of ${p.tot.toLocaleString()} U.S. ${GAL_SHORT[k].toLowerCase()} jobs</small></div>`;}
function galGroup(pts){const byE={}; pts.forEach(p=>(byE[p.e]=byE[p.e]||[]).push(p)); return byE;}
// Interactions are the same with or without PLAY. Each one goes through a root.gal* function: when the chart is still,
// it toggles classes on the drawn bubbles (or redraws them); while PLAY runs, it updates the playback (root._play),
// which recomputes every moving bubble's classes (apply) and keeps playing.
//  - hover an industry (row or bubble): only its bubbles stay, joined by a line and labelled with their careers
//  - hover a career row: only that career's bubbles stay (preview of the filter)
//  - click a career: filter to it; click an industry (row or bubble): pin it; click again / the background: clear
//  - once filtered or pinned, hover only rings a bubble in red (focus), nothing disappears
function bindGalaxy(){
 const root=stage.querySelector('.gal-page'); if(!root) return; const svg=root.querySelector('.gal-svg');
 const selecting=()=>!!state.galEmployer||state.galCareer!=null;
 const R3=d3.select(root);
 const hi=e=>{ if(root._play){ root._play.hoverE=e; root._play.apply(); return; }
  R3.selectAll('[data-emp]').classed('dim',function(){ return e!=null&&this.dataset.emp!==e; }).classed('hi',function(){ return e!=null&&this.dataset.emp===e; }); };
 const focus=(e,k)=>{ if(root._play){ root._play.focusE=e; root._play.focusK=k; root._play.apply(); return; }
  R3.selectAll('.gal-b,.gal-lab,.gal-clab').classed('focus',function(){ return (e!=null||k!=null)&&(e==null||this.dataset.emp===e)&&(k==null||+this.dataset.k===k); }); };
 const careerPreview=k=>{ if(root._play){ root._play.hoverK=k; root._play.apply(); return; }
  R3.selectAll('.gal-b,.gal-lab,.gal-clab').classed('dim',function(){ return k!=null&&+this.dataset.k!==k; });
  R3.selectAll('.gal-link').classed('dim',k!=null); };
 const refreshSide=()=>{ state._galByE=galGroup(galPoints(state.galYear)); root.querySelector('#galInfo').innerHTML=galaxySide(); bindGalaxySide(root); };
 const pin=e=>{ const P=root._play;
  if(P){ state.galEmployer=e; if(e) state.galCareer=null; P.hoverE=P.hoverK=P.focusE=P.focusK=null; P.apply(); refreshSide(); return; }
  if(e&&state.galCareer!=null){ state.galCareer=null; state.galEmployer=e; root.galRerender(); return; }
  focus(null,null); state.galEmployer=e; hi(e); refreshSide(); };
 const filter=k=>{ state.galCareer=k; if(k!=null) state.galEmployer=null; const P=root._play;
  if(P){ P.hoverE=P.hoverK=P.focusE=P.focusK=null; P.apply(); refreshSide(); return; }
  root.galRerender(); };
 Object.assign(root,{galHi:hi,galFocus:focus,galCareerPreview:careerPreview,galPin:pin,galFilter:filter});
 const tip=root.querySelector('#galTip'), cv=root.querySelector('#galCanvas');
 const moveTip=ev=>{const r=cv.getBoundingClientRect(); const k=stageScale(); let x=(ev.clientX-r.left)/k+16, y=(ev.clientY-r.top)/k-10; if(x+300>r.width/k) x-=330; if(y+130>r.height/k) y-=120; tip.style.left=x+'px'; tip.style.top=y+'px';};
 const showTip=(p,ev)=>{ tip.innerHTML=galTipHtml(p,state.galYear); tip.hidden=false; moveTip(ev); };
 if(!root._play){
  // each bubble's datum is its point {e,k,m,c,all,tot,…} (galaxySvg)
  d3.select(svg).selectAll('.gal-b')
   .on('mouseenter',(ev,p)=>{ if(selecting()) focus(p.e,p.k); else hi(p.e); showTip(p,ev); })
   .on('mousemove',moveTip)
   .on('mouseleave',()=>{ if(selecting()) focus(null,null); else hi(null); tip.hidden=true; })
   .on('click',(ev,p)=>{ ev.stopPropagation(); pin(state.galEmployer===p.e?null:p.e); });
  d3.select(svg).on('click',()=>root.galPin(null));
 }
 // PLAY / STOP (bound once per page; bindGalaxy runs again after every redraw)
 const pb=root.querySelector('[data-gal-play]');
 const stopPlay=()=>{ const P=root._play; if(!P) return; P.timer.stop(); const Y=GAL.years, yEnd=Y[Math.min(Y.length-1,Math.round(P.t))];
  root._play=null; pb.textContent='▶ PLAY'; tip.hidden=true; state.galYear=yEnd;
  root.querySelector('.gal-svg').replaceWith(galaxySvg().node());
  const yb=root.querySelector('.gal-svg .gal-yearbig'); if(yb) yb.animate([{opacity:0},{opacity:1}],{duration:900,easing:'ease-out'});
  root.querySelectorAll('[data-gal-year]').forEach(x=>x.classList.toggle('active',+x.dataset.galYear===yEnd));
  root.querySelector('#galInfo').innerHTML=galaxySide(); bindGalaxy(); };
 // faded: the big year label has already faded out (PLAY from 2025 fades it while the dots glide back to 2015)
 const startPlay=(faded=false)=>{
  pb.textContent='■ STOP'; tip.hidden=true;
  const Y=GAL.years;
  // every career is animated, whatever the filter, so filtering during PLAY only shows/hides bubbles
  const P=Y.map(y=>{const m={}; galPoints(y,true).forEach(p=>{p.x=galX(p.c);p.y=galY(p.m);p.r=galR(p.c); m[p.id]=p}); return m;});
  const ids=[...new Set(P.flatMap(m=>Object.keys(m)))];
  const svgSel=d3.select(root.querySelector('.gal-svg')); svgSel.selectAll('.gal-b,.gal-lab,.gal-clab,.gal-link').remove();
  const link=svgSel.append('polyline').attr('class','gal-link gal-plink hi').style('display','none').node();   // the highlighted industry's line, under the bubbles
  const layer=svgSel.append('g');
  // the big label at the top right: the still chart's year makes way for the step being played ("2015 → 2016"), fading in
  let yearTag=svgSel.select('.gal-yearbig').node(); if(!yearTag) yearTag=svgSel.append('text').attr('class','gal-yearbig').attr('x',GAL.x1-10).attr('y',GAL.y1+70).attr('text-anchor','end').node();
  const i0=Y.indexOf(state.galYear);
  const play={t:i0<0||i0>=Y.length-1?0:i0, timer:null, nodes:{}, hoverE:null, hoverK:null, focusE:null, focusK:null, tipId:null, linkE:null};
  // first the still chart's year fades out while the bubbles hold still (play.hold); then the step label ("2021 → 2022")
  // fades in and the bubbles start moving, so the label always matches what is drawn
  const OUT=faded?0:500; play.hold=true;
  if(!faded){ yearTag.getAnimations().forEach(a=>a.cancel()); yearTag.animate([{opacity:1},{opacity:0}],{duration:OUT,easing:'ease-in',fill:'forwards'}); }
  setTimeout(()=>{ if(root._play!==play||!document.body.contains(root)) return;
   yearTag.getAnimations().forEach(a=>a.cancel()); yearTag.textContent=Y[Math.floor(play.t)]+' → '+Y[Math.floor(play.t)+1];
   yearTag.animate([{opacity:0},{opacity:1}],{duration:900,easing:'ease-out'});
   last=performance.now(); play.hold=false; },OUT);
  const cur=id=>P[Math.max(0,Y.indexOf(state.galYear))][id];
  // one moving bubble per industry × career (a D3 data join; each node's datum n keeps its live position)
  const moving=layer.selectAll('g.gal-b').data(ids.map(id=>{const any=P.find(m=>m[id])[id]; return {id,e:any.e,k:any.k,s:any.s,x:0,y:0};})).join(enter=>{
   const g=enter.append('g').attr('class','gal-b').attr('data-emp',n=>n.e).attr('data-k',n=>n.k).attr('data-id',n=>n.id);
   g.append('circle').attr('fill',n=>careerColor(families[n.k]));
   g.append('text').attr('class','gal-lab').attr('data-emp',n=>n.e).attr('data-k',n=>n.k).text(n=>n.s);
   g.append('text').attr('class','gal-clab').attr('data-emp',n=>n.e).attr('data-k',n=>n.k).text(n=>GAL_SHORT[n.k]);
   return g; })
   .on('mouseenter',(ev,n)=>{ if(selecting()) focus(n.e,n.k); else hi(n.e); play.tipId=n.id; const p=cur(n.id); if(p) showTip(p,ev); })
   .on('mousemove',moveTip)
   .on('mouseleave',()=>{ if(selecting()) focus(null,null); else hi(null); play.tipId=null; tip.hidden=true; })
   .on('click',(ev,n)=>{ ev.stopPropagation(); pin(state.galEmployer===n.e?null:n.e); });
  moving.each(function(n){ n.g=this; play.nodes[n.id]=n; });
  // which bubbles stay / are highlighted / ringed, from the filter, the pin and what is hovered
  play.apply=()=>{ const E=state.galEmployer, K=state.galCareer, sel=!!E||K!=null, {hoverE:hE,hoverK:hK,focusE:fE,focusK:fK}=play;
   root.classList.toggle('gal-pinned',!!E);
   ids.forEach(id=>{const n=play.nodes[id];
    n.gone=(K!=null&&n.k!==K)||(!!E&&n.e!==E)||(!sel&&hK!=null&&n.k!==hK)||(!sel&&hE!=null&&n.e!==hE);
    n.lit=(!!E&&n.e===E)||(!sel&&hE!=null&&n.e===hE);
    n.ring=sel&&(fE!=null||fK!=null)&&(fE==null||n.e===fE)&&(fK==null||n.k===fK);});
   const flag=s=>s.classed('dim',n=>n.gone).classed('hi',n=>n.lit).classed('focus',n=>n.ring);
   flag(moving); flag(moving.selectAll('text'));   // the bubble and its two labels share the datum n
   play.linkE=E||(sel?null:hE); };
  const drawLink=()=>{ const ns=play.linkE?ids.map(id=>play.nodes[id]).filter(n=>n.e===play.linkE&&!n.g.classList.contains('dim')).sort((a,b)=>a.x-b.x):[];
   if(ns.length<2){ d3.select(link).style('display','none'); return; } d3.select(link).style('display','').attr('points',ns.map(n=>n.x.toFixed(1)+','+n.y.toFixed(1)).join(' ')); };
  root._play=play; play.apply(); svgSel.on('click.play',()=>{ if(root._play===play) pin(null); });
  const PER=1200; let last=performance.now();
  // dt is clamped at 0: the first frame's time can be slightly earlier than `last`, which would push t below 0
  const frame=now=>{ if(!document.body.contains(root)||root._play!==play){ play.timer.stop(); return; } const dt=Math.max(0,now-last); last=now; let t=play.t+(play.hold?0:dt/PER);
   const end=t>=Y.length-1; if(end) t=Y.length-1; play.t=t; const i=Math.min(Y.length-2,Math.floor(t)), f=Math.min(1,t-i), A=P[i], B=P[i+1];
   // each bubble glides in a straight line from year i to year i+1 (a bubble missing in one of the two years stays put)
   ids.forEach(id=>{const a=A[id]||B[id], b=B[id]||A[id], n=play.nodes[id]; n.hide=!a; if(!a) return;
    n.x=d3.interpolateNumber(a.x,b.x)(f); n.y=d3.interpolateNumber(a.y,b.y)(f); n.r=d3.interpolateNumber(a.r,b.r)(f);});
   moving.style('display',n=>n.hide?'none':'');
   const shown=moving.filter(n=>!n.hide);
   shown.select('circle').attr('cx',n=>n.x).attr('cy',n=>n.y).attr('r',n=>n.r);
   shown.selectAll('text').attr('x',n=>n.x+n.r+4).attr('y',n=>n.y+4);
   drawLink();
   const yShow=Y[Math.min(Y.length-1,Math.round(t))]; if(!play.hold) yearTag.textContent=Y[i]+' → '+Y[i+1];
   if(yShow!==state.galYear){ state.galYear=yShow; root.querySelectorAll('[data-gal-year]').forEach(x=>x.classList.toggle('active',+x.dataset.galYear===yShow));
    // the year in the x-axis title and the career medians follow the playback (rows are updated in place, so hover keeps working)
    svgSel.select('.gal-axis-year').text(yShow);
    const st=root.querySelector('#galInfo .px-side-title'); if(st) st.textContent='Careers · '+yShow;
    if(play.tipId&&!tip.hidden){ const p=cur(play.tipId); if(p) tip.innerHTML=galTipHtml(p,yShow); } }
   // at the end ("2024 → 2025" fully drawn) the label fades out, then the still chart returns with its year fading in
   if(end){ play.timer.stop(); yearTag.animate([{opacity:1},{opacity:0}],{duration:900,easing:'ease-in',fill:'forwards'}).finished.then(()=>{ if(root._play===play) stopPlay(); },()=>{}); return; } };
  play.timer=d3.timer(()=>frame(d3.now())); };
 // go to another year: the chart is redrawn for that year and every dot glides from where it was to its new place
 // (a dot that was not there fades in). Used by the year buttons, and by PLAY when it has to go back to 2015 first.
 const GLIDE=600;
 const goYear=y=>{ if(y===state.galYear) return; const svg=root.querySelector('.gal-svg'); const old={}; svg.querySelectorAll('.gal-b').forEach(b=>{const c=b.querySelector('circle'); old[b.dataset.id]=[+c.getAttribute('cx'),+c.getAttribute('cy')]}); state.galYear=y; const nu=galaxySvg().node(); svg.replaceWith(nu); nu.querySelectorAll('.gal-b').forEach(b=>{const o=old[b.dataset.id]; const c=b.querySelector('circle'); if(o){const dx=o[0]-c.getAttribute('cx'),dy=o[1]-c.getAttribute('cy'); b.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:'none'}],{duration:GLIDE,easing:'cubic-bezier(.3,.8,.4,1)'});} else b.animate([{opacity:0},{opacity:1}],{duration:500});}); root.querySelectorAll('[data-gal-year]').forEach(x=>x.classList.toggle('active',+x.dataset.galYear===y)); if(state.galEmployer&&!state._galByE[state.galEmployer]) state.galEmployer=null; root.querySelector('#galInfo').innerHTML=galaxySide(); bindGalaxy(); };
 // PLAY from the last year (2025): the dots first glide back to 2015, the same move as clicking 2015, then the years play.
 // Pressing the button (now STOP) or a year during that glide cancels the playback.
 const yearLabel=()=>root.querySelector('.gal-svg .gal-yearbig');
 // cancelled during the glide: the big label comes back, showing the year the chart is now at
 const cancelWait=()=>{ if(!root._playWait) return false; clearTimeout(root._playWait); root._playWait=null; pb.textContent='▶ PLAY';
  const yb=yearLabel(); if(yb){ yb.getAnimations().forEach(a=>a.cancel()); yb.textContent=state.galYear; yb.animate([{opacity:0},{opacity:1}],{duration:900,easing:'ease-out'}); }
  return true; };
 if(!root.dataset.galPlayBound){ root.dataset.galPlayBound=1; pb.addEventListener('click',()=>{
   if(cancelWait()) return;
   if(root._play){ stopPlay(); return; }
   const Y=GAL.years, i0=Y.indexOf(state.galYear), from=state.galYear;
   if(i0<0||i0>=Y.length-1){ pb.textContent='■ STOP'; tip.hidden=true; goYear(Y[0]);
    // while the dots glide back, the big label keeps the year they left (2025) and fades out with the glide;
    // the playback then fades in "2015 → 2016" and starts moving
    const yb=yearLabel(); if(yb){ yb.textContent=from; yb.animate([{opacity:1},{opacity:0}],{duration:GLIDE,easing:'ease-in',fill:'forwards'}); }
    root._playWait=setTimeout(()=>{ root._playWait=null; if(document.body.contains(root)) startPlay(true); },GLIDE); }
   else startPlay(); }); }
 if(!root.dataset.galChips){ root.dataset.galChips=1; root.querySelectorAll('[data-gal-year]').forEach(btn=>btn.addEventListener('click',()=>{const y=+btn.dataset.galYear;
   cancelWait();
   if(root._play) stopPlay();   // a year button stops PLAY, then jumps to that year
   goYear(y); })); }
 // redraw the chart and the side panel after the career filter changes (bindGalaxy rebinds the new svg and panel)
 root.galRerender=()=>{root.querySelector('.gal-svg').replaceWith(galaxySvg().node()); if(state.galEmployer&&!state._galByE[state.galEmployer]) state.galEmployer=null; tip.hidden=true; root.querySelector('#galInfo').innerHTML=galaxySide(); bindGalaxy();};
 bindGalaxySide(root); if(!root._play&&state.galEmployer) hi(state.galEmployer);
}
function bindGalaxySide(root){
 // runs after every redraw of the panel. While an industry is pinned, its bubbles show their career names (.gal-pinned).
 // Career filter and industry pin are exclusive: choosing one clears the other. Works the same during PLAY.
 root.classList.toggle('gal-pinned',!!state.galEmployer);
 const F=(e,k)=>root.galFocus(e,k);
 root.querySelectorAll('[data-gal-emp]').forEach(b=>{const e=b.dataset.galEmp;
  b.addEventListener('mouseenter',()=>{ if(state.galCareer!=null) F(e,null); else if(!state.galEmployer) root.galHi(e); });
  b.addEventListener('mouseleave',()=>{ if(state.galCareer!=null) F(null,null); else if(!state.galEmployer) root.galHi(null); });
  b.addEventListener('click',()=>root.galPin(state.galEmployer===e?null:e)); });
 root.querySelectorAll('[data-gal-career]').forEach(b=>{const k=+b.dataset.galCareer;
  b.addEventListener('mouseenter',()=>{ if(state.galEmployer) F(state.galEmployer,k); else if(state.galCareer==null) root.galCareerPreview(k); });
  b.addEventListener('mouseleave',()=>{ if(state.galEmployer) F(null,null); else if(state.galCareer==null) root.galCareerPreview(null); });
  b.addEventListener('click',()=>{ root.galCareerPreview(null); root.galFilter(state.galCareer===k?null:k); }); });
}

/* ---------- Page 13: Why do some careers open more doors? (the six careers in race order, each with its reasons) ----------
   How many jobs open up each year (per 1,000 jobs, pages 11 and 12) depends on how fast the career grows and how often
   its people leave (retire, or switch to another occupation). One fellow at a time walks in and explains its career;
   the six careers (race order) are picked on the right.
   Sources (all 2025–35 unless noted):
     growth and its reasons: BLS Occupational Outlook Handbook, "Job Outlook" of each occupation;
     leaving: BLS Employment Projections Table 1.10 (labor force exit rate = retire / stop working; occupational transfer
       rate = switch occupation): CIS managers 1.6 / 4.2 % (highest transfer rate of the six careers' jobs), software
       developers 1.4 / 2.9 (lowest exit rate), database admins & architects 1.8 / 2.7 (Data Eng: lowest transfer rate of the six);
     median ages: BLS Current Population Survey 2025, table 11b (software developers 38.6, the youngest). */
const WHY_PAGE=12;   // 0-based index in render()'s list
const WHY_CARDS={
 'Data Science & Analytics':{head:'Data and AI demand is booming.',
  why:'Companies make more and more decisions with data and are building AI into their work, so data scientist jobs grow 35% by 2035, one of the fastest-growing jobs in the U.S.'},
 'Data & Technology Management':{head:'Growing, and managers move on.',
  why:'Every company relies more on cloud, security and AI and needs IT managers to run it (+16%). Managers also switch to other jobs more than anyone here (4.2% a year), which frees up their seats.'},
 'AI & Machine Learning':{head:'AI research is booming.',
  why:'New AI tools, data mining and cybersecurity research all need computer and information research scientists, so these jobs grow 22% by 2035.'},
 'Systems, Cloud & Security':{head:'Security up, admin work down.',
  why:'Cyberattacks keep rising, so security analyst jobs grow 21%. But automation and outsourcing cut network and systems admin jobs (−4%), so the career grows only 7% overall.'},
 'Software Engineering':{head:'AI automates coding, and people stay.',
  why:'Developer jobs grow 10%, but AI takes over routine coding and programmer jobs shrink 7%. Software workers are also the youngest group (median age 39), so few of them retire.'},
 'Data Engineering & Architecture':{head:'The cloud needs fewer admins.',
  why:'In the cloud, a few database admins can serve many companies, so their jobs stop growing (0%) and only architects grow (+9%). People also rarely switch out of this career.'}
};
function whyRows(){
 return families.map((f,i)=>({f,i,tot:Math.round(DATA.blsFamily[f].openingsPer1000)})).sort((a,b)=>b.tot-a.tot);
}
// what the fellow says: who it is, its openings and rank, then why (first person; the lines appear one by one)
function whySpeech(f){
 const rows=whyRows(), j=rows.findIndex(r=>r.f===f), r=rows[j], c=WHY_CARDS[f], m=meta[f];
 // no "I'm ..." line: the fellows introduced themselves on the cover and page 2
 return `<p class="wl" style="--d:.05s">In <b>${esc(shortName[f])}</b>, we open <b>${r.tot}</b> jobs a year for every 1,000 jobs: <b>#${j+1}</b> of six in the race.</p>`
  +`<p class="wl wy-why" style="--d:.5s"><b><span class="wy-q">Why?</span> ${esc(c.head)}</b> ${esc(c.why)}</p>`;
}
// The career's company building (middle-right of the stage, a street to its right), pixel art: a rooftop billboard
// with the career's name, a facade in the career's colour with a darker side for depth, framed windows (lit / dark),
// a striped awning over a glass double door, and two potted plants.
const WB2={W:300,H:360,DOOR:150};   // svg size; door centre x
function whyBuildingSvg(f){
 const R=(x,y,w,h,cls)=>({x,y,w,h,cls});
 const svg=d3PixelSvg(`0 0 ${WB2.W} ${WB2.H}`,{w:WB2.W,h:WB2.H});
 // billboard on the roof
 d3Rects(svg,[R(70,36,6,22,'wb3-ink'),R(224,36,6,22,'wb3-ink'),R(36,0,228,40,'wb3-board')]);
 svg.append('text').attr('class','wb3-name').attr('x',150).attr('y',27).attr('text-anchor','middle').text(DOOR_SHORT[families.indexOf(f)]);
 const parts=[];
 // roof, side wall (depth), facade
 parts.push(R(0,56,296,14,'wb3-ink'),R(270,70,22,290,'wb3-side'),R(10,70,262,290,'wb3-wall'));
 // windows: frame, pane (lit or dark; the pane is what lights up / goes dark), a glint and a sill
 for(let r=0;r<4;r++) for(let c=0;c<4;c++){ const x=26+c*60, y=86+r*48;
  parts.push(R(x,y,40,32,'wb3-ink'),R(x+4,y+4,32,24,'wb2-win lit'),R(x+6,y+6,8,4,'wb3-glint'),R(x-3,y+32,46,4,'wb3-sill')); }
 // awning (career colour and white stripes) over a glass double door, plants either side
 for(let k=0;k<8;k++) parts.push(R(96+k*14,268,14,18,k%2?'wb3-stripe-w':'wb3-stripe'));
 parts.push(R(94,266,116,3,'wb3-ink'),R(94,286,116,3,'wb3-ink'));
 parts.push(R(116,292,68,68,'wb3-ink'),R(120,296,28,64,'wb3-glass'),R(152,296,28,64,'wb3-glass'),R(124,300,6,20,'wb3-glint'),R(156,300,6,20,'wb3-glint'),R(142,326,4,10,'wb3-ink'),R(154,326,4,10,'wb3-ink'));
 [56,214].forEach(x=>parts.push(R(x+4,320,22,18,'wb3-leaf'),R(x,328,30,14,'wb3-leaf2'),R(x+2,340,26,20,'wb3-pot'),R(x+2,340,26,3,'wb3-ink')));
 d3Rects(svg,parts);
 return d3Slot(svg);
}
function renderWhy(){
 const rows=whyRows(), home=state.homeFamily||state.selectedFamily, pick=state.whyPick||home, m=meta[pick];
 // the career switch: the same chips as the other pages, in race order (#1 = most openings)
 const btns=rows.map((r,j)=>`<button type="button" data-why-f="${esc(r.f)}" class="${r.f===pick?'active':''}" title="${esc(shortName[r.f])}">#${j+1} ${esc(DOOR_SHORT[r.i])}${r.f===home?' · you':''}</button>`).join('');
 return `<section class="page piles-page why-page"><h1 class="px-title">Why do some careers open more doors?</h1><div class="wy-layout">`
  +`<div class="wy-stage" id="wyStage" style="--c:${careerColor(pick)}"><div class="ws-ground"></div><div class="wy-bld" id="wyBld">${whyBuildingSvg(pick)}</div>`
  +`<div class="wy-legend"><span><i class="in"></i>GOING IN: NEW HIRES</span><span><i class="out"></i>COMING OUT: PEOPLE WHO QUIT, RETIRE OR SWITCH CAREERS</span></div>`
  +`<div class="wy-fellow" id="wyFellow"><img src="assets/fellows/${m.key}-idle.webp" alt=""></div><div class="wy-bubble" id="wyBubble" aria-live="polite"></div></div>`
  +`<aside class="px-side wy-pick"><div class="px-side-title">Pick a career</div><h3>In race order · openings a year per 1,000 jobs</h3><div class="family-switch wy-chips">${btns}</div><p class="wy-src">Openings a year for every 1,000 jobs, in race order. Sources: BLS Occupational Outlook Handbook and Employment Projections, 2025–35; ages: BLS Current Population Survey, 2025.</p></aside>`
  +`</div>${nav()}</section>`;
}
// Our fellow (left, under its speech bubble) watches its career's company building, where people keep coming and going
// along the street on the right: new hires walk in from the right (a window lights up), people who quit, retire or switch
// careers walk out in grey and off to the right (a window goes dark). How often follows the data: in = job openings a
// year, out = people leaving a year (both per 1,000 jobs). Picking another career: no new passers-by, our fellow walks
// off to the left, and once the street is empty the building changes and the new fellow walks in. A newer click cancels
// an unfinished change (token).
function bindWhy(){
 const root=stage.querySelector('.why-page'); if(!root) return;
 const stg=root.querySelector('#wyStage'), bld=root.querySelector('#wyBld'), fel=root.querySelector('#wyFellow'), img=fel.querySelector('img'), bub=root.querySelector('#wyBubble');
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches), alive=()=>document.body.contains(root);
 const X_IN=70, X_OUT=-140, IN_MS=900, OUT_MS=800;
 let token=0, iv=null, cur=state.whyPick||state.homeFamily||state.selectedFamily, shown=cur;   // cur = picked; shown = the fellow on stage
 const run=(f,on)=>{ clearInterval(iv); const key=meta[f].key; if(!on){ img.src=`assets/fellows/${key}-idle.webp`; return; } let k=0;
  iv=setInterval(()=>{ if(!alive()){clearInterval(iv);return;} img.src=`assets/fellows/${key}-run${k++%3+1}.webp`; },110); };
 const move=(x,ms)=>{ fel.style.transition=`left ${ms}ms linear`; fel.style.left=x+'px'; };
 // the bubble sits above our fellow and reaches across to the building
 const fitBubble=()=>{ bub.style.width=Math.max(300,bld.offsetLeft-40-bub.offsetLeft)+'px'; };
 const speak=f=>{ bub.innerHTML=whySpeech(f); fitBubble(); bub.classList.add('show'); };
 // ---- people going in and out of the building ----
 let traffic=null;
 const frames=setInterval(()=>{ if(!alive()){clearInterval(frames);return;} const n=Math.floor(performance.now()/120)%3+1;
  stg.querySelectorAll('.wt').forEach(el=>{el.firstChild.src=`assets/fellows/${el.dataset.key}-run${n}.webp`;}); },120);
 const wins=()=>[...bld.querySelectorAll('.wb2-win')];
 // Windows change only when people come and go. A few desks always stand empty (VACANT dark windows = open positions):
 // someone leaving turns a random lit window dark; a new hire lights a random dark one, never the one that has just gone
 // dark if there is another, so it is a different window each time. Once only the empty desks are left dark, a new hire
 // is taking a brand-new desk and no window changes.
 const VACANT=3; let lastDark=null;
 const darken=()=>{ const w=wins().filter(x=>x.classList.contains('lit')); if(!w.length) return; const x=w[Math.floor(Math.random()*w.length)]; x.classList.remove('lit'); lastDark=x; };
 const relight=()=>{ const d=wins().filter(x=>!x.classList.contains('lit')); if(d.length<=VACANT) return; const p=d.filter(x=>x!==lastDark), pool=p.length?p:d; pool[Math.floor(Math.random()*pool.length)].classList.add('lit'); };
 const seedDark=()=>{ const w=wins(); w.forEach(x=>x.classList.add('lit')); for(let i=0;i<=VACANT;i++){ const l=w.filter(x=>x.classList.contains('lit')); l[Math.floor(Math.random()*l.length)].classList.remove('lit'); } lastDark=null; };
 const spawn=dir=>{ if(!alive()) return; const door=bld.offsetLeft+WB2.DOOR, W=stg.clientWidth, el=document.createElement('span');
  el.className='wt '+dir; el.dataset.key=stg.dataset.key; el.innerHTML=`<img src="assets/fellows/${el.dataset.key}-run1.webp" alt="">`; stg.appendChild(el);
  // everyone walks at a slightly different pace
  const sz=dir==='in'?60:56, a=dir==='in'?W+10:door-sz/2, b=dir==='in'?door-sz/2:W+10, ms=Math.abs(b-a)/(0.15+Math.random()*0.07);
  if(dir==='out') darken();   // someone leaves: a window goes dark
  const anim=el.animate([{left:a+'px',opacity:dir==='out'?0:1},{left:(a+(b-a)*.08)+'px',opacity:1,offset:.08},{left:(a+(b-a)*.92)+'px',opacity:1,offset:.92},{left:b+'px',opacity:dir==='in'?0:1}],{duration:ms,easing:'linear',fill:'forwards'});
  anim.finished.then(()=>{ el.remove(); if(dir==='in'&&alive()) relight(); }).catch(()=>el.remove()); };   // a new hire takes a desk
 // irregular arrivals: random gaps around the average (exponential, clamped), so people sometimes come in clusters
 const gap=mean=>Math.min(2.6*mean,Math.max(.25*mean,-Math.log(1-Math.random())*mean));
 const stopSpawning=()=>{ if(traffic){ clearTimeout(traffic.in); clearTimeout(traffic.out); } traffic=null; };
 const stopTraffic=()=>{ stopSpawning(); stg.querySelectorAll('.wt').forEach(e=>e.remove()); };
 // once everyone on the street has gone in or walked off (at most ~6 s), run `then`
 const whenClear=(t,then)=>{ const t0=performance.now(); const chk=()=>{ if(t!==token||!alive()) return; if(!stg.querySelector('.wt')||performance.now()-t0>6000) then(); else setTimeout(chk,120); }; chk(); };
 const startTraffic=f=>{ stopTraffic(); if(reduce) return; const b=DATA.blsFamily[f], tot=Math.round(b.openingsPer1000), g=Math.round((b.employment2035-b.employment)/10/b.employment*1000), l=Math.max(1,tot-g);
  const K=70000;   // on average: 81 openings a year → someone goes in every ~0.86 s; 54 leavers → someone comes out every ~1.3 s
  const tr=traffic={};
  const loop=(dir,mean,first)=>{ tr[dir]=setTimeout(()=>{ if(traffic!==tr||!alive()) return; spawn(dir); loop(dir,mean,gap(mean)); },first); };
  loop('in',K/tot,0); loop('out',K/l,gap(K/l)*.6); };
 // the building stays: on the first entrance its windows are seeded; on a switch its colours glide to the new career
 // (css transitions on the fills that use var(--c)) and the name on the billboard fades out and the new one fades in
 let built=false;
 const setBuilding=f=>{ stg.dataset.key=meta[f].key; stg.style.setProperty('--c',careerColor(f));
  const name=bld.querySelector('.wb3-name'), txt=DOOR_SHORT[families.indexOf(f)];
  if(!built||reduce){ built=true; name.textContent=txt; if(!reduce) seedDark(); return; }
  if(name.textContent===txt) return;
  name.getAnimations().forEach(a=>a.cancel());
  name.animate([{opacity:1},{opacity:0}],{duration:400,easing:'ease-in',fill:'forwards'}).finished.then(()=>{ if(!alive()) return; name.textContent=txt;
   name.getAnimations().forEach(a=>a.cancel()); name.animate([{opacity:0},{opacity:1}],{duration:500,easing:'ease-out'}); },()=>{}); };
 // ---- our fellow ----
 const enter=(f,t)=>{ shown=f; setBuilding(f); startTraffic(f); fel.style.transition='none'; fel.style.left=X_OUT+'px'; fel.classList.remove('flip'); run(f,false); void fel.offsetWidth;
  if(reduce){ fel.style.left=X_IN+'px'; speak(f); return; }
  run(f,true); move(X_IN,IN_MS);
  setTimeout(()=>{ if(t!==token||!alive()) return; run(f,false); speak(f); },IN_MS+30); };
 const leave=(f,t,then)=>{ bub.classList.remove('show'); stopSpawning();
  if(reduce){ then(); return; }
  fel.classList.add('flip'); run(f,true); move(X_OUT,OUT_MS);
  setTimeout(()=>{ if(t!==token||!alive()) return; run(f,false); then(); },OUT_MS+30); };
 let exiting=false;
 root.querySelectorAll('[data-why-f]').forEach(b=>b.addEventListener('click',()=>{ const f=b.dataset.whyF; if(exiting||f===cur) return;
  const old=shown, t=++token; cur=f; state.whyPick=f;
  root.querySelectorAll('[data-why-f]').forEach(x=>x.classList.toggle('active',x===b));
  leave(old,t,()=>whenClear(t,()=>enter(f,t))); }));
 // Next is the plain page turn: no exit animation on this page.
 stg.dataset.key=meta[cur].key;
 const t=++token; requestAnimationFrame(()=>{ if(alive()) enter(cur,t); });
}
// Page 13's story: from the race to the reasons
function whyStoryHtml(){
 const rows=whyRows();
 return storyHtml(`Same race, different <mark>reasons</mark>.`,[
  `In the race, <b>${esc(shortName[rows[0].f])}</b> opened the most doors and <b>${esc(shortName[rows[rows.length-1].f])}</b> the fewest. But why?`,
  `Two things decide how many jobs open up each year: how fast a career <b>grows</b>, and how often its people <b>leave</b>, to retire or to switch careers. Together, they show where demand is heading.`],
  `Guess: why does Software, the biggest career, open so few doors?`);
}
/* ---------- Page 14: You made it! Drag the key into the door; it opens onto your career summary (radar) ---------- */
// One spoke per stop of the journey. Score = this career's value ÷ the highest of the six careers, so the outer ring is
// the top career on that spoke. Every spoke is "more = more options", so a bigger shape = more options, not a better fit.
// The spokes will change as the earlier pages settle: edit SUMMARY_AXES only (val = raw value, short = label on the chart,
// fmt = sentence in the side panel).
const SUMMARY_AXES=[
 {stop:'Jobs',name:'Title variety',
  val:f=>{const r=DATA.familyData[f].roles.slice(0,10),t=r.reduce((s,x)=>s+(x.records||0),0)||1;return 100*(1-Math.max(...r.map(x=>x.records||0))/t);},
  short:v=>Math.round(v)+'%',
  fmt:(v,f)=>{const r=DATA.familyData[f].roles.slice(0,10),top=r.reduce((a,b)=>(b.records||0)>(a.records||0)?b:a);return `${Math.round(v)}% of its jobs are not titled “${top.title}”`;}},
 {stop:'Places',name:'Spread across states',
  val:f=>{const g=(DATA.geography[f]||[]).map(r=>r.employment||0).sort((a,b)=>b-a),t=g.reduce((s,x)=>s+x,0)||1;return 100*(1-g.slice(0,5).reduce((s,x)=>s+x,0)/t);},
  short:v=>Math.round(v)+'%', fmt:v=>`${Math.round(v)}% of its jobs are outside the top 5 states`},
 // Workday (page 5): the share of people who work 40 hours a week or less (no overtime), from O*NET; more = more time outside work
 {stop:'Workday',name:'No overtime',
  val:f=>{const d=window.WORK_FEEL&&WORK_FEEL.families[f]; return d?d.hours[0]+d.hours[1]:0;},
  short:v=>Math.round(v)+'%', fmt:v=>`${Math.round(v)} of 100 work 40 hours a week or less`},
 {stop:'Pay',name:'Median salary', val:f=>DATA.familyData[f].median, short:v=>money(v), fmt:v=>`${money(v)} median salary`},
 {stop:'Industries',name:'Industry reach',
  val:f=>{const d=window.OEWS_IND&&OEWS_IND.data[2025]; if(!d) return 0; const e=Object.values(d).map(x=>(x&&x[f]&&x[f].emp)||0),t=e.reduce((s,x)=>s+x,0)||1; return e.filter(x=>x/t>=.02).length;},
  short:v=>String(v), fmt:v=>`${v} industries each employ 2%+ of its workers`},
 // Levels (pages 9-10): the share of the career's salary records at Entry level, i.e. room for newcomers (more = more options)
 {stop:'Levels',name:'Room for newcomers',
  val:f=>{const e=(DATA.familyData[f].experience||[]).find(x=>x.code==='EN'); return e?e.share:0;},
  short:v=>Math.round(v)+'%', fmt:v=>`${Math.round(v)} of every 100 salary records are Entry level`},
 {stop:'2035',name:'Job growth', val:f=>DATA.blsFamily[f].growth, short:v=>'+'+Math.round(v)+'%', fmt:v=>`+${Math.round(v)}% more jobs by 2035`},
 {stop:'2035',name:'Openings', val:f=>DATA.blsFamily[f].openingsPer1000, short:v=>Math.round(v)+'/1k', fmt:v=>`${Math.round(v)} openings a year for every 1,000 jobs`}
];
const UNLOCK_PAGE=13;   // 0-based index of this page in render()'s list
function summaryScores(f){return SUMMARY_AXES.map(a=>{const v=a.val(f),max=Math.max(...families.map(g=>a.val(g)))||1;return {a,v,s:Math.max(0,v)/max};});}
function summaryRadarSvg(grow){
 const f=state.selectedFamily, cmp=state.summaryCompare, W=900,H=600,cx=450,cy=300,R=185,n=SUMMARY_AXES.length;
 // spoke i points at angle i·360°/n, clockwise from 12 o'clock (d3.pointRadial); a score s in 0..1 sits at radius R·s
 const ang=i=>-Math.PI/2+i*2*Math.PI/n, pt=(i,r)=>{ const [x,y]=d3.pointRadial(i*2*Math.PI/n,r); return [cx+x,cy+y]; }, P=a=>a.map(v=>v.toFixed(1)).join(',');
 const rScale=d3.scaleLinear().domain([0,1]).range([0,R]);
 const shape=g=>summaryScores(g).map((o,i)=>P(pt(i,rScale(o.s)))).join(' ');
 const svg=d3.create('svg').attr('class','sum-radar').attr('viewBox',`0 0 ${W} ${H}`).attr('preserveAspectRatio','xMidYMid meet').attr('role','img')
  .attr('aria-label',`Radar chart: ${shortName[f]} on ${n} measures, each compared with the top career of the six`);
 svg.selectAll('polygon.sum-ring').data([.25,.5,.75,1]).join('polygon').attr('class',q=>`sum-ring${q===1?' outer':''}`).attr('points',q=>SUMMARY_AXES.map((_,i)=>P(pt(i,rScale(q)))).join(' '));
 svg.selectAll('line.sum-spoke').data(SUMMARY_AXES).join('line').attr('class','sum-spoke').attr('x1',cx).attr('y1',cy).attr('x2',(_,i)=>pt(i,R)[0].toFixed(1)).attr('y2',(_,i)=>pt(i,R)[1].toFixed(1));
 if(cmp&&cmp!==f) svg.append('polygon').attr('class','sum-shape cmp').style('--c',careerColor(cmp)).attr('points',shape(cmp));
 const me=svg.append('g').attr('class',grow?'sum-grow':'').style('transform-origin',`${cx}px ${cy}px`);
 me.append('polygon').attr('class','sum-shape me').style('--c',careerColor(f)).attr('points',shape(f));
 me.selectAll('rect').data(summaryScores(f)).join('rect').attr('class','sum-pt')
  .attr('x',(o,i)=>(pt(i,rScale(o.s))[0]-7).toFixed(1)).attr('y',(o,i)=>(pt(i,rScale(o.s))[1]-7).toFixed(1)).attr('width',14).attr('height',14)
  .append('title').text(o=>`${o.a.stop} · ${o.a.name}: ${o.a.short(o.v)} (${Math.round(o.s*100)} of 100)`);
 svg.selectAll('text.sum-lab').data(summaryScores(f)).join('text').attr('class','sum-lab').each(function(o,i){
  const [x,y]=pt(i,R+40), c=Math.cos(ang(i)), anchor=Math.abs(c)<.2?'middle':c>0?'start':'end', y0=y+(Math.sin(ang(i))<-.5?-30:Math.sin(ang(i))>.5?14:-8);
  const t=d3.select(this).attr('x',x.toFixed(1)).attr('y',y0.toFixed(1)).attr('text-anchor',anchor);
  t.append('tspan').attr('class','sum-lab-stop').text(`${o.a.stop} · `);
  t.append('tspan').attr('class','sum-lab-name').text(o.a.name);
  t.append('tspan').attr('class','sum-lab-val').attr('x',x.toFixed(1)).attr('dy',30).text(o.a.short(o.v)); });
 return svg;
}
function summarySideHtml(){
 const f=state.selectedFamily, cmp=state.summaryCompare;
 const rows=summaryScores(f).map(o=>`<div class="sum-row"><span class="sum-chip">${esc(o.a.stop)}</span><span class="sum-txt">${esc(o.a.fmt(o.v,f))}</span></div>`).join('');
 const btns=families.filter(g=>g!==f).map(g=>`<button data-sum-cmp="${esc(g)}" class="${cmp===g?'active':''}" style="--c:${careerColor(g)}" title="${esc(shortName[g])}">${esc(careerShort(g))}</button>`).join('');
 return `<div class="px-side-title">${esc(meta[f].name)}'s summary · ${esc(shortName[f])}</div>${rows}<h3>Compare with another career</h3><div class="family-switch sum-cmp">${btns}</div><p class="sum-note">Each spoke = this career's value ÷ the highest of the six careers, so the outer ring is the top career on that spoke. A bigger shape means more options, not a better fit.</p>`;
}
function summaryHtml(grow){
 return `<div class="sum-layout"><div class="sum-card"><div class="sum-stamp">★ LEVEL CLEAR ★</div><div class="sum-radar-wrap" id="sumRadar">${d3Slot(summaryRadarSvg(grow))}</div><div class="sum-ring-note">OUTER RING = THE TOP CAREER OF THE SIX</div></div><aside class="px-side" id="sumSide">${summarySideHtml()}</aside></div>`;
}
// pixel art: a wooden door (26 x 45 cells; hinged on the right, so the keyhole plate is on the left) and a gold key
// (24 x 9 cells, tip on the right)
function doorPanelSvg(){
 const R=(x,y,w,h,fill)=>({x,y,w,h,fill}), ink='#2b2140';
 const svg=d3PixelSvg('0 0 26 45',{par:'none'});
 d3Rects(svg,[R(0,0,26,45,ink),R(1,1,24,44,'#c98b4a'),R(1,1,24,1,'#e3ad70'),R(1,1,1,44,'#e3ad70'),
  R(9,4,14,16,ink),R(10,5,12,14,'#a96d33'),R(10,5,12,1,'#8a5526'),
  R(9,24,14,18,ink),R(10,25,12,16,'#a96d33'),R(10,25,12,1,'#8a5526'),
  R(1,20,7,10,ink),R(2,21,5,8,'#f2c94c'),R(2,21,5,1,'#fff1b0'),R(3.5,23,2,2,ink),R(4,25,1,2,ink)]);
 return d3Slot(svg);
}
function keySvg(){
 const map=['..XXXXX.................','.XGGGGGX................','XGGXXXGGXXXXXXXXXXXXXXX.','XGX...XGGGGGGGGGGGGGGGGX','XGX...XGDDDDDDDDDDDDDDDX','XGGXXXGGXXXXXXXXXGGXGGXX','.XGGGGGX........XGGXGGX.','..XXXXX.........XDDXDDX.','................XXXXXXX.'];
 const col={X:'#2b2140',G:'#f2c94c',D:'#c9962e'}, cells=[];
 map.forEach((row,y)=>[...row].forEach((ch,x)=>{if(col[ch]) cells.push({x,y,w:1.02,h:1.02,fill:col[ch]});}));
 const svg=d3PixelSvg('0 0 24 9'); d3Rects(svg,cells);
 return d3Slot(svg);
}
// The door scene uses the same parts as the company buildings on "Why do some careers open more doors?" (wb3-* colours in
// the career's colour): the ground floor of the career's building, with the job title on the roof sign, lit windows, a
// striped awning and plants by the door. The wooden door (.key-door) sits in the opening at x 190-410, y 100-400.
function keyFacadeSvg(f){
 const R=(x,y,w,h,cls)=>({x,y,w,h,cls});
 const svg=d3PixelSvg('0 0 600 400',{w:600,h:400});
 // roof sign with the job title, on two posts
 d3Rects(svg,[R(196,40,6,22,'wb3-ink'),R(398,40,6,22,'wb3-ink'),R(90,0,420,44,'wb3-board')]);
 svg.append('text').attr('class','wb3-name kf-name').attr('x',300).attr('y',29).attr('text-anchor','middle').text(WELCOME[f].role.toUpperCase());
 const parts=[];
 // roof, side wall (depth), facade
 parts.push(R(0,60,600,14,'wb3-ink'),R(574,74,22,326,'wb3-side'),R(8,74,566,326,'wb3-wall'));
 // two columns of lit windows on each side of the door
 [42,112,440,510].forEach(x=>[104,188].forEach(y=>parts.push(R(x,y,48,38,'wb3-ink'),R(x+4,y+4,40,30,'wb2-win lit'),R(x+6,y+6,10,5,'wb3-glint'),R(x-3,y+38,54,4,'wb3-sill'))));
 // striped awning over the door, the doorway, and a plant on each side
 for(let k=0;k<13;k++) parts.push(R(170+k*20,78,20,18,k%2?'wb3-stripe-w':'wb3-stripe'));
 parts.push(R(168,76,264,3,'wb3-ink'),R(168,96,264,3,'wb3-ink'),R(186,100,228,300,'wb3-ink'));
 [140,430].forEach(x=>parts.push(R(x+4,348,22,18,'wb3-leaf'),R(x,356,30,14,'wb3-leaf2'),R(x+2,370,26,30,'wb3-pot'),R(x+2,370,26,3,'wb3-ink')));
 d3Rects(svg,parts);
 return d3Slot(svg);
}
// The journey so far: the same path as "The journey ahead" on the welcome page, every stop ticked except the last one
// (Summary), which is locked: that lock is this door.
// The tick and the padlock are 8×8 pixel icons drawn with D3 (one svg per stop).
function kjIconSvg(locked){
 const svg=d3PixelSvg('0 0 8 8',{cls:locked?'kj-lk':'kj-ck'});
 if(locked){ svg.append('path').attr('d','M2 0h4v1h-4z M1 1h1v3h-1z M6 1h1v3h-1z M0 4h8v4h-8z'); svg.append('path').attr('class','kj-hole').attr('d','M3 5h2v2h-2z'); }
 else svg.append('path').attr('d','M6 1h2v1h-2z M5 2h2v1h-2z M4 3h2v1h-2z M0 4h2v1h-2z M3 4h2v1h-2z M1 5h3v1h-3z M2 6h1v1h-1z');
 return d3Slot(svg);
}
function keyJourneyHtml(){
 const stops=JOURNEY.map(([t],i)=>{ const last=i===JOURNEY.length-1;
  return `<li class="${last?'lock':''}" style="--d:${(.15+i*.08).toFixed(2)}s"><span class="wj-n">${kjIconSvg(last)}</span><b>${esc(t)}</b></li>`; }).join('');
 return `<div class="kj" id="keyJourney"><div class="wj-title">The journey so far</div><ol class="wj-path kj-path" style="--n:${JOURNEY.length}">${stops}</ol></div>`;
}
function keyDoorHtml(){
 const f=state.homeFamily||state.selectedFamily, m=meta[state.selectedFamily], role=WELCOME[f].role;
 return `<div class="key-scene" id="keyScene" style="--c:${careerColor(f)}"><div class="key-ground"></div>${keyJourneyHtml()}`
  +`<div class="key-bld">${keyFacadeSvg(f)}</div>`
  +`<div class="key-door" id="keyDoor"><div class="kd-light"></div><div class="kd-panel" id="kdPanel">${doorPanelSvg()}<div class="kd-lock"></div></div></div><div class="key-mat"></div>`
  +`<div class="key-fellow" id="keyFellow"><img src="assets/fellows/${m.key}-idle.webp" alt="${esc(m.name)}"></div>`
  +`<div class="key-bubble">We cleared all ${['zero','one','two','three','four','five','six','seven','eight','nine','ten'][JOURNEY.length-1]||JOURNEY.length-1} stops! This door leads to your career as a <b>${esc(role)}</b>. Here's your key: unlock it!</div>`
  +`<button type="button" class="key-key kk-wait" id="keyKey" aria-label="Use the key to open the door">${keySvg()}</button>`
  +`<div class="key-hint" id="keyHint" aria-hidden="true">${keyHintSvg()}<span>DRAG ME</span></div></div>`;
}
// the dashed "drag me" arrow from the key to the lock: a curve and an arrowhead (d3.path)
function keyHintSvg(){
 const svg=d3.create('svg').attr('viewBox','0 0 250 80').attr('width',250).attr('height',80);
 const line=d3.path(); line.moveTo(4,17); line.quadraticCurveTo(100,70,222,66);
 const head=d3.path(); head.moveTo(238,66); head.lineTo(224,59); head.lineTo(224,73); head.closePath();
 svg.append('path').attr('class','kh-line').attr('d',line.toString());
 svg.append('path').attr('class','kh-head').attr('d',head.toString());
 return d3Slot(svg);
}
function renderUnlock(){
 return `<section class="page piles-page unlock-page" style="--c:${careerColor(state.selectedFamily)}"><h1 class="px-title">You made it! Unlock your summary</h1><div class="unlock-body" id="unlockBody">${state.unlocked?summaryHtml(false):keyDoorHtml()}</div>${nav({hideNext:!state.unlocked})}</section>`;
}
function bindUnlock(){
 const root=stage.querySelector('.unlock-page'); if(!root) return;
 const body=root.querySelector('#unlockBody'), next=root.querySelector('.navbar [data-nav="next"]'), alive=()=>document.body.contains(root);
 const bindSummary=()=>body.querySelectorAll('[data-sum-cmp]').forEach(b=>b.addEventListener('click',()=>{
  state.summaryCompare=state.summaryCompare===b.dataset.sumCmp?null:b.dataset.sumCmp;
  body.querySelector('#sumRadar').replaceChildren(summaryRadarSvg(false).node()); body.querySelector('#sumSide').innerHTML=summarySideHtml(); bindSummary(); }));
 if(state.unlocked){ bindSummary(); return; }
 const scene=body.querySelector('#keyScene'), key=scene.querySelector('#keyKey'), door=scene.querySelector('#keyDoor'), lock=scene.querySelector('.kd-lock'),
  fellow=scene.querySelector('#keyFellow'), img=fellow.querySelector('img'), hint=scene.querySelector('#keyHint'), fkey=meta[state.selectedFamily].key;
 ['run1','run2','run3'].forEach(fr=>{const i=new Image(); i.src=`assets/fellows/${fkey}-${fr}.webp`;});
 const reduce=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
 const tip=()=>{const r=key.getBoundingClientRect(); return [r.right-r.width*.04, r.top+r.height*.45];};   // the key's tip, in screen px
 const mid=el=>{const r=el.getBoundingClientRect(); return [r.left+r.width/2, r.top+r.height/2];};
 // close enough when the key's tip or its middle is over the lock (people drag either way)
 const near=()=>{const [c,d]=mid(lock); return [tip(),mid(key)].some(([a,b])=>Math.hypot(a-c,b-d)<70*stageScale());};
 let ox=0, oy=0, drag=null, busy=false;
 const later=(ms,fn)=>setTimeout(()=>{ if(alive()) fn(); },ms);
 // the journey so far: the stops are ticked one by one, the locked last stop lights up, then the key pops out and
 // settles above the fellow's head (bobbing), and the dashed "drag me" arrow to the lock appears. Until then it is hidden.
 const stops=[...scene.querySelectorAll('.kj-path li')], lockStop=stops[stops.length-1];
 const giveKey=()=>{ key.classList.remove('kk-wait'); lockStop.classList.add('ready');
  if(reduce){ hint.classList.add('show'); return; }
  key.animate([{transform:'translateY(-40px)',opacity:0},{transform:'translateY(-40px)',opacity:1,offset:.2},{transform:'translateY(0)',opacity:1}],{duration:420,easing:'cubic-bezier(.55,0,.85,.55)'});
  const sp=document.createElement('img'); sp.className='key-spark'; sp.alt=''; sp.src='assets/fellows/spark0.webp';
  sp.style.left=(key.offsetLeft+key.offsetWidth/2-48)+'px'; sp.style.top=(key.offsetTop+key.offsetHeight/2-88)+'px'; scene.appendChild(sp);
  let j=0; const t=setInterval(()=>{ j++; if(j>3||!alive()){ clearInterval(t); sp.remove(); return; } sp.src=`assets/fellows/spark${j}.webp`; },90);
  later(620,()=>hint.classList.add('show')); };
 if(reduce){ stops.slice(0,-1).forEach(li=>li.classList.add('done')); giveKey(); }
 else { stops.slice(0,-1).forEach((li,k)=>later(700+k*260,()=>li.classList.add('done'))); later(700+(stops.length-1)*260+150,giveKey); }
 function reveal(){
  state.unlocked=true; setHtml(body,summaryHtml(!reduce)); bindSummary();
  body.firstElementChild.animate([{opacity:0},{opacity:1}],{duration:450,easing:'ease-out'}); if(next&&state.page<TOTAL-1) next.hidden=false;
 }
 function unlock(){
  if(busy) return; busy=true; hint.style.visibility='hidden'; door.classList.remove('near');
  if(reduce){ reveal(); return; }
  // 1) the key flies so its tip sits in the keyhole, shrinking a little
  key.classList.add('dragging'); key.getAnimations().forEach(an=>an.cancel()); void key.offsetWidth;   // stop the bobbing first, so the tip is measured where it rests
  const k=stageScale(), [tx,ty]=tip(), [lx,ly]=mid(lock);
  key.style.transition='transform .35s ease-in';
  const w=key.offsetWidth, sc=.7; ox+= (lx-tx)/k + w*(1-sc)/2*0.96; oy+=(ly-ty)/k;
  key.style.transform=`translate(${ox}px,${oy}px) scale(${sc})`;
  // 2) it turns in the lock (a flat key seen edge-on), 3) the door swings open onto the light
  later(420,()=>{ key.style.transition='transform .3s steps(3,end)'; key.style.transform=`translate(${ox}px,${oy}px) scale(${sc},${sc*.15})`; door.classList.add('turn'); });
  later(800,()=>{ key.style.opacity='0'; door.classList.add('open'); });
  // 4) the fellow runs into the doorway and disappears into the light; the speech bubble and the journey fade out with it
  later(1550,()=>{ scene.querySelectorAll('.key-bubble,#keyJourney').forEach(el=>el.animate([{opacity:1},{opacity:0}],{duration:300,easing:'steps(3)',fill:'forwards'}));
   const [fx]=mid(fellow), [dx]=mid(door); let f=0; const run=setInterval(()=>{ if(!alive()){clearInterval(run);return;} img.src=`assets/fellows/${fkey}-run${f++%3+1}.webp`; },110);
   fellow.classList.add('going'); fellow.style.transform=`translateX(${(dx-fx)/stageScale()}px)`;
   later(950,()=>{ clearInterval(run); fellow.style.opacity='0'; }); });
  // 5) the view zooms into the bright doorway, as if walking through it; then the summary appears
  later(2600,()=>{ body.style.overflow='hidden'; scene.style.transformOrigin=`${door.offsetLeft+door.offsetWidth/2}px ${door.offsetTop+door.offsetHeight*.55}px`;
   scene.animate([{transform:'scale(1)',opacity:1},{transform:'scale(2.2)',opacity:1,offset:.65},{transform:'scale(3.2)',opacity:0}],{duration:750,easing:'ease-in',fill:'forwards'}).finished
    .then(()=>{ if(alive()){ body.style.overflow=''; reveal(); } },()=>{}); });
 }
 key.addEventListener('pointerdown',e=>{ if(busy) return; e.preventDefault(); try{ key.setPointerCapture(e.pointerId); }catch(_){} drag={x:e.clientX,y:e.clientY,ox,oy,moved:false}; key.classList.add('dragging'); key.style.transition='none'; });
 key.addEventListener('pointermove',e=>{ if(!drag) return; const k=stageScale(), dx=(e.clientX-drag.x)/k, dy=(e.clientY-drag.y)/k; if(Math.hypot(dx,dy)>6) drag.moved=true;
  ox=drag.ox+dx; oy=drag.oy+dy; key.style.transform=`translate(${ox}px,${oy}px)`; door.classList.toggle('near',near()); });
 const drop=()=>{ if(!drag) return; const d=drag; drag=null;
  if(!d.moved || near()){ unlock(); return; }
  // missed the lock: the key springs back to the fellow and bobs again
  door.classList.remove('near'); ox=oy=0; key.style.transition='transform .3s ease-out'; key.style.transform='';
  later(320,()=>{ key.style.transition=''; key.classList.remove('dragging'); }); };
 key.addEventListener('pointerup',drop); key.addEventListener('pointercancel',drop);
 key.addEventListener('click',e=>{ if(e.detail===0) unlock(); });   // keyboard (Enter / Space)
}
/* ---------- Page 15: References, data and team (the last page, after the unlocked summary) ----------
   Every dataset the 14 story pages use, what it is used for and on which pages, with a link; a few notes on reading the
   numbers; and who made the site. TEAM holds the names: until it is filled in, the page shows a placeholder. */
const TEAM=['Marco Ren','Helen Jin','Daniel Wei'];   // the team's names, in this order
const REFS=[
 {name:'AI, ML & data salary records',by:'aijobs.net salary dataset · U.S. residents · work year 2024',use:'job titles, salaries, experience levels',pages:'3, 6–7, 9–10, 14',url:'https://aijobs.net/salaries/'},
 {name:'Occupational Employment and Wage Statistics (OEWS), state estimates',by:'U.S. Bureau of Labor Statistics · May 2024 and May 2025',use:'where the jobs are, state by state',pages:'4, 14',url:'https://www.bls.gov/oes/'},
 {name:'Cartographic boundary file, states (1:20,000,000)',by:'U.S. Census Bureau · 2024',use:'the state outlines on the map',pages:'4',url:'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html'},
 {name:'OEWS national industry-specific estimates',by:'U.S. Bureau of Labor Statistics · May 2015 – May 2025',use:'jobs and pay in each industry, year by year',pages:'8, 14',url:'https://www.bls.gov/oes/tables.htm'},
 {name:'Employment Projections 2025–35 (incl. Table 1.10)',by:'U.S. Bureau of Labor Statistics',use:'job growth, openings, people retiring or switching jobs',pages:'5, 11–14',url:'https://www.bls.gov/emp/data/occupational-data.htm'},
 {name:'Employment Projections 2016–26 (archived, Table 1.10)',by:'U.S. Bureau of Labor Statistics',use:'job openings in the past ten years',pages:'12',url:'https://www.bls.gov/emp/data/projections-archive.htm'},
 {name:'Occupational Outlook Handbook, “Job Outlook”',by:'U.S. Bureau of Labor Statistics · 2025',use:'why each career is growing',pages:'13',url:'https://www.bls.gov/ooh/'},
 {name:'Current Population Survey, table 11b',by:'U.S. Bureau of Labor Statistics · 2025',use:'median age of the people in each job',pages:'13',url:'https://www.bls.gov/cps/cpsaat11b.htm'},
 {name:'O*NET OnLine',by:'U.S. Department of Labor',use:'role descriptions and the closest matching occupations',pages:'3',url:'https://www.onetonline.org/'},
 {name:'O*NET 31.0 Database, Work Context',by:'U.S. Department of Labor · National Center for O*NET Development',use:'work hours, deadlines and time with people',pages:'5, 14',url:'https://www.onetcenter.org/database.html'}
];
const REF_NOTES=[
 'Pay figures are medians of the salary records. Shares of people (such as “21 of 100”) describe those records, not the whole U.S. workforce.',
 'OEWS is not designed for year-to-year comparison, and job codes changed in 2019–21, so small yearly moves may be noise.',
 'Projections are BLS estimates for 2025–35, not promises about any one person’s job or salary.',
 'Page 5 comes from small O*NET surveys (17–34 workers or job experts per occupation); AI & ML uses research scientists only.'
];
function renderCredits(){
 const host=u=>u.replace(/^https:\/\/(www\.)?/,'').split('/')[0];
 const rows=REFS.map((r,i)=>`<li class="cr-ref"><span class="cr-n">${String(i+1).padStart(2,'0')}</span><div><b>${esc(r.name)}</b><small>${esc(r.by)}</small>`
  +`<span class="cr-use">${esc(r.use)} · <i>page${/[,–]/.test(r.pages)?'s':''} ${esc(r.pages)}</i></span></div>`
  +`<a href="${esc(r.url)}" target="_blank" rel="noopener" title="${esc(r.url)}">${esc(host(r.url))} ↗</a></li>`).join('');
 const team=TEAM.length?TEAM.map(n=>`<li>${esc(n)}</li>`).join(''):`<li class="cr-todo">Names to be added</li>`;
 return `<section class="page piles-page credits-page"><h1 class="px-title">References, data and team</h1>`
  +`<div class="cr-layout"><div class="cr-card"><h2>DATA SOURCES</h2><ol class="cr-refs">${rows}</ol></div>`
  +`<div class="cr-side"><div class="cr-card cr-team"><h2>MADE BY</h2><ul>${team}</ul></div>`
  +`<div class="cr-card"><h2>HOW TO READ THE NUMBERS</h2><ul class="cr-notes">${REF_NOTES.map(t=>`<li>${esc(t)}</li>`).join('')}</ul></div></div></div>${nav({restart:true})}</section>`;
}
function render(opts){
 if(!DATA)return; nextHook=null; const pages=[renderCover,renderWelcome,renderTree,renderMap,renderFeel,renderSalaryGame,renderQuartiles,renderGalaxy,renderLevel,renderLvmap,renderRace,renderFlower,renderWhy,renderUnlock,renderCredits]; setHtml(stage,state.storyOpen===state.page&&PAGE_STORIES[state.page]?storyPageHtml(state.page):pages[state.page]()); updateSidePager(); introToken++; if(!(opts&&opts.intro&&playTitleIntro())) bind();
}
function bind(){
 if(window.bindCoverV16)window.bindCoverV16({stage,state,families,meta,shortName,esc,setPage,total:TOTAL});
 stage.querySelectorAll('[data-restart]').forEach(b=>b.addEventListener('click',restartStory));
 stage.querySelectorAll('[data-nav]').forEach(btn=>btn.addEventListener('click',()=>{if(btn.disabled)return;const d=btn.dataset.nav;if(d==='next'&&state.storyOpen===state.page){openStoryPage();return;}if(d==='next'&&nextHook&&nextHook())return;setPage(state.page+(d==='next'?1:-1))}));
 fitPiles();
 stage.querySelectorAll('[data-role]').forEach(btn=>{const i=+btn.dataset.role;btn.addEventListener('click',()=>{if(i===state.treeRole)return;const st=btn.querySelector('.pile-stack');if(st)st.animate([{transform:'translateY(0)'},{transform:'translateY(-6px)'},{transform:'translateY(0)'}],{duration:260});updateTreeRole(i)})});
 bindTreeFamilyButtons();
 stage.querySelectorAll('[data-state]').forEach(p=>p.addEventListener('click',()=>updateMapState(p.dataset.state)));
 bindPlaceFall();
 bindFeel();
 bindSalaryGame();
 bindRidge();
 bindLevel();
 bindLvmap();
 bindRace();
 bindDoors();
 bindGalaxy();
 bindWhy();
 bindUnlock();
 // switching career on the map: the old colours first fade back to grey (with the legend), then the page re-renders and
 // the new career's fellows drop in and light their states up, as on arrival
 stage.querySelectorAll('[data-place-family]').forEach(b=>b.addEventListener('click',()=>{const f=b.dataset.placeFamily;if(f===state.selectedFamily)return;
  const canvas=stage.querySelector('#placeCanvas'), go=()=>{state.selectedFamily=f;render()};
  if(!canvas||(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)){go();return;}
  if(canvas.classList.contains('fading')) return;   // already switching
  stage.querySelectorAll('[data-place-family]').forEach(x=>x.classList.toggle('active',x===b));
  const layer=canvas.querySelector('#placeFellows'); if(layer) layer.innerHTML='';   // fellows still falling disappear
  canvas.classList.add('fading'); setTimeout(()=>{ if(document.body.contains(canvas)) go(); },900);
 }));
}
window.__CAREER_TEST__={state,render,setPage,renderFlower,renderMap,renderTree};
if(window.__STORY__){DATA=adjustAiGeography(window.__STORY__);render();}else{fetch('data/story.json').then(r=>{if(!r.ok)throw new Error('Could not load story data');return r.json()}).then(d=>{DATA=adjustAiGeography(d);render()}).catch(err=>{stage.innerHTML=`<div style="padding:50px;background:white;color:#222"><h1>Could not load the project data.</h1><p>${esc(err.message)}</p></div>`});}
})();
