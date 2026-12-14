/* ExpenseTrack v4 — Books module: the owner's ERP books screens, read from the app's own book.
   Pages (group 'books'): coa, journals, ledger, bs, pl, tb, periods, audit. Cross-page helpers:
   window.openLedger(code, fromDate?, toDate?), window.openJournals({from?, to?, kind?, status?, jkind?}),
   window.openVoucher(idOrKey), and window.ETBooks (the statement pieces other modules reuse: the
   column-header date picker, grouped account rows, figure and check cells; docs/v2-interfaces.md).
   Since 2026-12-10 the statements and the general ledger follow the owner's EO Ledger layout
   (UX-GUIDELINE.md §11.10e): one table each, dates picked from the column headers.

   Every figure comes from the engine in js/ledger.js (contract docs/v4-books.md): ledgerLib.tb / gl /
   pl / bs over posted journal lines by date, ledgerView('journals'), ledgerPeriods, the close
   checklist and the audit trail. Drafts and void journals never change a figure; the income
   statement leaves year-end journals out. Nothing here re-does the accounting: the pages lay out
   what the engine returns (UX-GUIDELINE.md §11.10b).

   Signs: the trial balance and the general ledger show raw amounts (debit +, credit −), as the
   ERP does; the statements and the chart of accounts show each account's natural sign.

   Loaded by index.html after js/ledger.js. Everything stays inside this function; only the helpers
   above go on window. Every interactive element on a page carries data-bk="<action>" and one
   delegated listener per event type handles them. Filters are remembered per page for the session.
   No personal data in this file: the repo is public. */
(function(){
  'use strict';

  /* ── Icons ── */
  registerIcon('list-tree','<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>');
  registerIcon('book-open','<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>');
  registerIcon('file-text','<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>');
  registerIcon('scale','<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>');
  registerIcon('history','<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>');
  registerIcon('archive','<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>');
  registerIcon('arrow-up','<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>');
  registerIcon('arrow-down','<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>');
  registerIcon('arrow-up-down','<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>');
  registerIcon('lock-open','<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>');
  registerIcon('ban','<circle cx="12" cy="12" r="10"/><path d="m4.9 4.9 14.2 14.2"/>');

  /* ── Styles for v4 (tokens only; light and dark come from the core variables) ── */
  const BK_CSS=`
    .bk-presets{display:flex;gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;max-width:100%;min-width:0}
    .bk-presets::-webkit-scrollbar{display:none}
    .bk-presets .chip{flex:0 0 auto}
    .bk-dates{display:inline-flex;gap:6px;align-items:center;flex-wrap:wrap;min-width:0;max-width:100%}
    .bk-chips{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:-6px 0 14px}
    .bk-chips .chip{height:28px;font-size:13px}
    .bk-derr{flex:1 1 100%;margin:-2px 0 0}
    .bk-derr[hidden]{display:none}
    th .bk-sort{display:inline-flex;align-items:center;gap:4px;font:inherit;color:inherit;letter-spacing:inherit;text-transform:inherit;padding:0}
    th .bk-sort svg.i{width:16px;height:16px;color:var(--text-3)}
    th[aria-sort="ascending"] .bk-sort svg.i,th[aria-sort="descending"] .bk-sort svg.i{color:var(--accent)}
    th.num .bk-sort{flex-direction:row-reverse}
    table.data td.bk-no{font-variant-numeric:tabular-nums;color:var(--text-2);white-space:nowrap}
    .bk-draftno{font-style:italic;color:var(--text-3)}
    .badge.info{background:var(--info-soft);color:var(--info)}
    .badge.bk-void{text-decoration:line-through}
    table.data tr.bk-zero td{color:var(--text-3)}
    table.data .bk-cmp{color:var(--text-2)}
    .bk-good{color:var(--good)}.bk-bad{color:var(--bad)}
    .bk-pct{font-size:12px;color:var(--text-3);margin-left:6px;white-space:nowrap}
    .bk-cmpsub{justify-content:flex-end;gap:4px;font-weight:400}
    table.data td.bk-nm{padding-left:calc(16px + var(--lvl,0) * 20px)}
    table.data tr.bk-hdr td{font-weight:600}
    /* Chart of accounts v4.1 (§11.10d): class bands, group headers, accounts with guide lines */
    table.bk-coa td.bk-no{color:var(--text-3);font-variant-numeric:tabular-nums}
    table.bk-coa td.bk-nm{background-image:repeating-linear-gradient(90deg,var(--border-strong) 0 1px,transparent 1px 20px);background-size:calc(var(--lvl,0) * 20px) 100%;background-position:24px 0;background-repeat:no-repeat}
    .bk-nmrow{display:flex;align-items:center;gap:0;min-width:0}
    .bk-nmtxt{min-width:0;flex:1 1 auto}
    .bk-sp{flex:0 0 26px}
    .icon-btn.bk-fold{width:36px;height:36px;flex:0 0 36px;margin-left:-10px;color:var(--text-2)}
    .bk-fold svg.i{width:16px;height:16px;transition:transform .15s ease}
    .bk-fold[aria-expanded="false"] svg.i{transform:rotate(-90deg)}
    @media (prefers-reduced-motion:reduce){.bk-fold svg.i{transition:none}}
    table.bk-coa tr.bk-hdr .merchant-name{font-weight:600;font-size:14px}
    table.bk-coa tr.bk-hdr td.num{font-weight:600}
    table.bk-coa tr.bk-accrow .merchant-name{font-weight:400;font-size:14px}
    table.bk-coa tr.bk-accrow td{font-weight:400}
    table.bk-coa tr.bk-band td{background:var(--surface-2);box-shadow:inset 3px 0 0 var(--accent);height:44px;padding-top:0;padding-bottom:0}
    .bk-band-in{display:flex;align-items:center;gap:8px;min-height:44px;padding-left:6px;min-width:0}
    .bk-band-l{font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:.04em;color:var(--text-1);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .bk-band-l .bk-code{color:var(--text-3);margin-right:4px;font-variant-numeric:tabular-nums}
    .bk-band-v{font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap;margin-left:auto}
    .bk-grow{flex:1 1 auto}
    table.bk-coa tr.bk-muted td,table.bk-coa tr.bk-muted .merchant-name,table.bk-coa tr.bk-muted .bk-band-l{color:var(--text-3)}
    .badge.bk-muted-b{background:var(--surface-3);color:var(--text-3)}
    .bk-kind{font-size:12px;line-height:16px;color:var(--text-2);white-space:nowrap}
    td.bk-decl,th.bk-decl{text-align:center;width:64px}
    table.bk-coa tr:not(.bk-band) td:last-child{width:48px;padding-left:0;padding-right:8px;text-align:right}
    .bk-dchk{width:20px;height:20px;accent-color:var(--accent);cursor:pointer;vertical-align:middle;margin:0}
    .bk-dchk.sm{width:18px;height:18px}
    .bk-dsub{display:inline-flex;align-items:center;gap:6px}
    table.bk-coa .merchant-sub{display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center}
    @media (max-width:767px){table.bk-coa td.num{white-space:nowrap;padding-left:4px}table.bk-coa td.bk-nm{padding-right:4px}}
    .bk-accname{font-weight:600;font-size:16px;margin-top:6px;overflow-wrap:anywhere}
    .bk-accval{font-size:28px;line-height:34px}
    .bk-accbtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
    table.data td.bk-tick{text-align:center;color:var(--good)}
    .bk-acts{display:flex;gap:2px;justify-content:flex-end}
    .bk-acts .icon-btn{width:36px;height:36px}
    table.data tr.bk-confirm td{background:var(--surface-2)}
    .bk-confirm .bk-check{border-top:none;flex-wrap:wrap}
    table.data tr.bk-diff td{background:var(--warn-soft)}
    .bk-val{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}
    .bk-net{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px var(--card-pad);font-size:16px;font-weight:700;flex-wrap:wrap}
    .bk-net .bk-net-v{font-variant-numeric:tabular-nums;text-align:right}
    .bk-year{display:inline-flex;align-items:center;gap:4px}
    .bk-year .bk-yr{font-weight:600;min-width:52px;text-align:center;font-variant-numeric:tabular-nums}
    .bk-pacts{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}
    .bk-locknote{display:flex;gap:8px;align-items:center;padding:10px 12px;border-radius:var(--radius-sm);background:var(--info-soft);color:var(--text-1);font-size:13px;margin:0 0 12px}
    .bk-errs{margin:0 0 12px;display:flex;flex-direction:column;gap:4px}
    .bk-gl+.bk-gl{margin-top:0}
    .bk-form{display:grid;gap:12px}
    .bk-form .row2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
    .lg-lines{display:flex;flex-direction:column;gap:8px}
    .lg-line{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr) minmax(0,1fr) 36px;gap:6px;align-items:center}
    .lg-tot{display:flex;gap:12px;flex-wrap:wrap;align-items:center;font-size:13px;color:var(--text-2)}
    .lg-rc td .input{width:140px;max-width:100%}
    .lg-rc .help{display:block;margin-top:2px}
    /* Statements in EO Ledger's layout (§11.10e): column-header date pickers, figure buttons, check cells, one-table ledger */
    table.data th.bk-pth{vertical-align:bottom}
    .bk-hdrbtn{display:inline-flex;align-items:center;gap:4px;font:inherit;color:var(--text-2);letter-spacing:inherit;padding:2px 6px;margin:-2px -6px;border-radius:var(--radius-xs);white-space:nowrap;font-weight:600}
    .bk-hdrbtn:hover,.bk-hdrbtn:focus-visible,.bk-hdrbtn[aria-expanded="true"]{background:var(--accent-soft);color:var(--accent-text)}
    .bk-caret{font-size:10px;color:var(--text-3)}
    .bk-thsub{display:block;font-size:11px;line-height:14px;font-weight:400;color:var(--text-3);white-space:normal;margin-top:2px;letter-spacing:0}
    .bk-fig{font:inherit;color:inherit;padding:2px 6px;margin:-2px -6px;border-radius:var(--radius-xs);font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer}
    .bk-fig:hover,.bk-fig:focus-visible{background:var(--accent-soft);color:var(--accent-text)}
    .bk-chk{font-variant-numeric:tabular-nums;white-space:nowrap}
    .bk-pchips{gap:6px;flex-wrap:wrap;padding:0 var(--card-pad) 12px}
    .bk-pchips .chip{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .menu.bk-pop{max-width:min(380px,calc(100vw - 16px));width:max-content;padding:8px 10px 12px}
    .bk-pk-pre{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
    .bk-pk-dates{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
    .bk-pick .bk-derr{margin-top:6px}
    table.data tr.bk-grp td{font-weight:600}
    table.data.bk-stmt tr.bk-accrow td{font-weight:400}
    table.data tr.bk-grand+tr.bk-grand td{border-top:1px solid var(--border)}
    table.data tr.bk-glh th{text-transform:none;letter-spacing:0;font-size:13px;color:var(--text-1);font-weight:600}
    table.data tr.bk-glh th,table.data tr.bk-glh td{padding-top:14px;padding-bottom:8px;vertical-align:bottom;border-top:1px solid var(--border-strong)}
    table.data tr.bk-glh td{font-weight:600}
    .bk-glsm{display:flex;justify-content:space-between;gap:8px;align-items:baseline;font-size:13px;font-weight:600;padding:14px 0 6px;border-top:1px solid var(--border-strong)}
    .bk-glsm .amt{font-variant-numeric:tabular-nums;white-space:nowrap}
    .bk-glsmf{border-top:1px solid var(--border);padding-top:8px;font-weight:600;color:var(--text-2)}
    .bk-glrun{display:block;font-size:12px;line-height:16px;color:var(--text-3);font-weight:400;text-align:right}
    .bk-help{margin:0;padding:10px var(--card-pad) var(--card-pad);border-top:1px solid var(--border)}
    @media (min-width:768px){table.data#bkTB td.bk-acc{width:auto;min-width:180px}table.data#bkTB td.num,table.data#bkTB th.num{padding-left:8px;padding-right:12px}}
    @media (max-width:767px){
      .bk-pick .bk-pk-dates .input{flex:1 1 130px;width:auto!important;min-width:0}
      .bk-pick .bk-pk-dates .btn{flex:1 1 100%}
      table.data.bk-stmt:not(.bk-coa) td.bk-acc{width:auto}
      table.data.bk-stmt:not(.bk-coa) td.bk-acc .merchant-name{overflow-wrap:anywhere}
      table.data.bk-stmt:not(.bk-coa) td.bk-nm{padding-left:calc(10px + var(--lvl,0) * 12px)}
      table.data.bk-stmt:not(.bk-coa) .bk-sp{flex-basis:16px}
      table.data.bk-stmt:not(.bk-coa) .icon-btn.bk-fold{width:32px;flex-basis:32px;margin-left:-8px}
      table.data.bk-stmt .bk-cmpsub{white-space:normal}
      table.data.bk-stmt .bk-cmpsub>span,table.data.bk-stmt .bk-cmpsub .amt{white-space:nowrap}
    }
    @media (max-width:767px){
      .bk-bar .bk-presets{flex:1 1 100%}
      .bk-dates{flex:1 1 100%}
      .bk-dates .input{flex:1 1 110px;width:auto!important;min-width:0}
      .bk-form .row2{grid-template-columns:1fr}
      .lg-line{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 36px}
      .lg-line select{grid-column:1/-1}
      .lg-rc td .input{width:100%}
    }`;
  if(!document.getElementById('bk-v4-css')){const s=document.createElement('style');s.id='bk-v4-css';s.textContent=BK_CSS;document.head.appendChild(s);}

  /* ── Small helpers ── */
  const PAGE_KEYS=['coa','journals','ledger','bs','pl','tb','periods','audit'];
  const KIND_LABEL={asset:'Asset',liability:'Liability',equity:'Equity',income:'Income',expense:'Expense'};
  const KINDS=['asset','liability','equity','income','expense'];
  const JKIND={manual:['Manual',''],ai:['AI','accent'],'month-end':['Month-end',''],income:['Income',''],opening:['Opening',''],spending:['Spending',''],'year-end':['Year-end',''],accurate:['From Accurate','']};
  const JSTAT={draft:['Draft','info'],posted:['Posted','good'],void:['Void','bk-void']};
  const sgn=k=>(k==='asset'||k==='expense')?1:-1;
  const isPL=k=>k==='income'||k==='expense';
  const cmpCode=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});
  const attr=s=>escH(s);
  const p2=n=>String(n).padStart(2,'0');
  const money=n=>(n=Math.round(n||0),`<span class="amt">${n<0?'−'+fmtIDR(-n):fmtIDR(n)}</span>`);
  const plain=n=>n?`<span class="amt">${fmtIDR(n)}</span>`:'';
  const dLong=iso=>iso?fmtDayLong(new Date(iso+'T00:00:00')):'—';
  const dShort=iso=>iso?fmtDay(new Date(iso+'T00:00:00')):'—';
  const todayISO=()=>{const d=new Date();return`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`;};
  const addDays=(iso,k)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10);};
  const mStart=iso=>iso.slice(0,8)+'01';
  const mEnd=iso=>meMonthEnd(iso.slice(0,7));
  function validD(d){if(typeof d!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const t=new Date(d+'T00:00:00Z');return!isNaN(t)&&t.toISOString().slice(0,10)===d;}
  function shiftMonths(iso,k){let y=+iso.slice(0,4),m=+iso.slice(5,7)+k;while(m<1){m+=12;y--;}while(m>12){m-=12;y++;}
    const M=`${y}-${p2(m)}`,e=+meMonthEnd(M).slice(8,10);return`${M}-${p2(Math.min(+iso.slice(8,10),e))}`;}
  const shiftKeepEnd=(iso,k)=>iso===mEnd(iso)?mEnd(shiftMonths(iso,k)):shiftMonths(iso,k);
  function rangeLabel(f,t){
    if(!f&&!t)return'All dates';if(!f)return`Up to ${dLong(t)}`;if(!t)return`From ${dLong(f)}`;
    if(f===t)return dLong(f);
    return f.slice(0,4)===t.slice(0,4)?`${dLong(f).replace(/ \d{4}$/,'')} – ${dLong(t)}`:`${dLong(f)} – ${dLong(t)}`;
  }
  const emptyBk=(icon,text,label,action,extra)=>`<div class="empty">${ic(icon,'s40')}<div class="e-title">${escH(text)}</div>${label?`<button class="btn btn-ghost btn-sm" data-bk="${action}"${extra||''}>${escH(label)}</button>`:''}</div>`;
  const errText=e=>e&&e.errors&&e.errors.length?e.errors.join(' · '):String(e&&e.message||e);
  const EN=()=>typeof etEntry==='object'&&etEntry?etEntry:null;

  /* ── Date presets (ERP lib/datePresets.ts, calendar year) ── */
  const RANGE_P=[['today','Today'],['thisMonth','This month'],['lastMonth','Last month'],['thisYear','This year']];
  const ASOF_P=[['today','Today'],['endLastMonth','End of last month'],['endLastYear','End of last year']];
  function rangeFor(p){const t=todayISO();
    switch(p){case'today':return[t,t];case'thisMonth':return[mStart(t),t];
      case'lastMonth':{const e=addDays(mStart(t),-1);return[mStart(e),e];}case'thisYear':return[t.slice(0,4)+'-01-01',t];}return null;}
  function asOfFor(p){const t=todayISO();
    switch(p){case'today':return t;case'endLastMonth':return addDays(mStart(t),-1);case'endLastYear':return`${+t.slice(0,4)-1}-12-31`;}return null;}
  const matchRange=(f,t)=>(RANGE_P.find(([p])=>{const r=rangeFor(p);return r[0]===f&&r[1]===t;})||[null])[0];
  const matchAsOf=a=>(ASOF_P.find(([p])=>asOfFor(p)===a)||[null])[0];

  /* ── Compare with: the earlier range (or as-of date) ── */
  // Compare modes (cmpRange): 'yoy' same period last year, 'prev' previous period, 'custom' its own dates (f.cf, f.ct).
  function cmpRange(f){
    const{from,to}=f;if(!from||!to)return null;
    if(f.cmp==='custom')return validD(f.cf)&&validD(f.ct)&&f.cf<=f.ct?[f.cf,f.ct]:null;
    if(f.cmp==='yoy')return[shiftKeepEnd(from,-12),shiftKeepEnd(to,-12)];
    if(f.cmp==='prev'){
      if(from.slice(0,7)===to.slice(0,7)&&from.endsWith('-01'))return[shiftMonths(from,-1),shiftKeepEnd(to,-1)];       // a month → the month before
      if(from.slice(0,4)===to.slice(0,4)&&from.slice(5)==='01-01')return[shiftMonths(from,-12),shiftKeepEnd(to,-12)]; // a year → the year before
      const n=Math.round((Date.parse(to)-Date.parse(from))/864e5)+1;return[addDays(from,-n),addDays(from,-1)];        // same number of days just before
    }
    return null;
  }
  const pctOf=(ch,prev)=>!prev?'—':`${ch<0?'−':ch>0?'+':''}${Math.abs(ch/Math.abs(prev)*100).toFixed(1)}%`;
  // dir: 'up' when a rise is clearly good, 'down' when a fall is, null when neither.
  function chgHTML(cur,prev,dir){
    const ch=cur-prev,tone=!ch||!dir?'':((ch>0)===(dir==='up')?'bk-good':'bk-bad');
    return`<span class="${tone}" data-chg="${ch}">${ch>0?'+':''}${money(ch)}</span><span class="bk-pct">${pctOf(ch,prev)}</span>`;
  }
  const CMP_SUB={yoy:'same period last year',prev:'previous period',custom:'comparison'};
  // The comparison range of a statement page: its own pick, or the same period last year.
  const cmpOf=f=>cmpRange(f)||cmpRange({...f,cmp:'yoy'});

  /* ── Page filters (remembered per page for the session) and UI state ── */
  // Balance sheet, Income statement and Trial balance pick their dates from the column headers
  // (§11.10e): bs.start '' = the end of the month before the end date, bs.end '' = today.
  const DEF={
    coa:()=>({q:'',hid:false,kind:'',show:'all',asOf:todayISO(),asOfP:'today'}),
    journals:()=>({q:'',status:'',jkind:'',acc:'',from:'',to:'',preset:null}),
    ledger:()=>{const[f,t]=rangeFor('thisYear');return{acc:'',grp:null,q:'',from:f,to:t,preset:'thisYear'};},
    tb:()=>{const[f,t]=rangeFor('thisYear');return{from:f,to:t,preset:'thisYear',cmp:'yoy',cf:'',ct:''};},
    pl:()=>{const[f,t]=rangeFor('thisYear');return{from:f,to:t,preset:'thisYear',cmp:'yoy',cf:'',ct:''};},
    bs:()=>({start:'',end:''}),
    audit:()=>({q:'',entity:'',from:'',to:'',preset:null}),
  };
  const F={};
  const st=p=>F[p]||(F[p]=DEF[p]());
  const GL_PAGE=300;
  const U={journals:{page:0,sort:null,sel:null},audit:{page:0},ledger:{shown:GL_PAGE},coa:{confirm:null,err:'',sel:null,fold:null,scroll:null},periods:{year:null},pend:{}};
  const PAGE_SIZE=50;
  function resetPage(p){if(U[p]&&'page'in U[p])U[p].page=0;if(p==='ledger')U.ledger.shown=GL_PAGE;}

  /* ── The book: gate, account index ── */
  function bookReady(){return typeof ledgerSeeded==='function'&&ledgerSeeded()&&!!(BOOKS()&&BOOKS().fromLedger);}
  function gateHTML(title){
    if(bookReady())return null;
    const s=typeof ledgerStatus==='function'?ledgerStatus():'none';
    if(s==='loading'||(s==='idle'&&typeof USER_EMAIL==='string'&&USER_EMAIL)){
      const sk=(w,h,mt)=>`<div class="skel" style="width:${w};height:${h}px${mt?`;margin-top:${mt}px`:''}"></div>`;
      return`${pageHead(title,'Loading your book…')}<div class="card" id="bkState" data-state="loading" aria-busy="true" aria-label="Loading">${sk('35%',14)}${[1,2,3,4,5,6].map(()=>sk('100%',18,14)).join('')}</div>`;
    }
    if(s==='error'){const why=typeof ledgerBlocked==='function'&&ledgerBlocked();
      return`${pageHead(title,'')}<div class="card" id="bkState" data-state="error">${cardHead('triangle-alert','Couldn’t load your book','')}
        <p class="muted" style="margin:0 0 12px">${escH(why||'Couldn’t reach Google Drive for your book. Check your connection and retry.')}</p>
        <button class="btn btn-ghost btn-sm" data-bk="retry">${ic('refresh-cw','s16')}Retry</button></div>`;}
    return`${pageHead(title,'Your own book, kept in your private Drive app folder')}
      <div class="card" id="bkState" data-state="none" style="text-align:center;padding:48px 24px">
        <span class="empty-ring">${ic('book-open','s24')}</span>
        <h2 class="card-title" style="font-size:18px;line-height:24px;margin:16px 0 6px">Start your book</h2>
        <p class="muted" style="max-width:500px;margin:0 auto 20px">These pages read your own book: the chart of accounts and the journals you post. Start it from the standard chart of accounts, with your opening balances if you like.</p>
        <button class="btn btn-primary" data-bk="start">${ic('plus')}Start my book</button></div>`;
  }
  let AX={src:null};
  function ax(){
    const b=BOOKS();if(AX.src===b)return AX;
    const acc=new Map();for(const a of b.accounts)acc.set(String(a.code||a.id),{...a,code:String(a.code||a.id)});
    const kids=new Map();
    for(const a of acc.values())if(a.parent&&acc.has(String(a.parent))&&String(a.parent)!==a.code)(kids.get(String(a.parent))||kids.set(String(a.parent),[]).get(String(a.parent))).push(a.code);
    const depth=c=>{let d=0,x=acc.get(c),n=0;while(x&&x.parent&&acc.has(String(x.parent))&&n++<30){d++;x=acc.get(String(x.parent));}return d;};
    const codes=[...acc.keys()].sort(cmpCode),dep=new Map(codes.map(c=>[c,depth(c)]));
    AX={src:b,acc,kids,codes,dep,leaves:new Map()};return AX;
  }
  const accOf=c=>ax().acc.get(String(c))||null;
  const nameOf=c=>{const a=accOf(c);return a?a.name:String(c);};
  const kindOf=c=>{const a=accOf(c);return a?a.kind:'asset';};
  function leavesOf(c){
    const A=ax();if(A.leaves.has(c))return A.leaves.get(c);
    const out=[],walk=x=>{const k=A.kids.get(x);if(k&&k.length)k.forEach(walk);else out.push(x);};walk(c);
    if(!out.includes(c))out.push(c);A.leaves.set(c,out);return out;
  }
  const journals=()=>(typeof ledgerView==='function'&&ledgerView('journals'))||[];
  function findJournal(k){if(k==null)return null;k=String(k);return journals().find(j=>j.id===k)||journals().find(j=>j.key===k)||null;}
  // Account options for a picker: every account (or postable only), by code, indented by level.
  // Suspended accounts are left out (unless picked already); archived ones unless asked for.
  function accOptions(sel,o){
    o=o||{};const A=ax();let h=o.blank!=null?`<option value="">${escH(o.blank)}</option>`:'';
    h+=o.extra||'';
    for(const c of A.codes){const a=A.acc.get(c);if(o.postable&&!a.postable)continue;if(a.archived&&c!==sel&&!o.archived)continue;if(a.suspended&&c!==sel)continue;
      h+=`<option value="${attr(c)}"${c===sel?' selected':''}>${o.postable?'':'  '.repeat(A.dep.get(c)||0)}${escH(c)} · ${escH(a.name)}${a.archived?' (archived)':''}</option>`;}
    return h;
  }
  const kindBadge=k=>{const[t,tone]=JKIND[k]||[k,''];return`<span class="badge${tone?' '+tone:''}" data-kind="${attr(k)}">${escH(t)}</span>`;};
  const statBadge=s=>{const[t,tone]=JSTAT[s]||[s,''];return`<span class="badge${tone?' '+tone:''}" data-status="${attr(s)}">${escH(t)}</span>`;};
  // The Journals list is quiet (UX §8.4): the kind as small grey text, a status chip only for a
  // draft or a void journal. The voucher panel keeps the badges, the reference and the line count.
  const kindText=k=>`<span class="bk-kind" data-kind="${attr(k)}">${escH((JKIND[k]||[k])[0])}</span>`;
  const listStat=s=>s==='posted'?'':statBadge(s);
  const numHTML=j=>j.number?escH(j.number):'<span class="bk-draftno">(draft)</span>';
  // A suspended account still in a report (it holds figures there): muted badge.
  const suspB=on=>on?' <span class="badge bk-muted-b" data-badge="suspended">Suspended</span>':'';

  /* ── Filter bar parts ── */
  function searchBox(p,ph){return`<input class="input bk-search" type="search" data-bk="q" data-p="${p}" placeholder="${attr(ph)}" aria-label="${attr(ph)}" value="${attr(st(p).q)}">`;}
  function presetChips(p,kind){
    const f=st(p),list=kind==='asof'?ASOF_P:RANGE_P,cur=kind==='asof'?f.asOfP:f.preset;
    return`<div class="bk-presets" role="group" aria-label="${kind==='asof'?'Quick as-of dates':'Quick date ranges'}">${list.map(([v,l])=>`<button class="chip" data-bk="preset" data-p="${p}" data-v="${v}" aria-pressed="${cur===v}">${escH(l)}</button>`).join('')}</div>`;
  }
  function dateFields(p,kind){
    const f=st(p),pd=U.pend[p]||{};
    if(kind==='asof')return`<span class="bk-dates"><input class="input bk-date" type="date" data-bk="dasof" data-p="${p}" aria-label="As of" value="${attr(pd.asOf!=null?pd.asOf:f.asOf)}">
      <button class="btn btn-secondary btn-sm" data-bk="dshow" data-p="${p}" data-kind="asof">Show</button></span>`;
    const fr=pd.from!=null?pd.from:f.from,to=pd.to!=null?pd.to:f.to,bad=fr&&to&&fr>to;
    return`<span class="bk-dates"><input class="input bk-date" type="date" data-bk="dfrom" data-p="${p}" aria-label="From" value="${attr(fr)}"><span class="muted">to</span>
      <input class="input bk-date" type="date" data-bk="dto" data-p="${p}" aria-label="To" value="${attr(to)}">
      <button class="btn btn-secondary btn-sm" data-bk="dshow" data-p="${p}" data-kind="range"${bad?' disabled':''}>Show</button></span>
      <div class="help err bk-derr" id="bkDerr-${p}" role="alert"${bad?'':' hidden'}>${ic('triangle-alert','s16')}<span>The start date is after the end date</span></div>`;
  }
  // Each filter that differs from the page's default shows as a removable chip.
  function chipList(p){
    const f=st(p),d=DEF[p](),out=[];
    if('grp'in f&&f.grp)out.push(['grp',`Group: ${f.grp.label}`]);
    if(f.q)out.push(['q',`Search: ${f.q}`]);
    if('status'in f&&f.status)out.push(['status',`Status: ${JSTAT[f.status]?JSTAT[f.status][0]:f.status}`]);
    if('jkind'in f&&f.jkind)out.push(['jkind',`Kind: ${JKIND[f.jkind]?JKIND[f.jkind][0]:f.jkind}`]);
    if('entity'in f&&f.entity)out.push(['entity',`What: ${ENTITY[f.entity]||f.entity}`]);
    if('acc'in f&&f.acc)out.push(['acc',`Account: ${f.acc.startsWith('kind:')?'any '+f.acc.slice(5)+' account':f.acc+' '+nameOf(f.acc)}`]);
    if('from'in f&&(f.from!==d.from||f.to!==d.to))out.push(['dates',`Dates: ${rangeLabel(f.from,f.to)}`]);
    if('asOf'in f&&f.asOf!==d.asOf)out.push(['asof',`As of: ${dLong(f.asOf)}`]);
    if('show'in f&&f.show!=='all')out.push(['show',`Show: ${f.show==='bs'?'Own & owe':'Not reported'}`]);
    if('hid'in f&&f.hid)out.push(['hid','Showing hidden']);
    if('kind'in f&&f.kind)out.push(['kind',`Type: ${KIND_LABEL[f.kind]}`]);
    return out;
  }
  function chipsHTML(p){
    const l=chipList(p);if(!l.length)return'';
    return`<div class="bk-chips" id="bkChips">${l.map(([k,t])=>`<button class="chip removable" data-bk="unchip" data-p="${p}" data-k="${k}" aria-label="Remove filter ${attr(t)}">${escH(t)}${ic('x')}</button>`).join('')}
      ${l.length>=2?`<button class="btn btn-ghost btn-sm" data-bk="clearall" data-p="${p}">Clear all filters</button>`:''}</div>`;
  }
  function unchip(p,k){
    const f=st(p),d=DEF[p]();
    const keys={dates:['from','to','preset'],asof:['asOf','asOfP']}[k]||[k];
    for(const x of keys)if(x in d)f[x]=d[x];
    delete U.pend[p];resetPage(p);
  }
  function clearAll(p){F[p]=DEF[p]();delete U.pend[p];resetPage(p);}
  const xlBtn=r=>`<button class="btn btn-secondary btn-sm" data-bk="xl" data-r="${r}">${ic('download','s16')}Download Excel</button>`;
  function report(fn,fallback){try{return fn();}catch(e){console.warn('Books report',e);return fallback;}}

  /* ── Excel (ExcelJS via the core's on-demand loader xlLib) ── */
  async function xlReport(o){
    let X;try{X=await xlLib();}catch(e){toast(e.message);return false;}
    const wb=new X.Workbook(),ws=wb.addWorksheet(o.sheet,{views:[{state:'frozen',ySplit:3,xSplit:o.xSplit!=null?o.xSplit:2}]});
    const isNum=c=>o.numCols?o.numCols.includes(c):c>=3,isPct=c=>(o.pctCols||[]).includes(c);
    ws.columns=o.widths.map(w=>({width:w}));
    ws.getCell('A1').value=o.title;ws.getCell('A1').font={bold:true,size:14};
    ws.getCell('A2').value=o.sub;ws.getCell('A2').font={italic:true,color:{argb:'FF555555'}};
    const hr=ws.getRow(3);o.head.forEach((h,i)=>{const c=hr.getCell(i+1);c.value=h;c.font={bold:true};
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFE7E6E6'}};c.border={bottom:{style:'thin'}};if(isNum(i+1)||isPct(i+1))c.alignment={horizontal:'right'};});
    o.rows.forEach((r,k)=>{
      const row=ws.getRow(4+k);row.values=r.v;
      for(let i=1;i<=r.v.length;i++){if(isPct(i))row.getCell(i).numFmt='0.0%';else if(isNum(i))row.getCell(i).numFmt='#,##0;-#,##0;0';}
      row.getCell(1).numFmt='@';
      if(r.indent)row.getCell(2).alignment={indent:r.indent};
      if(r.s==='sec'){row.getCell(1).font={bold:true};row.getCell(2).font={bold:true};}
      if(r.s==='par')row.eachCell(c=>{c.font={bold:true};});
      if(r.s==='tot'||r.s==='grand')row.eachCell({includeEmpty:true},c=>{c.font={bold:true};c.border={top:{style:r.s==='grand'?'double':'thin'}};});
    });
    const buf=await wb.xlsx.writeBuffer();
    const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=o.file;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    toast(`Saved ${o.file} to your downloads`);return true;
  }
  // Compare columns for an Excel row: [compared, change, change as a fraction or '—'].
  const xlCmp=(cur,prev)=>[prev,cur-prev,prev?(cur-prev)/Math.abs(prev):'—'];

  /* ══ Shared statement pieces (UX-GUIDELINE §11.10e; contract docs/v2-interfaces.md "ETBooks") ══
     The statements, the trial balance and other modules (Reported CALS) build their tables from these:
     a column-header date picker, grouped account rows that fold, clickable figures and the check cell.
     Exported as window.ETBooks at the end of this section. */

  // ── Column-header date pickers. A picker kind is registered once with how to read and commit its
  // dates; the header button (hdrPick) or a phone chip (pickChip) opens it through the data-bk
  // dispatcher: a popover on web, a sheet on phones.
  //   def = {type:'asof'|'range', title, get()→'YYYY-MM-DD'|[from,to], set(value, presetKey|null),
  //          presets?: [[key,label,()=>value]] (or a function returning them; default: the as-of or
  //          range quick picks), active?()→presetKey|null, after?() (default renderAll)}
  const PICKERS=new Map();
  const PK={kind:null,btn:null,el:null,sheet:null};
  function registerPicker(kind,def){if(!kind||!def||typeof def.get!=='function'||typeof def.set!=='function')throw new Error('registerPicker needs a kind, get() and set()');PICKERS.set(String(kind),def);}
  const pkTitle=d=>typeof d.title==='function'?d.title():(d.title||'Dates');
  function pkPresets(d){
    const p=typeof d.presets==='function'?d.presets():d.presets;if(Array.isArray(p))return p;
    return d.type==='range'?RANGE_P.map(([k,l])=>[k,l,()=>rangeFor(k)]):ASOF_P.map(([k,l])=>[k,l,()=>asOfFor(k)]);
  }
  function pkActive(d,pre){
    if(typeof d.active==='function')return d.active();
    const v=JSON.stringify(d.get()),m=pre.find(p=>{try{return JSON.stringify(p[2]())===v;}catch(_){return false;}});return m?m[0]:null;
  }
  // The header cell: a button (label, ▾) and a small sub-label. o = {kind, label, sub?, short?, cls?, id?, th?}.
  // short: the label on phones (the dates then sit in the chips above the table). th:false → the button only.
  function hdrPick(o){
    o=o||{};const lab=o.short?`<span class="hide-sm">${escH(o.label)}</span><span class="only-sm">${escH(o.short)}</span>`:escH(o.label);
    const btn=`<button type="button" class="bk-hdrbtn" data-bk="pick" data-pk="${attr(o.kind)}" aria-haspopup="dialog" aria-expanded="false" title="Change dates" aria-label="${attr(`${o.label}${o.sub?' ('+o.sub+')':''}: change dates`)}">${lab}<span class="bk-caret" aria-hidden="true">▾</span></button>`;
    const sub=o.sub?`<span class="bk-thsub${o.short?' hide-sm':''}">${escH(o.sub)}</span>`:'';
    if(o.th===false)return btn+sub;
    return`<th scope="col" class="num bk-pth${o.cls?' '+o.cls:''}"${o.id?` id="${attr(o.id)}"`:''}>${btn}${sub}</th>`;
  }
  // A phone chip that opens the same picker ("Start: 30 Nov 2026 ▾").
  const pickChip=(kind,text)=>`<button type="button" class="chip bk-pchip" data-bk="pick" data-pk="${attr(kind)}" aria-haspopup="dialog" aria-expanded="false">${escH(text)} ▾</button>`;
  function pickBody(kind,d){
    const pre=pkPresets(d),on=pkActive(d,pre),v=d.get(),rng=d.type==='range';
    const a=rng?(v&&v[0])||'':v||'',b=rng?(v&&v[1])||'':'';
    return`<div class="bk-pick" data-pk="${attr(kind)}">
      ${pre.length?`<div class="bk-pk-pre" role="group" aria-label="Quick picks">${pre.map(([k,l])=>`<button type="button" class="chip" data-bk="pkpre" data-pk="${attr(kind)}" data-v="${attr(k)}" aria-pressed="${on===k}">${escH(l)}</button>`).join('')}</div>`:''}
      <div class="bk-pk-dates"><input class="input bk-date" type="date" data-bk="pkd" data-i="0" aria-label="${rng?'From':'As of'}" value="${attr(a)}">${rng?`<span class="muted">to</span><input class="input bk-date" type="date" data-bk="pkd" data-i="1" aria-label="To" value="${attr(b)}">`:''}
        <button type="button" class="btn btn-secondary btn-sm" data-bk="pkgo" data-pk="${attr(kind)}">Show</button></div>
      <div class="help err bk-derr" data-pkerr role="alert" hidden>${ic('triangle-alert','s16')}<span>The start date is after the end date</span></div></div>`;
  }
  function closePicker(refocus){
    const s=PK.sheet,el=PK.el,btn=PK.btn;PK.kind=null;PK.sheet=null;PK.el=null;PK.btn=null;
    if(s)s.close(true);if(el)el.remove();
    if(btn&&document.contains(btn)){btn.setAttribute('aria-expanded','false');if(el&&refocus)try{btn.focus({preventScroll:true});}catch(_){}}
  }
  function openPicker(kind,btn){
    const d=PICKERS.get(String(kind));if(!d)return false;
    closePicker();if(typeof closeMenus==='function')closeMenus();
    PK.kind=String(kind);PK.btn=btn||null;if(btn)btn.setAttribute('aria-expanded','true');
    if(isMobile()||!btn){
      PK.sheet=openSheet({title:pkTitle(d),body:pickBody(kind,d),confirmDiscard:false,onClose:()=>{if(!PK.sheet)return;PK.sheet=null;PK.kind=null;if(PK.btn)PK.btn.setAttribute('aria-expanded','false');PK.btn=null;}});
      return true;
    }
    const el=document.createElement('div');el.className='menu bk-pop';el.id='bkPick';el.setAttribute('role','dialog');el.setAttribute('aria-label',pkTitle(d));
    el.innerHTML=`<div class="menu-title">${escH(pkTitle(d))}</div>${pickBody(kind,d)}`;
    document.body.appendChild(el);PK.el=el;
    if(typeof placePopover==='function')placePopover(el,btn);
    const f=el.querySelector('[aria-pressed="true"]')||el.querySelector('button,input');if(f)f.focus({preventScroll:true});
    return true;
  }
  function pkCommit(kind,value,key){
    const d=PICKERS.get(String(kind));if(!d)return;
    closePicker(true);
    try{d.set(value,key||null);}catch(e){toast(errText(e));return;}
    if(typeof d.after==='function')d.after();else renderAll();
  }
  function pkPreset(el){
    const d=PICKERS.get(el.dataset.pk);if(!d)return;const p=pkPresets(d).find(x=>x[0]===el.dataset.v);if(!p)return;
    pkCommit(el.dataset.pk,p[2](),p[0]);
  }
  const pkVals=el=>{const r=el.closest('.bk-pick');return r?[...r.querySelectorAll('input[data-bk="pkd"]')].map(i=>i.value):[];};
  function pkGo(el){
    const r=el.closest('.bk-pick'),kind=r&&r.dataset.pk,d=kind&&PICKERS.get(kind);if(!d)return;const v=pkVals(el);
    if(d.type==='range'){if(!validD(v[0])||!validD(v[1])){toast('Enter both dates');return;}if(v[0]>v[1])return;pkCommit(kind,[v[0],v[1]],null);}
    else{if(!validD(v[0])){toast('Enter a valid date');return;}pkCommit(kind,v[0],null);}
  }
  function pkInput(el){
    const r=el.closest('.bk-pick');if(!r)return;const v=pkVals(el),bad=!!(v.length===2&&v[0]&&v[1]&&v[0]>v[1]);
    const er=r.querySelector('[data-pkerr]'),b=r.querySelector('[data-bk="pkgo"]');if(er)er.hidden=!bad;if(b)b.disabled=bad;
  }
  document.addEventListener('mousedown',e=>{if(PK.el&&!PK.el.contains(e.target)&&!(PK.btn&&PK.btn.contains(e.target)))closePicker(false);});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&PK.el){e.preventDefault();closePicker(true);}});
  window.addEventListener('resize',()=>{if(PK.el)closePicker(false);});

  // ── Figures. An account's figure opens its ledger for the column's dates; a group's or a
  // section's opens the General ledger filtered to the accounts under it, with a chip naming it.
  // o = {plain: blank when 0, link:false}. A zero figure is not a link.
  function figureHTML(v,codes,from,to,label,o){
    o=o||{};v=Math.round(v||0);const txt=o.plain?plain(v):money(v);
    const cs=[...new Set((codes||[]).map(String).filter(Boolean))];
    if(!v||!cs.length||o.link===false)return txt;
    return`<button type="button" class="bk-fig" data-bk="fig" data-codes="${attr(cs.join('|'))}" data-from="${attr(from||'')}" data-to="${attr(to||'')}" data-label="${attr(label||'')}" title="${cs.length===1?'Open its ledger':'Open these accounts in the General ledger'}">${txt}</button>`;
  }
  const figureCell=(v,codes,from,to,label,o)=>`<td class="num${o&&o.cls?' '+o.cls:''}" data-raw="${Math.round(v||0)}">${figureHTML(v,codes,from,to,label,o)}</td>`;
  // The check cell: 0 ✓ in --good, or the amount it is off by in --bad.
  const checkOK=d=>Math.round(d||0)===0;
  const checkHTML=d=>checkOK(d)?'<span class="bk-good bk-chk" data-ok="1">0 ✓</span>':`<span class="bk-bad bk-chk" data-ok="0">${money(d)}</span>`;
  const checkCell=(d,cls)=>`<td class="num${cls?' '+cls:''}" data-raw="${Math.round(d||0)}" data-ok="${checkOK(d)?1:0}">${checkHTML(d)}</td>`;
  // A pair of figures and the change (later − earlier), §11.10b colours. cur = the later or main
  // figure (shown on phones, with the earlier one and the change in a sub-line), prev = the earlier
  // or compared one. t = {codes, label} (the click target); o = {cur:{from,to}, prev:{from,to},
  // dir:'up'|'down'|null, curFirst (Income statement order: Period · Comparison), cls}.
  function pairTDs(cur,prev,t,o){
    t=t||{};o=o||{};const C=Math.round(cur||0),P=Math.round(prev||0),cd=o.cur||{},pd=o.prev||{},dir=o.dir||null,cls=o.cls?' '+o.cls:'',L=t.codes||[],lab=t.label||'';
    const curTD=`<td class="num${cls}" data-k="cur" data-raw="${C}">${figureHTML(C,L,cd.from,cd.to,lab)}<div class="merchant-sub only-sm flex bk-cmpsub">vs ${money(P)} · ${chgHTML(C,P,dir)}</div></td>`;
    const prevTD=`<td class="num bk-cmp hide-sm${cls}" data-k="prev" data-raw="${P}">${figureHTML(P,L,pd.from,pd.to,lab)}</td>`;
    const chgTD=`<td class="num hide-sm" data-k="chg" data-raw="${C-P}">${chgHTML(C,P,dir)}</td>`;
    return o.curFirst?curTD+prevTD+chgTD:prevTD+curTD+chgTD;
  }
  const secRow=(key,label,ncol)=>`<tr class="bk-sec" data-sec="${attr(key)}"><th scope="rowgroup" colspan="${ncol}">${escH(label)}</th></tr>`;

  // ── Grouped account rows. rows = [{code, values:[…], name?, badge? (HTML), sub? (HTML), muted?}],
  // in any order. They come out in chart order under their header accounts ("groups"), each group
  // with the sum of the rows under it; a single header above every row (the section's own class,
  // e.g. 3000 Equity under "Equity") is left out. Accounts not in the chart come last, at level 0.
  // Folds are the chart's fold set (per device). → {items, totals, codes}
  function groupTree(rows,o){
    o=o||{};const T=coaTree(),n=o.width!=null?o.width:(rows[0]?rows[0].values.length:0);
    const by=new Map(rows.map(r=>[String(r.code),r]));
    const anc=new Map(rows.map(r=>{const c=String(r.code);return[c,accOf(c)?ancestorsOf(c):[]];}));
    const roots=new Set([...anc.values()].map(a=>a.length?a[a.length-1]:null));
    const skip=o.keepRoot||roots.size!==1||roots.has(null)?null:[...roots][0];
    const grp=new Map();
    for(const[c,a]of anc)for(const p of a){if(p===skip)continue;let g=grp.get(p);if(!g)grp.set(p,g={v:new Array(n).fill(0),codes:[]});by.get(c).values.forEach((v,i)=>{g.v[i]+=Math.round(v||0);});g.codes.push(c);}
    const up=c=>anc.get(c)||ancestorsOf(c),lvl=c=>up(c).filter(p=>p!==skip).length;
    const fs=o.fold?foldSet():null,isF=c=>!!fs&&fs.has(c),hid=c=>!!fs&&up(c).some(p=>grp.has(p)&&isF(p));
    const items=[],seen=new Set();
    for(const c of T.order){
      if(grp.has(c)){seen.add(c);if(hid(c))continue;const g=grp.get(c);items.push({t:'grp',code:c,name:nameOf(c),lvl:lvl(c),values:g.v,codes:g.codes,folded:isF(c)});}
      else if(by.has(c)){seen.add(c);if(hid(c))continue;const r=by.get(c);items.push({t:'acc',code:c,name:r.name||nameOf(c),lvl:lvl(c),values:r.values,codes:[c],row:r});}
    }
    for(const r of rows){const c=String(r.code);if(!seen.has(c))items.push({t:'acc',code:c,name:r.name||c,lvl:0,values:r.values,codes:[c],row:r});}
    const totals=new Array(n).fill(0);for(const r of rows)r.values.forEach((v,i)=>{totals[i]+=Math.round(v||0);});
    return{items,totals,codes:rows.map(r=>String(r.code))};
  }
  // o = {rows, tds(values, target, item) → the amount cells, sec? (data-sec on every row), fold? (default
  // true), keepRoot?}. target = {codes, label, kind:'group'|'account', code}. → {html, totals, codes, items}
  function groupRows(o){
    const g=groupTree(o.rows||[],{fold:o.fold!==false,keepRoot:o.keepRoot,width:o.width}),sec=o.sec?` data-sec="${attr(o.sec)}"`:'';
    const html=g.items.map(it=>{
      const isG=it.t==='grp',r=it.row||{},t={codes:it.codes,label:isG?`${it.code} ${it.name}`:it.name,kind:isG?'group':'account',code:it.code};
      const lead=isG?chevron(it.code,it.name,it.folded):'<span class="bk-sp" aria-hidden="true"></span>';
      return`<tr class="${isG?'bk-hdr bk-grp':'bk-accrow'}${r.muted?' bk-zero':''}" data-row="${attr(it.code)}" data-kind="${t.kind}"${isG?` data-hdr="${attr(it.code)}"`:''}${sec}>
        <td class="bk-acc bk-nm" style="--lvl:${it.lvl}"><div class="bk-nmrow">${lead}<div class="bk-nmtxt"><div class="merchant-name"><span class="bk-code">${escH(it.code)}</span>${escH(it.name)}${r.badge||''}</div>${r.sub||''}</div></div></td>${o.tds(it.values,t,it)}</tr>`;}).join('');
    return{html,totals:g.totals,codes:g.codes,items:g.items};
  }
  // Excel rows of the same tree (folds ignored): [code, name, …values], groups bold, indented by level.
  const xlTree=(rows,vals)=>groupTree(rows,{fold:false}).items.map(it=>({v:[it.code,it.name,...vals(it.values,it)],s:it.t==='grp'?'par':undefined,indent:it.lvl}));
  // Every postable income and expense account: the earnings lines open these in the General ledger.
  const plCodes=()=>ax().codes.filter(c=>{const a=accOf(c);return a&&a.postable&&isPL(a.kind);});

  /* ══ Journals ══ */
  function jAccSet(v){
    if(!v)return null;
    if(v.startsWith('kind:')){const k=v.slice(5);return new Set(ax().codes.filter(c=>kindOf(c)===k));}
    return accOf(v)?new Set(leavesOf(v)):null;
  }
  let JC={src:null,key:null,list:null};
  function jFiltered(){
    const f=st('journals'),all=journals(),key=JSON.stringify(f)+'|'+JSON.stringify(U.journals.sort);
    if(JC.src===all&&JC.key===key)return JC.list;
    const terms=f.q.trim().toLowerCase().split(/\s+/).filter(Boolean),accSet=jAccSet(f.acc);
    const out=[];
    for(let i=all.length-1;i>=0;i--){const j=all[i];   // the view is oldest first: newest first by default
      if(f.status&&j.status!==f.status)continue;if(f.jkind&&j.kind!==f.jkind)continue;
      if(f.from&&j.date<f.from)continue;if(f.to&&j.date>f.to)continue;
      if(terms.length){const t=`${j.number||''} ${j.refNo||''} ${j.description||''}`.toLowerCase();if(!terms.every(x=>t.includes(x)))continue;}
      if(accSet&&!j.lines.some(l=>accSet.has(String(l.account))))continue;
      out.push(j);}
    const s=U.journals.sort;
    if(s){const m=s.dir==='asc'?1:-1;
      const val={number:j=>j.number||'',date:j=>j.date,amount:j=>j.debit}[s.k];
      out.sort((a,b)=>{const x=val(a),y=val(b);
        if(s.k==='number'&&(!x||!y))return(!x)-(!y);   // drafts (no number) last either way
        return(x<y?-1:x>y?1:0)*m||(a.date<b.date?1:a.date>b.date?-1:0);});}
    JC={src:all,key,list:out};return out;
  }
  function sortTH(p,k,label,num){
    const s=U[p].sort,on=s&&s.k===k,dir=on?s.dir:null;
    return`<th scope="col"${num?' class="num"':''} aria-sort="${on?(dir==='asc'?'ascending':'descending'):'none'}"><button class="bk-sort" data-bk="sort" data-p="${p}" data-k="${k}">${escH(label)}${ic(on?(dir==='asc'?'arrow-up':'arrow-down'):'arrow-up-down')}</button></th>`;
  }
  // Dates and amounts sort descending first, text ascending; a third click returns to the default.
  function cycleSort(p,k){
    const first=k==='number'||k==='code'?'asc':'desc',s=U[p].sort;
    if(!s||s.k!==k)U[p].sort={k,dir:first};
    else if(s.dir===first)U[p].sort={k,dir:first==='asc'?'desc':'asc'};
    else U[p].sort=null;
    resetPage(p);
  }
  function lockNote(j){
    if(!j||typeof ledgerPeriodState!=='function')return'';
    const M=String(j.date).slice(0,7),s=ledgerPeriodState(M);if(s==='open')return'';
    return`<div class="bk-locknote" id="bkLock" data-state="${s}">${ic('lock','s16')}<span>${escH(monthLabel(M,true))} is ${s}. Reopen it in <button class="bk-link" data-bk="goperiods" data-y="${M.slice(0,4)}">Periods</button> to change entries.</span></div>`;
  }
  function voucherHTML(j){
    if(!j)return emptyHTML('book-open','Select a journal to see its lines');
    let dr=0,cr=0;
    const rows=(j.lines||[]).map(l=>{const a=Math.round(l.amount||0),c=String(l.account),known=!!accOf(c);if(a>0)dr+=a;else cr-=a;
      return`<tr><td class="bk-acc"><div class="merchant-name"><span class="bk-code">${escH(c)}</span>${escH(known?nameOf(c):'Not in your chart')}</div>
        <div class="merchant-sub">${l.memo?`<span>${escH(l.memo)}</span>`:''}${l.fx?`<span class="badge">${escH(l.fx.ccy)} ${escH(String(l.fx.amount))} @ ${escH(String(l.fx.rate))}</span>`:''}${known?`<button class="bk-link" data-bk="led" data-code="${attr(c)}" data-from="${attr(j.date.slice(0,4)+'-01-01')}" data-to="${attr(j.date)}">Ledger${ic('chevron-right')}</button>`:''}</div></td>
        <td class="num hide-sm">${plain(a>0?a:0)}</td><td class="num hide-sm">${plain(a<0?-a:0)}</td><td class="num only-sm"><span class="bk-dc">${a<0?'Cr':'Dr'}</span>${plain(Math.abs(a))}</td></tr>`;}).join('');
    const bal=dr===cr&&dr>0,en=EN();
    const tools=en&&typeof en.voucherTools==='function'?en.voucherTools(j)||'':'';
    const lock=/\ben-lock\b/.test(tools)?'':lockNote(j);
    const match=j.accurateMatch?`<div class="banner info" style="margin-bottom:12px">${ic('info')}<span class="msg">Your match to Accurate, already in your position. It stays a draft and is never posted.</span></div>`:'';
    const errs=match+(j.status==='draft'&&j.errors&&j.errors.length?`<div class="bk-errs" id="bkVErrs">${j.errors.map(e=>`<div class="help err">${ic('triangle-alert','s16')}<span>${escH(e)}</span></div>`).join('')}</div>`:'');
    const batch=en&&typeof en.batchBadge==='function'?en.batchBadge(j)||'':'';
    return`<div class="bk-vhead" id="bkVHead" data-id="${attr(j.id)}" data-status="${attr(j.status)}"><div class="eyebrow">${escH(dLong(j.date))}${j.refNo?` · <span id="bkVRef">${escH(j.refNo)}</span>`:''} · <span id="bkVCount">${j.lines.length} line${j.lines.length===1?'':'s'}</span></div>
        <div class="bk-vtitle" id="bkVNum">${numHTML(j)}</div>
        <div class="muted" style="overflow-wrap:anywhere">${escH(j.description||'')}</div>
        <div class="bk-badges">${kindBadge(j.kind)}${statBadge(j.status)}${batch}</div></div>
      ${lock}${errs}
      <div class="table-wrap"><table class="data" id="bkVLines" data-id="${attr(j.id)}"><thead><tr><th scope="col">Account</th><th scope="col" class="num hide-sm">Debit</th><th scope="col" class="num hide-sm">Credit</th><th scope="col" class="num only-sm">Amount</th></tr></thead>
        <tbody>${rows}</tbody><tfoot><tr class="bk-tot"><td>Total ${bal?'<span class="badge good">Balanced</span>':'<span class="badge bad">Not balanced</span>'}</td>
        <td class="num hide-sm" id="bkVDr" data-raw="${dr}">${plain(dr)}</td><td class="num hide-sm" id="bkVCr" data-raw="${cr}">${plain(cr)}</td><td class="num only-sm"><span class="bk-dc">${bal?'Dr = Cr':'Dr'}</span>${plain(dr)}</td></tr></tfoot></table></div>${tools}`;
  }
  function openVoucherSheet(id){const j=findJournal(id);if(!j)return;openSheet({title:'Journal',body:voucherHTML(j),wide:true});}
  function jRowHTML(j){
    const sel=U.journals.sel===j.id;
    return`<tr class="clickable${sel?' selected':''}" data-bk="jopen" data-id="${attr(j.id)}" data-status="${attr(j.status)}" tabindex="0">
      <td class="bk-no">${numHTML(j)}</td><td class="date">${escH(dShort(j.date))}</td>
      <td class="merchant"><div class="merchant-name" style="font-weight:500">${escH(j.description||'—')}</div></td>
      <td><div class="bk-badges">${kindText(j.kind)}${listStat(j.status)}</div></td><td class="num" data-raw="${j.debit}" style="white-space:nowrap">${plain(j.debit)}</td></tr>`;
  }
  function jItemHTML(j){
    return`<button class="list-item" data-bk="jopen" data-id="${attr(j.id)}" data-status="${attr(j.status)}"><span class="li-body"><span class="li-title" style="display:block">${escH(j.description||'—')}</span>
      <span class="li-sub" style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">${escH(dShort(j.date))} · ${numHTML(j)} · ${kindText(j.kind)}${listStat(j.status)}</span></span><span class="li-amt">${plain(j.debit)}</span></button>`;
  }
  function jListHTML(){
    const list=jFiltered(),n=list.length,pages=Math.max(1,Math.ceil(n/PAGE_SIZE)),u=U.journals;
    if(u.page>=pages)u.page=pages-1;if(u.page<0)u.page=0;
    if(!n){const any=chipList('journals').length;
      return`<div style="padding:0 var(--card-pad) var(--card-pad)" id="bkJEmpty">${any?emptyBk('search','No journals match','Clear all filters','clearall',' data-p="journals"'):emptyBk('book-open','No journals yet',EN()&&EN().open?'New journal':'','jnew')}</div>`;}
    const s=u.page*PAGE_SIZE,page=list.slice(s,s+PAGE_SIZE);
    const pager=`<div class="bk-pager"><span class="help" id="bkJCount" data-n="${n}">${(s+1).toLocaleString('en-GB')}–${(s+page.length).toLocaleString('en-GB')} of ${n.toLocaleString('en-GB')} journals</span>
      <span class="btns"><button class="btn btn-secondary btn-sm" data-bk="page" data-p="journals" data-d="-1" ${u.page===0?'disabled':''}>${ic('chevron-left','s16')}Previous</button>
      <button class="btn btn-secondary btn-sm" data-bk="page" data-p="journals" data-d="1" ${u.page>=pages-1?'disabled':''}>Next${ic('chevron-right','s16')}</button></span></div>`;
    return`<div class="table-wrap hide-sm"><table class="data" id="bkJTable"><thead><tr>${sortTH('journals','number','Number')}${sortTH('journals','date','Date')}<th scope="col">Description</th><th scope="col">Kind</th>${sortTH('journals','amount','Amount',true)}</tr></thead>
      <tbody>${page.map(jRowHTML).join('')}</tbody></table></div>
      <div class="list bk-list only-sm" style="padding:0 var(--card-pad)">${page.map(jItemHTML).join('')}</div>${pager}`;
  }
  function renderJournals(){
    const g=gateHTML('Journals');if(g)return g;
    const f=st('journals'),en=EN();
    if(f.acc&&!f.acc.startsWith('kind:')&&!accOf(f.acc))f.acc='';
    const status=`<select class="input" data-bk="status" data-p="journals" aria-label="Status"><option value="">All statuses</option>${Object.entries(JSTAT).map(([k,[l]])=>`<option value="${k}"${f.status===k?' selected':''}>${l}</option>`).join('')}</select>`;
    const kind=`<select class="input" data-bk="jkind" data-p="journals" aria-label="Kind"><option value="">All kinds</option>${Object.entries(JKIND).map(([k,[l]])=>`<option value="${k}"${f.jkind===k?' selected':''}>${l}</option>`).join('')}</select>`;
    const kinds=['income','expense'].map(k=>`<option value="kind:${k}"${f.acc==='kind:'+k?' selected':''}>Any ${k} account</option>`).join('');
    const acc=`<select class="input me-select" data-bk="acc" data-p="journals" aria-label="Account">${accOptions(f.acc,{blank:'All accounts',extra:kinds})}</select>`;
    let sel=U.journals.sel?findJournal(U.journals.sel):null;if(!sel)U.journals.sel=null;
    const drafts=f.status==='draft'?jFiltered().filter(j=>j.status==='draft'&&!j.accurateMatch):[];
    const postAll=drafts.length&&typeof ledgerPostDrafts==='function'?`<button class="btn btn-secondary btn-sm" data-bk="jpostall" id="bkJPostAll">${ic('plus','s16')}Post all (${drafts.length})</button>`:'';
    const newBtn=en&&typeof en.open==='function'?(typeof en.newEntryBtn==='function'?en.newEntryBtn('btn-primary'):`<button class="btn btn-primary btn-sm" data-bk="jnew">${ic('plus','s16')}New journal</button>`):'';
    return`${bkHead('Journals','Every journal in your book: drafts, posted and void. Only posted journals count in the reports.',`${newBtn}${xlBtn('journals')}${hideBtn()}`)}
      <div class="bk-bar">${searchBox('journals','Search number or description')}${status}${kind}${acc}${presetChips('journals','range')}${dateFields('journals','range')}</div>
      ${chipsHTML('journals')}
      <div class="grid"><section class="card flush span-7">${cardHead('book-open','Journals','Newest first · amount = total debits',postAll)}<div id="bkJList">${jListHTML()}</div></section>
        <section class="card span-5 hide-sm bk-panel" id="bkVPanel">${voucherHTML(sel)}</section></div>`;
  }
  function jRefreshList(){const el=$('bkJList');if(el)el.innerHTML=jListHTML();else renderAll();}
  function jSelect(id){
    const j=findJournal(id);if(!j)return;
    U.journals.sel=j.id;
    const en=EN();
    if(j.status==='draft'&&en&&typeof en.openDraft==='function'){en.openDraft(j.id);}
    else if(isMobile()){openVoucherSheet(j.id);return;}
    const p=$('bkVPanel');if(!p){if(ACTIVE_TAB==='journals'&&viewOf('journals')==='journals')renderAll();return;}
    p.innerHTML=voucherHTML(j);
    document.querySelectorAll('#bkJTable tr.selected').forEach(r=>r.classList.remove('selected'));
    const r=document.querySelector(`#bkJTable tr[data-id="${CSS.escape(j.id)}"]`);if(r)r.classList.add('selected');
  }
  function xlJournals(){
    const list=jFiltered().slice().reverse(),f=st('journals'),rows=[];let dr=0,cr=0;
    for(const j of list)for(const l of j.lines){const a=Math.round(l.amount||0),c=String(l.account);if(j.status==='posted'){if(a>0)dr+=a;else cr-=a;}
      rows.push({v:[j.date,j.number||'(draft)',j.refNo||'',j.description||'',(JKIND[j.kind]||[j.kind])[0],(JSTAT[j.status]||[j.status])[0],c,accOf(c)?nameOf(c):c,l.memo||'',a>0?a:null,a<0?-a:null,l.fx?`${l.fx.ccy} ${l.fx.amount} @ ${l.fx.rate}`:'']});}
    rows.push({v:['','','','Total of posted journals','','','','','',dr,cr,''],s:'grand'});
    const per=f.from||f.to?`${f.from||'start'}_${f.to||'end'}`:'all';
    const fl=chipList('journals').map(c=>c[1]).join(' · ');
    return xlReport({file:`journals-${per}.xlsx`,sheet:'Journals',xSplit:0,numCols:[10,11],
      title:`Journals · ${rangeLabel(f.from,f.to)}`,sub:`${list.length} journal${list.length===1?'':'s'}${fl?' · '+fl:''} · amounts in Rp, debit and credit per line`,
      head:['Date','Number','Accurate no.','Description','Kind','Status','Account','Account name','Memo','Debit','Credit','Foreign amount'],widths:[12,16,14,40,14,10,12,32,30,18,18,24],rows});
  }

  /* ══ General ledger (§11.10e: one table, like EO's Account tab) ══
     All accounts, one account, or a group opened from a statement total (f.grp = {codes, label}).
     Per account a heading row with the opening balance, its lines with the running balance, then a
     closing row with the debit and credit totals. 300 lines at a time. A search (description,
     number or amount) hides the running balances. */
  function glData(){
    const f=st('ledger');
    const d=report(()=>ledgerLib.gl(null,f.grp?null:(f.acc||null),f.from||null,f.to||null),{accounts:[]});
    let accs=d.accounts;
    if(f.grp){const s=new Set(f.grp.codes.map(String));accs=accs.filter(a=>s.has(a.code));}
    const q=(f.q||'').trim().toLowerCase(),digits=q.replace(/\D/g,''),num=!!digits&&/^[\d.,\s]+$/.test(q);
    if(q)accs=accs.map(a=>({...a,rows:a.rows.filter(r=>`${r.description||''} ${r.number||''} ${r.memo||''}`.toLowerCase().includes(q)||(num&&String(r.debit||r.credit).includes(digits)))})).filter(a=>a.rows.length);
    let dr=0,cr=0,n=0;
    accs=accs.map(a=>{let sd=0,sc=0;for(const r of a.rows){sd+=r.debit;sc+=r.credit;}dr+=sd;cr+=sc;n+=a.rows.length;return{...a,sd,sc};});
    return{f,q,accs,dr,cr,n,withEntries:accs.filter(a=>a.rows.length).length};
  }
  function renderLedger(){
    const g=gateHTML('General ledger');if(g)return g;
    const f=st('ledger');if(f.acc&&!accOf(f.acc))f.acc='';
    const d=glData(),q=d.q,one=!!f.acc&&!f.grp,lim=U.ledger.shown||GL_PAGE;
    let left=lim,shown=0,body='',list='';
    for(const a of d.accs){
      if(left<=0)break;
      const take=a.rows.slice(0,left);left-=take.length;shown+=take.length;
      const nm=`<span class="bk-code">${escH(a.code)}</span>${escH(a.name)}${a.unknown?' <span class="badge warn">Not in your chart</span>':''}${suspB(a.suspended)}`;
      const narrow=one?'':` clickable" data-bk="led" data-code="${attr(a.code)}" data-from="${attr(f.from)}" data-to="${attr(f.to)}" tabindex="0" title="Show only this account`;
      body+=`<tr class="bk-sec bk-glh${narrow}" data-code="${attr(a.code)}"><th scope="rowgroup" colspan="5">${nm}<span class="muted" style="font-weight:400"> · opening</span></th><td class="num bk-opening" data-raw="${q?'':a.opening}">${q?'':money(a.opening)}</td></tr>`;
      list+=`<div class="bk-glsm" data-code="${attr(a.code)}"><span>${nm}<span class="muted" style="font-weight:400"> · opening</span></span>${q?'':money(a.opening)}</div>`;
      for(const r of take){
        const memo=r.memo&&r.memo!==r.description?`<div class="merchant-sub"><span>${escH(r.memo)}</span></div>`:'';
        body+=`<tr class="clickable" data-bk="vopen" data-id="${attr(r.id)}" data-code="${attr(a.code)}" tabindex="0"><td class="date">${escH(dShort(r.date))}</td>
          <td class="merchant"><div class="merchant-name" style="font-weight:500">${escH(r.description||'—')}</div>${memo}</td><td class="bk-no">${escH(r.number||'')}</td>
          <td class="num" data-k="debit" data-raw="${r.debit}">${plain(r.debit)}</td><td class="num" data-k="credit" data-raw="${r.credit}">${plain(r.credit)}</td><td class="num bk-run" data-raw="${q?'':r.running}">${q?'':money(r.running)}</td></tr>`;
        list+=`<button class="list-item" data-bk="vopen" data-id="${attr(r.id)}" data-code="${attr(a.code)}"><span class="li-body"><span class="li-title" style="display:block">${escH(r.description||'—')}</span>
          <span class="li-sub" style="display:block">${escH(dShort(r.date))} · ${escH(r.number||'')}</span></span><span class="li-amt">${money(r.debit-r.credit)}${q?'':`<span class="bk-glrun">${money(r.running)}</span>`}</span></button>`;
      }
      if(take.length===a.rows.length){
        body+=`<tr class="bk-tot bk-glf" data-code="${attr(a.code)}"><td colspan="3">Closing ${escH(a.code)}${a.rows.length?'':' <span class="muted" style="font-weight:400">· no entries in this range</span>'}</td><td class="num bk-tdr" data-raw="${a.sd}">${plain(a.sd)}</td><td class="num bk-tcr" data-raw="${a.sc}">${plain(a.sc)}</td><td class="num bk-closing" data-raw="${q?'':a.closing}">${q?'':money(a.closing)}</td></tr>`;
        list+=`<div class="bk-glsm bk-glsmf" data-code="${attr(a.code)}"><span>Closing</span>${q?'':money(a.closing)}</div>`;
      }
    }
    const acc=`<select class="input me-select" data-bk="acc" data-p="ledger" aria-label="Account">${accOptions(f.acc,{blank:'All accounts',postable:true,archived:true})}</select>`;
    const title=f.grp?f.grp.label:f.acc?`${f.acc} ${nameOf(f.acc)}`:'General ledger';
    const facts=`<span class="bk-facts" id="bkGLTot" style="display:flex"><span>Total debit <b data-k="debit" data-raw="${d.dr}">${money(d.dr)}</b></span><span>Total credit <b data-k="credit" data-raw="${d.cr}">${money(d.cr)}</b></span></span>`;
    const desc=`${escH(rangeLabel(f.from,f.to))} · <span id="bkGLN" data-n="${d.withEntries}">${d.withEntries.toLocaleString('en-GB')} account${d.withEntries===1?'':'s'} with entries</span> · debit +, credit −${facts}`;
    const pager=`<div class="bk-pager"><span class="help" id="bkGLCount" data-n="${d.n}" data-shown="${shown}">${shown.toLocaleString('en-GB')} of ${d.n.toLocaleString('en-GB')} line${d.n===1?'':'s'}${q?' (filtered; running balances hidden)':''}</span>
      ${d.n>shown?`<button class="btn btn-secondary btn-sm" data-bk="glmore" id="bkGLMore">Show ${Math.min(GL_PAGE,d.n-shown).toLocaleString('en-GB')} more</button>`:''}</div>`;
    const table=d.accs.length?`<div class="table-wrap hide-sm"><table class="data bk-gltable" id="bkGL" data-q="${q?1:0}"><thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Number</th><th scope="col" class="num">Debit</th><th scope="col" class="num">Credit</th><th scope="col" class="num">Balance</th></tr></thead><tbody>${body}</tbody></table></div>
      <div class="list bk-list bk-gllist only-sm" id="bkGLList" style="padding:0 var(--card-pad)">${list}</div>${pager}`
      :`<div id="bkGL" data-empty="1">${emptyHTML('inbox',q?'No lines match the search':'No entries in this range')}</div>`;
    return`${bkHead(title,desc,`${xlBtn('ledger')}${hideBtn()}`)}
      <div class="bk-bar">${searchBox('ledger','Search description, number or amount')}${acc}${presetChips('ledger','range')}${dateFields('ledger','range')}</div>${chipsHTML('ledger')}
      <div class="grid"><section class="card flush span-12" id="bkGLCard">${table}</section></div>`;
  }
  function xlLedger(){
    const d=glData(),f=d.f,q=d.q,rows=[];
    for(const a of d.accs){rows.push({v:[a.code,a.name],s:'sec'});
      rows.push({v:['',f.from||'','Opening','',null,null,q?null:a.opening],s:'tot'});
      for(const r of a.rows)rows.push({v:['',r.date,r.description||'',r.number||'',r.debit||null,r.credit||null,q?null:r.running]});
      rows.push({v:['',f.to||'',`Closing ${a.code}`,'',a.sd,a.sc,q?null:a.closing],s:'grand'});}
    const who=f.grp?'group':f.acc||'all';
    return xlReport({file:`ledger-${who}-${f.from||'start'}_${f.to||'end'}.xlsx`.replace(/[^\w.-]/g,'_'),sheet:'General ledger',xSplit:0,numCols:[5,6,7],
      title:`General ledger · ${f.grp?f.grp.label:f.acc?`${f.acc} ${nameOf(f.acc)}`:'All accounts'}`,sub:`${rangeLabel(f.from,f.to)} · amounts in Rp · debit +, credit −${q?` · search "${f.q}" (balances left out)`:''}`,
      head:['Account','Date','Description','Number','Debit','Credit','Balance'],widths:[14,12,44,16,18,18,20],rows});
  }

  /* ── The three statements share: one card, one table, the help line, phone chips (§11.10e) ── */
  const STMT_HELP='<p class="help bk-help">Click a column header to change its dates. Click a figure for its ledger.</p>';
  const dayLabel=iso=>iso===todayISO()?'Today':dLong(iso);
  const fyOf=iso=>iso.slice(0,4)+'-01-01';
  function stmtCard(id,icon,title,desc,chips,table){
    return`<div class="grid"><section class="card flush span-12" id="${id}Card">${cardHead(icon,title,desc)}
      <div class="bk-pchips only-sm flex">${chips}</div><div class="table-wrap">${table}</div>${STMT_HELP}</section></div>`;
  }
  const badgeOf=r=>(r.unknown?' <span class="badge warn">Not in your chart</span>':'')+suspB(r.suspended);
  function periodPickers(p,cr){
    const f=st(p);
    return{period:{kind:p+'-period',label:rangeLabel(f.from,f.to)},cmp:{kind:p+'-cmp',label:rangeLabel(cr[0],cr[1]),sub:CMP_SUB[f.cmp]||'comparison'},
      chips:`${pickChip(p+'-period',`Period: ${rangeLabel(f.from,f.to)}`)}${pickChip(p+'-cmp',`Compare: ${CMP_SUB[f.cmp]||rangeLabel(cr[0],cr[1])}`)}`};
  }

  /* ══ Trial balance ══ */
  function tbData(){
    const f=st('tb');if(!validD(f.from)||!validD(f.to)||f.from>f.to)return null;
    const t=report(()=>ledgerLib.tb(null,f.from,f.to),null),cr=cmpOf(f),c=cr?report(()=>ledgerLib.tb(null,cr[0],cr[1]),null):null;
    if(!t)return null;
    const m=new Map();
    for(const r of t.rows)m.set(r.code,{code:r.code,name:r.name,kind:r.kind,unknown:r.unknown,suspended:!!r.suspended,values:[r.opening,r.debit,r.credit,r.closing,0]});
    if(c)for(const r of c.rows){let x=m.get(r.code);if(!x)m.set(r.code,x={code:r.code,name:r.name,kind:r.kind,unknown:r.unknown,suspended:!!r.suspended,values:[0,0,0,0,0]});x.values[4]=r.closing;}
    const rows=[...m.values()].sort((a,b)=>cmpCode(a.code,b.code));
    for(const r of rows){r.muted=r.values.every(v=>!v);r.badge=badgeOf(r);}
    const ct=c?c.totals:{opening:0,debit:0,credit:0,closing:0};
    return{f,t,c,cr,ct,rows,secs:[...KINDS,null].map(k=>({k:k||'other',label:k?BAND_LABEL[k]:'Not in your chart',rows:rows.filter(r=>k?r.kind===k:!KINDS.includes(r.kind))})).filter(s=>s.rows.length)};
  }
  // Raw amounts (debit +, credit −). Values: [opening, debit, credit, closing, comparison closing].
  function tbTDs(d){
    const P={from:d.f.from,to:d.f.to},C={from:d.cr[0],to:d.cr[1]};
    return(v,t)=>{const[o,dr,cr,cl,cc]=v.map(x=>Math.round(x||0)),L=t.codes,lab=t.label;
      return`<td class="num hide-sm" data-k="opening" data-raw="${o}">${figureHTML(o,L,P.from,P.to,lab)}</td>
        <td class="num hide-sm" data-k="debit" data-raw="${dr}">${figureHTML(dr,L,P.from,P.to,lab,{plain:true})}</td><td class="num hide-sm" data-k="credit" data-raw="${cr}">${figureHTML(cr,L,P.from,P.to,lab,{plain:true})}</td>
        <td class="num bk-cl" data-k="closing" data-raw="${cl}">${figureHTML(cl,L,P.from,P.to,lab)}<div class="merchant-sub only-sm flex bk-cmpsub"><span>Opening ${money(o)}</span><span>Dr ${money(dr)}</span><span>Cr ${money(cr)}</span></div><div class="merchant-sub only-sm flex bk-cmpsub">vs ${money(cc)} · ${chgHTML(cl,cc,null)}</div></td>
        <td class="num bk-cmp hide-sm" data-k="cmp" data-raw="${cc}">${figureHTML(cc,L,C.from,C.to,lab)}</td><td class="num hide-sm" data-k="chg" data-raw="${cl-cc}">${chgHTML(cl,cc,null)}</td>`;};
  }
  function renderTB(){
    const g=gateHTML('Trial balance');if(g)return g;
    const d=tbData();if(!d)return`${pageHead('Trial balance','')}<div class="card">${emptyHTML('triangle-alert','Pick a valid date range')}</div>`;
    const{f,t,ct,cr}=d,tds=tbTDs(d),pk=periodPickers('tb',cr),T=t.totals;
    let body='';
    for(const s of d.secs){const G=groupRows({rows:s.rows,sec:s.k,tds});
      body+=secRow(s.k,s.label,7)+G.html+`<tr class="bk-tot" data-tot="${s.k}"><td>Total ${escH(s.label.toLowerCase())}</td>${tds(G.totals,{codes:G.codes,label:s.label})}</tr>`;}
    const head=`<thead><tr><th scope="col">Account</th><th scope="col" class="num hide-sm">Opening</th><th scope="col" class="num hide-sm">Debit</th><th scope="col" class="num hide-sm">Credit</th>
      ${hdrPick({kind:pk.period.kind,label:'Closing',short:'Closing',sub:pk.period.label})}${hdrPick({kind:pk.cmp.kind,label:'Comparison closing',sub:`${pk.cmp.sub} · ${pk.cmp.label}`,cls:'hide-sm'})}<th scope="col" class="num hide-sm">Change</th></tr></thead>`;
    const all=d.rows.map(r=>r.code),cd=ct.debit-ct.credit;
    const foot=`<tfoot><tr class="bk-grand" id="bkTBTot"><td>Total</td>${tds([T.opening,T.debit,T.credit,T.closing,ct.closing],{codes:all,label:'All accounts'})}</tr>
      <tr class="bk-grand" id="bkTBBal" data-ok="${checkOK(T.debit-T.credit)?1:0}"><td>Check: debits − credits</td><td class="hide-sm"></td><td class="hide-sm"></td><td class="hide-sm"></td>${checkCell(T.debit-T.credit)}${checkCell(cd,'hide-sm')}<td class="hide-sm"></td></tr>
      <tr class="bk-grand" id="bkTBOpen" data-ok="${checkOK(T.opening)?1:0}"><td>Openings net to</td>${checkCell(T.opening,'hide-sm')}<td class="hide-sm"></td><td class="hide-sm"></td><td class="num"><span class="only-sm">${checkHTML(T.opening)}</span></td>${checkCell(ct.opening,'hide-sm')}<td class="hide-sm"></td></tr></tfoot>`;
    return`${pageHead('Trial balance','Opening, debits, credits and closing per account, from posted journals.',`${xlBtn('tb')}${hideBtn()}`)}
      ${stmtCard('bkTB','square-check',escH(rangeLabel(f.from,f.to)),`Compared with ${escH(rangeLabel(cr[0],cr[1]))} · raw amounts: debit +, credit −`,pk.chips,
        `<table class="data bk-stmt" id="bkTB">${head}<tbody>${body}</tbody>${foot}</table>`)}`;
  }
  function xlTB(){
    const d=tbData();if(!d)return false;const{f,t,ct,cr}=d,T=t.totals,rows=[];
    const vals=v=>[v[0],v[1],v[2],v[3],...xlCmp(v[3],v[4])];
    for(const s of d.secs){const G=groupTree(s.rows,{fold:false});rows.push({v:[s.label.toUpperCase()],s:'sec'},...xlTree(s.rows,vals),{v:['',`Total ${s.label.toLowerCase()}`,...vals(G.totals)],s:'tot'});}
    rows.push({v:['','Total',...vals([T.opening,T.debit,T.credit,T.closing,ct.closing])],s:'grand'});
    rows.push({v:['','Check: debits − credits',null,null,null,T.debit-T.credit,ct.debit-ct.credit]},{v:['','Openings net to',T.opening,null,null,null,ct.opening]});
    return xlReport({file:`trial-balance-${f.from}_${f.to}.xlsx`,sheet:'Trial balance',numCols:[3,4,5,6,7,8],pctCols:[9],
      title:`Trial balance · ${rangeLabel(f.from,f.to)}`,sub:`Amounts in Rp · raw amounts, debit +, credit − · compared with ${rangeLabel(cr[0],cr[1])} (${CMP_SUB[f.cmp]||'comparison'})`,
      head:['Code','Account','Opening','Debit','Credit','Closing',`Closing ${rangeLabel(cr[0],cr[1])}`,'Change','Change %'],widths:[12,44,18,18,18,18,22,18,11],rows});
  }

  /* ══ Income statement ══ */
  function plData(){
    const f=st('pl');if(!validD(f.from)||!validD(f.to)||f.from>f.to)return null;
    const p=report(()=>ledgerLib.pl(null,f.from,f.to),null),cr=cmpOf(f),c=cr?report(()=>ledgerLib.pl(null,cr[0],cr[1]),null):null;
    if(!p)return null;
    const merge=(a,b)=>{const m=new Map();for(const r of a)m.set(r.code,{code:r.code,name:r.name,values:[r.amount,0],suspended:!!r.suspended});
      for(const r of b||[]){const x=m.get(r.code)||{code:r.code,name:r.name,values:[0,0],suspended:!!r.suspended};x.values[1]=r.amount;m.set(r.code,x);}
      return[...m.values()].sort((x,y)=>cmpCode(x.code,y.code)).map(r=>({...r,badge:badgeOf(r)}));};
    const z={totalIncome:0,totalExpense:0,net:0};
    return{f,p,c:c||z,cr,inc:merge(p.income,c&&c.income),exp:merge(p.expense,c&&c.expense)};
  }
  const PL_DESC='Income and expenses over a date range, from posted journals. Year-end closing entries never count here.';
  // The Income statement tab's card (the page head and tabs are renderStatements').
  function plCard(){
    const d=plData();if(!d)return`<div class="card">${emptyHTML('triangle-alert','Pick a valid date range')}</div>`;
    const{f,p,c,cr}=d,pk=periodPickers('pl',cr),o={cur:{from:f.from,to:f.to},prev:{from:cr[0],to:cr[1]},curFirst:true};
    const part=(k,label,rows,tot,ctot,dir)=>{const G=groupRows({rows,sec:k,tds:(v,t)=>pairTDs(v[0],v[1],t,{...o,dir})});
      return secRow(k,label,4)+(G.html||`<tr data-sec="${k}"><td colspan="4" class="muted">Nothing in this range</td></tr>`)
        +`<tr class="bk-tot" data-tot="${k}"><td>Total ${escH(label.toLowerCase())}</td>${pairTDs(tot,ctot,{codes:G.codes,label},{...o,dir})}</tr>`;};
    const net=p.net,loss=net<0,s=loss?-1:1,all=[...d.inc,...d.exp].map(r=>r.code);
    const head=`<thead><tr><th scope="col">Account</th>${hdrPick({kind:pk.period.kind,label:pk.period.label,short:'Period',sub:'period'})}${hdrPick({kind:pk.cmp.kind,label:pk.cmp.label,sub:pk.cmp.sub,cls:'hide-sm'})}<th scope="col" class="num hide-sm">Change</th></tr></thead>`;
    const foot=`<tfoot><tr class="bk-grand" id="bkPLNet" data-raw="${net}" data-loss="${loss?1:0}"><td class="${loss?'bk-bad':''}">${loss?'Net loss':'Net profit'}</td>${pairTDs(s*net,s*c.net,{codes:all,label:loss?'Net loss':'Net profit'},{...o,dir:loss?'down':'up',cls:loss?'bk-bad':''})}</tr></tfoot>`;
    return`${stmtCard('bkPL','chart-column',escH(rangeLabel(f.from,f.to)),`Compared with ${escH(rangeLabel(cr[0],cr[1]))} (${escH(pk.cmp.sub)}) · income and expenses shown positive`,pk.chips,
        `<table class="data bk-stmt" id="bkPL">${head}<tbody>${part('inc','Income',d.inc,p.totalIncome,c.totalIncome,'up')}${part('exp','Expenses',d.exp,p.totalExpense,c.totalExpense,'down')}</tbody>${foot}</table>`)}`;
  }
  function xlPL(){
    const d=plData();if(!d)return false;const{f,p,c,cr}=d,vals=v=>[v[0],...xlCmp(v[0],v[1])];
    const rows=[{v:['INCOME'],s:'sec'},...xlTree(d.inc,vals),{v:['','Total income',...vals([p.totalIncome,c.totalIncome])],s:'tot'},
      {v:['EXPENSES'],s:'sec'},...xlTree(d.exp,vals),{v:['','Total expenses',...vals([p.totalExpense,c.totalExpense])],s:'tot'},
      {v:['',p.net<0?'Net loss (shown negative)':'Net profit',...vals([p.net,c.net])],s:'grand'}];
    return xlReport({file:`income-statement-${f.from}_${f.to}.xlsx`,sheet:'Income statement',numCols:[3,4,5],pctCols:[6],
      title:`Income statement · ${rangeLabel(f.from,f.to)}`,sub:`Amounts in Rp · income and expenses shown positive; net = income − expenses · year-end closing entries left out · compared with ${rangeLabel(cr[0],cr[1])} (${CMP_SUB[f.cmp]||'comparison'})`,
      head:['Code','Account',rangeLabel(f.from,f.to),rangeLabel(cr[0],cr[1]),'Change','Change %'],widths:[12,46,20,22,18,11],rows});
  }

  /* ══ Balance sheet: Start · End · Change ══ */
  function bsDates(){const f=st('bs'),E=validD(f.end)?f.end:todayISO(),S=validD(f.start)?f.start:addDays(mStart(E),-1);return{f,S,E};}
  function bsData(){
    const{f,S,E}=bsDates(),a=report(()=>ledgerLib.bs(null,S),null),b=report(()=>ledgerLib.bs(null,E),null);
    if(!a||!b)return null;
    const merge=(x,y)=>{const m=new Map();for(const r of y)m.set(r.code,{code:r.code,name:r.name,values:[0,r.amount],unknown:r.unknown,suspended:!!r.suspended});
      for(const r of x){const z=m.get(r.code)||{code:r.code,name:r.name,values:[0,0],unknown:r.unknown,suspended:!!r.suspended};z.values[0]=r.amount;m.set(r.code,z);}
      return[...m.values()].sort((p,q)=>cmpCode(p.code,q.code)).map(r=>({...r,badge:badgeOf(r)}));};
    return{f,S,E,a,b,A:merge(a.assets,b.assets),L:merge(a.liabilities,b.liabilities),Q:merge(a.equity,b.equity)};
  }
  // The two earnings lines at both dates; a negative end figure is relabelled as a loss, shown positive.
  function earnRows(d){
    const{a,b,S,E}=d,out=[],pa=a.unclosedPriorEarnings,pb=b.unclosedPriorEarnings,ca=a.currentYearEarnings,cb=b.currentYearEarnings;
    if(pa||pb)out.push({calc:'prior',name:pb<0?'Unclosed prior-year loss':'Unclosed prior-year earnings',loss:pb<0,v:[pa,pb],dates:{prev:{from:'',to:addDays(fyOf(S),-1)},cur:{from:'',to:addDays(fyOf(E),-1)}}});
    out.push({calc:'cy',name:cb<0?'Current-year loss':'Current-year earnings',loss:cb<0,v:[ca,cb],dates:{prev:{from:fyOf(S),to:S},cur:{from:fyOf(E),to:E}}});
    return out;
  }
  const BS_DESC='What you own, owe and are worth on two dates, from posted journals.';
  // The Balance sheet tab's card (the page head and tabs are renderStatements').
  function bsCard(){
    const d=bsData();if(!d)return`<div class="card">${emptyHTML('triangle-alert','Pick a valid date')}</div>`;
    const{S,E,a,b}=d,o={prev:{from:fyOf(S),to:S},cur:{from:S<E?addDays(S,1):fyOf(E),to:E}};
    const tds=dir=>(v,t)=>pairTDs(v[1],v[0],t,{...o,dir});
    const tot=(k,label,v,codes,grand,dir)=>`<tr class="${grand?'bk-grand':'bk-tot'}" data-tot="${k}"><td>${escH(label)}</td>${pairTDs(v[1],v[0],{codes,label},{...o,dir})}</tr>`;
    const GA=groupRows({rows:d.A,sec:'A',tds:tds(null)}),GL=groupRows({rows:d.L,sec:'L',tds:tds(null)}),GQ=groupRows({rows:d.Q,sec:'E',tds:tds(null)}),plc=plCodes();
    const earn=earnRows(d).map(r=>{const s=r.loss?-1:1;
      return`<tr class="bk-accrow" data-calc="${r.calc}" data-sec="E"><td class="bk-acc bk-nm" style="--lvl:0"><div class="bk-nmrow"><span class="bk-sp" aria-hidden="true"></span><div class="bk-nmtxt"><div class="merchant-name${r.loss?' bk-bad':''}">${escH(r.name)}</div></div></div></td>${pairTDs(s*r.v[1],s*r.v[0],{codes:plc,label:r.name},{...r.dates,dir:r.loss?'down':'up',cls:r.loss?'bk-bad':''})}</tr>`;}).join('');
    const none=k=>`<tr data-sec="${k}"><td colspan="4" class="muted">None</td></tr>`;
    const dS=a.totalAssets-a.totalLE,dE=b.totalAssets-b.totalLE,ok=checkOK(dS)&&checkOK(dE);
    const head=`<thead><tr><th scope="col">Account</th>${hdrPick({kind:'bs-start',label:dayLabel(S),sub:d.f.start?'start':'start · end of the month before',cls:'hide-sm'})}${hdrPick({kind:'bs-end',label:dayLabel(E),short:'End',sub:'end'})}<th scope="col" class="num hide-sm">Change</th></tr></thead>`;
    const body=`<tbody>${secRow('A','Assets',4)}${GA.html||none('A')}${tot('A','Total assets',[a.totalAssets,b.totalAssets],GA.codes,true)}
      ${secRow('L','Liabilities',4)}${GL.html||none('L')}${tot('L','Total liabilities',[a.totalLiabilities,b.totalLiabilities],GL.codes)}
      ${secRow('E','Equity',4)}${GQ.html}${earn}${tot('E','Total equity',[a.totalEquity,b.totalEquity],GQ.codes,false,'up')}
      ${tot('LE','Total liabilities and equity',[a.totalLE,b.totalLE],[...GL.codes,...GQ.codes],true)}</tbody>`;
    const foot=`<tfoot><tr class="bk-grand" id="bkBSCheck" data-ok="${ok?1:0}"><td>Check: assets − liabilities − equity</td>${checkCell(dS,'hide-sm')}${checkCell(dE)}<td class="hide-sm"></td></tr></tfoot>`;
    return`${stmtCard('bkBS','scale',`${escH(dLong(S))} → ${escH(dLong(E))}`,'Liabilities and equity shown positive',`${pickChip('bs-start',`Start: ${dayLabel(S)}`)}${pickChip('bs-end',`End: ${dayLabel(E)}`)}`,
        `<table class="data bk-stmt" id="bkBS">${head}${body}${foot}</table>`)}`;
  }
  function xlBS(){
    const d=bsData();if(!d)return false;const{S,E,a,b}=d,vals=v=>[v[0],v[1],v[1]-v[0],v[0]?(v[1]-v[0])/Math.abs(v[0]):'—'];
    const er=earnRows(d).map(r=>{const s=r.loss?-1:1;return{v:['',r.name,...vals([s*r.v[0],s*r.v[1]])]};});
    const rows=[{v:['ASSETS'],s:'sec'},...xlTree(d.A,vals),{v:['','Total assets',...vals([a.totalAssets,b.totalAssets])],s:'grand'},
      {v:['LIABILITIES'],s:'sec'},...xlTree(d.L,vals),{v:['','Total liabilities',...vals([a.totalLiabilities,b.totalLiabilities])],s:'tot'},
      {v:['EQUITY'],s:'sec'},...xlTree(d.Q,vals),...er,{v:['','Total equity',...vals([a.totalEquity,b.totalEquity])],s:'tot'},
      {v:['','Total liabilities and equity',...vals([a.totalLE,b.totalLE])],s:'grand'},
      {v:['','Check: assets − liabilities − equity',a.totalAssets-a.totalLE,b.totalAssets-b.totalLE]}];
    return xlReport({file:`balance-sheet-${S}_${E}.xlsx`,sheet:'Balance sheet',numCols:[3,4,5],pctCols:[6],
      title:`Balance sheet · ${dLong(S)} → ${dLong(E)}`,sub:'Amounts in Rp · liabilities and equity shown positive · change = end − start',
      head:['Code','Account',`Start ${dLong(S)}`,`End ${dLong(E)}`,'Change','Change %'],widths:[12,46,20,20,18,11],rows});
  }

  /* ══ Tabbed pages (UX §11.10f/g): Financial statements and Entries ══
     The core's PAGE_TABS / PAGE_VIEW / pageView() hold which tab is open; setTab(<tab key>) opens it.
     A tab is shown only when its module loaded (Reported CALS: js/cals.js, Cash flow: js/cashflow.js). */
  const TAB_LABEL={bs:'Balance sheet',pl:'Income statement',cals:'Reported CALS',cf:'Cash flow',journals:'Journals',ledger:'General ledger'};
  const tabOn=k=>k==='cals'?!!(window.ETCals&&ETCals.view):k==='cf'?!!(window.ETCashflow&&ETCashflow.view):true;
  const tabsOf=page=>((typeof PAGE_TABS!=='undefined'&&PAGE_TABS[page])||[]).filter(tabOn);
  const viewOf=page=>{const v=typeof pageView==='function'?pageView(page):page;return tabsOf(page).includes(v)?v:page;};
  function tabsSeg(page){
    const t=tabsOf(page);if(t.length<2)return'';const v=viewOf(page);
    return`<div class="seg bk-ptabs" id="${page==='bs'?'fsViewSeg':'enViewSeg'}" role="group" aria-label="${page==='bs'?'Statement':'Entries'}" style="margin-bottom:20px;max-width:100%;overflow-x:auto;scrollbar-width:none">${t.map(k=>`<button type="button" data-bk="ptab" data-v="${k}" aria-pressed="${v===k}">${TAB_LABEL[k]}</button>`).join('')}</div>`;
  }
  // The page head of a tabbed page's view, with the tabs under it.
  const bkHead=(title,desc,actions)=>pageHead(title,desc,actions)+tabsSeg(typeof tabPageOf==='function'?(tabPageOf(ACTIVE_TAB)||ACTIVE_TAB):ACTIVE_TAB);
  const stmtView=()=>viewOf('bs');
  function renderStatements(){
    const g=gateHTML('Financial statements');if(g)return g;
    const v=stmtView();
    if(v==='cals'||v==='cf'){const m=(v==='cals'?ETCals:ETCashflow).view();
      return`${pageHead('Financial statements',m.desc,m.actions)}${tabsSeg('bs')}${m.body}`;}
    return`${pageHead('Financial statements',v==='pl'?PL_DESC:BS_DESC,`${xlBtn(v)}${hideBtn()}`)}${tabsSeg('bs')}${v==='pl'?plCard():bsCard()}`;
  }
  // On a phone the tabs can be wider than the screen: bring the open one into view.
  function tabsAfter(){for(const s of document.querySelectorAll('.bk-ptabs')){const b=s.querySelector('[aria-pressed="true"]');
    if(b&&s.scrollWidth>s.clientWidth)s.scrollLeft=Math.max(0,b.offsetLeft-s.offsetLeft-(s.clientWidth-b.offsetWidth)/2);}}
  const renderEntries=()=>viewOf('journals')==='ledger'?renderLedger():renderJournals();

  /* ── The statements' column-header pickers ── */
  registerPicker('bs-start',{type:'asof',title:'Start: balance at the end of',get:()=>bsDates().S,
    presets:()=>[['auto','End of the month before',()=>addDays(mStart(bsDates().E),-1)],...ASOF_P.map(([k,l])=>[k,l,()=>asOfFor(k)])],
    active:()=>st('bs').start?matchAsOf(st('bs').start):'auto',set:(v,k)=>{st('bs').start=k==='auto'?'':v;}});
  registerPicker('bs-end',{type:'asof',title:'End: balance at the end of',get:()=>bsDates().E,
    active:()=>matchAsOf(bsDates().E),set:(v,k)=>{st('bs').end=k==='today'?'':v;}});
  for(const p of['pl','tb']){
    registerPicker(p+'-period',{type:'range',title:'Period',get:()=>[st(p).from,st(p).to],active:()=>st(p).preset,
      set:(v,k)=>{const f=st(p);f.from=v[0];f.to=v[1];f.preset=k||matchRange(v[0],v[1]);}});
    registerPicker(p+'-cmp',{type:'range',title:'Compare with',get:()=>cmpOf(st(p)),
      presets:()=>[['yoy','Same period last year',()=>cmpRange({...st(p),cmp:'yoy'})],['prev','Previous period',()=>cmpRange({...st(p),cmp:'prev'})]],
      active:()=>st(p).cmp==='custom'?null:st(p).cmp,set:(v,k)=>{const f=st(p);if(k)f.cmp=k;else{f.cmp='custom';f.cf=v[0];f.ct=v[1];}}});
  }

  /* ══ Chart of accounts (UX-GUIDELINE §11.10d) ══
     Three row kinds: class bands (1000 Assets … 9000 Income tax, or one band per type while the chart
     is not on the ERP structure yet), group headers with a chevron and their total, and the postable
     accounts under thin guide lines. Every header folds (a per-device convenience in localStorage);
     search and the filters always show their matches. Suspended and archived accounts are hidden
     until "Show hidden (n)". Merged from the old Wealth › Accounts page: All · Own & owe · Not
     reported, the Book / Market switch, the Reported ticks (STATE.declared, read by the SPT pack and
     Reported CALS; reported unless the owner unticks it, §11.10e) and
     the account detail (value, change, 12-month chart, month-end balances, next statement). */
  const FOLD_KEY='et_coa_fold';
  const BAND_LABEL={asset:'Assets',liability:'Liabilities',equity:'Equity',income:'Income',expense:'Expenses'};
  const SHOW=[['all','All'],['bs','Own & owe'],['undecl','Not reported']];
  const isHidden=a=>!!(a&&(a.archived||a.suspended));
  const isBS=k=>k==='asset'||k==='liability';
  const declaredMap=()=>(typeof STATE==='object'&&STATE&&STATE.declared)||{};
  // Reported unless the owner unticked it (owner, 2026-12-10): only an explicit false means not reported.
  const rep=(dec,c)=>dec[c]!==false;
  const wAccOf=c=>{try{return typeof wAcc==='function'?wAcc(String(c))||null:null;}catch(_){return null;}};
  function foldSet(){
    if(U.coa.fold)return U.coa.fold;let v=[];
    try{const x=JSON.parse(localStorage.getItem(FOLD_KEY)||'[]');if(Array.isArray(x))v=x.map(String);}catch(_){}
    return U.coa.fold=new Set(v);
  }
  function foldSave(){try{localStorage.setItem(FOLD_KEY,JSON.stringify([...foldSet()]));}catch(_){}}
  function ancestorsOf(c){const A=ax(),out=[];let x=A.acc.get(c),n=0;while(x&&x.parent&&A.acc.has(String(x.parent))&&n++<30){out.push(String(x.parent));x=A.acc.get(String(x.parent));}return out;}
  function unfoldTo(c){const fs=foldSet(),a=accOf(c);let ch=false;for(const p of ancestorsOf(c))if(fs.delete(p))ch=true;if(a&&fs.delete('kind:'+a.kind))ch=true;if(ch)foldSave();}
  // Tree order (roots by code, each header's accounts by code) and whether the chart is on the ERP
  // structure (every top-level account a class header 1000 … 9000).
  function coaTree(){
    const A=ax();if(A.tree)return A.tree;
    const isRoot=c=>{const a=A.acc.get(c);return!a.parent||!A.acc.has(String(a.parent))||String(a.parent)===c;};
    const roots=A.codes.filter(isRoot),order=[],seen=new Set(),root=new Map();
    const walk=(c,r)=>{if(seen.has(c))return;seen.add(c);order.push(c);root.set(c,r);for(const k of(A.kids.get(c)||[]).slice().sort(cmpCode))walk(k,r);};
    for(const r of roots)walk(r,r);for(const c of A.codes)walk(c,c);
    const erp=roots.length>0&&roots.every(c=>!A.acc.get(c).postable&&/^[1-9]000$/.test(c));
    return A.tree={order,root,erp};
  }
  // The Market view applies when the as-of month is a Net worth month that has market values.
  function coaMarket(f){
    const out={has:false,on:false,mi:-1};
    try{if(typeof W!=='function'||!W()||typeof wMonths!=='function')return out;const ms=wMonths(),M=f.asOf.slice(0,7);
      out.mi=ms.findIndex(m=>m.month===M);out.has=out.mi>=0&&typeof hasMarket==='function'&&!!hasMarket(out.mi);
      out.on=out.has&&typeof NW_VIEW!=='undefined'&&NW_VIEW==='market';}catch(_){}
    return out;
  }
  // Amount at the as-of date, natural sign: balance-sheet accounts their balance, income and
  // expense accounts the year to date (both from the trial balance); in the Market view an asset
  // with a market value that month shows it. A header sums the accounts under it.
  function coaAmounts(asOf,mk){
    const t=report(()=>ledgerLib.tb(null,asOf.slice(0,4)+'-01-01',asOf),{rows:[]}),raw=new Map();
    for(const r of t.rows){const a=accOf(r.code),k=a?a.kind:r.kind;raw.set(r.code,sgn(k)*(isPL(k)?r.closing-r.opening:r.closing));}
    if(mk&&mk.on&&typeof wValue==='function')for(const c of ax().codes){const a=accOf(c);if(a.kind!=='asset'||!a.postable)continue;const w=wAccOf(c);if(!w)continue;
      try{const m=wValue(w,mk.mi,'market'),b=wValue(w,mk.mi,'book');if(m!==b)raw.set(c,m);}catch(_){}}
    const A=ax(),out=new Map();
    const walk=c=>{if(out.has(c))return out.get(c);const ks=A.kids.get(c);let v=raw.get(c)||0;if(ks)for(const k of ks)v+=walk(k);out.set(c,v);return v;};
    for(const c of A.codes)walk(c);return out;
  }
  const COA_CELLS=[['asset','Own'],['liability','Owe'],['equity','Equity'],['income','Earned'],['expense','Spent']];
  function coaStrip(f,amt){
    const tot={};for(const c of ax().codes){const a=accOf(c);if(a.postable)tot[a.kind]=(tot[a.kind]||0)+(amt.get(c)||0);}
    const short=n=>`<span class="amt">${n<0?'−':''}${fmtIDRShort(Math.abs(n))}</span>`;
    const ytd=`${dLong(f.asOf.slice(0,4)+'-01-01').replace(/ \d{4}$/,'')} – ${dShort(f.asOf)}`;
    return`<div class="grid"><div class="card strip bk-strip span-12" role="group" aria-label="Show one type">${COA_CELLS.map(([k,l])=>{const on=f.kind===k,v=tot[k]||0;
      return`<button class="strip-cell k-${k}" data-bk="coa-kind" data-k="${k}" aria-pressed="${on}" title="${on?'Show every type':`Show only ${escH(KIND_LABEL[k].toLowerCase())} accounts`}">
        <span class="eyebrow">${l}</span><span class="strip-val" data-raw="${v}">${short(v)}</span><span class="strip-sub">${isPL(k)?escH(ytd):`On ${escH(dShort(f.asOf))}`}</span></button>`;}).join('')}</div></div>`;
  }
  function undeclared(c,dec){const a=accOf(c);if(!a||!isBS(a.kind)||!a.postable||isHidden(a)||rep(dec,c))return false;const w=wAccOf(c);return!!(w&&w.active&&!w.suspended);}
  const filtering=f=>!!(f.q.trim()||f.kind||f.show!=='all');
  // The accounts to show, in tree order: the matches plus every header above them. Folded headers
  // hide what is under them unless a search or a filter is on.
  function coaList(f,noFold){
    const A=ax(),T=coaTree(),q=f.q.trim().toLowerCase(),dec=declaredMap();
    const match=c=>{const a=A.acc.get(c);
      if(isHidden(a)&&!f.hid)return false;if(f.kind&&a.kind!==f.kind)return false;
      if(f.show==='bs'&&!isBS(a.kind))return false;if(f.show==='undecl'&&!undeclared(c,dec))return false;
      return!q||c.toLowerCase().includes(q)||String(a.name).toLowerCase().includes(q);};
    const vis=new Set();for(const c of T.order)if(match(c)){vis.add(c);for(const p of ancestorsOf(c))vis.add(p);}
    const out=T.order.filter(c=>vis.has(c));
    if(noFold||filtering(f))return out;
    const fs=foldSet();return out.filter(c=>!ancestorsOf(c).some(p=>fs.has(p)));
  }
  const NCOL=5;   // Code · Name · Amount · Declared · ⋯ (the band says the type)
  function coaBadges(c,a){
    return[a.suspended?'<span class="badge bk-muted-b" data-badge="suspended">Suspended</span>':'',a.archived?'<span class="badge bk-muted-b" data-badge="archived">Archived</span>':'',
      a.ccy&&a.ccy!=='IDR'?`<span class="badge">${escH(a.ccy)}</span>`:'',a.oldCode?`<span class="help">was ${escH(a.oldCode)}</span>`:''].join('');
  }
  // One ⋯ menu per row (Open ledger · Edit · Archive · History): the chart shares the width with the
  // account detail, so the three icon buttons of v4 became one.
  function coaActs(c,a){
    if(typeof ledgerEditAccount!=='function')return'';
    return`<button class="icon-btn bk-more" data-bk="coa-more" data-code="${attr(c)}" aria-label="Actions for ${attr(c)}" title="Actions">${ic('ellipsis')}</button>`;
  }
  const chevron=(key,label,folded)=>`<button class="icon-btn bk-fold" data-bk="coa-fold" data-hdr="${attr(key)}" aria-expanded="${!folded}" aria-label="${folded?'Expand':'Collapse'} ${attr(label)}" title="${folded?'Expand':'Collapse'}">${ic('chevron-down')}</button>`;
  function declBox(c,a,dec,cls){
    return`<input type="checkbox" class="bk-dchk${cls?' '+cls:''}" data-bk="coa-decl" data-code="${attr(c)}"${rep(dec,c)?' checked':''} aria-label="Reported in your tax return: ${attr(a.name)}" title="Reported in your tax return">`;
  }
  function coaRowHTML(c,o){
    const A=ax(),a=A.acc.get(c),v=o.amt.get(c)||0,hdr=!a.postable,u=U.coa,fs=o.fold,folded=fs.has(c)&&!o.filt,muted=isHidden(a)?' bk-muted':'',sel=u.sel===c?' selected':'';
    if(o.band){
      return`<tr class="bk-band clickable${muted}${sel}" data-bk="coa-sel" data-code="${attr(c)}" data-row="${attr(c)}" data-hdr="${attr(c)}" data-kind="class" tabindex="0"><td colspan="${NCOL}"><div class="bk-band-in">
        ${chevron(c,a.name,folded)}<span class="bk-band-l"><span class="bk-code">${escH(c)}</span> ${escH(a.name)}</span>${coaBadges(c,a)}<span class="bk-grow"></span>
        <span class="bk-band-v" data-raw="${v}">${money(v)}</span></div></td></tr>`;}
    const bs=isBS(a.kind)&&a.postable,dec=o.dec,lvl=o.lvl;
    const hook=bs&&typeof runHooks==='function'?runHooks('accountsExtraCol',wAccOf(c)||{id:c,name:a.name,side:a.kind,ccy:a.ccy||'IDR'}).join(''):'';
    const sub=`<span class="only-sm">${escH(c)}</span>${coaBadges(c,a)}${hook}${bs?`<span class="bk-dsub only-sm">${declBox(c,a,dec,'sm')}<span>Reported</span></span>`:''}`;
    let h=`<tr class="clickable ${hdr?'bk-hdr':'bk-accrow'}${muted}${sel}" data-bk="coa-sel" data-code="${attr(c)}" data-row="${attr(c)}"${hdr?` data-hdr="${attr(c)}" data-kind="group"`:' data-kind="account"'} tabindex="0">
      <td class="bk-no hide-sm">${escH(c)}</td>
      <td class="bk-acc bk-nm" style="--lvl:${lvl}"><div class="bk-nmrow">${hdr?chevron(c,a.name,folded):'<span class="bk-sp" aria-hidden="true"></span>'}<div class="bk-nmtxt"><div class="merchant-name">${escH(a.name)}</div><div class="merchant-sub">${sub}</div></div></div></td>
      <td class="num" data-raw="${v}">${money(v)}</td>
      <td class="bk-decl hide-sm" data-declared="${bs?(rep(dec,c)?1:0):''}">${bs?declBox(c,a,dec):''}</td><td>${coaActs(c,a)}</td></tr>`;
    if(u.confirm===c)h+=`<tr class="bk-confirm" id="bkArchConfirm" data-code="${attr(c)}"><td colspan="${NCOL}"><div class="bk-check">${ic('archive')}<span class="li-body"><span class="li-title" style="display:block">Archive ${escH(c)} ${escH(a.name)}?</span>
        <span class="li-sub" style="display:block">It leaves the account pickers and can’t take entries. There is no restore.</span>${u.err?`<span class="help err" id="bkArchErr">${ic('triangle-alert','s16')}<span>${escH(u.err)}</span></span>`:''}</span>
        <button class="btn btn-ghost btn-sm" data-bk="coa-arch-no">Cancel</button><button class="btn btn-danger btn-sm" data-bk="coa-arch-go" data-code="${attr(c)}">Archive</button></div></td></tr>`;
    return h;
  }
  // A band per type while the chart is not on the ERP structure (it has no class headers yet).
  function kindBandHTML(k,amt,o){
    const key='kind:'+k,folded=o.fold.has(key)&&!o.filt;let v=0;for(const c of ax().codes){const a=accOf(c);if(a.kind===k&&a.postable)v+=amt.get(c)||0;}
    return`<tr class="bk-band" data-row="${key}" data-hdr="${key}" data-kind="class"><td colspan="${NCOL}"><div class="bk-band-in">${chevron(key,BAND_LABEL[k],folded)}<span class="bk-band-l">${escH(BAND_LABEL[k])}</span><span class="bk-grow"></span><span class="bk-band-v" data-raw="${v}">${money(v)}</span></div></td></tr>`;
  }
  function coaBodyHTML(f,amt){
    const A=ax(),T=coaTree(),o={amt,fold:foldSet(),filt:filtering(f),dec:declaredMap()},list=coaList(f);let h='';
    if(T.erp){for(const c of list){const d=A.dep.get(c)||0;h+=coaRowHTML(c,{...o,band:d===0,lvl:Math.max(0,d-1)});}return{h,n:list.length};}
    const byK=new Map(KINDS.map(k=>[k,[]]));for(const c of list){const k=A.acc.get(T.root.get(c)).kind;(byK.get(k)||byK.set(k,[]).get(k)).push(c);}
    for(const[k,cs]of byK){if(!cs.length)continue;h+=kindBandHTML(k,amt,o);if(o.fold.has('kind:'+k)&&!o.filt)continue;
      for(const c of cs)h+=coaRowHTML(c,{...o,lvl:A.dep.get(c)||0});}
    return{h,n:list.length};
  }
  // Monthly figures of one account (a header: the accounts under it), natural sign: month-end
  // balances for balance-sheet accounts, the month's movement for income and expenses. The Market
  // view uses the market value of an asset where one was recorded.
  function coaSeries(code,n,endM,mk){
    const b=BOOKS(),a=accOf(code),k=a.kind,leaves=leavesOf(code),ms=b.months||[];
    const months=[];let M=endM;for(let i=0;i<n;i++){months.unshift(M);M=meShift(M,-1);}
    const bal=m=>{let j=-1;for(let i=ms.length-1;i>=0;i--)if(ms[i]<=m){j=i;break;}if(j<0)return 0;const row=(b.balances||{})[ms[j]]||{};return leaves.reduce((s,c)=>s+(row[c]||0),0);};
    const act=m=>{const row=(b.activity||{})[m]||{};return leaves.reduce((s,c)=>s+(row[c]||0),0);};
    const w=mk&&mk.on&&k==='asset'&&a.postable?wAccOf(code):null,wm=w&&typeof wMonths==='function'?new Map(wMonths().map((x,i)=>[x.month,i])):null;
    return months.map(m=>{let v=sgn(k)*(isPL(k)?act(m):bal(m));if(w&&wm.has(m)){try{v=wValue(w,wm.get(m),'market');}catch(_){}}return{month:m,v};});
  }
  function coaDetailHTML(code,f,amt,mk){
    const a=code&&accOf(code);if(!a)return emptyHTML('list-tree','Select an account to see its value and history');
    const k=a.kind,bs=isBS(k),endM=f.asOf.slice(0,7),ser=coaSeries(code,12,endM,mk),last=ser[ser.length-1],prev=ser[ser.length-2];
    const v=amt.get(code)||0,dir=k==='liability'||k==='expense'?'down':'up',w=bs?wAccOf(code):null,dec=declaredMap();
    const kindTxt=`${KIND_LABEL[k]||k}${a.postable?'':' · header'}${w&&typeof wGroup==='function'?' · '+wGroup(w.group).label:''}${a.ccy&&a.ccy!=='IDR'?` · ${a.ccy} account (shown in Rp)`:''}`;
    const head=isPL(k)?`Year to date, ${escH(dLong(f.asOf.slice(0,4)+'-01-01').replace(/ \d{4}$/,''))} – ${escH(dShort(f.asOf))}`:`${mk&&mk.on&&k==='asset'?'Value':'Balance'} on ${escH(dLong(f.asOf))}`;
    const chg=isPL(k)?`<span class="muted">${escH(monthLabel(endM,true))}</span> ${money(last.v)} · ${chgHTML(last.v,prev.v,dir)} <span class="muted">vs ${escH(monthLabel(prev.month,true))}</span>`
      :`${chgHTML(v,prev.v,dir)} <span class="muted">vs end of ${escH(monthLabel(prev.month,true))}</span>`;
    const rows=ser.slice().reverse().map(p=>`<tr><td>${escH(monthLabel(p.month))}</td><td class="num" data-raw="${p.v}">${money(p.v)}</td></tr>`).join('');
    const hook=bs&&a.postable&&typeof runHooks==='function'?runHooks('accountsExtraCol',w||{id:code,name:a.name,side:k,ccy:a.ccy||'IDR'}).join(''):'';
    const edit=typeof ledgerEditAccount==='function'?`<button class="btn btn-ghost btn-sm" data-bk="coa-edit" data-code="${attr(code)}">${ic('pencil','s16')}Edit</button>`:'';
    return`<div class="bk-acchead" id="bkAccDetail" data-code="${attr(code)}"><div class="eyebrow">${escH(code)} · ${escH(kindTxt)}</div>
        <div class="bk-accname">${escH(a.name)}</div><div class="bk-badges">${coaBadges(code,a)}</div>
        <div class="help" style="margin-top:6px">${head}</div><div class="display bk-accval" id="bkAccVal" data-raw="${v}">${money(v)}</div>
        <div class="summary-line" id="bkAccChg">${chg}</div></div>
      <div class="chart-box" style="height:160px;margin:14px 0"><canvas id="bkAccChart" data-ser="${attr(JSON.stringify(ser))}" role="img" aria-label="${attr(`${isPL(k)?'Monthly totals':'Month-end balances'} of ${a.name}`)}"></canvas></div>
      <div class="table-wrap" style="max-height:260px"><table class="data" id="bkAccMonths"><thead><tr><th scope="col">${isPL(k)?'Month':'Month-end'}</th><th scope="col" class="num">${isPL(k)?'Amount':'Balance'}</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${bs&&a.postable?`<label class="check" style="margin-top:14px"><input type="checkbox" data-bk="coa-decl" data-code="${attr(code)}" id="bkAccDecl"${rep(dec,code)?' checked':''}> Reported in your tax return (SPT)</label>`:''}
      ${hook?`<div class="bk-acchook merchant-sub" id="bkAccHook" style="margin-top:10px">${hook}</div>`:''}
      <div class="bk-accbtns"><button class="btn btn-secondary btn-sm" data-bk="led" data-code="${attr(code)}" id="bkAccLed">${ic('file-text','s16')}Open ledger</button>${edit}</div>`;
  }
  function drawCoaChart(){
    const el=$('bkAccChart');if(!el||typeof Chart!=='function')return;
    let ser=[];try{ser=JSON.parse(el.dataset.ser||'[]');}catch(_){return;}
    try{if(CHARTS.bkAccChart){try{CHARTS.bkAccChart.destroy();}catch(_){}}
      const acc=cssVar('--accent');
      CHARTS.bkAccChart=new Chart(el,{type:'line',data:{labels:ser.map(p=>monthLabel(p.month).replace(/ \d{4}$/,'')),datasets:[{data:ser.map(p=>p.v),fill:true,borderColor:acc,backgroundColor:c=>gradientFill(c.chart),pointHitRadius:12}]},
        options:{responsive:true,maintainAspectRatio:false,...animOnce(),plugins:{tooltip:{displayColors:false,callbacks:{title:it=>monthLabel(ser[it[0].dataIndex].month,true),label:c=>moneyTip(c.parsed.y)}}},
          scales:{x:{grid:{display:false},border:{display:false},ticks:{maxTicksLimit:6,maxRotation:0}},y:{border:{display:false},ticks:{maxTicksLimit:4,callback:moneyTick}}}}});}
    catch(e){console.warn('Account chart',e);}
  }
  function renderCOA(){
    const g=gateHTML('Chart of accounts');if(g)return g;
    const f=st('coa'),u=U.coa,A=ax();
    // Links to the old Accounts page (setTab('accounts') with ACC_SEL) open the chart on that account.
    try{if(typeof ACC_SEL!=='undefined'&&ACC_SEL){const c=String(ACC_SEL);ACC_SEL=null;if(accOf(c)){u.sel=c;unfoldTo(c);u.scroll=c;}}}catch(_){}
    if(u.sel&&!accOf(u.sel))u.sel=null;
    const mk=coaMarket(f),amt=coaAmounts(f.asOf,mk),body=coaBodyHTML(f,amt),dec=declaredMap();
    const total=A.codes.length,nHid=A.codes.filter(c=>isHidden(accOf(c))).length,nUndecl=A.codes.filter(c=>undeclared(c,dec)).length;
    const desc=`${total} accounts${nHid?` · ${nHid} hidden`:''} · amounts as of ${escH(dLong(f.asOf))}${mk.on?' · market values where recorded':''}`;
    const newBtn=typeof ledgerAddAccount==='function'?`<button class="btn btn-secondary btn-sm" data-bk="coa-new">${ic('plus','s16')}New account</button>`:'';
    const show=`<div class="bk-presets" role="group" aria-label="Show accounts">${SHOW.map(([v,l])=>`<button class="chip" data-bk="coa-show" data-v="${v}" aria-pressed="${f.show===v}">${escH(l)}${v==='undecl'?` (${nUndecl})`:''}</button>`).join('')}</div>`;
    const seg=mk.has&&typeof nwViewSeg==='function'?`<span id="bkCoaView">${nwViewSeg()}</span>`:'';
    const tools=`<button class="btn btn-ghost btn-sm" data-bk="coa-foldall" data-v="collapse" id="bkCoaCollapse">Collapse all</button><button class="btn btn-ghost btn-sm" data-bk="coa-foldall" data-v="expand" id="bkCoaExpand">Expand all</button>`;
    const table=body.n?`<div class="table-wrap"><table class="data bk-stmt bk-coa" id="bkCoa" data-erp="${coaTree().erp?1:0}"><thead><tr><th scope="col" class="hide-sm">Code</th><th scope="col">Name</th><th scope="col" class="num">${mk.on?'Value':'Amount'}</th><th scope="col" class="hide-sm bk-decl" title="Reported in your tax return">Reported</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${body.h}</tbody></table></div>`
      :`<div style="padding:0 var(--card-pad) var(--card-pad)">${emptyBk('search','No account matches','Clear all filters','clearall',' data-p="coa"')}</div>`;
    return`${pageHead('Chart of accounts','Every account in your book, by code. Tap one to see its value, history and ledger.',`${newBtn}${xlBtn('coa')}${hideBtn()}`)}
      <div class="bk-bar">${searchBox('coa','Search code or name')}${show}<label class="check"><input type="checkbox" data-bk="hid" data-p="coa" ${f.hid?'checked':''}> Show hidden (${nHid})</label>${seg}${presetChips('coa','asof')}${dateFields('coa','asof')}</div>
      ${chipsHTML('coa')}${coaStrip(f,amt)}
      <div class="grid"><section class="card flush span-7" id="bkCoaCard">${cardHead('list-tree','Accounts',desc,tools)}
        ${table}
        <p class="help bk-foot">Amounts read the normal way: what you own, owe, earned or spent shows positive; income and expenses are the year to date. A minus means the opposite, e.g. an overdrawn account. Headers add up the accounts under them and take no entries. Suspended and archived accounts are hidden; they still count while they hold a balance.</p>
      </section>
      <section class="card span-5 hide-sm bk-panel" id="bkCoaPanel">${coaDetailHTML(u.sel,f,amt,mk)}</section></div>`;
  }
  function coaAfter(){
    drawCoaChart();
    const c=U.coa.scroll;U.coa.scroll=null;
    if(c){const r=document.querySelector(`#bkCoa tr[data-row="${CSS.escape(c)}"]`);if(r&&r.scrollIntoView)r.scrollIntoView({block:'center'});}
  }
  function coaSelect(c){
    if(!accOf(c))return;U.coa.sel=c;
    if(isMobile()){const f=st('coa'),mk=coaMarket(f),amt=coaAmounts(f.asOf,mk);
      openSheet({title:`${c} · ${nameOf(c)}`,body:coaDetailHTML(c,f,amt,mk)});requestAnimationFrame(drawCoaChart);return;}
    const p=$('bkCoaPanel');if(!p){renderAll();return;}
    const f=st('coa'),mk=coaMarket(f);p.innerHTML=coaDetailHTML(c,f,coaAmounts(f.asOf,mk),mk);
    document.querySelectorAll('#bkCoa tr.selected').forEach(r=>r.classList.remove('selected'));
    const r=document.querySelector(`#bkCoa tr[data-row="${CSS.escape(c)}"]`);if(r)r.classList.add('selected');
    drawCoaChart();
  }
  function coaFoldAll(collapse){
    const fs=foldSet();fs.clear();
    if(collapse){const A=ax(),T=coaTree();for(const c of A.codes)if(!accOf(c).postable)fs.add(c);if(!T.erp)for(const k of KINDS)fs.add('kind:'+k);}
    foldSave();renderAll();
  }
  function toggleDecl(c){
    if(typeof toggleDeclared==='function'){toggleDeclared(c);return;}
    if(typeof STATE!=='object'||!STATE)return;const d=STATE.declared||(STATE.declared={});d[c]=d[c]===false;if(typeof scheduleDriveSave==='function')scheduleDriveSave();renderAll();
  }
  function usedCodes(){const s=new Set();for(const j of journals())for(const l of j.lines)s.add(String(l.account));return s;}
  function archiveReason(msg){
    if(/balance/.test(msg)){const n=+(msg.match(/(\d+)\s*$/)||[])[1];return`Can’t archive: it still has a balance${n?` of Rp ${fmtNum(n)}`:''}. Bring it to zero first.`;}
    if(/under it/.test(msg))return'Can’t archive: it has accounts under it that are not archived. Archive those first.';
    if(/Retained earnings/.test(msg))return'Can’t archive: it is your Retained earnings account. Pick another one in Periods first.';
    return msg;
  }
  function openAccountForm(code){
    const a=code?accOf(code):null,used=usedCodes(),A=ax();
    const parentOpts=kind=>{const bad=new Set(code?leavesOfAll(code):[]);
      return`<option value="">None (top level)</option>`+A.codes.filter(c=>{const x=A.acc.get(c);return x.kind===kind&&!x.archived&&(!x.suspended||(a&&a.parent===c))&&!bad.has(c);})
        .map(c=>`<option value="${attr(c)}"${a&&a.parent===c?' selected':''}>${'  '.repeat(A.dep.get(c)||0)}${escH(c)} · ${escH(A.acc.get(c).name)}</option>`).join('');};
    const kind0=a?a.kind:'asset',lines=!!(a&&used.has(code));
    const body=`<div class="bk-form" id="bkAccForm">
      <div class="row2"><div class="field"><label class="label" for="bkAfCode">Code</label><input class="input" id="bkAfCode" autocomplete="off" value="${attr(code||'')}" ${a?'readonly aria-readonly="true"':''} placeholder="e.g. 1121.03"></div>
        <div class="field"><label class="label" for="bkAfKind">Type</label><select class="input" id="bkAfKind" ${a?'disabled':''}>${KINDS.map(k=>`<option value="${k}"${k===kind0?' selected':''}>${KIND_LABEL[k]}</option>`).join('')}</select></div></div>
      ${a?'<p class="help" style="margin:-4px 0 0">Code and type are fixed once an account is created.</p>':''}
      <div class="field"><label class="label" for="bkAfName">Name</label><input class="input" id="bkAfName" autocomplete="off" value="${attr(a?a.name:'')}"></div>
      <div class="field"><label class="label" for="bkAfParent">Parent (a header of the same type)</label><select class="input" id="bkAfParent">${parentOpts(kind0)}</select></div>
      <div class="row2"><div class="field"><label class="label" for="bkAfCcy">Currency</label><input class="input" id="bkAfCcy" maxlength="3" autocomplete="off" value="${attr(a?a.ccy||'IDR':'IDR')}"></div>
        <label class="check" style="align-self:end;min-height:40px"><input type="checkbox" id="bkAfPost" ${!a||a.postable?'checked':''} ${lines&&a.postable?'disabled':''}> Can take entries (postable)</label></div>
      ${lines&&a.postable?'<p class="help" style="margin:-4px 0 0">This account has entries, so it can’t become a header.</p>':''}
      ${a?'<div class="field"><label class="label" for="bkAfWhy">Why the change (optional)</label><input class="input" id="bkAfWhy" autocomplete="off"></div>':''}
      <div class="help err" id="bkAfErr" role="alert" hidden></div></div>`;
    const s=openSheet({title:a?`Edit ${code}`:'New account',body,foot:`<button class="btn btn-secondary" data-bk-x="cancel">Cancel</button><button class="btn btn-primary" id="bkAfSave">${a?'Save changes':'Add account'}</button>`,focus:a?'#bkAfName':'#bkAfCode'});
    const q=id=>s.sheet.querySelector(id);
    q('[data-bk-x="cancel"]').addEventListener('click',()=>s.close(true));
    if(!a)q('#bkAfKind').addEventListener('change',e=>{q('#bkAfParent').innerHTML=parentOpts(e.target.value);});
    q('#bkAfSave').addEventListener('click',()=>{
      const er=q('#bkAfErr');er.hidden=true;
      try{
        const v={name:q('#bkAfName').value.trim(),parent:q('#bkAfParent').value||null,postable:q('#bkAfPost').checked,ccy:(q('#bkAfCcy').value.trim()||'IDR').toUpperCase()};
        if(a){ledgerEditAccount(code,v,(q('#bkAfWhy')||{}).value||'');toast(`${code} saved`);}
        else{const id=ledgerAddAccount({code:q('#bkAfCode').value.trim(),kind:q('#bkAfKind').value,...v});toast(`${id} added`);}
        s.close(true);renderAll();
      }catch(e){er.innerHTML=`${ic('triangle-alert','s16')}<span>${escH(errText(e))}</span>`;er.hidden=false;}
    });
    return s;
  }
  function leavesOfAll(c){const A=ax(),out=[c],st=[...(A.kids.get(c)||[])];while(st.length){const k=st.pop();out.push(k);for(const x of A.kids.get(k)||[])st.push(x);}return out;}
  const ACTION={save:'Saved as draft',post:'Posted',edit:'Edited',void:'Voided',restore:'Restored','delete-draft':'Draft deleted',renumber:'Renumbered','accurate-differs':'Accurate’s version differs',
    add:'Added',archive:'Archived',close:'Closed',reopen:'Reopened',lock:'Locked',unlock:'Unlocked',recode:'Moved to the ERP chart',migrate:'Moved to the new book format',start:'Book started'};
  const ENTITY={journal:'Journals',account:'Accounts',period:'Periods',chart:'Chart',settings:'Settings',book:'Book'};
  function openAccountHistory(code){
    const a=accOf(code),list=typeof ledgerAudit==='function'?ledgerAudit({entity:'account',ref:code}):[];
    const fields=o=>o?Object.entries(o).filter(([k])=>k!=='at'&&k!=='chartVer').map(([k,v])=>`${k}: ${v==null?'—':typeof v==='object'?JSON.stringify(v):v}`).join(' · '):'';
    const body=list.length?`<ol class="list" id="bkAccHist">${list.map(e=>`<li class="list-item" data-action="${attr(e.action)}"><div class="li-body"><div class="li-title">${escH(ACTION[e.action]||e.action)}${e.reason?` · ${escH(e.reason)}`:''}</div>
        <div class="li-sub">${escH(fmtDateTime(e.at))}${e.action==='edit'?` · before: ${escH(fields(e.before))} → after: ${escH(fields(e.after))}`:''}</div></div></li>`).join('')}</ol>`
      :`<p class="muted" id="bkAccHist">No changes recorded for this account since the book started.${a&&a.oldCode?` It was ${escH(a.oldCode)} before the move to the ERP chart.`:''}</p>`;
    openSheet({title:`History · ${code} ${a?a.name:''}`,body});
  }
  function xlCOA(){
    const f=st('coa'),mk=coaMarket(f),amt=coaAmounts(f.asOf,mk),A=ax(),dec=declaredMap();
    const rows=coaList(f,true).map(c=>{const a=A.acc.get(c),bs=isBS(a.kind)&&a.postable;
      return{v:[c,a.name,KIND_LABEL[a.kind],amt.get(c)||0,a.postable?'Yes':'No',bs?(rep(dec,c)?'Yes':'No'):'',a.suspended?'Yes':'',a.archived?'Yes':'',a.oldCode||''],s:a.postable?'acc':'par',indent:A.dep.get(c)||0};});
    return xlReport({file:`chart-of-accounts-${f.asOf}.xlsx`,sheet:'Chart of accounts',numCols:[4],
      title:'Chart of accounts',sub:`Amounts as of ${dLong(f.asOf)}, natural sign (income and expenses: the year to date)${mk.on?' · market values where recorded':''}`,
      head:['Code','Name','Type','Amount','Postable','Reported','Suspended','Archived','Old code'],widths:[14,46,12,20,10,10,11,10,14],rows});
  }

  /* ══ Periods ══ */
  function periodYear(){
    const s=typeof ledgerSettings==='function'&&ledgerSettings(),y0=+((s&&s.firstMonth)||todayISO()).slice(0,4),y1=+todayISO().slice(0,4)+1;
    let y=U.periods.year||+todayISO().slice(0,4);y=Math.max(y0,Math.min(y1,y));U.periods.year=y;return{y,y0,y1};
  }
  const mLab=M=>monthLabel(M,true);
  const prevM=M=>meShift(M,-1),nextM=M=>meShift(M,1);
  function renderPeriods(){
    const g=gateHTML('Periods');if(g)return g;
    const{y,y0,y1}=periodYear(),rows=ledgerPeriods(y),set=ledgerSettings()||{},re=set.retainedEarnings||'';
    const eq=ax().codes.filter(c=>{const a=accOf(c);return a.kind==='equity'&&a.postable&&!a.archived&&(!a.suspended||c===re);});
    const reSel=`<label class="label" for="bkRE" style="margin-right:6px">Retained earnings</label><select class="input" id="bkRE" data-bk="re" style="width:auto;max-width:100%">${re?'':'<option value="">Pick an equity account…</option>'}${eq.map(c=>`<option value="${attr(c)}"${c===re?' selected':''}>${escH(c)} · ${escH(nameOf(c))}</option>`).join('')}</select>`;
    const btn=(act,label,ok,why,M,cls)=>`<button class="btn ${cls||'btn-secondary'} btn-sm" data-bk="${act}" data-m="${M}"${ok?'':` disabled title="${attr(why)}" aria-label="${attr(label+': '+why)}"`}>${escH(label)}</button>`;
    const tr=rows.map(r=>{const M=r.month,dec=M.endsWith('-12');
      const badge=r.state==='locked'?`<span class="badge good">${ic('lock','s16')}Locked</span>`:r.state==='closed'?'<span class="badge info">Closed</span>':'<span class="badge">Open</span>';
      let acts='';
      if(!r.inBook)acts='<span class="help">Before your book starts</span>';
      else if(r.state==='open')acts=btn('pclose','Close month',r.canClose,`Close ${mLab(prevM(M))} first`,M,'btn-primary');
      else if(r.state==='closed')acts=btn('preopen','Reopen',r.canReopen,`Reopen ${mLab(nextM(M))} first`,M)+btn('plock','Lock',r.canLock,`Lock ${mLab(prevM(M))} first`,M);
      else acts=btn('punlock','Unlock',r.canUnlock,`Unlock ${mLab(nextM(M))} first`,M);
      const ye=r.yearEndId?`<button class="bk-link" data-bk="vopen" data-id="${attr(r.yearEndId)}" id="bkYE-${y}">View year-end entry${ic('chevron-right')}</button>`:'';
      return`<tr data-m="${M}" data-state="${r.state}"><td><div class="merchant-name" style="font-weight:500">${escH(mLab(M))}${dec?' <span class="muted">· year end</span>':''}</div><div class="merchant-sub"><span class="only-sm">${escH(dShort(M+'-01'))} – ${escH(dShort(meMonthEnd(M)))}</span>${ye}</div></td>
        <td class="hide-sm">${escH(dShort(M+'-01'))} – ${escH(dShort(meMonthEnd(M)))}</td><td>${badge}</td><td class="hide-sm">${r.state!=='open'&&r.closedAt?escH(fmtDateTime(r.closedAt)):''}</td><td><div class="bk-pacts">${acts}</div></td></tr>`;}).join('');
    const stepper=`<div class="bk-year" role="group" aria-label="Year"><button class="icon-btn sm" data-bk="pyear" data-d="-1" aria-label="Earlier year" ${y<=y0?'disabled':''}>${ic('chevron-left')}</button><span class="bk-yr" id="bkYear">${y}</span><button class="icon-btn sm" data-bk="pyear" data-d="1" aria-label="Later year" ${y>=y1?'disabled':''}>${ic('chevron-right')}</button></div>`;
    return`${pageHead('Periods','Close each month once it is done. A closed month takes no new or changed entries until you reopen it.',hideBtn())}
      <div class="bk-bar">${stepper}<span class="bk-grow"></span><span style="display:inline-flex;align-items:center;flex-wrap:wrap;gap:4px;min-width:0;max-width:100%">${reSel}</span></div>
      <div class="grid"><section class="card flush span-12">${cardHead('calendar-check',`${y}`,'Close goes oldest month first; reopen goes newest first. Closing December makes the year-end entry.')}
        <div class="table-wrap"><table class="data" id="bkPeriods"><thead><tr><th scope="col">Month</th><th scope="col" class="hide-sm">Dates</th><th scope="col">State</th><th scope="col" class="hide-sm">Closed on</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${tr}</tbody></table></div></section></div>`;
  }
  function closeItemsHTML(M,reason){
    const ck=ledgerCloseChecklist(M,reason),t=report(()=>ledgerLib.tb(null,M+'-01',meMonthEnd(M)),{balanced:true,openingBalanced:true,totals:{debit:0,credit:0,opening:0}});
    const it=c=>ck.items.find(i=>i.code===c)||{ok:true,detail:''},row=(code,ok,title,sub)=>`<div class="bk-check" data-code="${code}" data-ok="${ok?1:0}">${ic(ok?'square-check':'triangle-alert')}<span class="li-body"><span class="li-title" style="display:block">${escH(title)}</span>${sub?`<span class="li-sub" style="display:block">${sub}</span>`:''}</span><span class="badge ${ok?'good':'bad'}">${ok?'✓':'✗'}</span></div>`;
    const pv=it('previous'),dr=it('drafts');
    let h=row('previous',pv.ok,'Previous month closed',escH(pv.detail))+row('drafts',dr.ok,'No drafts in the month',escH(dr.detail))
      +row('tb',t.balanced,'Trial balance balances',`Debits ${money(t.totals.debit)} · credits ${money(t.totals.credit)}`)
      +row('opening',t.openingBalanced,'Opening balances balance',t.openingBalanced?'The balances before the month net to zero':`Off by ${money(Math.abs(t.totals.opening))}`);
    if(M.endsWith('-12')){const r=it('retained');h+=row('retained',r.ok,'Retained earnings account',escH(r.detail));}
    return{ck,h,drafts:(dr.count||0)>0};
  }
  function openCloseSheet(M){
    const dec=M.endsWith('-12');
    let x=closeItemsHTML(M,'');
    const body=`<div id="bkCloseList">${x.h}</div>
      <div class="field" id="bkCloseWhyF" style="margin-top:12px"${x.drafts?'':' hidden'}><label class="label" for="bkCloseWhy">Why close with drafts in it</label><textarea class="input" id="bkCloseWhy" rows="2" placeholder="e.g. waiting for the bank’s statement"></textarea><p class="help">The drafts stay drafts; they are never counted.</p></div>
      ${dec?'<p class="help" id="bkCloseYE" style="margin-top:12px">This makes the year-end entry: every income and expense account is moved into Retained earnings.</p>':''}
      <div class="help err" id="bkCloseErr" role="alert" hidden></div>`;
    const s=openSheet({title:`Close ${mLab(M)}`,body,foot:`<button class="btn btn-secondary" data-bk-x="cancel">Cancel</button><button class="btn btn-primary" id="bkCloseGo"${x.ck.canClose?'':' disabled'}>Close month</button>`,confirmDiscard:false});
    const q=id=>s.sheet.querySelector(id),why=q('#bkCloseWhy');
    q('[data-bk-x="cancel"]').addEventListener('click',()=>s.close(true));
    why.addEventListener('input',()=>{x=closeItemsHTML(M,why.value);q('#bkCloseList').innerHTML=x.h;q('#bkCloseGo').disabled=!x.ck.canClose;});
    q('#bkCloseGo').addEventListener('click',()=>{
      try{const r=ledgerClosePeriod(M,why.value.trim());s.close(true);
        toast(`${mLab(M)} closed${r.yearEndId?' · year-end entry made':''}`,r.yearEndId?{action:'View year-end entry',onAction:()=>openVoucher(r.yearEndId)}:undefined);renderAll();}
      catch(e){const er=q('#bkCloseErr');er.innerHTML=`${ic('triangle-alert','s16')}<span>${escH(errText(e))}</span>`;er.hidden=false;}
    });
  }
  function openReasonSheet(M,act){
    const re=act==='reopen',dec=M.endsWith('-12');
    const body=`<div class="field"><label class="label" for="bkWhy">Why ${re?'reopen':'unlock'} ${escH(mLab(M))}</label><textarea class="input" id="bkWhy" rows="2"></textarea></div>
      ${re&&dec?'<p class="help" id="bkReopenYE" style="margin-top:8px">Its year-end entry will be voided (kept with its history). Closing December again makes a new one.</p>':''}
      ${re?'':'<p class="help" style="margin-top:8px">An unlocked month is closed again: it can be reopened.</p>'}
      <div class="help err" id="bkWhyErr" role="alert" hidden></div>`;
    const s=openSheet({title:`${re?'Reopen':'Unlock'} ${mLab(M)}`,body,foot:`<button class="btn btn-secondary" data-bk-x="cancel">Cancel</button><button class="btn btn-primary" id="bkWhyGo" disabled>${re?'Reopen month':'Unlock month'}</button>`,focus:'#bkWhy'});
    const q=id=>s.sheet.querySelector(id),why=q('#bkWhy'),go=q('#bkWhyGo');
    q('[data-bk-x="cancel"]').addEventListener('click',()=>s.close(true));
    why.addEventListener('input',()=>{go.disabled=!why.value.trim();});
    go.addEventListener('click',()=>{
      try{if(re){const r=ledgerReopenPeriod(M,why.value.trim());toast(`${mLab(M)} reopened${r.voided&&r.voided.length?' · year-end entry voided':''}`);}
        else{ledgerUnlockPeriod(M,why.value.trim());toast(`${mLab(M)} unlocked`);}
        s.close(true);renderAll();}
      catch(e){const er=q('#bkWhyErr');er.innerHTML=`${ic('triangle-alert','s16')}<span>${escH(errText(e))}</span>`;er.hidden=false;}
    });
  }

  /* ══ Audit trail ══ */
  function auditItem(e){
    if(e.entity==='journal'){const o=e.after||e.before||{},j=typeof ledgerJournal==='function'?ledgerJournal(e.ref):null;const n=o.number||(j&&j.number);return n||`(draft) ${(o.description||(j&&j.description)||'').slice(0,40)}`;}
    if(e.entity==='period')return/^\d{4}-\d{2}$/.test(e.ref)?mLab(e.ref):e.ref;
    if(e.entity==='settings')return e.ref==='retainedEarnings'?'Retained earnings':e.ref;
    if(e.entity==='account')return e.ref;
    return ENTITY[e.entity]||e.entity;
  }
  let AC={key:null,list:null};
  function auditList(){
    const f=st('audit'),all=typeof ledgerAudit==='function'?ledgerAudit({entity:f.entity||undefined,from:f.from||undefined,to:f.to||undefined}):[];
    const terms=f.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if(!terms.length)return all.map(e=>({e,item:auditItem(e)}));
    return all.map(e=>({e,item:auditItem(e)})).filter(({e,item})=>{const t=`${item} ${e.ref} ${ACTION[e.action]||e.action} ${e.reason||''}`.toLowerCase();return terms.every(x=>t.includes(x));});
  }
  function renderAudit(){
    const g=gateHTML('Audit trail');if(g)return g;
    const f=st('audit'),list=auditList(),n=list.length,u=U.audit,pages=Math.max(1,Math.ceil(n/PAGE_SIZE));
    if(u.page>=pages)u.page=pages-1;if(u.page<0)u.page=0;
    const s=u.page*PAGE_SIZE,page=list.slice(s,s+PAGE_SIZE);
    AC={list:page};
    const what=`<select class="input" data-bk="entity" data-p="audit" aria-label="What"><option value="">Everything</option>${Object.entries(ENTITY).map(([k,l])=>`<option value="${k}"${f.entity===k?' selected':''}>${l}</option>`).join('')}</select>`;
    const rows=page.map(({e,item},i)=>`<tr data-entity="${attr(e.entity)}" data-action="${attr(e.action)}"><td class="date" style="white-space:nowrap">${escH(fmtDateTime(e.at))}</td><td class="hide-sm">${escH((ENTITY[e.entity]||e.entity).replace(/s$/,''))}</td>
        <td><div class="merchant-name" style="font-weight:500">${escH(item)}</div><div class="merchant-sub only-sm"><span>${escH(ACTION[e.action]||e.action)}</span>${e.reason?`<span>${escH(e.reason)}</span>`:''}</div></td>
        <td class="hide-sm">${escH(ACTION[e.action]||e.action)}</td><td class="hide-sm" style="overflow-wrap:anywhere">${escH(e.reason||'')}</td>
        <td class="num"><button class="btn btn-ghost btn-sm" data-bk="aview" data-i="${i}">View</button></td></tr>`).join('');
    const pager=n>PAGE_SIZE?`<div class="bk-pager"><span class="help" id="bkACount" data-n="${n}">${s+1}–${s+page.length} of ${n}</span><span class="btns"><button class="btn btn-secondary btn-sm" data-bk="page" data-p="audit" data-d="-1" ${u.page===0?'disabled':''}>${ic('chevron-left','s16')}Newer</button><button class="btn btn-secondary btn-sm" data-bk="page" data-p="audit" data-d="1" ${u.page>=pages-1?'disabled':''}>Older${ic('chevron-right','s16')}</button></span></div>`
      :`<div class="bk-pager"><span class="help" id="bkACount" data-n="${n}">${n} change${n===1?'':'s'}</span></div>`;
    return`${pageHead('Audit trail','Every change to a journal, an account, a period or the chart: when, what, why, and before and after.',hideBtn())}
      <div class="bk-bar">${searchBox('audit','Search item, action or reason')}${what}${presetChips('audit','range')}${dateFields('audit','range')}</div>${chipsHTML('audit')}
      <div class="grid"><section class="card flush span-12">${cardHead('history','Changes','Newest first')}
        ${n?`<div class="table-wrap"><table class="data" id="bkAudit"><thead><tr><th scope="col">When</th><th scope="col" class="hide-sm">What</th><th scope="col">Item</th><th scope="col" class="hide-sm">Action</th><th scope="col" class="hide-sm">Why</th><th scope="col"><span class="sr-only">Details</span></th></tr></thead><tbody>${rows}</tbody></table></div>${pager}`
          :`<div style="padding:0 var(--card-pad) var(--card-pad)">${emptyBk('search','No changes match',chipList('audit').length?'Clear all filters':'','clearall',' data-p="audit"')}</div>`}</section></div>`;
  }
  function fmtVal(k,v){
    if(v==null||v==='')return'—';
    if(k==='lines'&&Array.isArray(v))return v.map(l=>{const a=Math.round(l.amount||0);return`${l.account} · ${a<0?'Cr':'Dr'} ${fmtIDR(Math.abs(a))}${l.memo?` · ${l.memo}`:''}`;}).join('\n');
    if(typeof v==='object')return JSON.stringify(v);
    return String(v);
  }
  function openAuditView(i){
    const x=AC.list&&AC.list[+i];if(!x)return;const{e,item}=x,b=e.before||{},a=e.after||{};
    const keys=[...new Set([...Object.keys(b),...Object.keys(a)])].filter(k=>k!=='chartVer').sort();
    const rows=keys.map(k=>{const p=fmtVal(k,b[k]),q=fmtVal(k,a[k]),ch=p!==q;
      return`<tr${ch?' class="bk-diff" data-changed="1"':''}><td>${escH(k)}</td><td class="bk-val">${escH(e.before?p:'—')}</td><td class="bk-val">${escH(e.after?q:'—')}</td></tr>`;}).join('');
    openSheet({title:`${ACTION[e.action]||e.action} · ${item}`,wide:true,body:`<p class="muted" style="margin:0 0 8px">${escH(fmtDateTime(e.at))}${e.reason?` · Why: ${escH(e.reason)}`:''}</p>
      ${rows?`<div class="table-wrap"><table class="data" id="bkAuditDiff"><thead><tr><th scope="col">Field</th><th scope="col">Before</th><th scope="col">After</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="muted">No details recorded.</p>'}`});
  }

  /* ── Navigation helpers for every page ── */
  function go(k){if(typeof closeAllSheets==='function')closeAllSheets();const p=tabPageOf(k)||k;if(ACTIVE_TAB===p&&viewOf(p)===k){renderAll();window.scrollTo(0,0);}else setTab(k);}
  function ledgerDates(f,fromDate,toDate){
    if(fromDate||toDate){f.from=fromDate||'';f.to=toDate||'';f.preset=f.from&&f.to?matchRange(f.from,f.to):null;}
    else Object.assign(f,{from:DEF.ledger().from,to:DEF.ledger().to,preset:'thisYear'});
  }
  // One account's ledger. A header account opens as a group (the accounts under it); a code that
  // is not in the chart opens as a group of itself, so its lines still show.
  function openLedger(code,fromDate,toDate){
    const f=st('ledger'),c=code==null?'':String(code),a=c?accOf(c):null;
    f.q='';f.grp=null;f.acc='';
    if(c&&a&&!a.postable)f.grp={codes:leavesOf(c),label:`${c} ${a.name}`};
    else if(c&&!a)f.grp={codes:[c],label:c};
    else f.acc=c;
    ledgerDates(f,fromDate,toDate);
    delete U.pend.ledger;U.ledger.shown=GL_PAGE;go('ledger');
  }
  window.openLedger=openLedger;
  // The General ledger filtered to a set of accounts (a statement group or section), with a
  // removable chip naming it.
  function openLedgerGroup(codes,fromDate,toDate,label){
    const cs=[...new Set((codes||[]).map(String).filter(Boolean))];
    if(cs.length===1&&accOf(cs[0])&&accOf(cs[0]).postable)return openLedger(cs[0],fromDate,toDate);
    const f=st('ledger');f.q='';f.acc='';f.grp={codes:cs,label:String(label||`${cs.length} accounts`)};
    ledgerDates(f,fromDate,toDate);
    delete U.pend.ledger;U.ledger.shown=GL_PAGE;go('ledger');
  }
  // Journals filtered to a date range and, optionally, to journals touching any income (or
  // expense) account (kind), a status or a journal kind (jkind). Other filters are cleared.
  function openJournals(o){
    o=o||{};const f=F.journals=DEF.journals();
    f.from=o.from||'';f.to=o.to||'';f.preset=f.from&&f.to?matchRange(f.from,f.to):null;
    if(o.kind==='income'||o.kind==='expense')f.acc='kind:'+o.kind;
    if(o.status&&JSTAT[o.status])f.status=o.status;if(o.jkind&&JKIND[o.jkind])f.jkind=o.jkind;
    U.journals.page=0;U.journals.sel=null;delete U.pend.journals;go('journals');
  }
  window.openJournals=openJournals;
  // Journals with one journal open (filters cleared): a journal id (draft, posted or void) or a key.
  function openVoucher(key){
    F.journals=DEF.journals();U.journals.page=0;U.journals.sort=null;delete U.pend.journals;
    const j=findJournal(key);U.journals.sel=j?j.id:null;
    if(j){const list=jFiltered(),i=list.findIndex(x=>x.id===j.id);if(i>=0)U.journals.page=Math.floor(i/PAGE_SIZE);}
    go('journals');
    if(isMobile()&&U.journals.sel)setTimeout(()=>openVoucherSheet(U.journals.sel),60);
  }
  window.openVoucher=openVoucher;
  // The chart's New account form, for other pages (Month-end › More › Add account). → the sheet or null.
  window.openCoaNewAccount=()=>bookReady()&&typeof ledgerAddAccount==='function'?openAccountForm(null):null;

  /* ── Events (one delegated listener per type) ── */
  function applyPreset(p,v){
    const f=st(p);
    if(ASOF_P.some(x=>x[0]===v)&&'asOf'in f){f.asOfP=v;f.asOf=asOfFor(v);}
    else{const r=rangeFor(v);if(f.preset===v&&p==='journals'){f.from=f.to='';f.preset=null;}else{f.from=r[0];f.to=r[1];f.preset=v;}}
    delete U.pend[p];resetPage(p);renderAll();
  }
  function applyDates(p,kind){
    const f=st(p),pd=U.pend[p]||{};
    if(kind==='asof'){const a=pd.asOf!=null?pd.asOf:f.asOf;if(!validD(a)){toast('Enter a valid date');return;}f.asOf=a;f.asOfP=matchAsOf(a);}
    else{const fr=pd.from!=null?pd.from:f.from,to=pd.to!=null?pd.to:f.to;
      if((fr&&!validD(fr))||(to&&!validD(to))){toast('Enter valid dates');return;}if(fr&&to&&fr>to)return;
      if(p!=='journals'&&p!=='audit'&&(!fr||!to)){toast('Enter both dates');return;}
      f.from=fr;f.to=to;f.preset=fr&&to?matchRange(fr,to):null;}
    delete U.pend[p];resetPage(p);renderAll();
  }
  function pendInput(el){
    const p=el.dataset.p,pd=U.pend[p]||(U.pend[p]={}),k={dfrom:'from',dto:'to',dasof:'asOf'}[el.dataset.bk];pd[k]=el.value;
    if(k==='asOf')return;
    const f=st(p),fr=pd.from!=null?pd.from:f.from,to=pd.to!=null?pd.to:f.to,bad=!!(fr&&to&&fr>to);
    const er=$('bkDerr-'+p),b=document.querySelector(`button[data-bk="dshow"][data-p="${p}"]`);
    if(er)er.hidden=!bad;if(b)b.disabled=bad;
  }
  function act(el,ev){
    const a=el.dataset.bk,p=el.dataset.p;
    switch(a){
      case'retry':if(typeof ensureLedger==='function')Promise.resolve(ensureLedger()).finally(renderAll);return;
      case'start':if(typeof ledgerUi==='object'&&ledgerUi&&typeof ledgerUi.startSheet==='function')ledgerUi.startSheet();else setTab('settings');return;
      case'preset':applyPreset(p,el.dataset.v);return;
      case'dshow':applyDates(p,el.dataset.kind);return;
      case'unchip':unchip(p,el.dataset.k);renderAll();return;
      case'clearall':clearAll(p);renderAll();return;
      case'sort':cycleSort(p,el.dataset.k);if(p==='journals')jRefreshList();else renderAll();return;
      case'page':U[p].page+=Number(el.dataset.d);if(p==='journals'){jRefreshList();const c=$('bkJList');if(c&&c.getBoundingClientRect().top<0)c.scrollIntoView({block:'start'});}else renderAll();return;
      case'led':ev&&ev.stopPropagation();openLedger(el.dataset.code,el.dataset.from||null,el.dataset.to||null);return;
      case'jopen':jSelect(el.dataset.id);return;
      case'vopen':if(ACTIVE_TAB==='journals'&&viewOf('journals')==='journals'&&!isMobile()&&$('bkVPanel')){if(typeof closeAllSheets==='function')closeAllSheets();jSelect(el.dataset.id);}else openVoucherSheet(el.dataset.id);return;
      case'jnew':{const en=EN();if(en&&typeof en.open==='function')en.open();return;}
      case'jpostall':{const ids=jFiltered().filter(j=>j.status==='draft'&&!j.accurateMatch).map(j=>j.id);if(!ids.length)return;
        try{const r=ledgerPostDrafts(ids);toast(`${r.posted.length} posted${r.failed.length?` · ${r.failed.length} need fixing first`:''}`);}catch(e){toast(errText(e));}renderAll();return;}
      case'goperiods':if(el.dataset.y)U.periods.year=+el.dataset.y;go('periods');return;
      case'glmore':U.ledger.shown=(U.ledger.shown||GL_PAGE)+GL_PAGE;renderAll();return;
      case'pick':ev&&ev.stopPropagation();if(PK.el&&PK.btn===el){closePicker(true);return;}openPicker(el.dataset.pk,el);return;
      case'pkpre':pkPreset(el);return;
      case'pkgo':pkGo(el);return;
      case'fig':{ev&&ev.stopPropagation();const cs=String(el.dataset.codes||'').split('|').filter(Boolean),fr=el.dataset.from||null,to=el.dataset.to||null;
        if(cs.length===1)openLedger(cs[0],fr,to);else if(cs.length)openLedgerGroup(cs,fr,to,el.dataset.label);return;}
      case'coa-kind':{const f=st('coa');f.kind=f.kind===el.dataset.k?'':el.dataset.k;renderAll();return;}
      case'coa-show':{const f=st('coa');f.show=SHOW.some(s=>s[0]===el.dataset.v)?el.dataset.v:'all';renderAll();return;}
      case'coa-sel':coaSelect(el.dataset.code);return;
      case'coa-fold':{ev&&ev.stopPropagation();const k=el.dataset.hdr,fs=foldSet();if(fs.has(k))fs.delete(k);else fs.add(k);foldSave();renderAll();return;}
      case'coa-foldall':coaFoldAll(el.dataset.v==='collapse');return;
      case'coa-decl':ev&&ev.stopPropagation();toggleDecl(el.dataset.code);return;
      case'coa-new':openAccountForm(null);return;
      case'coa-edit':ev&&ev.stopPropagation();openAccountForm(el.dataset.code);return;
      case'coa-hist':ev&&ev.stopPropagation();openAccountHistory(el.dataset.code);return;
      case'coa-arch':ev&&ev.stopPropagation();U.coa.confirm=el.dataset.code;U.coa.err='';renderAll();return;
      case'coa-arch-no':U.coa.confirm=null;U.coa.err='';renderAll();return;
      case'coa-arch-go':{const c=el.dataset.code;
        try{ledgerArchiveAccount(c,'Archived from the chart of accounts');U.coa.confirm=null;U.coa.err='';toast(`${c} archived`);}
        catch(e){U.coa.err=archiveReason(errText(e));}renderAll();return;}
      case'coa-more':{ev&&ev.stopPropagation();const c=el.dataset.code,acc=accOf(c);
        openMenu(el,{title:`${c} · ${acc?acc.name:''}`,items:[{label:'Open ledger',icon:'file-text',onSelect:()=>openLedger(c)},{label:'Edit',icon:'pencil',onSelect:()=>openAccountForm(c)},...(acc&&!acc.archived?[{label:'Archive',icon:'archive',onSelect:()=>{U.coa.confirm=c;U.coa.err='';renderAll();}}]:[]),{label:'History',icon:'history',onSelect:()=>openAccountHistory(c)}]});return;}
      case'pyear':U.periods.year+=Number(el.dataset.d);renderAll();return;
      case'pclose':openCloseSheet(el.dataset.m);return;
      case'preopen':openReasonSheet(el.dataset.m,'reopen');return;
      case'punlock':openReasonSheet(el.dataset.m,'unlock');return;
      case'plock':try{ledgerLockPeriod(el.dataset.m);toast(`${mLab(el.dataset.m)} locked`);}catch(e){toast(errText(e));}renderAll();return;
      case'aview':openAuditView(el.dataset.i);return;
      case'ptab':{const p=tabPageOf(el.dataset.v);if(p&&viewOf(p)!==el.dataset.v)setTab(el.dataset.v);return;}
      case'xl':{const fn={bs:xlBS,pl:xlPL,tb:xlTB,journals:xlJournals,ledger:xlLedger,coa:xlCOA}[el.dataset.r];if(fn&&bookReady()){el.disabled=true;Promise.resolve(fn()).finally(()=>{el.disabled=false;});}return;}
    }
  }
  function onChange(el){
    const a=el.dataset.bk,p=el.dataset.p,f=p?st(p):null;
    switch(a){
      case'status':case'jkind':case'acc':case'entity':f[a]=el.value;if(p==='ledger')f.grp=null;resetPage(p);break;
      case'hid':f.hid=el.checked;break;
      case're':try{ledgerSetRetainedEarnings(el.value);toast(`Retained earnings: ${el.value}`);}catch(e){toast(errText(e));}break;
      default:return;
    }
    renderAll();
  }
  const CHANGE=new Set(['status','jkind','acc','entity','hid','re']);
  const INPUTS=new Set(['q','dfrom','dto','dasof','pkd']);
  const onPage=()=>PAGE_KEYS.includes(ACTIVE_TAB)||ACTIVE_TAB==='accounts';
  document.addEventListener('click',e=>{
    const el=e.target.closest&&e.target.closest('[data-bk]');if(!el||CHANGE.has(el.dataset.bk)||INPUTS.has(el.dataset.bk))return;
    if(el.disabled)return;
    if(!bookReady()&&!['retry','start'].includes(el.dataset.bk))return;
    act(el,e);
  });
  document.addEventListener('keydown',e=>{
    if(e.key!=='Enter'&&e.key!==' ')return;
    const el=e.target;if(!el||!el.matches||!el.matches('tr[data-bk]'))return;
    e.preventDefault();if(bookReady())act(el,e);
  });
  document.addEventListener('change',e=>{const el=e.target.closest&&e.target.closest('[data-bk]');if(el&&CHANGE.has(el.dataset.bk)&&onPage()&&bookReady())onChange(el);});
  let qT=null;
  document.addEventListener('input',e=>{
    const el=e.target;if(!el||!el.dataset)return;const a=el.dataset.bk;
    if(a==='pkd'){pkInput(el);return;}
    if(!onPage())return;
    if(a==='dfrom'||a==='dto'||a==='dasof'){pendInput(el);return;}
    if(a!=='q')return;
    const p=el.dataset.p,val=el.value;clearTimeout(qT);
    qT=setTimeout(()=>{st(p).q=val;resetPage(p);
      if(p==='journals'){jRefreshList();const ch=$('bkChips'),nc=chipsHTML('journals');if(ch)ch.outerHTML=nc||'<span id="bkChips" hidden></span>';else renderAll();return;}
      const pos=el.selectionStart;renderAll();const n=document.querySelector(`[data-bk="q"][data-p="${p}"]`);if(n){n.focus();try{n.setSelectionRange(pos,pos);}catch(_){}}},250);
  });
  // Enter in a typed date field = Show (the filter bar's, or a column-header picker's).
  document.addEventListener('keydown',e=>{const el=e.target;if(e.key==='Enter'&&el&&el.dataset&&el.dataset.bk==='pkd'){const b=el.closest('.bk-pick')&&el.closest('.bk-pick').querySelector('[data-bk="pkgo"]');if(b&&!b.disabled){e.preventDefault();pkGo(b);}return;}if(e.key!=='Enter'||!el||!el.dataset||!['dfrom','dto','dasof'].includes(el.dataset.bk)||!onPage())return;
    const b=document.querySelector(`button[data-bk="dshow"][data-p="${el.dataset.p}"]`);if(b&&!b.disabled){e.preventDefault();b.click();}});

  /* ── Shared pieces for other modules (Reported CALS, js/cals.js): docs/v2-interfaces.md "ETBooks" ── */
  window.ETBooks=Object.freeze({
    hdrPick,pickChip,registerPicker,openPicker,closePicker,
    groupRows,groupTree,xlTree,pairTDs,secRow,figureHTML,figureCell,checkHTML,checkCell,
    openLedger,openLedgerGroup,
    money,plain,chgHTML,xlReport,xlCmp,gateHTML,bookReady,accOf,nameOf,leavesOf,
    STMT_HELP,dates:Object.freeze({todayISO,addDays,mStart,mEnd,shiftKeepEnd,rangeFor,asOfFor,rangeLabel,dLong,dShort,dayLabel,validD}),
    presets:Object.freeze({range:RANGE_P,asOf:ASOF_P}),
  });

  /* ── Pages and hooks ── */
  registerPage({key:'coa',label:'Chart of accounts',icon:'list-tree',group:'books',order:10,needs:'books',render:renderCOA,afterRender:coaAfter});
  registerPage({key:'journals',label:'Entries',icon:'book-open',group:'books',order:20,needs:'books',render:renderEntries,afterRender:tabsAfter});
  registerPage({key:'bs',label:'Financial statements',short:'Statements',icon:'scale',group:'books',order:40,needs:'books',render:renderStatements,afterRender:tabsAfter});
  registerPage({key:'tb',label:'Trial balance',icon:'square-check',group:'books',order:60,needs:'books',render:renderTB});
  registerPage({key:'periods',label:'Periods',icon:'calendar-check',group:'books',order:70,needs:'books',render:renderPeriods});
  registerPage({key:'audit',label:'Audit trail',icon:'history',group:'books',order:80,needs:'books',render:renderAudit});
  // (v4.1) The Accounts page is merged into the chart, whose account detail has Open ledger, so
  // books.js no longer adds a Ledger link through the accountsExtraCol hook.
})();
