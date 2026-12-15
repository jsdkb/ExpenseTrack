/* ExpenseTrack — Cash flow (UX-GUIDELINE.md §11.10g; contract docs/v2-interfaces.md §7).
   Question: "How much money came into and went out of my current assets?"

   A tab of Books › Financial statements (tab key 'cf', js/books.js renderStatements draws the page head
   and the tabs). Loaded by index.html right after js/cals.js.

   - Current assets (found by the app, then the owner's own changes on top):
       1. the postable accounts under the top-most asset header named "Current assets" (or "Aset lancar",
          "Aktiva lancar", "Harta lancar"; a header like "Aktiva lancar lainnya" is used only when there is
          no other), plus any postable asset account outside every asset header whose account type is a
          current one (Cash/Bank, Accounts Receivable, Inventory, Prepaid Tax / Other CA, Other Current
          Asset and the Indonesian names);
       2. no such header (an Accurate chart not moved to the ERP chart): every postable asset account
          whose account type is a current one;
       3. none of those: the postable accounts under the header with code 1100 (the ERP chart's class).
       The owner adds or drops accounts in the "Counted as current assets" card: STATE.cfCurrent =
       {add, drop, at}. Counted = (found ∪ add) − drop.
   - Period = start + 1 day → end; the start is a balance at the end of that day. Posted journals only.
   - Per posted journal in the period: m = its net movement in current assets (debit +). m > 0 is money in,
     m < 0 money out; a move between two current-asset accounts nets to 0 and counts as neither.
     Net cash flow = money in + money out.
   - Check: Σ m = current assets at the end − at the start.

   The owner's current-asset changes are the private setting STATE.cfCurrent = {add, drop, at} (Drive
   appData; the newer `at` wins in mergeStates). STATE.cfLeaveOut (the 2026-12-14 left-out ticks) is kept
   in the state, unused here, for the separate cash flows planned next. No account, name or figure of the
   owner is in this file: the repo is public. Ledger links, pickers and Excel come from window.ETBooks (js/books.js). */
(function(){
  'use strict';
  const B=window.ETBooks;
  if(!B){console.warn('Cash flow: js/books.js did not load');return;}
  const D=B.dates,{money}=B;

  const CF_CSS=`
    table.data.cf-calc td{height:auto;min-height:44px;padding-top:10px;padding-bottom:10px}
    table.data.cf-calc td.num{width:1%;white-space:nowrap;vertical-align:top}
    table.data.cf-calc tbody tr:hover{background:transparent}
    .cf-chips{display:flex;gap:8px;flex-wrap:wrap}
    .cf-lo{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 4px}
    .cf-lo .badge{font-weight:500}
    .cf-opt{display:flex;align-items:center;gap:10px;padding:10px 4px;border-top:1px solid var(--border);cursor:pointer}
    .cf-opt input{width:20px;height:20px;flex-shrink:0}
    .cf-opt .bk-code{margin-right:6px}
    .cf-opt[hidden]{display:none}
    .cf-opt .cf-auto{margin-left:6px;font-size:12px;color:var(--text-3)}
    .cf-zero{margin:12px 0 0;padding:10px 12px;border-radius:8px;background:var(--surface-2,rgba(127,127,127,.08))}
    #cfMonths td.num,#cfMonths th.num{white-space:nowrap}
    @media (max-width:767px){table.data.cf-calc td.num{width:auto}}`;
  if(!document.getElementById('cf-css')){const s=document.createElement('style');s.id='cf-css';s.textContent=CF_CSS;document.head.appendChild(s);}

  /* ── Dates (session only): start '' = 31 Dec of last year, end '' = today ── */
  const F={start:'',end:''};
  const defStart=()=>`${+D.todayISO().slice(0,4)-1}-12-31`;
  function cfDates(){
    let S=D.validD(F.start)?F.start:defStart(),E=D.validD(F.end)?F.end:D.todayISO();
    if(S>E)[S,E]=[E,S];
    return{S,E};
  }

  /* ── The accounts ── */
  const CA_RE=/^\s*(current\s+assets?|aset\s+lancar|aktiva\s+lancar|harta\s+lancar)\b/i;
  const OTHER_RE=/\b(other|others|lain|lainnya)\b/i;
  // Account types (Accurate's and the usual Indonesian names) that are current assets.
  const CA_TYPE=/^\s*(cash\s*(\/|&|and)?\s*bank|kas\s*(\/|&|dan)?\s*bank|accounts?\s+receivables?|piutang(\s+usaha|\s+lain(nya|-lain)?)?|inventory|inventories|persediaan|prepaid\s+tax\s*\/\s*other\s+ca|other\s+current\s+assets?|(aset|aktiva|harta)\s+lancar(\s+lain(nya|-lain)?)?)\s*$/i;
  const cmpCode=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});
  function accounts(){try{return LEDGER().accounts||{};}catch(_){return{};}}
  const postable=a=>a&&(a.postable!=null?!!a.postable:!a.isParent);
  const isHead=a=>a&&a.kind==='asset'&&!postable(a)&&!a.archivedAt;
  function ups(acc,code){const out=[];let p=acc[code]&&acc[code].parent,n=0;while(p&&n++<50){out.push(String(p));p=acc[p]&&acc[p].parent;}return out;}
  const under=(acc,code,head)=>ups(acc,code).includes(head);
  const curType=a=>CA_TYPE.test(String(a.type||''));
  function recOf(){const r=(typeof STATE==='object'&&STATE&&STATE.cfCurrent)||null;
    return{add:r&&Array.isArray(r.add)?r.add.map(String):[],drop:r&&Array.isArray(r.drop)?r.drop.map(String):[],at:(r&&r.at)||''};}
  // The accounts the app finds itself → {head: {code, name} | null, how: 'group'|'type'|'code'|'', codes}.
  function foundCA(){
    const acc=accounts(),all=Object.values(acc).filter(a=>a&&a.id!=null),assets=all.filter(a=>a.kind==='asset'&&postable(a));
    const named=all.filter(a=>isHead(a)&&CA_RE.test(a.name||''));
    const main=named.filter(a=>!OTHER_RE.test(a.name||'')),pool=main.length?main:named;
    const h=pool.slice().sort((p,q)=>ups(acc,p.id).length-ups(acc,q.id).length||cmpCode(p.id,q.id))[0];
    const out=(head,how,xs)=>({head:head?{code:String(head.id),name:head.name||String(head.id)}:null,how,codes:[...new Set(xs.map(a=>String(a.id)))].sort(cmpCode)});
    if(h){const hc=String(h.id);
      const loose=assets.filter(a=>curType(a)&&!ups(acc,a.id).some(p=>isHead(acc[p])));   // current by type, outside every asset header
      return out(h,'group',[...assets.filter(a=>under(acc,String(a.id),hc)),...loose]);}
    const byType=assets.filter(curType);
    if(byType.length)return out(null,'type',byType);
    const c=all.find(a=>isHead(a)&&String(a.id)==='1100');
    if(c)return out(c,'code',assets.filter(a=>under(acc,String(a.id),'1100')));
    return out(null,'',[]);
  }
  // Counted = (found ∪ the owner's additions) − the owner's drops; only postable asset accounts in the chart.
  function currentAssets(){
    const acc=accounts(),f=foundCA(),r=recOf(),ok=c=>{const a=acc[c];return!!(a&&a.kind==='asset'&&postable(a));};
    const drop=new Set(r.drop),codes=[...new Set([...f.codes,...r.add])].filter(c=>ok(c)&&!drop.has(c)).sort(cmpCode);
    const add=r.add.filter(c=>ok(c)&&!f.codes.includes(c)),dropped=r.drop.filter(c=>f.codes.includes(c));
    return{head:f.head,how:f.how,found:f.codes,codes,add,drop:dropped};
  }
  function setCurrent(ids){
    const f=foundCA().codes,on=new Set((ids||[]).map(String));
    STATE.cfCurrent={add:[...on].filter(c=>!f.includes(c)).sort(cmpCode),drop:f.filter(c=>!on.has(c)),at:new Date().toISOString()};
    if(typeof scheduleDriveSave==='function')scheduleDriveSave();
  }
  /* ── The figures ── */
  const monthLabel=ym=>{const[y,m]=ym.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-GB',{month:'short',year:'numeric'});};
  function balanceOf(asOf,codes){
    const set=new Set(codes);let r;try{r=ledgerLib.bs(null,asOf);}catch(e){console.warn('Cash flow',e);return null;}
    return(r.assets||[]).filter(x=>set.has(String(x.code))).reduce((t,x)=>t+(x.amount||0),0);
  }
  // One posted journal → its net movement in the current assets (debit +).
  function moveOf(v,CA){let m=0;for(const l of v.lines||[])if(CA.has(String(l.account)))m+=Number(l.amount)||0;return m;}
  function cfData(){
    const{S,E}=cfDates(),ca=currentAssets();
    if(!ca.codes.length)return{S,E,ca,none:true};
    const CA=new Set(ca.codes);
    const start=balanceOf(S,ca.codes),end=balanceOf(E,ca.codes);if(start==null||end==null)return null;
    const from=S<E?D.addDays(S,1):'',months=new Map();
    if(from)for(let m=from.slice(0,7);m<=E.slice(0,7);m=D.addDays(D.mEnd(m+'-01'),1).slice(0,7))
      months.set(m,{ym:m,from:m+'-01'<from?from:m+'-01',to:D.mEnd(m+'-01')>E?E:D.mEnd(m+'-01'),inn:0,out:0,net:0,nIn:0,nOut:0});
    const T={inn:0,out:0,net:0,nIn:0,nOut:0};
    let vs=[];try{vs=Object.values(LEDGER().vouchers||{});}catch(_){}
    for(const v of vs){
      if(!v||v.status!=='posted'||!from||!(v.date>=from&&v.date<=E))continue;
      const m=moveOf(v,CA);if(!m)continue;
      const r=months.get(String(v.date).slice(0,7)),k=m>0?'inn':'out',n=m>0?'nIn':'nOut';
      T[k]+=m;T.net+=m;T[n]++;if(r){r[k]+=m;r.net+=m;r[n]++;}
    }
    const diff=T.net-(end-start);
    return{S,E,from,ca,start,end,T,months:[...months.values()],diff,ok:Math.abs(diff)<1,empty:!Math.round(start)&&!Math.round(end)&&!T.nIn&&!T.nOut};
  }

  /* ── The page ── */
  const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  const nameOf=c=>{const a=accounts()[c];return a?`${c} ${a.name||''}`.trim():c;};
  function chipsHTML(d){return`<div class="cf-chips">${B.pickChip('cf-start',`Start: ${D.dayLabel(d.S)}`)}${B.pickChip('cf-end',`End: ${D.dayLabel(d.E)}`)}</div>`;}
  function sumHTML(d){
    const{S,E,T,ca,from}=d,per=from?D.rangeLabel(from,E):D.dLong(E),cls=Math.round(T.net)<0?'bk-bad':Math.round(T.net)>0?'bk-good':'';
    const row=(k,label,sub,v,codes,f,t,o)=>`<tr data-c="${k}"${o&&o.tr?` class="${o.tr}"`:''}><td><div class="merchant-name">${escH(label)}</div>${sub?`<div class="merchant-sub">${escH(sub)}</div>`:''}</td>${B.figureCell(v,codes,f,t,label.replace(/^[−+=] /,''),o)}</tr>`;
    return`<section class="card span-12" id="cfSumCard">${cardHead('wallet',`${escH(D.dLong(S))} → ${escH(D.dLong(E))}`,`Current assets: ${plural(ca.codes.length,'account')}`,chipsHTML(d))}
      <div class="table-wrap"><table class="data cf-calc" id="cfSum"><tbody>
        ${row('start','Current assets at the start',D.dLong(S),d.start,ca.codes,'',S)}
        ${row('inn','+ Money in',`${plural(T.nIn,'journal')} · ${per}`,T.inn,ca.codes,from,E)}
        ${row('out','− Money out',`${plural(T.nOut,'journal')} · ${per}`,T.out,ca.codes,from,E)}
        ${row('end','Current assets at the end',D.dLong(E),d.end,ca.codes,'',E,{tr:'bk-tot'})}
        <tr class="bk-grand" data-c="net"><td class="${cls}">= Net cash flow</td><td class="num ${cls}" data-raw="${Math.round(T.net)}">${money(T.net)}</td></tr>
      </tbody><tfoot><tr class="bk-grand" id="cfCheck" data-ok="${d.ok?1:0}"><td>Check: money in + money out = change in balances</td>${B.checkCell(d.diff)}</tr></tfoot></table></div>
      ${d.empty?`<p class="cf-zero" id="cfZero">None of the ${plural(ca.codes.length,'account')} counted as current assets has any money or posted journal in this period. Check the list under <b>Counted as current assets</b>, or pick other dates.</p>`:''}
      <p class="help cf-note">Money moved between two of your current-asset accounts counts as neither in nor out. A card purchase counts when the card is paid.</p></section>`;
  }
  function monthsHTML(d){
    const{ca,T}=d;
    if(!d.months.length)return'';
    const cell=(v,f,t,label,k)=>`<td class="num${k==='net'?'':' hide-sm'}" data-k="${k}" data-raw="${Math.round(v)}">${B.figureHTML(v,ca.codes,f,t,label)}</td>`;
    const rows=d.months.map(r=>`<tr data-m="${r.ym}"><td>${escH(monthLabel(r.ym))}<div class="merchant-sub only-sm">In ${money(r.inn)} · out ${money(r.out)}</div></td>
      ${cell(r.inn,r.from,r.to,'Money in','inn')}${cell(r.out,r.from,r.to,'Money out','out')}
      <td class="num${Math.round(r.net)<0?' bk-bad':''}" data-k="net" data-raw="${Math.round(r.net)}">${B.figureHTML(r.net,ca.codes,r.from,r.to,'Net cash flow')}</td></tr>`).join('');
    const tot=`<tr class="bk-grand" id="cfMonthsTot"><td>Total</td>${['inn','out'].map(k=>`<td class="num hide-sm" data-k="${k}" data-raw="${Math.round(T[k])}">${money(T[k])}</td>`).join('')}<td class="num" data-k="net" data-raw="${Math.round(T.net)}">${money(T.net)}</td></tr>`;
    return`<section class="card flush span-12" id="cfMonthCard">${cardHead('calendar','By month','Money in, money out and the net cash flow of your current assets')}
      <div class="table-wrap"><table class="data" id="cfMonths"><thead><tr><th scope="col">Month</th><th scope="col" class="num hide-sm">Money in</th><th scope="col" class="num hide-sm">Money out</th><th scope="col" class="num">Net</th></tr></thead>
      <tbody>${rows}</tbody><tfoot>${tot}</tfoot></table></div>${B.STMT_HELP.replace('Click a column header to change its dates. ','')}</section>`;
  }
  const HOW={group:h=>`Found under the group “${h.name}”`,type:()=>'Found by their account type (cash and bank, receivables, inventory, other current assets)',code:h=>`Found under the group ${h.code} ${h.name}`};
  function currentHTML(ca){
    const how=ca.how&&HOW[ca.how]?HOW[ca.how](ca.head||{}):'The app found none';
    const yours=[ca.add.length?`${plural(ca.add.length,'account')} added by you`:'',ca.drop.length?`${plural(ca.drop.length,'account')} taken out by you`:''].filter(Boolean).join(' · ');
    const list=ca.codes.length?`<div class="cf-lo" id="cfCurList">${ca.codes.map(c=>`<span class="badge" data-acc="${escH(c)}">${escH(nameOf(c))}</span>`).join('')}</div>`
      :'<p class="muted" id="cfCurList" style="margin:0 0 4px">No accounts counted yet.</p>';
    return`<section class="card span-12" id="cfCurCard">${cardHead('landmark','Counted as current assets',`${plural(ca.codes.length,'account')} · ${escH(how)}${yours?' · '+escH(yours):''}`,`<button type="button" class="btn btn-secondary btn-sm" data-cf="current" id="cfCurBtn">Change</button>`)}${list}</section>`;
  }
  function cfView(){
    const actions=`<button class="btn btn-secondary btn-sm" data-cf="xl" id="cfXL">${ic('download','s16')}Download Excel</button>${hideBtn()}`;
    const desc='How much money came into and went out of your current assets. From posted journals.';
    const d=cfData();
    if(!d)return{desc,actions,body:`<div class="card">${emptyHTML('triangle-alert','Pick a valid date')}</div>`};
    if(d.none)return{desc,actions:hideBtn(),body:`<div class="card" id="cfNone">${emptyHTML('triangle-alert','No current-asset accounts found')}<p class="muted" style="text-align:center;margin:0 0 12px">The app looks for a group named “Current assets” in your chart, or for accounts of a cash, bank, receivable or other current-asset type. Choose the accounts yourself:</p><p style="text-align:center;margin:0"><button type="button" class="btn btn-primary btn-sm" data-cf="current" id="cfCurBtn">Choose accounts</button></p></div>`};
    return{desc,actions,body:`<div class="grid">${sumHTML(d)}${monthsHTML(d)}${currentHTML(d.ca)}</div>`};
  }

  /* ── Current assets: a tick-box sheet of every postable asset account ── */
  function currentSheet(){
    const ca=currentAssets(),on=new Set(ca.codes),found=new Set(ca.found),acc=accounts();
    const xs=Object.values(acc).filter(a=>a&&a.kind==='asset'&&postable(a)&&(!a.archivedAt||on.has(String(a.id)))).sort((p,q)=>cmpCode(p.id,q.id));
    const body=xs.map(a=>{const c=String(a.id);return`<label class="cf-opt" data-kind="asset" data-q="${escH(`${c} ${a.name||''}`.toLowerCase())}"><input type="checkbox" class="cf-cbox" data-acc="${escH(c)}"${on.has(c)?' checked':''}><span><span class="bk-code">${escH(c)}</span>${escH(a.name||'')}${found.has(c)?'<span class="cf-auto">found by the app</span>':''}</span></label>`;}).join('');
    const s=openSheet({title:'Counted as current assets',body:`<p class="muted" style="margin:0 0 12px">The cash flow follows the money in the ticked accounts. Your book does not change.</p>
      <input class="input" id="cfCurQ" type="search" placeholder="Search accounts" aria-label="Search accounts" autocomplete="off" style="width:100%;margin-bottom:8px">
      <div id="cfCurOpts">${body||'<p class="muted">No asset accounts in your chart.</p>'}</div>`,
      foot:`<button class="btn btn-secondary" id="cfCurReset">Use the app’s choice</button><button class="btn btn-secondary" onclick="closeTopSheet(true)">Cancel</button><button class="btn btn-primary" id="cfCurSave">Save</button>`,onEnter:()=>save()});
    function done(ids){s.close(true);setCurrent(ids);toast(`${plural(currentAssets().codes.length,'account')} counted as current assets`);renderAll();}
    function save(){done([...s.sheet.querySelectorAll('.cf-cbox')].filter(b=>b.checked).map(b=>b.dataset.acc));}
    s.sheet.querySelector('#cfCurSave').onclick=save;
    s.sheet.querySelector('#cfCurReset').onclick=()=>done(foundCA().codes);
    const q=s.sheet.querySelector('#cfCurQ');
    q.oninput=()=>{const t=q.value.trim().toLowerCase();for(const o of s.sheet.querySelectorAll('.cf-opt'))o.hidden=!!t&&!o.dataset.q.includes(t);};
  }

  /* ── Excel: the summary, the months, the counted accounts ── */
  function xlCF(){
    const d=cfData();if(!d||d.none)return false;const{S,E,T}=d,one=(label,v,s)=>({v:['',label,v],s});
    const rows=[{v:['SUMMARY'],s:'sec'},one(`Current assets at the start (${D.dLong(S)})`,d.start),one(`+ Money in (${plural(T.nIn,'journal')})`,T.inn),one(`− Money out (${plural(T.nOut,'journal')})`,T.out),
      one(`Current assets at the end (${D.dLong(E)})`,d.end,'tot'),one('= Net cash flow',T.net,'grand'),
      one('Check: money in + money out = change in balances',d.diff),{v:[]},
      {v:['BY MONTH'],s:'sec'},{v:['','Month','Money in','Money out','Net'],s:'tot'},
      ...d.months.map(r=>({v:['',monthLabel(r.ym),r.inn,r.out,r.net]})),{v:['','Total',T.inn,T.out,T.net],s:'grand'},{v:[]},
      {v:['CURRENT ASSETS'],s:'sec'},...d.ca.codes.map(c=>({v:[c,(accounts()[c]||{}).name||'']}))];
    return B.xlReport({file:`cash-flow-${S}_${E}.xlsx`,sheet:'Cash flow',numCols:[3,4,5],
      title:`Cash flow · ${D.dLong(S)} → ${D.dLong(E)}`,sub:`Amounts in Rp · current assets = ${plural(d.ca.codes.length,'account')} (listed below) · posted journals from the day after the start to the end`,
      head:['Code','Description','Amount','',''],widths:[12,52,20,20,20],rows});
  }

  /* ── Pickers (any day) ── */
  const asOf=k=>()=>D.asOfFor(k);
  B.registerPicker('cf-start',{type:'asof',title:'Start: balance at the end of',get:()=>cfDates().S,
    presets:()=>[['endLastYear','End of last year',asOf('endLastYear')],['endLastMonth','End of last month',asOf('endLastMonth')],['today','Today',asOf('today')]],
    set:(v,k)=>{F.start=k==='endLastYear'?'':v;}});
  B.registerPicker('cf-end',{type:'asof',title:'End: balance at the end of',get:()=>cfDates().E,
    presets:()=>[['today','Today',asOf('today')],['endLastMonth','End of last month',asOf('endLastMonth')],['endLastYear','End of last year',asOf('endLastYear')]],
    set:(v,k)=>{F.end=k==='today'?'':v;}});

  /* ── Events: this tab's own buttons (data-cf) ── */
  const onTab=()=>ACTIVE_TAB==='bs'&&typeof pageView==='function'&&pageView('bs')==='cf';
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-cf]');if(!el||el.disabled||!onTab()||!B.bookReady())return;
    if(el.dataset.cf==='current')currentSheet();
    else if(el.dataset.cf==='xl'){el.disabled=true;Promise.resolve(xlCF()).finally(()=>{el.disabled=false;});}
  });

  // For js/books.js (the tab) and tests. No personal data.
  window.ETCashflow=Object.freeze({view:cfView,data:cfData,dates:cfDates,currentAssets,foundCA,moveOf,setCurrent,currentSheet});
})();
