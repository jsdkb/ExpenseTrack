/* ExpenseTrack — Cash flow (UX-GUIDELINE.md §11.10g; contract docs/v2-interfaces.md §7).
   Question: "How much did my current assets grow or shrink, leaving out the one-off accounts I picked
   and the Hibah I received?"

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
   - Per posted journal in the period: m = its net movement in current assets (debit +).
       o = its net debit to the left-out accounts (the owner's pick). Money that left current assets for
           them (m < 0, o > 0) is added back: min(−m, o); money that came back from them (m > 0, o < 0)
           is taken off: min(m, −o).
       h = its net credit to the Hibah accounts (ETCals.isHibah: equity named, or grouped under, "Hibah").
           Money it brought in (m′ > 0, h > 0, m′ = m after the step above) is taken off: min(m′, h);
           Hibah given back (m′ < 0, h < 0) is added back the same way.
       everyday = m′ − hibah part.
     So a left-out cost paid by card counts only when the card is paid (that journal has no left-out line).
   - Check: Σ m = current assets at the end − at the start.

   The left-out accounts are the owner's private setting STATE.cfLeaveOut = {ids, at}, the current-asset
   changes STATE.cfCurrent = {add, drop, at} (Drive appData; for each the newer `at` wins in mergeStates). No account, name or figure of the owner is in this file: the repo is
   public. Ledger links, pickers and Excel come from window.ETBooks (js/books.js). */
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
    .cf-kind{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--text-3);margin:14px 0 2px;font-weight:500}
    .cf-kind:first-child{margin-top:0}
    .cf-opt[hidden],.cf-kind[hidden]{display:none}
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
  function hibahCodes(){
    const isH=window.ETCals&&ETCals.isHibah;if(!isH)return[];
    return Object.values(accounts()).filter(a=>a&&a.kind==='equity'&&postable(a)&&isH({code:a.id,name:a.name})).map(a=>String(a.id)).sort(cmpCode);
  }
  function leaveRec(){const r=(typeof STATE==='object'&&STATE&&STATE.cfLeaveOut)||null;return r&&Array.isArray(r.ids)?r:{ids:[],at:''};}
  function leaveCodes(ca){const acc=accounts(),c=new Set(ca);return[...new Set(leaveRec().ids.map(String))].filter(k=>acc[k]&&!c.has(k)).sort(cmpCode);}
  function setLeaveOut(ids){
    STATE.cfLeaveOut={ids:[...new Set((ids||[]).map(String))].sort(cmpCode),at:new Date().toISOString()};
    if(typeof scheduleDriveSave==='function')scheduleDriveSave();
  }

  /* ── The figures ── */
  const monthLabel=ym=>{const[y,m]=ym.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString('en-GB',{month:'short',year:'numeric'});};
  function balanceOf(asOf,codes){
    const set=new Set(codes);let r;try{r=ledgerLib.bs(null,asOf);}catch(e){console.warn('Cash flow',e);return null;}
    return(r.assets||[]).filter(x=>set.has(String(x.code))).reduce((t,x)=>t+(x.amount||0),0);
  }
  // One posted journal → {m, add, hib, every}.
  function split(v,CA,LO,HB){
    let m=0,o=0,h=0;
    for(const l of v.lines||[]){const a=String(l.account),x=Number(l.amount)||0;if(CA.has(a))m+=x;else if(LO.has(a))o+=x;else if(HB.has(a))h-=x;}
    const add=m<0&&o>0?Math.min(-m,o):m>0&&o<0?-Math.min(m,-o):0,m2=m+add;
    const hib=m2>0&&h>0?Math.min(m2,h):m2<0&&h<0?-Math.min(-m2,-h):0;
    return{m,add,hib,every:m2-hib};
  }
  function cfData(){
    const{S,E}=cfDates(),ca=currentAssets();
    if(!ca.codes.length)return{S,E,ca,none:true};
    const lo=leaveCodes(ca.codes),hb=hibahCodes().filter(c=>!ca.codes.includes(c)&&!lo.includes(c));
    const CA=new Set(ca.codes),LO=new Set(lo),HB=new Set(hb);
    const start=balanceOf(S,ca.codes),end=balanceOf(E,ca.codes);if(start==null||end==null)return null;
    const from=S<E?D.addDays(S,1):'',months=new Map();
    if(from)for(let m=from.slice(0,7);m<=E.slice(0,7);m=D.addDays(D.mEnd(m+'-01'),1).slice(0,7))
      months.set(m,{ym:m,from:m+'-01'<from?from:m+'-01',to:D.mEnd(m+'-01')>E?E:D.mEnd(m+'-01'),m:0,add:0,hib:0,every:0,n:0,nLo:0,nHb:0});
    const T={m:0,add:0,hib:0,every:0,nLo:0,nHb:0};let vsIn=0;
    let vs=[];try{vs=Object.values(LEDGER().vouchers||{});}catch(_){}
    for(const v of vs){
      if(!v||v.status!=='posted'||!from||!(v.date>=from&&v.date<=E))continue;
      const x=split(v,CA,LO,HB);if(!x.m&&!x.add&&!x.hib)continue;vsIn++;
      const r=months.get(String(v.date).slice(0,7));
      for(const k of['m','add','hib','every']){T[k]+=x[k];if(r)r[k]+=x[k];}
      if(x.add){T.nLo++;if(r)r.nLo++;}if(x.hib){T.nHb++;if(r)r.nHb++;}if(r)r.n++;
    }
    const diff=T.m-(end-start);
    return{S,E,from,ca,lo,hb,start,end,T,months:[...months.values()],diff,ok:Math.abs(diff)<1,empty:!Math.round(start)&&!Math.round(end)&&!vsIn};
  }

  /* ── The page ── */
  const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  const nameOf=c=>{const a=accounts()[c];return a?`${c} ${a.name||''}`.trim():c;};
  function chipsHTML(d){return`<div class="cf-chips">${B.pickChip('cf-start',`Start: ${D.dayLabel(d.S)}`)}${B.pickChip('cf-end',`End: ${D.dayLabel(d.E)}`)}</div>`;}
  function sumHTML(d){
    const{S,E,T,ca,from}=d,per=from?D.rangeLabel(from,E):D.dLong(E),cls=Math.round(T.every)<0?'bk-bad':Math.round(T.every)>0?'bk-good':'';
    const row=(k,label,sub,v,codes,f,t,o)=>`<tr data-c="${k}"${o&&o.tr?` class="${o.tr}"`:''}><td><div class="merchant-name">${escH(label)}</div>${sub?`<div class="merchant-sub">${escH(sub)}</div>`:''}</td>${B.figureCell(v,codes,f,t,label.replace(/^[−+=] /,''),o)}</tr>`;
    return`<section class="card span-12" id="cfSumCard">${cardHead('wallet',`${escH(D.dLong(S))} → ${escH(D.dLong(E))}`,`Current assets: ${plural(ca.codes.length,'account')}`,chipsHTML(d))}
      <div class="table-wrap"><table class="data cf-calc" id="cfSum"><tbody>
        ${row('start','Current assets at the start',D.dLong(S),d.start,ca.codes,'',S)}
        ${row('end','Current assets at the end',D.dLong(E),d.end,ca.codes,'',E)}
        ${row('chg','= Change in current assets',per,T.m,ca.codes,from,E,{tr:'bk-tot'})}
        ${row('lo','+ Left-out accounts added back',d.lo.length?`${plural(T.nLo,'journal')} · the accounts you left out`:'No accounts left out yet',T.add,d.lo,from,E)}
        ${row('hib','− Hibah received taken off',d.hb.length?`${plural(T.nHb,'journal')} · equity accounts named Hibah`:'No equity account named Hibah',T.hib,d.hb,from,E)}
        <tr class="bk-grand" data-c="every"><td class="${cls}">= Everyday net cash flow</td><td class="num ${cls}" data-raw="${Math.round(T.every)}">${money(T.every)}</td></tr>
      </tbody><tfoot><tr class="bk-grand" id="cfCheck" data-ok="${d.ok?1:0}"><td>Check: journals = change in balances</td>${B.checkCell(d.diff)}</tr></tfoot></table></div>
      ${d.empty?`<p class="cf-zero" id="cfZero">None of the ${plural(ca.codes.length,'account')} counted as current assets has any money or posted journal in this period. Check the list under <b>Counted as current assets</b>, or pick other dates.</p>`:''}
      <p class="help cf-note">A left-out cost paid by card counts when the card is paid, not when it was spent. Hibah = equity accounts named, or grouped under, "Hibah".</p></section>`;
  }
  function monthsHTML(d){
    const{ca,lo,hb,T}=d;
    if(!d.months.length)return'';
    const cell=(v,codes,f,t,label,k)=>`<td class="num${k==='every'?'':' hide-sm'}" data-k="${k}" data-raw="${Math.round(v)}">${B.figureHTML(v,codes,f,t,label)}</td>`;
    const rows=d.months.map(r=>`<tr data-m="${r.ym}"><td>${escH(monthLabel(r.ym))}<div class="merchant-sub only-sm">Change ${money(r.m)}${r.add?` · added back ${money(r.add)}`:''}${r.hib?` · Hibah ${money(r.hib)}`:''}</div></td>
      ${cell(r.m,ca.codes,r.from,r.to,'Current assets','m')}${cell(r.add,lo,r.from,r.to,'Left-out accounts','add')}${cell(r.hib,hb,r.from,r.to,'Hibah','hib')}
      <td class="num${Math.round(r.every)<0?' bk-bad':''}" data-k="every" data-raw="${Math.round(r.every)}">${money(r.every)}</td></tr>`).join('');
    const tot=`<tr class="bk-grand" id="cfMonthsTot"><td>Total</td>${['m','add','hib'].map(k=>`<td class="num hide-sm" data-k="${k}" data-raw="${Math.round(T[k])}">${money(T[k])}</td>`).join('')}<td class="num" data-k="every" data-raw="${Math.round(T.every)}">${money(T.every)}</td></tr>`;
    return`<section class="card flush span-12" id="cfMonthCard">${cardHead('calendar','By month','Change in current assets, what is added back and taken off, and the everyday net')}
      <div class="table-wrap"><table class="data" id="cfMonths"><thead><tr><th scope="col">Month</th><th scope="col" class="num hide-sm">Change</th><th scope="col" class="num hide-sm">Left out, added back</th><th scope="col" class="num hide-sm">Hibah, taken off</th><th scope="col" class="num">Everyday net</th></tr></thead>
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
  function leaveHTML(d){
    const list=d.lo.length?`<div class="cf-lo" id="cfLeaveList">${d.lo.map(c=>`<span class="badge">${escH(nameOf(c))}</span>`).join('')}</div>`
      :'<p class="muted" id="cfLeaveList" style="margin:0 0 4px">Nothing left out yet. Tick the accounts of big one-off costs, such as a house or an event, to keep them out of the everyday figure.</p>';
    return`<section class="card span-12" id="cfLeaveCard">${cardHead('list-tree','Left out of the everyday cash flow',d.lo.length?plural(d.lo.length,'account'):'',`<button type="button" class="btn btn-secondary btn-sm" data-cf="leave" id="cfLeaveBtn">${d.lo.length?'Change':'Choose accounts'}</button>`)}${list}</section>`;
  }
  function cfView(){
    const actions=`<button class="btn btn-secondary btn-sm" data-cf="xl" id="cfXL">${ic('download','s16')}Download Excel</button>${hideBtn()}`;
    const desc='How much your current assets grew or shrank, without the accounts you left out and without Hibah received. From posted journals.';
    const d=cfData();
    if(!d)return{desc,actions,body:`<div class="card">${emptyHTML('triangle-alert','Pick a valid date')}</div>`};
    if(d.none)return{desc,actions:hideBtn(),body:`<div class="card" id="cfNone">${emptyHTML('triangle-alert','No current-asset accounts found')}<p class="muted" style="text-align:center;margin:0 0 12px">The app looks for a group named “Current assets” in your chart, or for accounts of a cash, bank, receivable or other current-asset type. Choose the accounts yourself:</p><p style="text-align:center;margin:0"><button type="button" class="btn btn-primary btn-sm" data-cf="current" id="cfCurBtn">Choose accounts</button></p></div>`};
    return{desc,actions,body:`<div class="grid">${sumHTML(d)}${monthsHTML(d)}${currentHTML(d.ca)}${leaveHTML(d)}</div>`};
  }

  /* ── Left-out accounts: a tick-box sheet (any postable account outside current assets) ── */
  const KINDS=[['expense','Expenses'],['asset','Other assets'],['liability','Liabilities'],['equity','Equity'],['income','Income']];
  function leaveSheet(){
    const ca=new Set(currentAssets().codes),on=new Set(leaveRec().ids.map(String)),acc=Object.values(accounts()).filter(a=>a&&postable(a)&&!a.archivedAt&&!ca.has(String(a.id)));
    const body=KINDS.map(([k,l])=>{const xs=acc.filter(a=>a.kind===k).sort((p,q)=>cmpCode(p.id,q.id));if(!xs.length)return'';
      return`<div class="cf-kind" data-kind="${k}">${l}</div>`+xs.map(a=>`<label class="cf-opt" data-kind="${k}" data-q="${escH(`${a.id} ${a.name||''}`.toLowerCase())}"><input type="checkbox" class="cf-box" data-acc="${escH(String(a.id))}"${on.has(String(a.id))?' checked':''}><span><span class="bk-code">${escH(String(a.id))}</span>${escH(a.name||'')}</span></label>`).join('');}).join('');
    const s=openSheet({title:'Leave out of the everyday cash flow',body:`<p class="muted" style="margin:0 0 12px">Money that leaves your current assets for a ticked account is added back, so the everyday figure leaves it out. Your book does not change.</p>
      <input class="input" id="cfLeaveQ" type="search" placeholder="Search accounts" aria-label="Search accounts" autocomplete="off" style="width:100%;margin-bottom:8px">
      <div id="cfLeaveOpts">${body||'<p class="muted">No other accounts in your chart.</p>'}</div>`,
      foot:`<button class="btn btn-secondary" onclick="closeTopSheet(true)">Cancel</button><button class="btn btn-primary" id="cfLeaveSave">Save</button>`,onEnter:()=>save()});
    function save(){
      const ids=[...s.sheet.querySelectorAll('.cf-box')].filter(b=>b.checked).map(b=>b.dataset.acc);
      s.close(true);setLeaveOut(ids);toast(ids.length?`${plural(ids.length,'account')} left out of the cash flow`:'Nothing left out of the cash flow');renderAll();
    }
    s.sheet.querySelector('#cfLeaveSave').onclick=save;
    const q=s.sheet.querySelector('#cfLeaveQ');
    q.oninput=()=>{const t=q.value.trim().toLowerCase(),seen=new Set();
      for(const o of s.sheet.querySelectorAll('.cf-opt')){const hit=!t||o.dataset.q.includes(t);o.hidden=!hit;if(hit)seen.add(o.dataset.kind);}
      for(const k of s.sheet.querySelectorAll('.cf-kind'))k.hidden=!seen.has(k.dataset.kind);};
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

  /* ── Excel: the summary, the months, the left-out accounts ── */
  function xlCF(){
    const d=cfData();if(!d||d.none)return false;const{S,E,T}=d,one=(label,v,s)=>({v:['',label,v],s});
    const rows=[{v:['SUMMARY'],s:'sec'},one(`Current assets at the start (${D.dLong(S)})`,d.start),one(`Current assets at the end (${D.dLong(E)})`,d.end),
      one('= Change in current assets',T.m,'tot'),one('+ Left-out accounts added back',T.add),one('− Hibah received taken off',T.hib),one('= Everyday net cash flow',T.every,'grand'),
      one('Check: journals = change in balances',d.diff),{v:[]},
      {v:['BY MONTH'],s:'sec'},{v:['','Month','Change','Left out, added back','Hibah, taken off','Everyday net'],s:'tot'},
      ...d.months.map(r=>({v:['',monthLabel(r.ym),r.m,r.add,r.hib,r.every]})),{v:['','Total',T.m,T.add,T.hib,T.every],s:'grand'},{v:[]},
      {v:['LEFT OUT'],s:'sec'},...(d.lo.length?d.lo.map(c=>({v:[c,(accounts()[c]||{}).name||'']})):[{v:['','None']}]),
      {v:[]},{v:['CURRENT ASSETS'],s:'sec'},...d.ca.codes.map(c=>({v:[c,(accounts()[c]||{}).name||'']}))];
    return B.xlReport({file:`cash-flow-${S}_${E}.xlsx`,sheet:'Cash flow',numCols:[3,4,5,6],
      title:`Cash flow · ${D.dLong(S)} → ${D.dLong(E)}`,sub:`Amounts in Rp · current assets = ${plural(d.ca.codes.length,'account')} (listed below) · posted journals from the day after the start to the end`,
      head:['Code','Description','Amount','','',''],widths:[12,52,20,20,20,20],rows});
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
    if(el.dataset.cf==='leave')leaveSheet();
    else if(el.dataset.cf==='current')currentSheet();
    else if(el.dataset.cf==='xl'){el.disabled=true;Promise.resolve(xlCF()).finally(()=>{el.disabled=false;});}
  });

  // For js/books.js (the tab) and tests. No personal data.
  window.ETCashflow=Object.freeze({view:cfView,data:cfData,dates:cfDates,currentAssets,foundCA,split,setLeaveOut,leaveSheet,setCurrent,currentSheet});
})();
