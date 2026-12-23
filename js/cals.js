/* ExpenseTrack — Reported CALS (UX-GUIDELINE.md §11.10e; contract docs/v2-interfaces.md §7, docs/v4-books.md §7).
   Question: "Do my reported assets move the way my reported income says they should?"

   A tab of Books › Financial statements (tab key 'cals'; its own page until 2026-12-14):
   - a balance sheet of the reported accounts (ticked "Reported" in the Chart of accounts, i.e. not
     unticked: isReported(code)) on two dates, with the not-reported assets and liabilities in the
     footer and the check row "all assets − all liabilities − equity";
   - the wealth calculation: Saldo awal (reported assets at the start) + Pendapatan (income of the
     period) + Hibah (the change in the Hibah equity accounts, 2026-12-14, EO Ledger's rule) − Biaya
     Hidup (the owner's figure for the end date's year) = expected reported assets; actual − expected
     = the difference. A Hibah account is an equity account whose own name, or a parent group's
     name, starts with "Hibah";
   - "What makes up the difference", which always adds up to the difference while the book balances:
       gap = A_R(end) − (A_R(start) + income + H − BH)
           = −expenses + BH + (Δequity − net − H) + ΔL_R + ΔL_N − ΔA_N
     (because A_R + A_N = L_R + L_N + equity at both dates, and net = income − expenses).

   Every figure comes from ledgerLib.bs / ledgerLib.pl (posted journals only; the income statement
   leaves year-end journals out, total equity includes the earnings lines so closings net out).
   The start date is a balance at the end of that day; the period is start + 1 day → end.

   The page is built from the shared statement pieces in window.ETBooks (js/books.js), whose own
   data-bk click handler opens the date pickers, folds groups and opens figures in the General
   ledger. This file only handles its own data-cl actions (Biaya Hidup save, Excel).

   Since 2026-12-21 the Calculation card is two columns (owner's layout): Reported = what the SPT says,
   Real = the book's ticked ("Reported") accounts. Biaya Hidup is what is left over in each column:
       BH = Saldo awal + Pendapatan + Other income + Hibah − (Saldo harta sekarang + Titipan uang)
   Reported: Saldo awal = total of the filed SPT harta of the year before the end date's year
   (STATE.sptFiled, js/sptfiled.js); Pendapatan = as declared in the SPT, typed per tax year.
   Real: Saldo awal = all assets at the start date, ticked or not (owner, 2026-12-22); Pendapatan = income of ticked income accounts in
   the period. Both columns, from the book (owner's rule 2026-12-22): Hibah = change in the Hibah
   accounts; Saldo harta sekarang = Reported: ticked assets at the end date, Real: all assets at the
   end date, ticked or not (owner, 2026-12-22). Piutang (receivables) are left out of both
   asset figures (owner's rule). Other income per column, and Titipan uang (money counted before it reaches the
   bank account, added to Saldo harta since 2026-12-23; typed once in the Reported column, used in both), typed per tax year in
   STATE.calsIn = {'<year>': {sptIncome, otherRep, otherReal, titipan, at}} (whole rupiah or null),
   merged per year by the newer `at`. Older records may still hold sptHibah (typed before 2026-12-22):
   kept in the state, no longer used. BH per month = BH ÷ the months from the start to the end date.
   The typed Biaya Hidup below (calsBH) is kept in the state and in ETCals but no longer shown.

   Since 2026-12-22 the Calculation card has a second view, "Expected assets" (owner: "similar to EO
   Ledger", Reported column only): the owner types Biaya Hidup per month (calsIn[year].bhMonth), and
       Expected harta = Saldo awal + Pendapatan + Other income + Hibah − Biaya Hidup/bulan × months
       Actual harta   = Saldo harta sekarang + Titipan uang
       Difference     = Actual − Expected
   all with the Reported figures (filed SPT, SPT Pendapatan, reported Other income, Hibah, the typed
   Titipan). Difference = typed Biaya Hidup − the left-over Biaya Hidup of the first view. The chosen
   view is a per-device preference (localStorage et_cals_calc: 'bh' | 'exp').

   Biaya Hidup is the owner's private figure: STATE.calsBH = {'<year>': {amount, at}} in the main
   state (Drive appData), a cleared year is a dated tombstone {deleted: true, at}; merged per year by
   the newer `at` (mergeStates). No figure, name or rule of the owner is in this file: the repo is
   public. Loaded by index.html right after js/books.js. */
(function(){
  'use strict';
  const B=window.ETBooks;
  if(!B){console.warn('Reported CALS: js/books.js did not load');return;}
  const D=B.dates,{money}=B;
  registerIcon('calculator','<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="8" x2="16" y1="6" y2="6"/><line x1="16" x2="16" y1="14" y2="18"/><path d="M16 10h.01"/><path d="M12 10h.01"/><path d="M8 10h.01"/><path d="M12 14h.01"/><path d="M8 14h.01"/><path d="M12 18h.01"/><path d="M8 18h.01"/>');
  if(!document.getElementById('i-chevron-up'))registerIcon('chevron-up','<path d="m18 15-6-6-6 6"/>');

  const CL_CSS=`
    table.data.cl-calc td{height:auto;min-height:44px;padding-top:10px;padding-bottom:10px}
    table.data.cl-calc td.num{width:1%;vertical-align:top}
    table.data.cl-calc tr.cl-step td:first-child .merchant-name{font-weight:500}
    table.data.cl-calc tbody tr:hover{background:transparent}
    .cl-bhf{display:flex;gap:6px;justify-content:flex-end;align-items:center}
    .cl-bhf .input{width:170px;text-align:right;font-variant-numeric:tabular-nums}
    :root[data-hide="1"] .cl-bhf .input{filter:blur(7px)}
    .cl-bhmsg{justify-content:flex-start;margin-top:4px}
    .cl-bhmsg[hidden]{display:none}
    .cl-gap{border-top:1px solid var(--border);margin-top:4px;padding-top:12px}
    .cl-gap summary{cursor:pointer;font-size:14px;font-weight:600;display:flex;align-items:center;gap:8px;min-height:32px}
    .cl-gap summary svg.i{width:16px;height:16px;transition:transform .15s ease;color:var(--text-2)}
    .cl-gap:not([open]) summary svg.i{transform:rotate(-90deg)}
    @media (prefers-reduced-motion:reduce){.cl-gap summary svg.i{transition:none}}
    .cl-gap[open] summary{margin-bottom:6px}
    .cl-note{margin:12px 0 0}
    #clTableBody[hidden]{display:none}
    #clTableCard[data-open="0"] .cl-chips{padding:0 var(--card-pad) var(--card-pad)}
    table.data.cl-calc th .cl-th{display:block;font-size:11px;font-weight:400;color:var(--text-3);text-transform:none;letter-spacing:0}
    table.data.cl-two td.num{width:22%}
    table.data.cl-one td.num{width:26%}
    table.data.cl-one .cl-bhf .input{width:100%;max-width:190px}
    table.data.cl-two .cl-bhf .input{width:100%;max-width:190px}
    table.data tr.cl-nrrow td{font-weight:500}
    .cl-nr{display:block;font-size:12px;line-height:16px;color:var(--text-3);font-weight:400;margin-top:2px;overflow-wrap:anywhere}
    @media (max-width:767px){
      table.data.cl-calc td.num{width:auto}
      .cl-bhf{flex-wrap:wrap}
      .cl-bhf .input{width:140px}
    }`;
  if(!document.getElementById('cl-css')){const s=document.createElement('style');s.id='cl-css';s.textContent=CL_CSS;document.head.appendChild(s);}

  /* ── Page state (session only): the two dates and whether the breakdown is open ── */
  // start '' = 31 Dec of last year, end '' = today (both follow the calendar).
  const F={start:'',end:'',gapOpen:false};
  // Which calculation the card shows: 'bh' (Biaya Hidup = what is left over, two columns) or 'exp'
  // (Expected vs actual assets, Reported only). A per-device preference.
  const calcView=()=>{try{return localStorage.getItem('et_cals_calc')==='exp'?'exp':'bh';}catch(_){return'bh';}};
  // Whether the balance sheet card is unfolded (per device, localStorage et_cals_bs; open unless folded).
  const bsOpen=()=>{try{return localStorage.getItem('et_cals_bs')!=='0';}catch(_){return true;}};
  const setBsOpen=v=>{try{localStorage.setItem('et_cals_bs',v?'1':'0');}catch(_){}};
  const setCalcView=v=>{try{localStorage.setItem('et_cals_calc',v==='exp'?'exp':'bh');}catch(_){}};
  const defStart=()=>`${+D.todayISO().slice(0,4)-1}-12-31`;
  function calsDates(){
    let S=D.validD(F.start)?F.start:defStart(),E=D.validD(F.end)?F.end:D.todayISO();
    if(S>E)[S,E]=[E,S];   // the two pickers are independent: an inverted pair is read the right way round
    return{S,E};
  }

  /* ── Reported: ticked in the Chart of accounts unless the owner unticked it ── */
  // For the end date's tax year (repYear, set by calsData): a return already filed keeps the ticks it had.
  let repYear=null;
  const reported=c=>typeof isReported==='function'?isReported(c,repYear):(((typeof STATE==='object'&&STATE&&STATE.declared)||{})[c]!==false);

  /* ── Biaya Hidup (the owner's figure per calendar year, private state) ── */
  function bhRec(year){const m=(typeof STATE==='object'&&STATE&&STATE.calsBH)||{},r=m[String(year)];return r&&!r.deleted&&Number.isFinite(r.amount)?r:null;}
  // "85.000.000", "Rp 85.000.000", "-1.000" → whole rupiah; "" → null (clear); anything else → NaN.
  function parseRupiah(text){
    const t=String(text==null?'':text).trim();
    if(!t)return null;
    const neg=/^\s*-|^\s*\(/.test(t)||/^Rp\s*-/i.test(t),digits=t.replace(/[^0-9]/g,'');
    if(!/^\(?-?\s*(Rp\.?)?\s*-?\s*[0-9][0-9.,\s]*\)?$/i.test(t))return NaN;
    if(!digits||(/[0-9][,.][0-9]{1,2}$/.test(t)&&!/[.,][0-9]{3}$/.test(t)))return NaN;   // no decimals
    const n=Number(digits);
    return Number.isSafeInteger(n)?(neg?-n:n):NaN;
  }
  // → {ok, cleared?, amount?} or {ok:false, error}. Saves through scheduleDriveSave.
  function bhSave(year,text){
    const y=String(year),v=parseRupiah(text);
    if(Number.isNaN(v))return{ok:false,error:'Type a whole rupiah amount, for example 85.000.000'};
    const m=STATE.calsBH&&typeof STATE.calsBH==='object'?STATE.calsBH:(STATE.calsBH={}),at=new Date().toISOString();
    if(v===null){if(!bhRec(y))return{ok:true,cleared:true,same:true};m[y]={deleted:true,at};}
    else m[y]={amount:v,at};
    if(typeof scheduleDriveSave==='function')scheduleDriveSave();
    return v===null?{ok:true,cleared:true}:{ok:true,amount:v};
  }

  /* ── The two-column calculation's typed figures (per tax year, private state) ── */
  const IN_FIELDS=['sptIncome','sptHibah','otherRep','otherReal','titipan','bhMonth'];
  function inRec(year){const m=(typeof STATE==='object'&&STATE&&STATE.calsIn)||{},r=m[String(year)];return r&&!r.deleted?r:null;}
  const inVal=(year,f)=>{const r=inRec(year);return r&&Number.isFinite(r[f])?r[f]:null;};
  // One field of one year → {ok, value} or {ok:false, error}. "" clears the field.
  function inSave(year,field,text){
    if(!IN_FIELDS.includes(field))return{ok:false,error:'Unknown field'};
    const y=String(year),v=parseRupiah(text);
    if(Number.isNaN(v))return{ok:false,error:'Type a whole rupiah amount, for example 85.000.000'};
    const old=inRec(y)||{},cur=Number.isFinite(old[field])?old[field]:null;
    if(cur===v)return{ok:true,value:v,same:true};
    const m=STATE.calsIn&&typeof STATE.calsIn==='object'?STATE.calsIn:(STATE.calsIn={}),r={};
    for(const f of IN_FIELDS)r[f]=Number.isFinite(old[f])?old[f]:null;
    r[field]=v;r.at=new Date().toISOString();m[y]=r;
    if(typeof scheduleDriveSave==='function')scheduleDriveSave();
    return{ok:true,value:v};
  }
  // Months from the start date to the end date, counting a part month as a month (31 Dec → 21 Dec = 12).
  function monthsIn(S,E){
    const[ys,ms,ds]=S.split('-').map(Number),[ye,me]=E.split('-').map(Number);
    let n=(ye-ys)*12+(me-ms);if(ds<new Date(ys,ms,0).getDate())n++;
    return Math.max(1,n);
  }
  function twoCols(d){
    const{S,E,year,T,p}=d,prev=+year-1,iv=f=>inVal(year,f);
    const filed=window.SPTF&&SPTF.rec?SPTF.rec(prev):null;
    const sptOpen=filed?filed.rows.reduce((t,x)=>t+(Number(x.value)||0),0):null;
    const incR=p.income.filter(r=>reported(r.code)),incReal=incR.reduce((t,r)=>t+r.amount,0);
    const piu=d.AR.filter(isPiutang),keep=d.AR.filter(r=>!isPiutang(r)),piuS=sumOf(piu,0),piuE=sumOf(piu,1);
    const harta=T.AR[1]-piuE,titipan=iv('titipan')||0,months=monthsIn(S,E);
    // Real Saldo harta sekarang: every asset at the end date, ticked or not, Piutang left out.
    const piuAll=d.A.filter(isPiutang),keepAll=d.A.filter(r=>!isPiutang(r)),piuAllS=sumOf(piuAll,0),piuAllE=sumOf(piuAll,1),hartaAll=T.AR[1]+T.AN[1]-piuAllE,openAll=T.AR[0]+T.AN[0]-piuAllS;
    const rep={open:sptOpen,inc:iv('sptIncome'),other:iv('otherRep')||0,hibah:d.hibah,harta,titipan};
    const real={open:openAll,inc:incReal,other:iv('otherReal')||0,hibah:d.hibah,harta:hartaAll,titipan};
    const bhOf=c=>c.open==null||c.inc==null||c.hibah==null?null:c.open+c.inc+c.other+c.hibah-(c.harta+c.titipan);
    rep.missing=[rep.open==null?`the filed SPT ${prev}`:'',rep.inc==null?'Pendapatan in the SPT':''].filter(Boolean);
    for(const c of[rep,real]){c.bh=bhOf(c);c.pm=c.bh==null?null:c.bh/months;}
    // The "Expected assets" view (Reported figures only).
    const bhm=iv('bhMonth'),bhT=bhm==null?null:bhm*months;
    const expected=rep.open==null||rep.inc==null||bhT==null?null:rep.open+rep.inc+rep.other+rep.hibah-bhT;
    const actual=harta+titipan;
    const exp={bhm,bhT,expected,actual,diff:expected==null?null:actual-expected,
      missing:[...rep.missing,bhm==null?'Biaya Hidup per month':''].filter(Boolean)};
    return{rep,real,exp,months,prev,filedRows:filed?filed.rows.length:0,incCodes:incR.map(r=>r.code),keepCodes:codesOf(keep),keepAllCodes:codesOf(keepAll),piuAllS,piuAllE,piuCodes:codesOf(piu),piuS,piuE};
  }

  /* ── The figures ── */
  const badgeOf=r=>(r.unknown?' <span class="badge warn">Not in your chart</span>':'')+(r.suspended?' <span class="badge bk-muted-b" data-badge="suspended">Suspended</span>':'');
  const cmpCode=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});
  function merge(x,y){
    const m=new Map();
    for(const r of y)m.set(r.code,{code:r.code,name:r.name,values:[0,r.amount],unknown:!!r.unknown,suspended:!!r.suspended});
    for(const r of x){const z=m.get(r.code)||{code:r.code,name:r.name,values:[0,0],unknown:!!r.unknown,suspended:!!r.suspended};z.values[0]=r.amount;m.set(r.code,z);}
    return[...m.values()].sort((p,q)=>cmpCode(p.code,q.code)).map(r=>({...r,badge:badgeOf(r)}));
  }
  const sumOf=(rows,i)=>rows.reduce((t,r)=>t+(r.values[i]||0),0);
  /* ── Hibah: an equity account whose own name, or a parent group's name, starts with "Hibah" ── */
  const HIBAH=/^\s*hibah\b/i;
  // An account whose own name, or a parent group's name, matches `re`.
  function named(row,re){
    if(re.test(row.name||''))return true;
    let acc=null;try{acc=LEDGER().accounts;}catch(_){return false;}
    let p=acc&&acc[String(row.code)]?acc[String(row.code)].parent:null,n=0;
    while(p&&n++<50){const a=acc[String(p)];if(!a)return false;if(re.test(a.name||''))return true;p=a.parent;}
    return false;
  }
  const isHibah=row=>named(row,HIBAH);
  /* ── Piutang: the owner's rule (2026-12-21) — receivables are always left out of the Biaya Hidup
     calculation's asset figures. An asset account whose own name, or a parent group's name, starts with
     "Piutang" (Piutang …, Piutang perorangan) or says "receivable(s)" (the standard chart's groups). ── */
  const PIUTANG=/^\s*piutang\b|receivable/i;
  const isPiutang=row=>named(row,PIUTANG);
  const codesOf=rows=>rows.map(r=>String(r.code));
  const fyOf=iso=>iso.slice(0,4)+'-01-01';
  function calsData(){
    const{S,E}=calsDates();let a,b,p;repYear=+E.slice(0,4);
    try{
      a=ledgerLib.bs(null,S);b=ledgerLib.bs(null,E);
      p=S<E?ledgerLib.pl(null,D.addDays(S,1),E):{income:[],expense:[],totalIncome:0,totalExpense:0,net:0};
    }catch(e){console.warn('Reported CALS',e);return null;}
    const A=merge(a.assets,b.assets),L=merge(a.liabilities,b.liabilities),Q=merge(a.equity,b.equity);
    const AR=A.filter(r=>reported(r.code)),AN=A.filter(r=>!reported(r.code)),LR=L.filter(r=>reported(r.code)),LN=L.filter(r=>!reported(r.code));
    const T={AR:[sumOf(AR,0),sumOf(AR,1)],AN:[sumOf(AN,0),sumOf(AN,1)],LR:[sumOf(LR,0),sumOf(LR,1)],LN:[sumOf(LN,0),sumOf(LN,1)],EQ:[a.totalEquity,b.totalEquity]};
    T.LE=[T.LR[0]+T.EQ[0],T.LR[1]+T.EQ[1]];
    const year=E.slice(0,4),rec=bhRec(year),bh=rec?Math.round(rec.amount):0;
    const income=p.totalIncome,expense=p.totalExpense,net=p.net;
    const QH=Q.filter(isHibah),hibah=sumOf(QH,1)-sumOf(QH,0),hibahCodes=codesOf(QH),QO=Q.filter(r=>!hibahCodes.includes(String(r.code)));
    const expected=T.AR[0]+income+hibah-bh,gap=T.AR[1]-expected;
    const d=k=>T[k][1]-T[k][0];
    const parts=[
      {k:'expense',label:'Expenses in the book',sub:'All expenses in the period',v:-expense,codes:p.expense.map(r=>r.code)},
      {k:'bh',label:'Biaya Hidup added back',sub:`Your figure for ${year}`,v:bh,codes:[]},
      {k:'equity',label:'Other equity changes',sub:'Capital put in or taken out, Hibah left out',v:d('EQ')-net-hibah,codes:codesOf(QO)},
      {k:'lr',label:'Reported liabilities change',sub:'',v:d('LR'),codes:codesOf(LR)},
      {k:'ln',label:'Not-reported liabilities change',sub:'',v:d('LN'),codes:codesOf(LN)},
      {k:'an',label:'Not-reported assets change',sub:'Taken out of reported assets (−)',v:-d('AN'),codes:codesOf(AN)},
    ];
    const total=parts.reduce((t,x)=>t+x.v,0);
    const out={S,E,a,b,p,A,L,Q,AR,AN,LR,LN,T,year,rec,bh,hibah,hibahCodes,income,expense,net,expected,gap,parts,total,ok:Math.abs(total-gap)<1,
      check:[a.totalAssets-a.totalLE,b.totalAssets-b.totalLE],per:S<E?{from:D.addDays(S,1),to:E}:{from:'',to:E}};
    out.two=twoCols(out);
    return out;
  }
  // The two earnings lines at both dates (as the Balance sheet shows them); a negative end figure is a loss, shown positive.
  function earnRows(d){
    const{a,b,S,E}=d,out=[],pa=a.unclosedPriorEarnings,pb=b.unclosedPriorEarnings,ca=a.currentYearEarnings,cb=b.currentYearEarnings;
    if(pa||pb)out.push({calc:'prior',name:pb<0?'Unclosed prior-year loss':'Unclosed prior-year earnings',loss:pb<0,v:[pa,pb],dates:{prev:{from:'',to:D.addDays(fyOf(S),-1)},cur:{from:'',to:D.addDays(fyOf(E),-1)}}});
    out.push({calc:'cy',name:cb<0?'Current-year loss':'Current-year earnings',loss:cb<0,v:[ca,cb],dates:{prev:{from:fyOf(S),to:S},cur:{from:fyOf(E),to:E}}});
    return out;
  }
  const plCodes=()=>{try{const x=LEDGER();return Object.values(x.accounts).filter(a=>a&&(a.postable!=null?!!a.postable:!a.isParent)&&(a.kind==='income'||a.kind==='expense')).map(a=>String(a.id||a.code)).sort(cmpCode);}catch(_){return[];}};

  /* ── The page ── */
  const periodLabel=d=>d.S<d.E?D.rangeLabel(D.addDays(d.S,1),d.E):D.dLong(d.E);
  // A short list of the not-reported accounts under a footer row (codes and names).
  function nrList(rows){
    if(!rows.length)return'';
    const n=rows.map(r=>`${r.code} ${r.name}`),show=n.slice(0,4).join(' · ');
    return`<span class="cl-nr">${escH(show)}${n.length>4?` · and ${n.length-4} more`:''}</span>`;
  }
  function tableHTML(d){
    const{S,E,T}=d,o={prev:{from:'',to:S},cur:{from:d.per.from,to:E}};
    const tds=(v,t)=>B.pairTDs(v[1],v[0],t,o);
    const tot=(k,label,v,codes,cls,extra)=>`<tr class="${cls}" data-tot="${k}"><td>${escH(label)}${extra||''}</td>${B.pairTDs(v[1],v[0],{codes,label},o)}</tr>`;
    const GA=B.groupRows({rows:d.AR,sec:'A',tds}),GL=B.groupRows({rows:d.LR,sec:'L',tds}),GQ=B.groupRows({rows:d.Q,sec:'E',tds}),plc=plCodes();
    const earn=earnRows(d).map(r=>{const s=r.loss?-1:1;
      return`<tr class="bk-accrow" data-calc="${r.calc}" data-sec="E"><td class="bk-acc bk-nm" style="--lvl:0"><div class="bk-nmrow"><span class="bk-sp" aria-hidden="true"></span><div class="bk-nmtxt"><div class="merchant-name${r.loss?' bk-bad':''}">${escH(r.name)}</div></div></div></td>${B.pairTDs(s*r.v[1],s*r.v[0],{codes:plc,label:r.name},{...r.dates,cls:r.loss?'bk-bad':''})}</tr>`;}).join('');
    const none=k=>`<tr data-sec="${k}"><td colspan="4" class="muted">None</td></tr>`;
    const head=`<thead><tr><th scope="col">Description</th>${B.hdrPick({kind:'cals-start',label:D.dayLabel(S),sub:'start',cls:'hide-sm'})}${B.hdrPick({kind:'cals-end',label:D.dayLabel(E),short:'End',sub:'end'})}<th scope="col" class="num hide-sm">Change</th></tr></thead>`;
    const body=`<tbody>${B.secRow('A','Assets (reported)',4)}${GA.html||none('A')}${tot('AR','Total reported assets',T.AR,GA.codes,'bk-grand')}
      ${B.secRow('L','Liabilities (reported)',4)}${GL.html||none('L')}${tot('LR','Total reported liabilities',T.LR,GL.codes,'bk-tot')}
      ${B.secRow('E','Equity',4)}${GQ.html}${earn}${tot('E','Total equity',T.EQ,GQ.codes,'bk-tot')}
      ${tot('LE','Total liabilities and equity',T.LE,[...GL.codes,...GQ.codes],'bk-grand')}</tbody>`;
    const[dS,dE]=d.check,ok=Math.round(dS)===0&&Math.round(dE)===0;
    const foot=`<tfoot>${tot('AN','Not-reported assets',T.AN,codesOf(d.AN),'bk-tot cl-nrrow',nrList(d.AN))}${tot('LN','Not-reported liabilities',T.LN,codesOf(d.LN),'cl-nrrow',nrList(d.LN))}
      <tr class="bk-grand" id="clCheck" data-ok="${ok?1:0}"><td>Check: all assets − all liabilities − equity</td>${B.checkCell(dS,'hide-sm')}${B.checkCell(dE)}<td class="hide-sm"></td></tr></tfoot>`;
    const chips=`${B.pickChip('cals-start',`Start: ${D.dayLabel(S)}`)}${B.pickChip('cals-end',`End: ${D.dayLabel(E)}`)}`;
    // Collapsible (owner, 2026-12-23): folded, only the head and the date chips stay, so the dates can still change.
    const open=bsOpen(),fold=`<button type="button" class="btn btn-secondary btn-sm" data-cl="bsfold" id="clBSFold" aria-expanded="${open}" aria-controls="clTableBody">${ic(open?'chevron-up':'chevron-down','s16')}${open?'Collapse':'Expand'}</button>`;
    return`<section class="card flush span-12" id="clTableCard" data-open="${open?1:0}">${cardHead('scale',`Balance sheet · ${escH(D.dLong(S))} → ${escH(D.dLong(E))}`,'Reported accounts · liabilities and equity shown positive · not-reported accounts in the footer',fold)}
      <div class="bk-pchips ${open?'only-sm ':''}flex cl-chips">${chips}</div><div id="clTableBody"${open?'':' hidden'}><div class="table-wrap"><table class="data bk-stmt" id="clTable">${head}${body}${foot}</table></div>${B.STMT_HELP}</div></section>`;
  }
  function calcHTML(d){
    const{S,E,T,year,per,two}=d,{rep,real}=two,pl=periodLabel(d);
    const dash='<span class="faint">—</span>';
    const fig=(v,codes,from,to,label)=>v==null?`<td class="num">${dash}</td>`:B.figureCell(v,codes,from,to,label);
    const inp=(f,label)=>{const v=inVal(year,f);return`<td class="num" data-raw="${v==null?'':v}"><div class="cl-bhf"><input class="input cl-in" data-f="${f}" data-year="${escH(year)}" inputmode="numeric" autocomplete="off" placeholder="0" aria-label="${escH(label)}" value="${v==null?'':(v<0?'-':'')+fmtNum(Math.abs(v))}"></div></td>`;};
    const row=(k,label,sub,repTD,realTD,cls)=>`<tr class="cl-step${cls?' '+cls:''}" data-c="${k}"><td><div class="merchant-name">${escH(label)}</div>${sub?`<div class="merchant-sub">${sub}</div>`:''}</td>${repTD}${realTD}</tr>`;
    const sptLink=`<button class="link-btn" onclick="setTab('spt');if(window.EXTRAS)EXTRAS.sptYear(${two.prev})">SPT pack</button>`;
    const piuTxt=v=>two.piuCodes.length?` without Piutang (${escH(fmtIDR(v))} left out)`:'';
    const openSub=rep.open==null?`Reported: no filed SPT ${two.prev} yet, add it on the ${sptLink} · Real: all assets, ticked or not${two.piuAllS?` without Piutang (${escH(fmtIDR(two.piuAllS))} left out)`:''}, ${escH(D.dLong(S))}`
      :`Reported: filed SPT ${two.prev}, ${two.filedRows} rows · ${sptLink} · Real: all assets, ticked or not${two.piuAllS?` without Piutang (${escH(fmtIDR(two.piuAllS))} left out)`:''}, ${escH(D.dLong(S))}`;
    const bhTD=(c,k)=>`<td class="num" data-raw="${c[k]==null?'':Math.round(c[k])}">${c[k]==null?dash:money(c[k])}</td>`;
    const miss=rep.missing.length?`<p class="help cl-note" id="clMissing">${ic('triangle-alert','s16')} Reported Biaya Hidup needs ${escH(rep.missing.join(', '))}.</p>`:'';
    const seg=`<div class="seg sm" id="clCalcSeg" role="group" aria-label="Calculation">${[['bh','Biaya Hidup'],['exp','Expected assets']].map(([k,l])=>`<button type="button" data-cl="calc" data-v="${k}" aria-pressed="${calcView()===k}">${l}</button>`).join('')}</div>`;
    if(calcView()==='exp')return expHTML(d,seg,{dash,fig,inp,row,sptLink,piuTxt,openSub,pl});
    return`<section class="card span-12" id="clCalcCard">${cardHead('calculator','Calculation · Biaya Hidup',`Period ${escH(pl)} · tax year ${escH(year)} · Biaya Hidup = what is left over`,seg)}
      <div class="table-wrap"><table class="data cl-calc cl-two" id="clCalc"><thead><tr><th scope="col">Description</th><th scope="col" class="num">Reported<span class="cl-th">as in the SPT</span></th><th scope="col" class="num">Real<span class="cl-th">from your book</span></th></tr></thead><tbody>
        ${row('open','Saldo awal',openSub,rep.open==null?`<td class="num">${dash}</td>`:`<td class="num" data-raw="${rep.open}">${money(rep.open)}</td>`,fig(real.open,two.keepAllCodes,'',S,'Saldo awal'))}
        ${row('inc','+ Pendapatan',`Reported: as declared in the SPT ${escH(year)} (type it) · Real: ticked income accounts, ${escH(pl)}`,inp('sptIncome',`Pendapatan in the SPT ${year}`),fig(real.inc,two.incCodes,per.from,per.to,'Pendapatan'))}
        ${row('other','+ Other income','Type each column',inp('otherRep',`Other income, reported, ${year}`),inp('otherReal',`Other income, real, ${year}`))}
        ${row('hibah','+ Hibah',`Change in the Hibah accounts${d.hibahCodes.length?'':' (none on these dates)'}, ${escH(pl)} · both columns`,fig(rep.hibah,d.hibahCodes,per.from,per.to,'Hibah'),fig(real.hibah,d.hibahCodes,per.from,per.to,'Hibah'))}
        ${row('harta','Saldo harta sekarang',`Reported: ticked assets${piuTxt(two.piuE)} · Real: all assets, ticked or not${two.piuAllE?` without Piutang (${escH(fmtIDR(two.piuAllE))} left out)`:''} · ${escH(D.dLong(E))}`,fig(rep.harta,two.keepCodes,per.from,E,'Saldo harta sekarang'),fig(real.harta,two.keepAllCodes,per.from,E,'Saldo harta sekarang'))}
        ${row('titipan','+ Titipan uang',`Money counted before it reaches your bank account · ${escH(year)} · type it in Reported, Real uses the same`,inp('titipan',`Titipan uang ${year}`),`<td class="num" data-raw="${real.titipan}">${money(real.titipan)}</td>`)}
        <tr class="bk-grand" data-c="bh"><td>= Biaya Hidup</td>${bhTD(rep,'bh')}${bhTD(real,'bh')}</tr>
        <tr class="bk-tot" data-c="pm"><td>Biaya Hidup / bulan<div class="merchant-sub">÷ ${two.months} month${two.months===1?'':'s'}</div></td>${bhTD(rep,'pm')}${bhTD(real,'pm')}</tr>
      </tbody></table></div>
      <div class="help err cl-bhmsg" id="clInErr" role="alert" hidden>${ic('triangle-alert','s16')}<span></span></div>${miss}
      <p class="help cl-note">Typed figures save when you leave the field or press Enter. Reported (ticked) accounts are set in the Chart of accounts.</p></section>`;
  }
  // The "Expected assets" view: one figure column, the Reported (SPT) figures only.
  function expHTML(d,seg,h){
    const{S,E,year,per,two}=d,{rep,exp}=two,{dash,fig,inp,row,pl}=h;
    const one=(v,cls)=>`<td class="num${cls?' '+cls:''}" data-raw="${v==null?'':Math.round(v)}">${v==null?dash:money(v)}</td>`;
    const r1=(k,label,sub,td,cls)=>`<tr class="${cls||'cl-step'}" data-c="${k}"><td>${cls&&cls!=='cl-step'?escH(label):`<div class="merchant-name">${escH(label)}</div>`}${sub?`<div class="merchant-sub">${sub}</div>`:''}</td>${td}</tr>`;
    const openSub=rep.open==null?`No filed SPT ${two.prev} yet, add it on the ${h.sptLink}`:`Filed SPT ${two.prev}, ${two.filedRows} rows · ${h.sptLink}`;
    const diffCls=exp.diff==null||Math.round(exp.diff)===0?'':(exp.diff<0?'bk-bad':'');
    const miss=exp.missing.length?`<p class="help cl-note" id="clMissing">${ic('triangle-alert','s16')} Expected assets needs ${escH(exp.missing.join(', '))}.</p>`:'';
    return`<section class="card span-12" id="clCalcCard">${cardHead('calculator','Calculation · Expected assets',`Period ${escH(pl)} · tax year ${escH(year)} · as in the SPT · difference = actual − expected`,seg)}
      <div class="table-wrap"><table class="data cl-calc cl-one" id="clCalc"><thead><tr><th scope="col">Description</th><th scope="col" class="num">Reported<span class="cl-th">as in the SPT</span></th></tr></thead><tbody>
        ${r1('open','Saldo awal',openSub,one(rep.open))}
        ${r1('inc','+ Pendapatan',`As declared in the SPT ${escH(year)} (type it)`,inp('sptIncome',`Pendapatan in the SPT ${year}`))}
        ${r1('other','+ Other income','Type it',inp('otherRep',`Other income, reported, ${year}`))}
        ${r1('hibah','+ Hibah',`Change in the Hibah accounts${d.hibahCodes.length?'':' (none on these dates)'}, ${escH(pl)}`,fig(rep.hibah,d.hibahCodes,per.from,per.to,'Hibah'))}
        ${r1('bhm','Biaya Hidup / bulan',`Your figure per month, ${escH(year)} (type it)`,inp('bhMonth',`Biaya Hidup per month ${year}`))}
        ${r1('bht','− Biaya Hidup',`× ${two.months} month${two.months===1?'':'s'}`,one(exp.bhT))}
        ${r1('expected','= Expected harta','',one(exp.expected),'bk-tot')}
        ${r1('harta','Saldo harta sekarang',`Ticked assets${h.piuTxt(two.piuE)}, ${escH(D.dLong(E))}`,fig(rep.harta,two.keepCodes,per.from,E,'Saldo harta sekarang'))}
        ${r1('titipan','+ Titipan uang',`Money counted before it reaches your bank account · ${escH(year)} (type it)`,inp('titipan',`Titipan uang ${year}`))}
        ${r1('actual','= Actual harta','',one(exp.actual),'bk-tot')}
        ${r1('diff','Difference','',one(exp.diff,diffCls),'bk-grand')}
      </tbody>${exp.diff==null||rep.bh==null?'':`<tfoot><tr id="clTie" data-c="tie" data-ok="${Math.round(exp.diff-(exp.bhT-rep.bh))===0?1:0}"><td><div class="merchant-name">Check against the Biaya Hidup view</div><div class="merchant-sub">Your Biaya Hidup ${escH(fmtIDR(exp.bhT))} − left over there ${escH(fmtIDR(rep.bh))} − Difference</div></td>${B.checkCell(exp.diff-(exp.bhT-rep.bh))}</tr></tfoot>`}</table></div>
      <div class="help err cl-bhmsg" id="clInErr" role="alert" hidden>${ic('triangle-alert','s16')}<span></span></div>${miss}
      <p class="help cl-note">Difference = actual − expected. Above zero: you hold more than the SPT figures and your Biaya Hidup explain; below zero: less. Typed figures are shared with the Biaya Hidup view and save when you leave the field or press Enter.</p></section>`;
  }
  // The Reported CALS tab of Financial statements (js/books.js renderStatements draws the page head and tabs).
  function calsView(){
    const d=calsData();
    const actions=`<button class="btn btn-secondary btn-sm" data-cl="xl" id="clXL">${ic('download','s16')}Download Excel</button>${hideBtn()}`;
    if(!d)return{desc:'',actions,body:`<div class="card">${emptyHTML('triangle-alert','Pick a valid date')}</div>`};
    return{desc:'Your reported (SPT) balance sheet, and Biaya Hidup worked out as in the SPT and from your book. From posted journals.',
      actions,body:`<div class="grid">${calcHTML(d)}${tableHTML(d)}</div>`};
  }
  const onTab=()=>ACTIVE_TAB==='bs'&&typeof pageView==='function'&&pageView('bs')==='cals';

  /* ── Excel: the table, then the calculation and its breakdown ── */
  function xlCals(){
    const d=calsData();if(!d)return false;const{S,E,T}=d;
    const vals=v=>[v[0],v[1],v[1]-v[0],v[0]?(v[1]-v[0])/Math.abs(v[0]):'—'];
    const er=earnRows(d).map(r=>{const s=r.loss?-1:1;return{v:['',r.name,...vals([s*r.v[0],s*r.v[1]])]};});
    const nr=rows=>rows.map(r=>({v:[r.code,r.name,...vals(r.values)],indent:1}));
    const pl=periodLabel(d),one=(label,v,s)=>({v:['',label,null,v],s});
    const x=d.two.exp;
    const two=(label,sub,k,s)=>({v:['',sub?`${label} (${sub})`:label,d.two.rep[k],d.two.real[k]],s});
    const rows=[{v:['ASSETS (REPORTED)'],s:'sec'},...B.xlTree(d.AR,vals),{v:['','Total reported assets',...vals(T.AR)],s:'grand'},
      {v:['LIABILITIES (REPORTED)'],s:'sec'},...B.xlTree(d.LR,vals),{v:['','Total reported liabilities',...vals(T.LR)],s:'tot'},
      {v:['EQUITY'],s:'sec'},...B.xlTree(d.Q,vals),...er,{v:['','Total equity',...vals(T.EQ)],s:'tot'},
      {v:['','Total liabilities and equity',...vals(T.LE)],s:'grand'},
      {v:['','Not-reported assets',...vals(T.AN)],s:'tot'},...nr(d.AN),
      {v:['','Not-reported liabilities',...vals(T.LN)],s:'tot'},...nr(d.LN),
      {v:['','Check: all assets − all liabilities − equity',d.check[0],d.check[1]]},
      {v:[]},
      {v:['','CALCULATION · BIAYA HIDUP','Reported (SPT)','Real (book)'],s:'sec'},
      two('Saldo awal',`Reported: filed SPT ${d.two.prev} · Real: all assets without Piutang ${D.dLong(S)}`,'open'),
      two('+ Pendapatan',`Reported: as declared in the SPT · Real: ticked income accounts, ${pl}`,'inc'),
      two('+ Other income','typed','other'),
      two('+ Hibah','change in the Hibah accounts, both columns','hibah'),
      two('Saldo harta sekarang',`Reported: ticked assets · Real: all assets · without Piutang ${D.dLong(E)}`,'harta'),
      two('+ Titipan uang','typed in the Reported column, used in both','titipan'),
      two('= Biaya Hidup','','bh','grand'),
      two(`Biaya Hidup / bulan (÷ ${d.two.months})`,'','pm','tot'),
      {v:[]},
      {v:['','CALCULATION · EXPECTED ASSETS','Reported (SPT)'],s:'sec'},
      ...[['Saldo awal',d.two.rep.open],['+ Pendapatan',d.two.rep.inc],['+ Other income',d.two.rep.other],['+ Hibah',d.two.rep.hibah],
        ['Biaya Hidup / bulan (typed)',x.bhm],[`− Biaya Hidup (× ${d.two.months})`,x.bhT],['= Expected harta',x.expected,'tot'],
        ['Saldo harta sekarang',d.two.rep.harta],['+ Titipan uang',d.two.rep.titipan],['= Actual harta',x.actual,'tot'],['Difference (actual − expected)',x.diff,'grand']]
        .map(([l,v,st])=>({v:['',l,v],s:st}))];
    return B.xlReport({file:`reported-cals-${S}_${E}.xlsx`,sheet:'Reported CALS',numCols:[3,4,5],pctCols:[6],
      title:`Reported CALS · ${D.dLong(S)} → ${D.dLong(E)}`,sub:`Amounts in Rp · reported accounts = ticked in the Chart of accounts · liabilities and equity shown positive · period ${pl}`,
      head:['Code','Description',`Start ${D.dLong(S)}`,`End ${D.dLong(E)}`,'Change','Change %'],widths:[12,52,20,20,18,11],rows});
  }

  /* ── Column-header date pickers (any day; Start defaults to 31 Dec of last year, End to today) ── */
  const asOf=k=>()=>B.dates.asOfFor(k);
  B.registerPicker('cals-start',{type:'asof',title:'Start: balance at the end of',get:()=>calsDates().S,
    presets:()=>[['endLastYear','End of last year',asOf('endLastYear')],['endLastMonth','End of last month',asOf('endLastMonth')],['today','Today',asOf('today')]],
    set:(v,k)=>{F.start=k==='endLastYear'?'':v;}});
  B.registerPicker('cals-end',{type:'asof',title:'End: balance at the end of',get:()=>calsDates().E,
    presets:()=>[['today','Today',asOf('today')],['endLastMonth','End of last month',asOf('endLastMonth')],['endLastYear','End of last year',asOf('endLastYear')]],
    set:(v,k)=>{F.end=k==='today'?'':v;}});

  /* ── Events: this page's own actions only (data-cl) ── */
  function showErr(msg){const e=document.getElementById('clBHErr');if(!e)return;e.hidden=!msg;const s=e.querySelector('span');if(s)s.textContent=msg||'';const i=document.getElementById('clBH');if(i)i.classList.toggle('invalid',!!msg);}
  function saveFromInput(){
    const i=document.getElementById('clBH');if(!i)return;const year=i.dataset.year;
    const r=bhSave(year,i.value);
    if(!r.ok){showErr(r.error);i.focus();return;}
    showErr('');
    if(!r.same)toast(r.cleared?`Biaya Hidup ${year} cleared`:`Biaya Hidup ${year} saved`);
    renderAll();
  }
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-cl]');if(!el||el.disabled)return;
    if(!onTab()||!B.bookReady())return;
    if(el.dataset.cl==='bhsave')saveFromInput();
    else if(el.dataset.cl==='calc'){setCalcView(el.dataset.v);renderAll();}
    else if(el.dataset.cl==='bsfold'){setBsOpen(!bsOpen());renderAll();const b=document.getElementById('clBSFold');if(b)b.focus();}
    else if(el.dataset.cl==='xl'){el.disabled=true;Promise.resolve(xlCals()).finally(()=>{el.disabled=false;});}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target&&e.target.id==='clBH'){e.preventDefault();saveFromInput();}});
  // The two-column calculation's typed figures: saved on change (leaving the field) or Enter.
  function showInErr(msg,el){const e=document.getElementById('clInErr');if(e){e.hidden=!msg;const s=e.querySelector('span');if(s)s.textContent=msg||'';}
    document.querySelectorAll('#clCalc .cl-in.invalid').forEach(x=>x.classList.remove('invalid'));if(msg&&el)el.classList.add('invalid');}
  function saveIn(el){
    const r=inSave(el.dataset.year,el.dataset.f,el.value);
    if(!r.ok){showInErr(r.error,el);el.focus();return;}
    showInErr('');if(r.same)return;
    // Re-render after the focus has moved (Tab), then put the cursor back in the field it moved to.
    setTimeout(()=>{const a=document.activeElement,f=a&&a.classList&&a.classList.contains('cl-in')?a.dataset.f:null;
      renderAll();if(f){const n=document.querySelector(`#clCalc .cl-in[data-f="${f}"]`);if(n){n.focus();n.select();}}},0);
  }
  document.addEventListener('change',e=>{const el=e.target;if(el&&el.classList&&el.classList.contains('cl-in')&&onTab())saveIn(el);});
  document.addEventListener('keydown',e=>{const el=e.target;if(e.key==='Enter'&&el&&el.classList&&el.classList.contains('cl-in')){e.preventDefault();saveIn(el);}});
  document.addEventListener('input',e=>{if(e.target&&e.target.id==='clBH')showErr('');});
  // The breakdown's open state is remembered for the session ('toggle' doesn't bubble: capture it).
  document.addEventListener('toggle',e=>{if(e.target&&e.target.id==='clGap')F.gapOpen=e.target.open;},true);

  // For tests and other modules: the figures and the Biaya Hidup helpers (no personal data).
  window.ETCals=Object.freeze({data:calsData,parseRupiah,bhSave,bhRec,inSave,inRec,monthsIn,dates:calsDates,calcView,setCalcView,bsOpen,setBsOpen,isHibah,isPiutang,view:calsView});
  // No page of its own since 2026-12-14: Reported CALS is a tab of Financial statements (setTab('cals')).
})();
