/* ExpenseTrack — SPT vs Real (UX-GUIDELINE §11.12a; contract docs/v2-interfaces.md §3, sptTicks).
   Question: "What did I file, what will I report next, and what do I actually own?"
   Three figures with fixed meanings, account by account:
     Filed SPT = the asset list the owner filed (STATE.sptFiled, latest year; js/sptfiled.js);
     Next SPT  = accounts ticked to be reported in the next return (isReported);
     Real      = every asset in the book at its latest month, at book value, ticked or not.
   Piutang (the Reported CALS rule, ETCals.isPiutang) is kept out of Next SPT and Real and shown on
   its own line, and so are Titipan uang (typed in Reported CALS) and debts.
   The bridge walks from the filed total to Real; its last figure is checked against the book's own
   asset total, which is added up separately. Only the ticks write anything, through toggleDeclared.
   This is the first tab of the SPT page (key `sptreal`); the second, SPT pack (tab key `spt`), is
   EXTRAS.renderSpt in js/extras.js. PAGE_TABS in index.html holds which one is open.
   No personal data in this file: the repo is public. Entry point: window.SPTREAL. */
(function(){
  'use strict';
  const X=window.SPTREAL={};
  let SHOW='all';   // 'all' | 'gaps' (session only)
  const zero=v=>Math.abs(v||0)<1;
  const money=n=>`<span class="amt">${fmtIDR(n)}</span>`;
  const signed=n=>`<span class="amt">${zero(n)?fmtIDR(0):(n<0?'−':'+')+fmtIDR(Math.abs(n))}</span>`;
  const ml=k=>k?escH(monthLabel(k)):'—';
  const dash='<span class="faint">—</span>';
  const isPiu=a=>!!(window.ETCals&&ETCals.isPiutang&&ETCals.isPiutang({code:a.id,name:a.name}));
  const sum=(l,f)=>l.reduce((t,x)=>t+(f(x)||0),0);

  /* What the app can tell by itself about the gap Real − Filed. */
  const STATUS={
    same:{label:'Same as filed',cls:'good'},
    moved:{label:'Balance moved since filing',cls:''},
    differs:{label:'Different at year end',cls:'warn',look:true},
    missing:{label:'Not in the filed SPT',cls:'warn',look:true},
    fresh:{label:'New since filing',cls:''},
  };
  function statusOf(r){
    if(r.filed==null)return r.ye!=null&&zero(r.ye)?'fresh':'missing';
    if(r.ye!=null&&!zero(r.ye-r.filed))return'differs';
    return zero(r.now-r.filed)?'same':'moved';
  }

  function data(){
    const year=latestFiledSpt(),next=nextSptYear(),ms=wMonths(),ni=ms.length-1;
    const c=year&&window.SPTF?SPTF.compare(year):null;
    if(!c||ni<0)return{year:null,next};
    const row=(g,filed,rows)=>{const a=wAcc(g.id),r={id:g.id,name:g.name,group:g.group,groupLabel:g.groupLabel,suspended:g.suspended,filed,ye:c.yeMonth?g.ye:null,now:g.now||0,rows,next:isReported(g.id),piutang:isPiu(a)};
      r.gap=r.now-(filed||0);r.status=statusOf(r);r.look=!!STATUS[r.status].look;return r;};
    const all=[...c.linked.map(g=>row(g,g.filed,g.rows.map(x=>x.no))),...c.notIn.map(g=>row(g,null,[]))];
    const gi=id=>{const i=W().groups.findIndex(g=>g.id===id);return i<0?99:i;};
    all.sort((p,q)=>gi(p.group)-gi(q.group)||String(p.id).localeCompare(String(q.id),'en',{numeric:true}));
    const main=all.filter(r=>!r.piutang),piu=all.filter(r=>r.piutang);
    const inF=main.filter(r=>r.filed!=null),out=main.filter(r=>r.filed==null),hasYe=!!c.yeMonth;
    const T=wTotals(ni,'book'),piuNow=sum(wAccountsAll().filter(a=>a.side==='asset'&&isPiu(a)),a=>wValue(a,ni,'book'));
    const real=T.assets-piuNow;   // from the book's own total, not from the rows
    const steps=[
      {k:'filed',label:`Filed SPT ${year}`,sub:`${c.rows.length} rows you filed`,v:c.totals.filed,total:true},
      {k:'piutang',label:'Filed rows that are Piutang',sub:'Kept on their own line below',v:-sum(piu,r=>r.filed)},
      {k:'unlinked',label:'Filed rows with no account in your book',sub:`${c.unlinked.length} row${c.unlinked.length===1?'':'s'}, link them on the SPT pack`,v:-c.totals.unlinked},
      ...(hasYe?[{k:'differs',label:'Filed amount differs from the book',sub:`Same accounts, book at ${ml(c.yeMonth)}`,v:sum(inF,r=>r.ye-r.filed)},
        {k:'moved',label:'Balances moved since then',sub:`${ml(c.yeMonth)} → ${ml(c.nowMonth)}`,v:sum(inF,r=>r.now-r.ye)}]
        :[{k:'moved',label:'Balances now against the filed amounts',sub:'Same accounts',v:sum(inF,r=>r.now-r.filed)}]),
      {k:'missing',label:'Assets not in the filed SPT',sub:hasYe?`Already in your book at ${ml(c.yeMonth)}`:'In your book',v:sum(out.filter(r=>r.status==='missing'),r=>r.now)},
      ...(hasYe?[{k:'fresh',label:'New since filing',sub:`Accounts at zero at ${ml(c.yeMonth)}`,v:sum(out.filter(r=>r.status==='fresh'),r=>r.now)}]:[]),
    ].filter(s=>s.total||!zero(s.v));
    const walked=sum(steps,s=>s.v);
    const tr=((STATE.calsIn||{})[String(c.nowMonth).slice(0,4)])||null;
    return{year,next,c,rows:main,piu,unlinked:c.unlinked,steps,walked,real,check:walked-real,
      filed:c.totals.filed,nextTotal:sum(main.filter(r=>r.next),r=>r.now),nextCount:main.filter(r=>r.next&&!zero(r.now)).length,
      offTotal:sum(main.filter(r=>!r.next),r=>r.now),offCount:main.filter(r=>!r.next&&!zero(r.now)).length,
      piuNow,titipan:tr&&!tr.deleted&&Number.isFinite(tr.titipan)?tr.titipan:null,debts:T.liab,net:T.net,
      yeMonth:c.yeMonth,nowMonth:c.nowMonth,partial:c.partial,look:main.filter(r=>r.look).length+c.unlinked.length};
  }
  X.data=data;
  X.show=function(v){SHOW=v==='gaps'?'gaps':'all';renderAll();};
  X.openPack=function(y){setTab('spt');if(window.EXTRAS)EXTRAS.sptYear(y||nextSptYear()-1);};

  function bridgeHTML(d){
    const line=(k,label,sub,v,cls)=>`<tr${cls?` class="${cls}"`:''} data-step="${k}"><td><div class="merchant-name">${escH(label)}</div>${sub?`<div class="merchant-sub">${sub}</div>`:''}</td><td class="num">${v}</td></tr>`;
    const ok=zero(d.check);
    return`<section class="card flush span-7" id="srBridge">${cardHead('arrow-left-right','From your SPT to what you own','Every rupiah between the two totals')}
      <div class="table-wrap"><table class="data"><thead><tr><th scope="col">Step</th><th scope="col" class="num">Amount</th></tr></thead><tbody>
      ${d.steps.map(s=>line(s.k,s.label,s.sub,s.total?money(s.v):signed(s.v))).join('')}
      ${line('real',`Real assets, ${monthLabel(d.nowMonth)}`,'All assets in your book, without Piutang',money(d.real),'ex-total')}
      <tr data-step="check" data-ok="${ok?1:0}"><td><div class="merchant-sub">Check: the steps add up to your book</div></td><td class="num">${ok?`<span class="badge good">${ic('check')} Adds up</span>`:`<span class="badge bad">Off by ${money(d.check)}</span>`}</td></tr>
      </tbody></table></div></section>`;
  }
  function apartHTML(d){
    const li=(k,label,sub,v)=>`<div class="list-item" data-apart="${k}"><span class="li-body"><span class="li-title" style="display:block">${label}</span><span class="li-sub" style="display:block">${sub}</span></span><span>${v}</span></div>`;
    return`<section class="card span-5" id="srApart">${cardHead('wallet','From real assets to net worth','Kept out of Real, shown here')}<div class="list">
      ${li('real','Real assets',ml(d.nowMonth),money(d.real))}
      ${li('piutang','+ Piutang','Money others owe you',money(d.piuNow))}
      ${li('debts','− Debts','Loans, cards and other liabilities',money(d.debts))}
      ${li('net','<strong>= Net worth</strong>','Book value, as on the Net worth page',`<strong>${money(d.net)}</strong>`)}
      ${li('titipan','Titipan uang','Not in your bank yet, so not counted above',d.titipan==null?dash:money(d.titipan))}
      </div></section>`;
  }
  function tableHTML(d){
    const list=SHOW==='gaps'?d.rows.filter(r=>r.status!=='same'):d.rows;let body='',g=null;
    const badge=s=>`<span class="badge ${STATUS[s].cls}">${STATUS[s].label}</span>`;
    for(const r of list){
      if(r.group!==g){g=r.group;body+=`<tr class="group-row"><th scope="rowgroup" colspan="6">${escH(r.groupLabel)}</th></tr>`;}
      body+=`<tr data-acc="${escH(r.id)}"><td class="merchant ex-full"><div class="merchant-name">${escH(r.name)}${r.suspended?' <span class="badge susp-badge">Suspended</span>':''}</div><div class="merchant-sub">${escH(r.id)}</div></td>
        <td class="num amt" data-label="Filed SPT ${d.year}">${r.filed==null?dash:money(r.filed)}</td>
        <td class="num" data-label="Next SPT ${d.next}"><label class="check sr-tick"><input type="checkbox" ${r.next?'checked':''} onclick="toggleDeclared('${escAttr(r.id)}',event)" aria-label="Report in SPT ${d.next}: ${escH(r.name)}"> ${r.next?money(r.now):'<span class="faint">Not reported</span>'}</label></td>
        <td class="num amt" data-label="Real ${ml(d.nowMonth)}">${money(r.now)}</td>
        <td class="num amt" data-label="Real − filed">${zero(r.gap)?dash:signed(r.gap)}</td>
        <td data-label="What the app sees">${badge(r.status)}</td></tr>`;
    }
    if(d.unlinked.length){
      body+=`<tr class="group-row"><th scope="rowgroup" colspan="6">Filed, but no account in your book</th></tr>`+d.unlinked.map(x=>`<tr data-filed="${x.no}"><td class="merchant ex-full"><div class="merchant-name">${escH([x.desc||x.kode,x.inst].filter(Boolean).join(' · ')||'(no description)')}</div><div class="merchant-sub">filed row ${x.no}</div></td>
        <td class="num amt" data-label="Filed SPT ${d.year}">${money(x.value)}</td><td class="num hide-sm">${dash}</td><td class="num hide-sm">${dash}</td><td class="num amt" data-label="Real − filed">${signed(-x.value)}</td>
        <td data-label="What the app sees"><span class="badge warn">${x.same&&x.same.length?`Same amount as row ${x.same.join(', ')}`:'Not linked'}</span></td></tr>`).join('');
    }
    const filedMain=sum(d.rows,r=>r.filed)+sum(d.unlinked,x=>x.value);
    const total=`<tr class="ex-total"><td class="ex-full">Total${d.piu.length?' without Piutang':''}</td><td class="num amt" data-label="Filed SPT ${d.year}">${money(filedMain)}</td><td class="num amt" data-label="Next SPT ${d.next}">${money(d.nextTotal)}</td><td class="num amt" data-label="Real">${money(d.real)}</td><td class="num amt" data-label="Real − filed">${signed(d.real-filedMain)}</td><td class="hide-sm"></td></tr>`;
    const seg=`<div class="seg sm" role="group" aria-label="Accounts shown">${[['all','All'],['gaps','Gaps only']].map(([v,l])=>`<button type="button" aria-pressed="${SHOW===v}" onclick="SPTREAL.show('${v}')">${l}</button>`).join('')}</div>`;
    return`<section class="card flush span-12" id="srAccounts">${cardHead('landmark','Account by account',`Tick what you will report in SPT ${d.next}. The total always covers every account.`,seg)}
      <div class="table-wrap"><table class="data ex-rows" id="srTable"><thead><tr><th scope="col">Account</th><th scope="col" class="num">Filed SPT ${d.year}</th><th scope="col" class="num">Next SPT ${d.next}</th><th scope="col" class="num">Real ${ml(d.nowMonth)}</th><th scope="col" class="num">Real − filed</th><th scope="col">What the app sees</th></tr></thead><tbody>${body}${total}</tbody></table></div></section>`;
  }
  const TABS=[['sptreal','SPT vs Real'],['spt','SPT pack']];
  X.head=(desc,actions)=>`${pageHead('SPT',desc,actions)}<div class="seg bk-ptabs" id="sptViewSeg" role="group" aria-label="SPT view" style="margin-bottom:20px;max-width:100%">${TABS.map(([k,l])=>`<button type="button" aria-pressed="${pageView('sptreal')===k}" onclick="setTab('${k}')">${l}</button>`).join('')}</div>`;
  const render=()=>pageView('sptreal')==='spt'&&window.EXTRAS?EXTRAS.renderSpt():renderReal();
  function renderReal(){
    const desc='What you filed, what you will report next, and what you own';
    if(!W())return`${X.head(desc)}${wealthEmptyHTML()}`;
    const d=data();
    if(!d.year)return`${X.head(desc,hideBtn())}<div class="card" id="srEmpty">${emptyHTML('file-plus','Add your last filed SPT first','Open the SPT pack','SPTREAL.openPack()')}</div>`;
    const n=(k,w)=>`${k} ${w}${k===1?'':'s'}`;
    const kpis=[
      kpiCard({label:`Filed SPT ${d.year}`,value:kpiMoney(d.filed),sub:'<span class="vs">What you filed, never moves</span>'}),
      kpiCard({label:`Next SPT ${d.next}`,value:kpiMoney(d.nextTotal),sub:`<span class="vs">${n(d.nextCount,'account')} ticked, at the ${ml(d.nowMonth)} balance</span>`}),
      kpiCard({label:'Real',value:kpiMoney(d.real),sub:`<span class="vs">All assets, ${ml(d.nowMonth)}, book value</span>`}),
      kpiCard({label:'Real, not in Next SPT',value:kpiMoney(d.offTotal),sub:`<span class="vs">${n(d.offCount,'account')} not ticked · ${n(d.look,'item')} to look at</span>`}),
    ].join('');
    const warn=d.partial?`<div class="banner warn" style="border-radius:var(--radius-sm);margin-bottom:12px;padding:10px 14px">${ic('triangle-alert')}<span class="msg">December ${d.year} is not in your book, so the filed amounts are compared with ${ml(d.yeMonth)}.</span></div>`:'';
    return`${X.head(desc,hideBtn())}${warn}
      <div class="grid" id="srKpis">${kpis}</div><div class="grid">${bridgeHTML(d)}${apartHTML(d)}</div><div class="grid">${tableHTML(d)}</div>
      <p class="ex-note">Book values throughout: the filed list uses cost for investments, so market gains are not counted as a gap. A gap is a question to check, not proof that the return is wrong; ask your tax consultant about anything that belongs in it.</p>`;
  }
  registerPage({key:'sptreal',label:'SPT',icon:'file-text',group:'wealth',order:60,needs:'wealth',render});
})();
