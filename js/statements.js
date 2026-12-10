/* ExpenseTrack v2 — Statements module.
   Owner: Statements builder (C). Adds no page itself (the Checks page, js/checks.js, draws what
   this module computes): it extends built-in pages through hooks —
   txnBadges(tx), cardsHistory(cards), accountsExtraCol(acc), homeComingUp() — and the
   'transactions' transform, and keeps STATE.stmtFix / STATE.cardMap (docs/v2-interfaces.md §3, §6).

   Two jobs:
   1. Corrected spending. Email-alert transactions are checked against the bank and card statements
      in the cash file (STATE.cash). A matched alert takes the statement's rupiah amount, a charge
      that is only on the statement is added, and an alert missing from a closed statement goes to a
      review list. Matching is recomputed from the data every time (it is deterministic); only the
      owner's decisions (undo a fix, exclude/keep an alert, card links, manual sources) are stored.
   2. Statement calendar: last statement, learned cycle day, expected next statement, card due date
      and amount, and late / due-soon / manual-download / only-when-used flags for every statement
      account. "Expected" is arrival-aware: a statement is dated at its period end but reaches the
      owner a few days later (learned from `receivedAt`, else a default lag per kind).

   Loaded by index.html after the core script, in this fixed order: books, home, statements,
   extras. Everything here runs in the page's global scope, so keep it inside the function below
   and put only deliberate cross-module helpers on window (ETStatements). Contract:
   docs/v2-interfaces.md. No personal data in this file: the repo is public. */
(function(){
  'use strict';

  /* ── Dates (ISO 'YYYY-MM-DD' strings; day numbers are UTC so time zones never shift a day) ── */
  const DAY=86400000;
  const pad=n=>String(n).padStart(2,'0');
  const isoOf=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const todayISO=()=>isoOf(new Date());
  const ymd=iso=>String(iso).slice(0,10).split('-').map(Number);
  const dn=iso=>{const[y,m,d]=ymd(iso);return Math.round(Date.UTC(y,m-1,d)/DAY);};
  const isoFromDn=n=>{const d=new Date(n*DAY);return`${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())}`;};
  const addDays=(iso,n)=>isoFromDn(dn(iso)+n);
  const dim=(y,m)=>new Date(Date.UTC(y,m,0)).getUTCDate();           // days in month m (1-12)
  function addMonths(iso,k){const[y,m,d]=ymd(iso);const t=(y*12+(m-1))+k,Y=Math.floor(t/12),M=t%12+1;return`${Y}-${pad(M)}-${pad(Math.min(d,dim(Y,M)))}`;}
  const txISO=t=>{const d=txDateOf(t);return isNaN(d.getTime())?null:isoOf(d);};
  const dayLabel=iso=>iso?fmtDay(new Date(iso+'T00:00:00')):'—';
  const cmp=(a,b)=>a<b?-1:a>b?1:0;

  /* ── Statement arrival constants (the only place they live; see "Arrival-aware expected date") ── */
  const LAG_DEFAULT={bank:7,card:1,other:3};     // days from statement date to arrival; bank = account dated on a month end
  const LATE_GRACE=3, WINDOW_PERIODS=6, LAG_MAX=45;

  const live=v=>!!v&&typeof v==='object'&&!v.deleted;
  const gross=t=>t.splitInfo?t.splitInfo.originalAmount:t.amount;
  const isFX=t=>!!(t.currency&&t.currency!=='IDR');
  const typeOf=l=>typeof cashType==='function'?cashType(l):l.type;
  const groupOf=ty=>typeof cashMeta==='function'?cashMeta(ty).g:'out';

  /* ── Which statement account an email bank belongs to ──
     Auto: same bank name and kind (card alerts ↔ card statements, debit alerts ↔ bank accounts),
     rupiah only. STATE.cardMap[bank] overrides it: an account id, or '' for "not linked". */
  const BANK_KIND={'Maybank':'card','OCBC CC':'card','BCA':'account','OCBC':'account'};
  const kindOfBank=b=>BANK_KIND[b]||(/\bcc$/i.test(b)?'card':'account');
  const norm=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const bankBase=b=>norm(String(b).replace(/\s*cc$/i,''));
  const accBase=a=>norm(String(a.id).split(':')[0].replace(/-(cc|account)$/i,''));
  function autoCandidates(bank,accounts){
    const k=kindOfBank(bank),b=bankBase(bank);
    return accounts.filter(a=>(a.kind||'account')===k&&(a.currency||'IDR')==='IDR'&&accBase(a)===b).map(a=>a.id).sort();
  }
  function linkFor(bank,accounts,cardMap){
    const m=(cardMap||{})[bank],c=autoCandidates(bank,accounts);
    if(m==='')return{link:null,auto:c,set:true};
    if(typeof m==='string'&&accounts.some(a=>a.id===m))return{link:m,auto:c,set:true};
    return{link:c.length===1?c[0]:null,auto:c,set:false,ambiguous:c.length>1};
  }

  // Email rows that take part: parsed card/debit alerts (not billing reminders, app notices or
  // manual entries) with a rupiah amount, or a foreign-currency alert.
  function eligible(t){
    return!!t&&!!t.id&&!t.stmtAdded&&t.type==='transaction'&&!!t.bank&&t.bank!=='Manual'&&!t.manual
      &&(isFX(t)?(t.amountOrig>0||gross(t)>0):(gross(t)||0)>0);
  }
  // A number in the statement line's text equal to the alert's foreign amount (for an FX alert
  // that has no rupiah estimate yet).
  function descHasAmount(desc,orig){
    if(!(orig>0))return false;
    for(const raw of String(desc||'').match(/\d[\d.,]*/g)||[]){
      let s=raw.replace(/[.,]$/,'');const i=Math.max(s.lastIndexOf('.'),s.lastIndexOf(','));
      if(i>=0&&s.length-i-1===2)s=s.slice(0,i).replace(/[.,]/g,'')+'.'+s.slice(i+1);else s=s.replace(/[.,]/g,'');
      if(Math.abs(parseFloat(s)-orig)<0.005)return true;
    }
    return false;
  }
  // null = not a candidate; otherwise the relative amount gap (0 = exact).
  function amountGap(t,x){
    if(!isFX(t))return Math.round(gross(t)||0)===Math.round(x.amt)?0:null;
    const est=gross(t);
    if(est>0){const g=Math.abs(x.amt-est)/x.amt;return g<=0.03?g:null;}
    return descHasAmount(x.l.desc,t.amountOrig)?0:null;
  }
  // Statement lines that count as spending when no alert matches them: money out, not a refund,
  // card payment, own transfer or investment (cash types, so the owner's re-tags apply).
  function chargeLine(l){const ty=typeOf(l);return l.amount<0&&ty!=='refund'&&groupOf(ty)==='out';}

  function periodsOf(cash,today){
    const per={};
    const sts=[...(cash.statements||[])].sort((a,b)=>cmp(a.date,b.date)||cmp(String(a.id),String(b.id)));
    for(const s of sts){
      const list=per[s.account]||(per[s.account]=[]),prev=list[list.length-1];
      const start=s.periodStart||(prev?addDays(prev.end,1):addDays(addMonths(s.date,-1),1));
      list.push({id:s.id||(s.account+'|'+s.date),account:s.account,start,end:s.date,s,closed:s.date<=today});
    }
    return per;
  }

  /* ── Reconcile: pure over (transactions, cash, decisions); returns what apply() changes ── */
  function reconcile(txns,o){
    o=o||{};
    const cash=o.cash,fix=o.fix||{},cardMap=o.cardMap||{},today=o.today||todayISO(),hs=o.historyStart||'0000-00-00';
    const R={today,banks:[],links:{},auto:{},ambiguous:{},setLinks:{},accounts:[],stmts:{},matches:[],added:[],review:[]};
    if(!cash||!Array.isArray(cash.accounts)||!Array.isArray(cash.statements))return R;
    const accounts=cash.accounts,accById=new Map(accounts.map(a=>[a.id,a]));
    const per=periodsOf(cash,today);
    const periodOf=(acc,iso)=>(per[acc]||[]).find(p=>p.start<=iso&&iso<=p.end)||null;
    const elig=(txns||[]).filter(eligible);
    R.banks=[...new Set(elig.map(t=>t.bank))].sort();
    const banksOf={};
    for(const b of R.banks){
      const L=linkFor(b,accounts,cardMap);
      R.links[b]=L.link;R.auto[b]=L.auto;R.setLinks[b]=L.set;if(L.ambiguous)R.ambiguous[b]=L.auto;
      if(L.link)(banksOf[L.link]||(banksOf[L.link]=[])).push(b);
    }
    const linesBy={};for(const l of cash.txns||[])(linesBy[l.account]||(linesBy[l.account]=[])).push(l);
    // Matched by hand (Checks › Match…, fix.pair[lineId] = {key}): honoured first, whatever the date
    // gap or amount difference, so neither side is matched again, added or reviewed. The first live
    // pair by date of decision wins; a later one on the same transaction, or one whose line or
    // transaction is gone (or deleted), is ignored and stays in the state. A typed-in spending
    // entry (manual) is matchable only this way.
    const hidden=o.hidden instanceof Set?o.hidden:new Set(o.hidden||[]);
    const PT=new Set(),PL=new Set();
    {
      const pairable=t=>!!t&&!!t.id&&!hidden.has(t.id)&&(eligible(t)||(!!t.manual&&!t.stmtAdded&&t.type==='transaction'&&(gross(t)||0)>0));
      const lineById=new Map((cash.txns||[]).filter(l=>l&&l.id).map(l=>[l.id,l])),txById=new Map((txns||[]).filter(t=>t&&t.id).map(t=>[t.id,t]));
      const ents=Object.entries(fix.pair||{}).filter(([,v])=>live(v)&&v.key).sort((a,b)=>cmp(String(a[1].at||''),String(b[1].at||''))||cmp(a[0],b[0]));
      for(const[lid,v]of ents){
        const l=lineById.get(lid),t=txById.get(v.key);
        if(!l||!pairable(t)||PT.has(t.id)||PL.has(lid)||!(l.amount<0)||(l.currency||'IDR')!=='IDR'||l.date<hs||!accById.has(l.account))continue;
        PT.add(t.id);PL.add(lid);
        const p=periodOf(l.account,l.date),mv=(fix.match||{})[t.id];
        R.matches.push({key:t.id,t,line:l,stmtId:p?p.id:null,account:l.account,amount:-l.amount,orig:gross(t),off:live(mv)&&!!mv.off&&mv.line===lid,manual:true});
      }
    }
    for(const accId of Object.keys(banksOf).sort()){
      const acc=accById.get(accId),card=acc.kind==='card',banks=banksOf[accId],P=per[accId]||[];
      if(!P.length)continue;
      R.accounts.push(accId);
      for(const p of P)if(p.end>=hs)R.stmts[p.id]={id:p.id,account:accId,label:acc.label||accId,kind:acc.kind||'account',
        start:p.start,end:p.end,closed:p.closed,dueDate:p.s.dueDate||null,minPayment:p.s.minPayment!=null?p.s.minPayment:null,
        closing:p.s.closing,charges:0,before:0,after:0,fixes:0,diffs:0,matched:0,exact:0,pending:0};
      // Transfers are never card charges (e.g. app transfers parsed from the same bank's mail).
      const E=elig.filter(t=>banks.includes(t.bank)&&!(card&&t.category==='Transfer')).map(t=>({t,key:t.id,iso:txISO(t)})).filter(e=>e.iso);
      const L=(linesBy[accId]||[]).filter(l=>l.amount<0&&(l.currency||'IDR')==='IDR'&&l.date>=hs)
        .map(l=>({l,p:periodOf(accId,l.date),amt:-l.amount,d:dn(l.date)})).filter(x=>x.p);
      const Lby=new Map(L.map(x=>[x.l.id,x])),Eby=new Map(E.map(e=>[e.key,e]));
      const usedE=new Set(PT),usedL=new Set(PL);
      // An undone fix keeps its pair, so the line is neither re-matched nor added.
      for(const[key,v]of Object.entries(fix.match||{}).sort((a,b)=>cmp(a[0],b[0]))){
        if(!live(v)||!v.off)continue;const e=Eby.get(key),x=Lby.get(v.line);
        if(!e||!x||usedE.has(key)||usedL.has(x.l.id))continue;
        usedE.add(key);usedL.add(x.l.id);R.matches.push({key,t:e.t,line:x.l,stmtId:x.p.id,account:accId,amount:x.amt,orig:gross(e.t),off:true});
      }
      const byDay=new Map();for(const x of L){if(usedL.has(x.l.id))continue;(byDay.get(x.d)||byDay.set(x.d,[]).get(x.d)).push(x);}
      const pairs=[];
      for(const e of E){
        if(usedE.has(e.key))continue;const ed=dn(e.iso);
        for(let d=ed-3;d<=ed+3;d++)for(const x of byDay.get(d)||[]){const g=amountGap(e.t,x);if(g!=null)pairs.push({e,x,gap:Math.abs(ed-d),g});}
      }
      // One-to-one, greedy: smallest date gap first, then amount gap, then ids (deterministic).
      pairs.sort((a,b)=>a.gap-b.gap||a.g-b.g||cmp(a.e.key,b.e.key)||cmp(a.x.l.id,b.x.l.id));
      for(const p of pairs){
        if(usedE.has(p.e.key)||usedL.has(p.x.l.id))continue;usedE.add(p.e.key);usedL.add(p.x.l.id);
        R.matches.push({key:p.e.key,t:p.e.t,line:p.x.l,stmtId:p.x.p.id,account:accId,amount:p.x.amt,orig:gross(p.e.t),off:false});
      }
      // Alerts missing from a closed statement. An alert in the last 3 days of the newest closed
      // statement may still post on the next one, so it waits for that statement.
      const closed=P.filter(p=>p.closed),lastClosed=closed.length?closed[closed.length-1]:null;
      for(const e of E){
        if(usedE.has(e.key)||!lastClosed||e.iso<P[0].start||e.iso<hs||dn(e.iso)+3>dn(lastClosed.end))continue;
        const p=periodOf(accId,e.iso),dv=(fix.review||{})[e.key];
        R.review.push({key:e.key,t:e.t,account:accId,stmtId:(p||lastClosed).id,orig:gross(e.t),decision:live(dv)&&(dv.decision==='exclude'||dv.decision==='keep')?dv.decision:null});
      }
      // Charges only on the statement.
      for(const x of L){
        if(usedL.has(x.l.id)||!x.p.closed||!chargeLine(x.l))continue;
        const av=(fix.added||{})[x.l.id];
        R.added.push({line:x.l,stmtId:x.p.id,account:accId,bank:banks[0],amount:x.amt,type:typeOf(x.l),excluded:!!(live(av)&&av.excluded)});
      }
      // Per statement: the statement's charges against the alerts, before and after the fixes.
      for(const x of L){const st=R.stmts[x.p.id];if(st&&(usedL.has(x.l.id)||chargeLine(x.l)))st.charges+=x.amt;}
    }
    // Lines the owner added to spending by hand (Checks › Lines to sort, fix.sort[line] = {as:'spend'}):
    // a rupiah charge on any account that no alert matched and the rule above did not add. stmtId is
    // the line's statement period when it has one (R.stmts only holds linked accounts' periods).
    {
      const taken=new Set();for(const m of R.matches)taken.add(m.line.id);for(const a of R.added)taken.add(a.line.id);
      for(const l of cash.txns||[]){
        const sv=l&&(fix.sort||{})[l.id];
        if(!live(sv)||sv.as!=='spend'||taken.has(l.id)||(l.currency||'IDR')!=='IDR'||l.date<hs||!chargeLine(l))continue;
        const acc=accById.get(l.account),p=periodOf(l.account,l.date);taken.add(l.id);
        R.added.push({line:l,stmtId:p?p.id:null,account:l.account,bank:(banksOf[l.account]||[])[0]||(acc&&acc.label)||String(l.account),
          amount:-l.amount,type:typeOf(l),excluded:false,manual:true});
      }
    }
    for(const m of R.matches){
      const st=R.stmts[m.stmtId];if(!st)continue;const o0=m.orig||0,same=Math.round(o0)===Math.round(m.amount);
      st.matched++;st.before+=o0;
      if(m.off){st.after+=o0;if(!same)st.diffs++;}
      else{st.after+=m.t.splitInfo?o0:m.amount;if(same)st.exact++;else st.fixes++;}
    }
    for(const a of R.added){const st=R.stmts[a.stmtId];if(!st)continue;if(a.excluded)st.diffs++;else{st.after+=a.amount;st.fixes++;}}
    for(const r of R.review){
      const st=R.stmts[r.stmtId];if(!st)continue;const o0=r.orig||0;st.before+=o0;
      if(r.decision==='exclude')st.fixes++;else{st.after+=o0;st.diffs++;if(!r.decision)st.pending++;}
    }
    for(const st of Object.values(R.stmts)){
      if(!st.diffs&&Math.round(st.after)!==Math.round(st.charges))st.diffs=1;   // e.g. a split row matched
      st.status=st.diffs?'diff':'reconciled';
    }
    return R;
  }

  /* ── Apply / strip. Corrections live on the transaction objects (tx.stmt keeps the original).
     The cache never holds them (core saveCache runs unapply on a copy of every row), but a re-run
     on the live list after a decision does, so every run first strips the previous run's changes. ── */
  // One row back to the alert as it was before apply(): null for an added row. Changes `t` itself.
  function unapply(t){
    if(!t||t.stmtAdded)return null;
    const s=t.stmt;
    if(s){if(Object.prototype.hasOwnProperty.call(s,'set')&&t.amount===s.set)t.amount=s.orig;delete t.stmt;}
    return t;
  }
  function strip(list){return(list||[]).map(unapply).filter(Boolean);}
  function addedTx(a){
    const l=a.line,name=String(l.counterparty||l.desc||'Statement charge').replace(/\s+/g,' ').trim(),at=l.date+'T12:00:00';
    const clean=typeof cleanMerchant==='function'?cleanMerchant(name):name;
    return{id:'stmt:'+l.id,merchantRaw:String(l.desc||name),merchantClean:clean,
      category:a.type==='transfer-out'?'Transfer':(typeof categorize==='function'?categorize(l.counterparty||l.desc):'Others'),
      bank:a.bank,amount:a.amount,amountStr:'IDR '+fmtNum(a.amount),status:'Approved',txDate:at,msgDate:at,type:'transaction',
      stmtAdded:true,stmt:{kind:'added',line:l.id,stmtId:a.stmtId,account:a.account,cashType:a.type}};
  }
  function apply(R,txns){
    for(const m of R.matches){
      const t=m.t;
      if(m.off){t.stmt={kind:'off',line:m.line.id,stmtId:m.stmtId,account:m.account,stmtAmount:m.amount};continue;}
      const orig=t.amount,set=t.splitInfo?orig:m.amount;
      t.stmt={kind:'match',line:m.line.id,stmtId:m.stmtId,account:m.account,stmtAmount:m.amount,orig,set};t.amount=set;
    }
    for(const r of R.review){
      const t=r.t;
      if(r.decision==='exclude'){t.stmt={kind:'excluded',stmtId:r.stmtId,account:r.account,orig:t.amount,set:0};t.amount=0;}
      else t.stmt={kind:r.decision==='keep'?'kept':'review',stmtId:r.stmtId,account:r.account};
    }
    const add=R.added.filter(a=>!a.excluded).map(addedTx);
    // The owner's own rules and edits apply to added rows exactly as to email rows (keyed by id).
    for(const fn of['applyDateCategoryRules','applyMerchantCats','applyCatOverrides','applySubDecisions','applyNotes','applyMerchantAutoNotes','applyTxEdits','applySplits'])
      if(typeof window[fn]==='function')try{window[fn](add);}catch(e){console.error('Statements: '+fn+' failed',e);}
    return txns.concat(add);
  }

  let LAST=reconcile([],{}),SIG=null,SORT=null;   // SORT: the Checks page's lists, rebuilt on every render
  const hiddenSet=()=>{try{return typeof getHidden==='function'?getHidden():new Set();}catch(_){return new Set();}};
  const manualList=()=>(STATE.manualTxns||[]).filter(t=>t&&t.id);
  const opts=()=>({cash:CM(),fix:STATE.stmtFix||{},cardMap:STATE.cardMap||{},today:todayISO(),historyStart:typeof HISTORY_START==='string'?HISTORY_START:'',hidden:hiddenSet()});
  const sig=()=>{const c=CM();return[c?`${c.generatedAt}#${(c.txns||[]).length}#${(c.statements||[]).length}`:'',
    JSON.stringify(STATE.stmtFix||{}),JSON.stringify(STATE.cardMap||{}),JSON.stringify(STATE.cashTypeOverrides||{}),
    JSON.stringify(STATE.cashPayerRules||{}),todayISO(),hiddenSet().size,manualList().length].join('|');};
  // A typed-in entry matched by hand runs through here as a copy (STATE.manualTxns itself is never
  // changed): the copy carries the statement amount, with the owner's category, note, edit and
  // split applied (they are stored by id). The copy leaves the list once the entry is unmatched,
  // deleted (hidden) or gone from the typed-in entries; a deleted typed-in row also leaves it, and
  // the cache is then saved again so it never keeps a deleted entry.
  const COPIES=new WeakSet(),OWN_RULES=['applyCatOverrides','applyNotes','applyTxEdits','applySplits'];
  let PURGE=false;
  function ownRules(rows){for(const fn of OWN_RULES)if(typeof window[fn]==='function')try{window[fn](rows);}catch(e){console.error('Statements: '+fn+' failed',e);}}
  const pairKeys=()=>new Set(Object.values((STATE.stmtFix||{}).pair||{}).filter(v=>live(v)&&v.key).map(v=>v.key));
  function run(list){
    const hidden=hiddenSet(),mids=new Set(manualList().map(m=>m.id)),keys=pairKeys();
    const base=strip(list).filter(t=>{
      if(!t||!t.manual||t.stmtAdded)return true;
      const drop=hidden.has(t.id)||(COPIES.has(t)&&(!mids.has(t.id)||!keys.has(t.id)));
      if(drop)PURGE=true;return!drop;});
    const have=new Set(base.map(t=>t&&t.id));
    if(keys.size)for(const m of manualList())if(keys.has(m.id)&&!have.has(m.id)&&!hidden.has(m.id)){const c={...m};COPIES.add(c);ownRules([c]);base.push(c);have.add(m.id);}
    LAST=reconcile(base,opts());const out=apply(LAST,base);SIG=sig();CAL=null;SORT=null;MODEL=null;return out;
  }

  registerTransform('transactions',run,unapply);

  // Re-run on the live lists after a decision, a new cash file, a re-tag or a merged Drive state.
  function refresh(){
    const hidden=getHidden();
    const raw=run(ALL_TRANSACTIONS_RAW);
    const added=raw.filter(t=>t.stmtAdded&&!hidden.has(t.id));
    ALL_TRANSACTIONS_RAW=raw;
    // A typed-in entry is shown once: as the transform's row when it has one (the matched copy, or a
    // cached row), else as the stored entry itself (back after Unmatch, with the owner's rules).
    const man=new Map(raw.filter(t=>t&&t.manual&&!t.stmtAdded).map(t=>[t.id,t])),orig=new Map(manualList().map(m=>[m.id,m])),seen=new Set(),out=[];
    for(const t of ALL_TRANSACTIONS){
      if(!t||t.stmtAdded)continue;
      if(!t.manual){out.push(t);continue;}
      if(hidden.has(t.id)||seen.has(t.id))continue;
      let r=man.get(t.id)||null;
      if(!r&&COPIES.has(t)){r=orig.get(t.id)||null;if(r)ownRules([r]);}
      if(!r&&!COPIES.has(t))r=t;
      if(r){seen.add(t.id);out.push(r);}
    }
    ALL_TRANSACTIONS=out.concat(added).sort(sortByDateDesc);
  }
  // Inputs can change without a reload (cash import, Drive merge), so check before each render.
  registerHook('beforeRender',()=>{
    if(DATA_READY&&SIG!==sig())refresh();
    if(DATA_READY&&PURGE){PURGE=false;if(typeof saveCache==='function')saveCache(ALL_TRANSACTIONS_RAW);}
  });

  /* ── Decisions (STATE.stmtFix; dated entries, removals are dated tombstones) ── */
  const fixMap=sub=>{const f=STATE.stmtFix||(STATE.stmtFix={});return f[sub]||(f[sub]={});};
  const stamp=()=>new Date().toISOString();
  function put(sub,key,val){fixMap(sub)[key]={...val,at:stamp()};}
  function snapshot(entries){return entries.map(([sub,key])=>[sub,key,fixMap(sub)[key]]);}
  function restore(snap){for(const[sub,key,v]of snap)put(sub,key,live(v)?{...v}:{deleted:true});commit();}
  function commit(msg,snap){
    scheduleDriveSave();refresh();renderAll();updateSheet();
    if(msg)toast(msg,snap?{action:'Undo',onAction:()=>restore(snap)}:undefined);
  }
  const findMatch=key=>LAST.matches.find(m=>m.key===key);
  /* Checks start date (owner 2026-11-18: "ignore everything until October, assume clean"). The
     owner's own date lives in STATE.stmtFix.cfg.from = {date, at} (private, dated, merged like the
     other fixes). It only narrows what the Checks page lists and counts (and the "Check" chip on
     rows): matching, added lines and spending totals before it are left exactly as they are. */
  const ISO_DAY=/^\d{4}-\d{2}-\d{2}$/;
  function checkFromSet(){const e=((STATE.stmtFix||{}).cfg||{}).from;return live(e)&&ISO_DAY.test(e.date||'')?e.date:'';}
  function checkFrom(){const hs=typeof HISTORY_START==='string'?HISTORY_START:'',f=checkFromSet();return f>hs?f:hs;}
  const beforeChecks=iso=>{const f=checkFromSet();return!!f&&!!iso&&iso<f;};
  function setCheckFrom(date){
    if(date&&!ISO_DAY.test(date))return false;
    const s=snapshot([['cfg','from']]);
    put('cfg','from',date?{date}:{deleted:true});
    commit(date?`Checks start from ${dayLabel(date)} · everything before counts as checked`:'Checks cover your whole history again',s);
    return true;
  }
  /* Accounts to check (owner 2026-12-10: Checks only for the accounts the owner picks). The ids live
     in STATE.stmtFix.cfg.accounts = {ids:[…], at} (private, dated, merged like the other fixes; never
     in this file). Unset or empty = every account. Like the start date it only narrows what the
     Checks page lists and counts, the "Check" chip, Match… and Ask Claude's Checks tools: matching,
     added lines and spending totals are left exactly as they are. */
  function checkAccSet(){const e=((STATE.stmtFix||{}).cfg||{}).accounts;return live(e)&&Array.isArray(e.ids)&&e.ids.length?new Set(e.ids.map(String)):null;}
  const checked=id=>{const s=checkAccSet();return!s||s.has(String(id));};
  // Every rupiah statement account the owner can pick from (banks first), with its tick.
  function checkAccChoices(){
    const c=CM(),s=checkAccSet();
    return[...((c&&c.accounts)||[])].filter(a=>a&&a.id&&(a.currency||'IDR')==='IDR')
      .sort((a,b)=>cmp((a.kind||'account')==='card'?1:0,(b.kind||'account')==='card'?1:0)||cmp(a.label||a.id,b.label||b.id))
      .map(a=>({id:a.id,label:a.label||a.id,kind:a.kind||'account',on:!s||s.has(String(a.id))}));
  }
  function setCheckAccounts(ids){
    const all=new Set(checkAccChoices().map(a=>String(a.id)));
    const list=[...new Set((ids||[]).map(String))].filter(id=>all.has(id));
    // Ticking every account is the same as no choice: stored as "all" so a new account shows up.
    const every=!list.length||list.length===all.size;
    const s=snapshot([['cfg','accounts']]);
    put('cfg','accounts',every?{deleted:true}:{ids:list});
    commit(every?'Checks cover every account again':`Checks now cover ${list.length===1?accLabel(list[0]):list.length+' accounts'}`,s);
    return true;
  }
  const API={
    undoMatch(key){const m=findMatch(key);if(!m)return;const s=snapshot([['match',key]]);
      put('match',key,{stmtId:m.stmtId,line:m.line.id,amount:m.amount,off:true});commit('Back to the alert amount',s);},
    redoMatch(key){const s=snapshot([['match',key]]);put('match',key,{deleted:true});commit('Statement amount used',s);},
    removeAdded(id){const a=LAST.added.find(x=>x.line.id===id);if(!a)return;
      // A line the owner added by hand goes back to Lines to sort: its decision is taken off.
      if(a.manual){const s=snapshot([['sort',id]]);put('sort',id,{deleted:true});commit('Removed from your spending · back in Lines to sort',s);return;}
      const s=snapshot([['added',id]]);
      put('added',id,{stmtId:a.stmtId,excluded:true});commit('Removed from your spending',s);},
    restoreAdded(id){const s=snapshot([['added',id]]);put('added',id,{deleted:true});commit('Added back from the statement',s);},
    decide(key,decision){const s=snapshot([['review',key]]);
      if(decision==='exclude'||decision==='keep')put('review',key,{decision});else put('review',key,{deleted:true});
      commit(decision==='exclude'?'Excluded from your totals':decision==='keep'?'Kept in your totals':'Back in the review list',s);},
    undoAll(stmtId){
      const ms=LAST.matches.filter(m=>m.stmtId===stmtId&&!m.off&&Math.round(m.orig||0)!==Math.round(m.amount));
      const as=LAST.added.filter(a=>a.stmtId===stmtId&&!a.excluded),rs=LAST.review.filter(r=>r.stmtId===stmtId&&r.decision==='exclude');
      if(!ms.length&&!as.length&&!rs.length)return;
      const s=snapshot([...ms.map(m=>['match',m.key]),...as.map(a=>[a.manual?'sort':'added',a.line.id]),...rs.map(r=>['review',r.key])]);
      for(const m of ms)put('match',m.key,{stmtId:m.stmtId,line:m.line.id,amount:m.amount,off:true});
      for(const a of as)if(a.manual)put('sort',a.line.id,{deleted:true});else put('added',a.line.id,{stmtId:a.stmtId,excluded:true});
      for(const r of rs)put('review',r.key,{deleted:true});
      commit('Fixes for this statement undone',s);},
    reapplyAll(stmtId){
      const ms=LAST.matches.filter(m=>m.stmtId===stmtId&&m.off),as=LAST.added.filter(a=>a.stmtId===stmtId&&a.excluded);
      if(!ms.length&&!as.length)return;
      const s=snapshot([...ms.map(m=>['match',m.key]),...as.map(a=>['added',a.line.id])]);
      for(const m of ms)put('match',m.key,{deleted:true});for(const a of as)put('added',a.line.id,{deleted:true});
      commit('Statement fixes applied again',s);},
    setLink(bank,v){STATE.cardMap=STATE.cardMap||{};STATE.cardMap[bank]=v==='__none'?'':v;
      commit(v==='__none'?`${bank} alerts are no longer checked against a statement`:`${bank} alerts now checked against ${accLabel(v)}`);},
    setManual(id,on){put('manual',id,on?{on:true}:{deleted:true});commit(on?'Download reminder on':'Download reminder off');},
    setWhenUsed(id,on){put('whenUsed',id,on?{on:true}:{deleted:true});commit(on?'Marked as only sending a statement when used':'Back to a statement every month');},
    // Checks page (js/checks.js, UX §11.14): sort a statement line nothing accounts for yet.
    sortLine(id,as){return sortLines([id],as);},sortLines,unsortLine,sortPayer,unsortPayer,
    sortCandidates:()=>sortState().lines,checkCounts,checksModel:()=>checksModel(),payerCount,checkFrom:checkFromSet,setCheckFrom,
    checkAccounts:checkAccChoices,checkAccountsSet:()=>!!checkAccSet(),setCheckAccounts,
    // Match by hand (round 3): candidates for an item, and the pair / unpair actions.
    matchCandidates,matchWith,pairLine,unpair,matchIncome,unmatchIncome,
    openStmt,openCheck,
    // Ask Claude (js/assistant.js, docs/v5-assistant.md §4): the state of one line or alert, and one
    // decision written with no toast and no render (the change set saves and renders once).
    ai:{
      line:id=>aiLine(id),alert:key=>aiAlert(key),
      candidates:(kind,id)=>matchCandidates(kind,id,{all:true}),
      get:(sub,key)=>{const v=fixMap(sub)[key];return v?JSON.parse(JSON.stringify(v)):null;},
      put:(sub,key,val)=>{put(sub,key,val);return fixMap(sub)[key].at;},
      reset:(sub,key,prev)=>{put(sub,key,live(prev)?{...prev}:{deleted:true});},
      accLabel:id=>accLabel(id),
    },
    // For tests and other modules (read-only).
    reconcile,strip,unapply,apply,calendar,linkFor,calendarRows:()=>calRows(),cycleDay,expectedNext,comingUp,LAG_DEFAULT,LATE_GRACE,WINDOW_PERIODS,last:()=>LAST,refresh,
  };
  window.ETStatements=API;

  const accLabel=id=>{const c=CM(),a=c&&c.accounts.find(x=>x.id===id);return a?(a.label||a.id):String(id||'');};

  /* ── Lines to sort (Checks page, UX §11.14) ──
     A statement line is listed when it is rupiah, inside the sync period, on a bank account (card
     lines are the matching engine's), typed money in or money out, and nothing accounts for it:
       money out: not matched to an alert, not added from the statement (removed ones included),
                  in no draft or posted journal (spFind → ledgerFindSpending), not sorted by the owner;
       money in:  not linked to an income entry (incLinks), in no journal, not sorted by the owner.
     Decisions live in STATE.stmtFix.sort {lineId:{as:'spend'|'ignore'|'own'}} and .sortPayer
     {payerKey:{as:'ignore'|'own'}} (dated entries, removals are tombstones, like every stmtFix
     entry). 'spend' is read by reconcile(); 'own' only remembers that the "Between my accounts"
     tag (STATE.cashTypeOverrides / cashPayerRules, the Cash movements mechanism) was set here. ── */
  registerHook('beforeRender',()=>{SORT=null;MODEL=null;});
  const payerKey=l=>typeof cashPayerKey==='function'?cashPayerKey(l):'';
  // The accounts whose lines the owner sorts by hand: present in the statement file, not a card,
  // in rupiah. Shared by the listing (sortState) and the sheet (checksModel), so the counts and the
  // sheets always hold the same lines.
  function sortAccounts(c){const m=new Map();for(const a of(c&&c.accounts)||[])if(a&&a.id&&(a.kind||'account')!=='card'&&(a.currency||'IDR')==='IDR'&&checked(a.id))m.set(a.id,a);return m;}
  function sortState(){
    if(SORT)return SORT;
    const out={lines:[],sorted:[]},c=CM();
    if(!c||!Array.isArray(c.txns)||typeof DATA_READY==='undefined'||!DATA_READY)return out;
    const hs=checkFrom(),fix=STATE.stmtFix||{},S=fix.sort||{},SP=fix.sortPayer||{};
    const own=sortAccounts(c);
    const taken=new Set();for(const m of LAST.matches)taken.add(m.line.id);for(const a of LAST.added)taken.add(a.line.id);
    let inc=new Set();
    try{if(typeof incLinks==='function')inc=new Set(Object.values(incLinks()).map(t=>t.id));}catch(e){console.error('Statements: income links failed',e);}
    const inBook=(ref,id)=>typeof spFind==='function'&&!!spFind(ref,id);
    const ov=STATE.cashTypeOverrides||{},pr=STATE.cashPayerRules||{};
    for(const l of c.txns){
      if(!l||!l.id||(l.currency||'IDR')!=='IDR'||!l.amount||(hs&&l.date<hs)||!own.has(l.account))continue;
      const ty=typeOf(l),g=groupOf(ty),d=live(S[l.id])?S[l.id]:null,key=payerKey(l),pd=key&&live(SP[key])?SP[key]:null;
      if(ty==='own-transfer'){
        // Listed under "Sorted by you" only when the tag was set from the Checks page.
        if(ov[l.id]==='own-transfer'){if(d&&d.as==='own')out.sorted.push({line:l,how:'own',payer:false});}
        else if(key&&pr[key]==='own-transfer'&&pd&&pd.as==='own')out.sorted.push({line:l,how:'own',payer:true});
        continue;
      }
      if(g!=='in'&&g!=='out')continue;
      if(l.amount<0?(taken.has(l.id)||inBook('spend:cash:'+l.id,l.id)):(inc.has(l.id)||inBook(null,l.id)))continue;
      if(d&&d.as==='ignore'){out.sorted.push({line:l,how:'ignore',payer:false});continue;}
      if(pd&&pd.as==='ignore'){out.sorted.push({line:l,how:'ignore',payer:true});continue;}
      out.lines.push(l);
    }
    const order=(a,b)=>cmp(b.date,a.date)||Math.abs(b.amount)-Math.abs(a.amount)||cmp(String(a.id),String(b.id));
    out.lines.sort(order);out.sorted.sort((a,b)=>order(a.line,b.line));
    return SORT=out;
  }
  function checkCounts(){const lines=sortState().lines.length,alerts=LAST.review.filter(r=>!r.decision&&!beforeChecks(txISO(r.t))&&checked(r.account)).length;return{lines,alerts,open:lines+alerts};}
  // How many statement lines share this line's payer (for "all n from this payer").
  function payerCount(id){const l=lineOf(id),k=l?payerKey(l):'',c=CM();return k&&c?(c.txns||[]).filter(t=>payerKey(t)===k).length:0;}

  /* ── The Checks sheet (UX §11.14): per statement account and period, one row per transaction with
     what the statement says and what the app has. Built from LAST (the matching), sortState (lines
     nothing accounts for), the book (spFind), income (incLinks / incList) and the owner's decisions.
     Rebuilt on every render (MODEL is cleared with SORT).
     Row: {kind:'line'|'alert'|'income', id, key, date, desc, sub, stmt (signed rupiah or null),
       app (signed rupiah or null), as (plain label), tone ('open'|'diff'|''), open (needs the owner),
       acts [...], line?, flow ('out'|'in'|null: which footer total it counts in)}.
     Footer per period: out {stmt, app, diff} (= R.stmts[id].charges / .after for a linked statement,
     ignored lines included), and for a bank account in; each {stmt, app, ign, diff}, diff = stmt − app − ign. ── */
  let MODEL=null;
  const monthEndIso=m=>{const[y,mo]=m.split('-').map(Number);return`${m}-${pad(dim(y,mo))}`;};
  const MON3=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const monthLbl=m=>`${MON3[+m.slice(5,7)-1]} ${m.slice(0,4)}`;
  function checksModel(){
    if(MODEL)return MODEL;
    const out={accounts:[],ambiguous:Object.keys(LAST.ambiguous||{}).filter(b=>!LAST.setLinks[b])},c=CM();
    if(!c||!Array.isArray(c.txns)||typeof DATA_READY==='undefined'||!DATA_READY)return out;
    const today=todayISO(),hs=checkFrom(),per=periodsOf(c,today),S=sortState();
    const open=new Set(S.lines.map(l=>l.id)),sorted=new Map(S.sorted.map(x=>[x.line.id,x]));
    const fix=STATE.stmtFix||{},SF=fix.sort||{},SP=fix.sortPayer||{};
    const matchBy=new Map(LAST.matches.map(m=>[m.line.id,m])),addedBy=new Map(LAST.added.map(a=>[a.line.id,a])),pairedKeys=new Set(LAST.matches.map(m=>m.key));
    let links={},incs=[];
    try{if(typeof incLinks==='function')links=incLinks();if(typeof incList==='function')incs=incList();}catch(e){console.error('Statements: income failed',e);}
    const incOfLine=new Map();for(const[id,t]of Object.entries(links)){const x=(STATE.income||{})[id];if(x&&t)incOfLine.set(t.id,x);}
    const linkedInc=new Set(Object.keys(links));
    const book=(ref,id)=>typeof spFind==='function'?spFind(ref,id):null;
    // Ignore decisions and payer rules apply only to lines on the accounts sortState covers (a payer
    // rule is keyed by payer, not account, so it must never reach a card line).
    const sortable=sortAccounts(c);
    const ignored=l=>{if(!sortable.has(l.account))return false;const d=SF[l.id],k=payerKey(l),p=k?SP[k]:null;return(live(d)&&d.as==='ignore')||(live(p)&&p.as==='ignore');};
    const accs=[...(c.accounts||[])].filter(a=>(a.currency||'IDR')==='IDR'&&checked(a.id))
      .sort((a,b)=>cmp((a.kind||'account')==='card'?1:0,(b.kind||'account')==='card'?1:0)||cmp(a.label||a.id,b.label||b.id));
    for(const a of accs){
      const card=(a.kind||'account')==='card',P=(per[a.id]||[]).filter(p=>!hs||p.end>=hs);
      const lines=c.txns.filter(l=>l&&l.id&&l.account===a.id&&(l.currency||'IDR')==='IDR'&&l.amount&&(!hs||l.date>=hs));
      if(!P.length&&!lines.length)continue;
      const periods=new Map();
      for(const p of P){const st=LAST.stmts[p.id];
        periods.set(p.id,{id:p.id,real:true,start:p.start,end:p.end,closed:p.closed,label:dayLabel(p.end),status:st?st.status:null,diffs:st?st.diffs:0,linked:!!st,rows:[]});}
      const periodFor=iso=>{const p=P.find(x=>x.start<=iso&&iso<=x.end);if(p)return periods.get(p.id);
        const m=iso.slice(0,7),id=a.id+'|month:'+m;
        if(!periods.has(id))periods.set(id,{id,real:false,start:m+'-01',end:monthEndIso(m),closed:monthEndIso(m)<today,label:monthLbl(m)+' · no statement',status:null,diffs:0,linked:false,rows:[]});
        return periods.get(id);};
      let bookAcc='';if(!card)try{bookAcc=(typeof meMapOf==='function'&&typeof W==='function'&&W()&&meMapOf(cashAcc(a.id)))||'';}catch(_){}
      for(const l of lines){
        const ty=typeOf(l),g=groupOf(ty),key=payerKey(l),name=String(l.counterparty||l.desc||'Statement line').replace(/\s+/g,' ').trim();
        const r={kind:'line',id:l.id,key:'line:'+l.id,date:l.date,desc:name,sub:l.counterparty&&l.desc&&l.counterparty!==l.desc?String(l.desc):'',stmt:l.amount,app:null,as:'',tone:'',open:false,acts:[],line:l,flow:null};
        const m=matchBy.get(l.id),ad=addedBy.get(l.id);
        if(l.amount<0&&(m||chargeLine(l)))r.flow='out';
        else if(!card&&l.amount>0&&(g==='in'||ty==='refund'))r.flow='in';
        // Ignored only when sortState counts it as sorted that way: a line already in the app
        // (matched, added, in the book, linked to income) is never ignored by a payer rule.
        r.ignored=ignored(l)&&(sorted.get(l.id)||{}).how==='ignore';
        if(m){
          const after=m.off||m.t.splitInfo?(m.orig||0):m.amount,same=Math.round(m.orig||0)===Math.round(m.amount);
          r.app=-after;r.as='Spending';r.sub=String(m.t.merchantClean||m.t.merchantRaw||'')+(same?'':` · ${m.t.manual?'entered':'alert'} ${m.orig?fmtIDR(m.orig):(m.t.amountStr||'no rupiah amount')}`);r.alert=m.key;
          if(!same){r.tone='diff';r.acts=[m.off?'useStmt':'undoMatch'];r.as=m.off?'Spending · alert amount':'Spending · amount corrected';}
          // Matched by hand: the label says so and Unmatch comes first.
          if(m.manual){r.as+=' · matched by you';r.acts=['unmatch',...r.acts];r.byHand=true;}
        }else if(ad){
          if(ad.excluded){r.as='Removed';r.acts=['addBack'];}
          else{r.app=-ad.amount;r.as=ad.manual?'Spending · added by you':'Added from statement';r.acts=['remove',...(book('spend:cash:'+l.id,l.id)?[]:['match'])];}
        }else if(open.has(l.id)){
          r.open=true;r.tone='open';r.as=ty==='refund'?'Not in yet · refund':'Not in yet';
          r.acts=[...(l.amount<0&&chargeLine(l)?['spend']:[]),...(l.amount>0&&g==='in'?['income']:[]),...(l.amount<0&&chargeLine(l)||l.amount>0&&g==='in'?['match']:[]),'own','ignore'];
          r.payer=key?payerCount(l.id):0;
        }else if(sorted.has(l.id)){
          const x=sorted.get(l.id);r.as=x.how==='own'?'Between my accounts':'Ignored';r.acts=[x.payer?'unsortPayer':'unsortLine'];r.byPayer=x.payer;
        }else{
          const j=book(l.amount<0?'spend:cash:'+l.id:null,l.id),inc=incOfLine.get(l.id);
          if(j){r.app=l.amount;r.as='Journal '+(j.number||'draft');}
          else if(inc){r.app=Math.round(inc.amount);r.as='Income';r.income=inc.id;
            if(inc.stmtMatch&&inc.stmtLine===l.id){r.as='Income · matched by you';r.acts=['unmatchIncome'];r.byHand=true;}}
          else if(ty==='own-transfer')r.as='Between my accounts';
          else if(ty==='card-payment')r.as='Card payment';
          else if(g==='invest')r.as='Investment';
          else if(card&&chargeLine(l))r.as='';   // set below, once the period is known
          else r.as=typeof cashMeta==='function'?cashMeta(ty).label:ty;
        }
        const lp=periodFor(l.date);
        if(r.as==='')r.as=lp.linked?'Statement still open':'Not checked · no alerts linked to this card';
        lp.rows.push(r);
      }
      for(const v of LAST.review.filter(x=>x.account===a.id&&!beforeChecks(txISO(x.t)))){
        const p=periods.get(v.stmtId)||periodFor(txISO(v.t)||v.t.txDate.slice(0,10));
        p.rows.push({kind:'alert',id:v.key,key:'alert:'+v.key,date:txISO(v.t),desc:String(v.t.merchantClean||v.t.merchantRaw||'—'),sub:String(v.t.bank||''),
          stmt:null,app:v.decision==='exclude'?null:-(v.orig||0),as:v.decision==='exclude'?'Excluded':v.decision==='keep'?'Spending · kept':'Spending',
          tone:v.decision?'':'open',open:!v.decision,acts:v.decision==='exclude'?['undoDecide']:v.decision==='keep'?['undoDecide','match']:['exclude','match','keep'],flow:v.decision==='exclude'?null:'out',amountStr:v.orig>0?'':String(v.t.amountStr||'')});
      }
      if(bookAcc)for(const x of incs){
        if(linkedInc.has(x.id)||x.account!==bookAcc||!(x.amount>0)||(hs&&x.date<hs))continue;
        periodFor(x.date).rows.push({kind:'income',id:x.id,key:'income:'+x.id,date:x.date,desc:String(x.payer||'Income'),sub:String(x.note||''),stmt:null,app:Math.round(x.amount),
          as:'Income',tone:'',open:false,acts:['match','openIncome'],flow:'in'});
      }
      // Spending typed in with Add transaction whose bank is linked to this account, not matched:
      // shown so it can be matched by hand; never open and outside the foot (the engine has none).
      for(const t of manualRows()){
        const iso=txISO(t);if(!iso||(hs&&iso<hs)||pairedKeys.has(t.id)||linkFor(t.bank,c.accounts,STATE.cardMap||{}).link!==a.id)continue;
        periodFor(iso).rows.push({kind:'manual',id:t.id,key:'manual:'+t.id,date:iso,desc:String(t.merchantClean||t.merchantRaw||'Spending'),sub:String(t.bank||''),
          stmt:null,app:-Math.round(gross(t)||0),as:'Spending · entered by you',tone:'',open:false,acts:['match'],flow:null});
      }
      const list=[...periods.values()].sort((x,y)=>cmp(y.end,x.end)||cmp(y.id,x.id));
      let accOpen=0;
      for(const p of list){
        p.rows.sort((x,y)=>cmp(x.date||'',y.date||'')||cmp(x.kind,y.kind)||cmp(x.id,y.id));
        p.open=p.rows.filter(r=>r.open).length;accOpen+=p.open;
        // stmt = what the statement says (the engine's charges for a linked statement, ignored lines
        // included); ign = the ignored lines on that side; diff = stmt − app − ign.
        const sum=(f,side,only)=>p.rows.filter(r=>r.flow===f&&(!only||r.ignored)).reduce((n,r)=>n+Math.abs(r[side]||0),0);
        const tot=f=>{const st=sum(f,'stmt'),ap=sum(f,'app'),ig=sum(f,'stmt',true);return{stmt:st,app:ap,ign:ig,diff:st-ap-ig};};
        p.out=tot('out');p.in=card?null:tot('in');
      }
      out.accounts.push({id:a.id,label:a.label||a.id,kind:a.kind||'account',open:accOpen,periods:list});
    }
    return MODEL=out;
  }
  const lineOf=id=>{const c=CM();return c&&(c.txns||[]).find(t=>t.id===id)||null;};
  // For Ask Claude: one statement line or one alert as the Checks page sees it.
  function aiLine(id){
    const l=lineOf(id);if(!l)return null;
    const S=sortState(),srt=S.sorted.find(x=>x.line.id===l.id),hs=checkFrom();
    return{id:l.id,date:l.date,amount:Math.round(l.amount),desc:lineName(l),account:l.account,accountLabel:accLabel(l.account),card:isCardAcc(l.account),
      checked:checked(l.account),before:!!(hs&&l.date<hs),open:S.lines.some(x=>x.id===l.id),charge:chargeLine(l),moneyIn:l.amount>0&&groupOf(typeOf(l))==='in',
      sorted:srt?srt.how:null,matched:LAST.matches.some(m=>m.line.id===l.id),added:LAST.added.some(a=>a.line.id===l.id&&!a.excluded)};
  }
  function aiAlert(key){
    const r=LAST.review.find(x=>x.key===key);if(!r)return null;
    return{key:r.key,account:r.account,accountLabel:accLabel(r.account),checked:checked(r.account),before:beforeChecks(txISO(r.t)),decision:r.decision||null,
      date:txISO(r.t),desc:String(r.t.merchantClean||r.t.merchantRaw||'—'),amount:Math.round(r.orig||0)};
  }
  // The re-tags (overrides, payer rules) are not stmtFix entries, so Undo puts them back by hand;
  // a reset is stored as null, never deleted, so it wins over the other device's older value.
  const tagSnap=(map,keys)=>keys.map(k=>[map,k,(STATE[map]||{})[k]||null]);
  function commitSort(msg,snap,tags){
    scheduleDriveSave();refresh();renderAll();updateSheet();
    toast(msg,{action:'Undo',onAction:()=>{for(const[map,k,v]of tags||[])(STATE[map]||(STATE[map]={}))[k]=v;restore(snap);}});
  }
  // as: 'spend' (money-out lines only) | 'ignore' | 'own' (= Between my accounts). One Undo for all.
  function sortLines(ids,as){
    if(!['spend','ignore','own'].includes(as))return 0;
    const ls=[...new Set(ids||[])].map(lineOf).filter(l=>l&&(as!=='spend'||chargeLine(l)));if(!ls.length)return 0;
    const snap=snapshot(ls.map(l=>['sort',l.id])),tags=as==='own'?tagSnap('cashTypeOverrides',ls.map(l=>l.id)):[];
    for(const l of ls){put('sort',l.id,{as});if(as==='own')(STATE.cashTypeOverrides||(STATE.cashTypeOverrides={}))[l.id]='own-transfer';}
    const n=ls.length,many=n>1;
    commitSort(as==='spend'?(many?`${n} lines added to your spending`:'Added to your spending')
      :as==='own'?(many?`${n} lines marked as between your accounts`:'Marked as between your accounts')
      :(many?`${n} lines ignored`:'Line ignored'),snap,tags);
    return n;
  }
  function unsortLine(id){
    const d=((STATE.stmtFix||{}).sort||{})[id];if(!live(d))return;
    const snap=snapshot([['sort',id]]),own=d.as==='own'&&(STATE.cashTypeOverrides||{})[id]==='own-transfer',tags=own?tagSnap('cashTypeOverrides',[id]):[];
    put('sort',id,{deleted:true});if(own)STATE.cashTypeOverrides[id]=null;
    commitSort('Back in Lines to sort',snap,tags);
  }
  // "Same for everything from this payer", from one of the payer's lines. as: 'ignore' | 'own'.
  function sortPayer(id,as){
    const l=lineOf(id),key=l?payerKey(l):'';if(!key||(as!=='ignore'&&as!=='own'))return;
    const snap=snapshot([['sortPayer',key]]),tags=as==='own'?tagSnap('cashPayerRules',[key]):[];
    put('sortPayer',key,{as});if(as==='own')(STATE.cashPayerRules||(STATE.cashPayerRules={}))[key]='own-transfer';
    commitSort(as==='own'?'Everything from this payer is now between your accounts':'Everything from this payer is now ignored',snap,tags);
  }
  function unsortPayer(id){
    const l=lineOf(id),key=l?payerKey(l):'',d=key?((STATE.stmtFix||{}).sortPayer||{})[key]:null;if(!live(d))return;
    const snap=snapshot([['sortPayer',key]]),own=d.as==='own'&&(STATE.cashPayerRules||{})[key]==='own-transfer',tags=own?tagSnap('cashPayerRules',[key]):[];
    put('sortPayer',key,{deleted:true});if(own)STATE.cashPayerRules[key]=null;
    commitSort('Payer rule removed · its lines are back in Lines to sort',snap,tags);
  }

  /* ── Match by hand (Checks › Match…, UX §11.14 round 3) ──
     A statement line paired with an entry the app already has. Money out: a line ↔ an e-mail alert
     or a typed-in spending entry, stored as STATE.stmtFix.pair[lineId] = {key: transaction id, at}
     (reconcile honours it first). Money in: a line ↔ an income entry, stored on the entry itself
     as its explicit stmtLine (incLinks honours it first) with stmtMatch = {at, prev: {stmtLine,
     unlinked}} so the row can say "matched by you" and Unmatch can put the earlier link back. ── */
  const MATCH_DAYS=10;
  function manualRows(){
    const h=hiddenSet(),m=new Map();
    for(const t of[...(ALL_TRANSACTIONS||[]),...(ALL_TRANSACTIONS_RAW||[]),...manualList()])
      if(t&&t.id&&t.manual&&!t.stmtAdded&&t.type==='transaction'&&!h.has(t.id)&&!m.has(t.id)&&(gross(t)||0)>0)m.set(t.id,t);
    return[...m.values()];
  }
  const alertRows=()=>{const h=hiddenSet();return(ALL_TRANSACTIONS_RAW||[]).filter(t=>eligible(t)&&!h.has(t.id));};
  const isCardAcc=id=>{const c=CM(),a=c&&(c.accounts||[]).find(x=>x.id===id);return!!a&&(a.kind||'account')==='card';};
  const bookAccOf=id=>{try{return(typeof W==='function'&&W()&&typeof meMapOf==='function'&&meMapOf(cashAcc(id)))||'';}catch(_){return'';}};
  const lineName=l=>String(l.counterparty||l.desc||'Statement line').replace(/\s+/g,' ').trim();
  // What is open on each side right now (one pass, rebuilt per call: the sheet is small).
  function matchState(){
    const c=CM(),hs=checkFrom(),S=sortState();
    const open=new Set(S.lines.map(l=>l.id)),added=new Map(LAST.added.map(a=>[a.line.id,a]));
    const mLines=new Set(LAST.matches.map(m=>m.line.id)),mKeys=new Set(LAST.matches.map(m=>m.key));
    const excl=new Set(LAST.review.filter(r=>r.decision==='exclude').map(r=>r.key));
    const accs=new Set(((c&&c.accounts)||[]).map(a=>a.id).filter(checked));
    let links={};try{if(typeof incLinks==='function')links=incLinks();}catch(_){}
    const inBook=l=>typeof spFind==='function'&&!!spFind(l.amount<0?'spend:cash:'+l.id:null,l.id);
    // A money-out line nothing else accounts for: open, or added (from the statement or by you; the
    // match replaces that), or a card charge on a statement still open. Never one in a journal.
    const freeOut=l=>!!l&&l.amount<0&&(l.currency||'IDR')==='IDR'&&!(hs&&l.date<hs)&&accs.has(l.account)&&!mLines.has(l.id)&&chargeLine(l)&&!inBook(l)
      &&(open.has(l.id)||(added.has(l.id)&&!added.get(l.id).excluded)||(isCardAcc(l.account)&&!added.has(l.id)));
    const freeIn=l=>!!l&&l.amount>0&&open.has(l.id)&&groupOf(typeOf(l))==='in';
    return{c,hs,links,linkedInc:new Set(Object.keys(links)),mKeys,excl,freeOut,freeIn};
  }
  function itemOf(kind,id,X){
    const c=X.c;if(!c)return null;
    if(kind==='line'){const l=lineOf(id);if(!l||!(l.amount<0?X.freeOut(l):X.freeIn(l)))return null;
      return{kind,id,date:l.date,desc:lineName(l),sub:accLabel(l.account),amount:l.amount,account:l.account,out:l.amount<0};}
    if(kind==='alert'){const t=alertRows().find(x=>x.id===id),link=t&&linkFor(t.bank,c.accounts,STATE.cardMap||{}).link;
      if(!t||!link||!checked(link)||X.mKeys.has(id)||X.excl.has(id))return null;
      return{kind,id,date:txISO(t),desc:String(t.merchantClean||t.merchantRaw||'—'),sub:`${t.bank} · ${accLabel(link)}`,amount:-(gross(t)||0),account:link,out:true};}
    if(kind==='manual'){const t=manualRows().find(x=>x.id===id);if(!t||X.mKeys.has(id))return null;
      return{kind,id,date:txISO(t),desc:String(t.merchantClean||t.merchantRaw||'Spending'),sub:`Entered by you · ${t.manualBank||t.bank||''}`,amount:-(gross(t)||0),account:null,out:true};}
    if(kind==='income'){const x=(STATE.income||{})[id];if(!x||x.deleted||!(x.amount>0)||X.linkedInc.has(id))return null;
      return{kind,id,date:x.date,desc:String(x.payer||'Income'),sub:'Income'+(x.note?' · '+x.note:''),amount:Math.round(x.amount),account:null,book:x.account,out:false};}
    return null;
  }
  // The item's statement period (or calendar month when it has no statement or no account).
  function rangeOf(acc,iso){
    const c=CM(),P=acc&&c?(periodsOf(c,todayISO())[acc]||[]):[],p=P.find(x=>x.start<=iso&&iso<=x.end);
    if(p)return{start:p.start,end:p.end};const m=String(iso).slice(0,7);return{start:m+'-01',end:monthEndIso(m)};
  }
  /* Candidates from the other side for one item: {item, list, more, title} or null when the item
     cannot be matched (gone, or already accounted for). o = {all, q}: all widens the ±10 days to
     the item's whole statement period; q filters by text and amount. Best first: closest amount,
     then closest date. Each candidate: {kind, id, date, desc, sub, amount (signed), dAmt, dDays}. */
  function matchCandidates(kind,id,o){
    o=o||{};const X=matchState(),it=itemOf(kind,id,X);if(!it||!it.date)return null;const c=X.c;
    let pool=[];
    if(kind==='line'&&it.out){
      for(const t of alertRows())if(!X.mKeys.has(t.id)&&!X.excl.has(t.id)&&linkFor(t.bank,c.accounts,STATE.cardMap||{}).link===it.account){const d=txISO(t);if(d)pool.push({kind:'alert',id:t.id,date:d,desc:String(t.merchantClean||t.merchantRaw||'—'),sub:String(t.bank||''),amount:-(gross(t)||0)});}
      for(const t of manualRows())if(!X.mKeys.has(t.id)){const d=txISO(t);if(d)pool.push({kind:'manual',id:t.id,date:d,desc:String(t.merchantClean||t.merchantRaw||'Spending'),sub:`Entered by you · ${t.manualBank||t.bank||''}`,amount:-(gross(t)||0)});}
    }else if(kind==='line'){
      const ba=bookAccOf(it.account);
      if(ba&&typeof incList==='function')for(const x of incList())if(x.account===ba&&x.amount>0&&!X.linkedInc.has(x.id))
        pool.push({kind:'income',id:x.id,date:x.date,desc:String(x.payer||'Income'),sub:'Income'+(x.note?' · '+x.note:''),amount:Math.round(x.amount)});
    }else{
      const own=sortAccounts(c);
      for(const l of c.txns||[]){
        if(!l||!l.id)continue;
        const ok=kind==='alert'?l.account===it.account&&X.freeOut(l):kind==='manual'?own.has(l.account)&&X.freeOut(l):X.freeIn(l)&&bookAccOf(l.account)===it.book;
        if(ok)pool.push({kind:'line',id:l.id,date:l.date,desc:lineName(l),sub:accLabel(l.account),amount:l.amount});
      }
    }
    const d0=dn(it.date),R=rangeOf(it.account,it.date);
    for(const x of pool){x.dAmt=Math.round(Math.abs(x.amount)-Math.abs(it.amount));x.dDays=dn(x.date)-d0;}
    const near=x=>Math.abs(x.dDays)<=MATCH_DAYS,inRange=x=>x.date>=R.start&&x.date<=R.end;
    const q=String(o.q||'').trim().toLowerCase(),qd=q.replace(/[^0-9]/g,'');
    const hit=x=>!q||`${x.desc} ${x.sub} ${dayLabel(x.date)}`.toLowerCase().includes(q)||(qd&&String(Math.abs(Math.round(x.amount))).includes(qd));
    const ord=(a,b)=>Math.abs(a.dAmt)-Math.abs(b.dAmt)||Math.abs(a.dDays)-Math.abs(b.dDays)||cmp(a.date,b.date)||cmp(a.kind,b.kind)||cmp(String(a.id),String(b.id));
    const shown=pool.filter(x=>(near(x)||(o.all&&inRange(x)))&&hit(x)).sort(ord);
    const more=o.all?0:pool.filter(x=>!near(x)&&inRange(x)&&hit(x)).length;
    return{item:it,list:shown,more,title:kind==='line'?'Match this line':'Match this entry'};
  }
  // Pair a money-out line with an alert or a typed-in entry. Refused when either side is already matched.
  function pairLine(lineId,key){
    const l=lineOf(lineId);if(!l||!(l.amount<0)||!key)return false;
    if(LAST.matches.some(m=>m.line.id===lineId||m.key===key))return false;
    const s=snapshot([['pair',lineId]]);put('pair',lineId,{key});commit('Matched',s);return true;
  }
  // Unmatch: the pair and an Undo of its amount (fix.match) get dated removals; both sides are open again.
  function unpair(lineId){
    const f=STATE.stmtFix||{},v=(f.pair||{})[lineId];if(!live(v))return false;
    const mv=(f.match||{})[v.key],withMatch=live(mv)&&mv.line===lineId;
    const s=snapshot([['pair',lineId],...(withMatch?[['match',v.key]]:[])]);
    put('pair',lineId,{deleted:true});if(withMatch)put('match',v.key,{deleted:true});
    commit('Unmatched · both are open again',s);return true;
  }
  const incCopy=x=>JSON.parse(JSON.stringify(x));
  function incCommit(msg,id,prev){
    scheduleDriveSave();refresh();renderAll();updateSheet();
    toast(msg,{action:'Undo',onAction:()=>{(STATE.income||(STATE.income={}))[id]={...prev,at:stamp()};scheduleDriveSave();refresh();renderAll();updateSheet();}});
  }
  function matchIncome(lineId,incId){
    const x=(STATE.income||{})[incId],l=lineOf(lineId);if(!x||x.deleted||!l||!(l.amount>0))return false;
    let links={};try{links=incLinks();}catch(_){}
    if(links[incId]||Object.values(links).some(t=>t&&t.id===lineId))return false;
    const prev=incCopy(x),nx={...x,stmtLine:lineId,stmtMatch:{at:stamp(),prev:{stmtLine:x.stmtLine||null,unlinked:!!x.unlinked}},at:stamp()};
    delete nx.unlinked;STATE.income[incId]=nx;
    incCommit('Matched',incId,prev);return true;
  }
  function unmatchIncome(incId){
    const x=(STATE.income||{})[incId];if(!x||x.deleted||!x.stmtMatch)return false;
    const prev=incCopy(x),p=x.stmtMatch.prev||{},nx={...x,at:stamp()};
    delete nx.stmtMatch;delete nx.stmtLine;delete nx.unlinked;
    if(p.stmtLine)nx.stmtLine=p.stmtLine;if(p.unlinked)nx.unlinked=true;
    STATE.income[incId]=nx;incCommit('Unmatched · both are open again',incId,prev);return true;
  }
  // From the Match sheet: the item and the candidate tapped, whichever side is the line.
  function matchWith(kind,id,ck,cid){
    const[lineId,ok,oid]=kind==='line'?[id,ck,cid]:[cid,kind,id];
    const C=matchCandidates(kind,id,{all:true});
    if(!C||!C.list.some(x=>x.kind===ck&&x.id===cid))return false;
    return ok==='income'?matchIncome(lineId,oid):pairLine(lineId,oid);
  }

  /* ── Statement calendar ── */
  // Cycle day = median day of month of past statements; a statement on a month's last day counts
  // as 31 ("end of month"), so the next one clamps to 30 / 28 / 29.
  function cycleDay(dates){
    const v=(dates||[]).map(iso=>{const[y,m,d]=ymd(iso);return d===dim(y,m)?31:d;}).sort((a,b)=>a-b);
    return v.length?v[Math.floor((v.length-1)/2)]:null;
  }
  function expectedNext(last,cd){const[y,m]=ymd(last),t=y*12+m,Y=Math.floor(t/12),M=t%12+1;return`${Y}-${pad(M)}-${pad(Math.min(cd,dim(Y,M)))}`;}
  const MON={jan:1,feb:2,mar:3,apr:4,may:5,mei:5,jun:6,jul:7,aug:8,agu:8,agt:8,sep:9,oct:10,okt:10,nov:11,dec:12,des:12};
  function looseDate(s){
    s=String(s||'').trim();let m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);if(m)return`${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
    m=s.match(/^(\d{1,2})[-/ .](\d{1,2}|[A-Za-z]{3,})[-/ .](\d{2,4})/);if(!m)return null;
    const mo=/^\d+$/.test(m[2])?+m[2]:MON[m[2].slice(0,3).toLowerCase()];let y=+m[3];if(y<100)y+=2000;
    return mo>=1&&mo<=12&&+m[1]>=1&&+m[1]<=dim(y,mo)?`${y}-${pad(mo)}-${pad(+m[1])}`:null;
  }
  // Rupiah owed on a card statement. Cards tie as opening − lines = closing (the Bank Statements
  // pipeline), so a positive closing is owed and a negative one is in credit (core cardOwed).
  function owedOf(p){const c=p.s.closing;return c==null?null:cardOwed(c);}

  /* ── Was a card's due paid? A card's own payment line only arrives with its NEXT statement, so the
     evidence is on the bank side: bank-account lines typed card-payment between the card statement
     date and the due date + PAY_GRACE days. A bank line belongs to a card when its text carries the
     card's last four digits; else when its amount is that card's due amount or minimum; else when
     its text names the card's bank and only one card of that bank is due. Without bank statements
     covering the due date + grace (every bank account that pays cards), the payment is
     "not confirmed yet" — never "overdue". ── */
  const PAY_GRACE=3;
  const last4=id=>{const m=String(id).match(/(\d{4})(?!.*\d{4})/);return m?m[1]:null;};
  const srcBase=a=>norm(String(a.source||String(a.id).split(':')[0]).replace(/-?(cc|account)$/i,''));
  function bankPayments(cash,cards,today){
    const accById=new Map(cash.accounts.map(a=>[a.id,a])),isBank=id=>{const a=accById.get(id);return!!a&&(a.kind||'account')==='account';};
    const payLines=(cash.txns||[]).filter(l=>isBank(l.account)&&l.amount<0&&typeOf(l)==='card-payment');
    // Bank accounts that pay cards (all bank accounts when none has yet) and how far their statements go.
    const payers=new Set(payLines.map(l=>l.account)),banks=cash.accounts.filter(a=>(a.kind||'account')==='account'&&(!payers.size||payers.has(a.id)));
    const upTo=new Map();for(const st of cash.statements||[])if(banks.some(b=>b.id===st.account)&&(!upTo.has(st.account)||st.date>upTo.get(st.account)))upTo.set(st.account,st.date);
    const coveredTo=banks.length&&banks.every(b=>upTo.has(b.id))?banks.map(b=>upTo.get(b.id)).sort()[0]:null;
    const got=new Map(cards.map(c=>[c.a.id,{amount:0,lines:[]}]));
    for(const l of payLines){
      const amt=-l.amount,txt=String(l.desc||'')+' '+String(l.counterparty||''),digits=txt.replace(/\D/g,' '),nt=norm(txt);
      const inWin=cards.filter(c=>c.last<l.date&&l.date<=addDays(c.due.date,PAY_GRACE));
      let to=inWin.filter(c=>c.l4&&new RegExp('(^|\\D)'+c.l4+'(\\D|$)').test(digits));
      if(!to.length)to=inWin.filter(c=>[c.due.amount,c.due.min].some(v=>v!=null&&v>0&&Math.abs(v-amt)<1));
      // The paying account's own bank name in its text says nothing about which card was paid.
      if(!to.length){const own=srcBase(accById.get(l.account)),byName=inWin.filter(c=>c.base&&c.base!==own&&nt.includes(c.base));if(byName.length===1)to=byName;}
      if(to.length===1){const g=got.get(to[0].a.id);g.amount+=amt;g.lines.push(l.id);}
    }
    return{got,coveredTo};
  }
  /* ── Arrival-aware expected date ──
     A statement is dated at its period end but arrives later: bank-account statements about a week
     after a month-end, card statements about a day after theirs. Expected ARRIVAL = expected statement
     date + the account's lag. Lag = median(receivedAt − statement date) when the history carries
     receivedAt, else the default for the account kind (all constants here, nowhere else). When the
     history varies, the expectation is a window (earliest–latest over the last WINDOW_PERIODS
     periods), and a statement is late only LATE_GRACE days after the window ends. */
  const defaultLag=(kind,cd)=>kind==='card'?LAG_DEFAULT.card:kind==='account'&&cd===31?LAG_DEFAULT.bank:LAG_DEFAULT.other;
  const validIso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v);
  const lagOf=p=>{const r=p.s&&p.s.receivedAt;if(!validIso(r))return null;const v=dn(r)-dn(p.end);return v>=0&&v<=LAG_MAX?v:null;};
  function median(v){const a=[...v].sort((x,y)=>x-y),n=a.length;return n%2?a[(n-1)/2]:Math.round((a[n/2-1]+a[n/2])/2);}
  const nominalDay=iso=>{const[y,m,d]=ymd(iso);return d===dim(y,m)?31:d;};
  const dateIn=(y,m,day)=>`${y}-${pad(m)}-${pad(Math.min(day,dim(y,m)))}`;
  // Expected arrival window for the statement dated `stmtDate`, from the account's last periods.
  function arrivalFor(P,kind,cd,stmtDate){
    const got=P.map(lagOf).filter(v=>v!=null),learned=got.length>0,lag=learned?median(got):defaultLag(kind,cd);
    const[y,m]=ymd(stmtDate);let from=addDays(stmtDate,lag),to=from;
    for(const p of P.slice(-WINDOW_PERIODS)){
      const l=lagOf(p),a=addDays(dateIn(y,m,nominalDay(p.end)),l!=null?l:lag);
      if(a<from)from=a;if(a>to)to=a;}
    return{from,to,lag,learned,n:got.length,fixed:from===to};
  }
  const monthsBetween=(a,b)=>{const[ya,ma]=ymd(a),[yb,mb]=ymd(b);return(yb*12+mb)-(ya*12+ma);};
  // Two or more gaps of 2+ cycles between statements (the stretch up to now counts as one): a hint
  // that the account only sends a statement in months it was used. Never switched on automatically.
  function looksWhenUsed(P,today,lag){
    let gaps=0;for(let i=1;i<P.length;i++)if(monthsBetween(P[i-1].end,P[i].end)>=2)gaps++;
    if(monthsBetween(P[P.length-1].end,addDays(today,-(lag+LATE_GRACE)))>=2)gaps++;
    return gaps>=2;
  }
  const MONTH_NAME=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  function rangeText(from,to,today){
    const[y1,m1,d1]=ymd(from),[y2,m2,d2]=ymd(to),yr=y=>y!==ymd(today)[0]?' '+y:'';
    if(from===to)return`${d1} ${MONTH_NAME[m1-1]}${yr(y1)}`;
    if(y1===y2&&m1===m2)return`${d1}–${d2} ${MONTH_NAME[m1-1]}${yr(y1)}`;
    return`${d1} ${MONTH_NAME[m1-1]}${yr(y1)} – ${d2} ${MONTH_NAME[m2-1]}${yr(y2)}`;
  }
  const roughText=(iso,today)=>{const[y,m,d]=ymd(iso);return`${d<=10?'early':d<=20?'mid':'late'} ${MONTH_NAME[m-1]}${y!==ymd(today)[0]?' '+y:''}`;};
  // The wording used wherever the next statement is shown (the caller adds "Next").
  function nextTextOf(r,today){
    if(r.whenUsed)return`~${rangeText(r.arrival.from,r.arrival.to,today)}, only if the ${r.kind==='card'?'card':'account'} was used`;
    if(r.manual)return`${roughText(r.arrival.from,today)} · you download this from the bank’s app`;
    return`~${rangeText(r.arrival.from,r.arrival.to,today)}`;
  }
  const plural=(n,w)=>`${n} ${w}${n===1?'':'s'}`;
  function reasonOf(r){
    const a=r.arrival,days=plural(a.lag,'day');
    const base=a.learned?`Arrival learned from ${plural(a.n,'statement')}: about ${days} after the statement date`
      :`No arrival dates on file yet: assuming ${days} after the statement date`;
    const spread=a.fixed?'':` · window from the last ${Math.min(r.statements,WINDOW_PERIODS)} statements`;
    const tail=r.whenUsed?' · only sends a statement in months it was used, so never flagged late'
      :r.manual?' · you download this one yourself'
      :` · flagged late ${LATE_GRACE} days after the window`;
    return base+spread+tail;
  }
  function calendar(o){
    o=o||{};const cash=o.cash,today=o.today||todayISO(),fix=o.fix||{},rows=[];
    if(!cash||!Array.isArray(cash.accounts)||!Array.isArray(cash.statements))return rows;
    const per=periodsOf(cash,today),lines=cash.txns||[],man=fix.manual||{},wu=fix.whenUsed||{};
    const base=[];
    for(const a of cash.accounts){
      const P=per[a.id]||[];if(!P.length)continue;
      const lastP=P[P.length-1],last=lastP.end;
      let due=null;
      if(a.kind==='card'){
        if(lastP.s.dueDate)due={date:lastP.s.dueDate,amount:owedOf(lastP),min:lastP.s.minPayment!=null?lastP.s.minPayment:null,from:'statement'};
        else{const b=(o.billing||[]).filter(x=>x.account===a.id&&x.date&&x.date>last).sort((x,y)=>cmp(y.date,x.date))[0];
          if(b)due={date:b.date,amount:null,min:null,from:'email'};}
      }
      base.push({a,P,lastP,last,due,l4:last4(a.id),base:srcBase(a)});
    }
    const bp=bankPayments(cash,base.filter(x=>x.due),today);
    for(const{a,P,last,due}of base){
      const cd=cycleDay(P.map(p=>p.end)),kind=a.kind||'account',tn=dn(today);
      let expected=expectedNext(last,cd),arrival=arrivalFor(P,kind,cd,expected);
      const manual=live(man[a.id])&&!!man[a.id].on,whenUsed=live(wu[a.id])&&!!wu[a.id].on;
      // An account that only sends a statement in months it was used: look ahead to the next cycle
      // that can still arrive instead of the next one in line.
      if(whenUsed)for(let i=0;i<36&&dn(arrival.to)<tn;i++){expected=expectedNext(expected,cd);arrival=arrivalFor(P,kind,cd,expected);}
      let paid=false,overdue=false,unconfirmed=false,payment=null;
      if(due){
        // The card's own payment lines after the statement (if the file already has them) also count.
        const own=lines.filter(l=>l.account===a.id&&l.amount>0&&l.date>last&&typeOf(l)==='card-payment').reduce((s,l)=>s+l.amount,0);
        const bank=bp.got.get(a.id)||{amount:0,lines:[]},pay=own+bank.amount;
        const need=due.min!=null?due.min:due.amount;
        paid=due.amount===0||(need!=null&&need>0&&pay>=need)||(need==null&&pay>0);
        payment={amount:pay,lines:bank.lines,from:bank.amount?'bank':own?'card':null};
        if(!paid&&due.date<today){
          const covered=!!bp.coveredTo&&bp.coveredTo>=addDays(due.date,PAY_GRACE);
          if(covered)overdue=true;else unconfirmed=true;
        }
      }
      const late=!whenUsed&&tn>dn(arrival.to)+LATE_GRACE,dueIn=due?dn(due.date)-tn:null;
      const status=overdue?'overdue':manual&&!whenUsed&&tn>=dn(expected)?'manual':late?'late':due&&!paid&&dueIn>=0&&dueIn<=7?'due-soon':unconfirmed?'unconfirmed':whenUsed?'when-used':'on-time';
      // pay: the card payment's own state, whatever the statement timing says (status may be 'late').
      const pay=!due?null:due.amount===0?'nothing-owed':paid?'paid':overdue?'overdue':unconfirmed?'unconfirmed':'due';
      const row={id:a.id,label:a.label||a.id,kind,last,cycleDay:cd,expected,arrival,statements:P.length,due,paid,overdue,unconfirmed,payment,pay,manual,whenUsed,
        suggestWhenUsed:!whenUsed&&looksWhenUsed(P,today,arrival.lag),status,dueIn,
        daysLate:late?tn-dn(arrival.to):0,minPayment:due?due.min:null};
      row.nextText=nextTextOf(row,today);row.reason=reasonOf(row);
      rows.push(row);
    }
    return rows.sort((x,y)=>cmp(x.kind==='card'?1:0,y.kind==='card'?1:0)||cmp(x.label,y.label));
  }
  // Home "Coming up": the next 14 days, plus what is already overdue.
  const KIND_ORDER={missing:0,manual:1,due:2,statement:3};
  const mk=(r,date,kind,label,amount)=>{const x={date,kind,account:r.label,accountId:r.id,label};if(amount!=null)x.amount=amount;return x;};
  function comingUp(rows,today){
    today=today||todayISO();const tn=dn(today),end=tn+14,out=[];
    for(const r of rows||[]){
      const e=dn(r.expected),w=r.arrival||{from:r.expected,to:r.expected},wf=dn(w.from),wt=dn(w.to);
      const it=(date,kind,label,amount,extra)=>{const x={date,kind,account:r.label,accountId:r.id,label,...(extra||{})};if(amount!=null)x.amount=amount;out.push(x);};
      // An account that only sends a statement in months it was used has nothing to chase; a due date still shows below.
      if(r.whenUsed){/* nothing to expect */}
      else if(r.manual){if(e<=end)it(r.expected,'manual',`Download the ${r.label} statement`);}
      else if(tn>wt+LATE_GRACE)it(w.to,'missing',`${r.label} statement is late`);
      else if(wf<=end)it(wf>tn?w.from:today,'statement',`${r.label} statement expected`,null,{window:rangeText(w.from,w.to,today),until:w.to});
      // A passed due that isn't paid stays listed (overdue / not confirmed yet) until it is paid or
      // the next statement brings a new due date; a paid or nothing-owed one drops out.
      if(r.due&&!r.paid){const d=dn(r.due.date),st=r.overdue?'overdue':r.unconfirmed?'unconfirmed':'due';
        if(st==='overdue')out.push({...mk(r,r.due.date,'due',`${r.label} payment overdue`,r.due.amount),status:st});
        else if(st==='unconfirmed')out.push({...mk(r,r.due.date,'due',`${r.label} payment not confirmed yet`,r.due.amount),status:st});
        else if(d>=tn&&d<=end)out.push({...mk(r,r.due.date,'due',`${r.label} payment due`,r.due.amount),status:st});}
    }
    return out.sort((a,b)=>cmp(a.date,b.date)||KIND_ORDER[a.kind]-KIND_ORDER[b.kind]||cmp(a.label,b.label));
  }
  let CAL=null;
  function calRows(){
    const s=sig()+'|'+(typeof BILLING!=='undefined'?BILLING.length:0);if(CAL&&CAL.sig===s)return CAL.rows;
    const c=CM(),billing=[];
    if(c){
      // Billing reminders never reach the transaction lists; the core keeps them in BILLING.
      const src=(typeof BILLING!=='undefined'?BILLING:[]).filter(t=>t&&t.type==='billing'&&t.dueDate);
      for(const t of src){const L=linkFor(t.bank||'Maybank',c.accounts,STATE.cardMap);const d=looseDate(t.dueDate);if(L.link&&d)billing.push({account:L.link,date:d});}
    }
    const rows=calendar({cash:c,today:todayISO(),fix:STATE.stmtFix||{},billing});
    CAL={sig:s,rows};return rows;
  }
  const STATUS={'on-time':['good','On time'],'due-soon':['warn','Due soon'],late:['bad','Statement late'],manual:['warn','Download due'],overdue:['bad','Payment not found'],
    unconfirmed:['','Payment not confirmed yet'],'when-used':['','Only when used']};
  function statusBadge(r){
    const[cls,txt]=STATUS[r.status]||['',''];
    const label=r.status==='due-soon'?(r.dueIn===0?'Due today':`Due in ${r.dueIn} day${r.dueIn===1?'':'s'}`):r.status==='late'?`Late ${r.daysLate} days`:txt;
    return`<span class="badge ${cls}">${escH(label)}</span>`;
  }
  // Hint (never applied on its own): the history has repeated gaps, so the account may only send a statement in months it was used.
  const hintBadge=r=>r.suggestWhenUsed?`<span class="badge stmt-hint" title="Statements have skipped 2 or more months more than once. Switch this on under Credit cards › History › Statement links if this account only sends a statement in months it was used.">Only when used?</span>`:'';
  // The card payment's state, shown beside the timing badge when that one doesn't already say it.
  const PAY={paid:['good','Paid'],'nothing-owed':['','Nothing owed'],overdue:['bad','Payment not found'],unconfirmed:['','Payment not confirmed yet']};
  function payBadge(r){
    if(!r.pay||!PAY[r.pay]||r.status===r.pay)return'';
    const[cls,txt]=PAY[r.pay];return`<span class="badge${cls?' '+cls:''} stmt-pay" data-pay="${escH(r.pay)}">${escH(txt)}</span>`;
  }

  /* ── Hooks ── */
  // A row shows a label only when something needs the owner (UX §8.4): a matched, added, kept,
  // excluded or undone row is silent; an alert missing from a closed statement and not decided
  // yet gets one small "Check" chip that opens the place where it is decided.
  registerHook('txnBadges',t=>{
    const s=t&&t.stmt;if(!s||s.kind!=='review'||beforeChecks(txISO(t))||!checked(s.account))return null;
    return`<button type="button" class="badge warn stmt-check" style="margin-left:4px" title="Not on the statement. Open to decide" onclick="event.stopPropagation();ETStatements.openCheck('${escAttr(t.id)}')">Check</button>`;
  });
  // Where a "Check" row is decided: its row on the Checks sheet (js/checks.js), for that alert's
  // account and statement (key = the alert's id; without one, the newest undecided alert). If that
  // page isn't there (its script failed to load), the review list under Credit cards › History.
  const hasChecks=()=>typeof pageByKey==='function'&&!!pageByKey('checks')&&!!window.ETChecks;
  function openCheck(key){
    if(typeof closeAllSheets==='function')closeAllSheets();
    if(hasChecks()){ETChecks.focus(typeof key==='string'?key:null);return;}
    CARDS_SUB='history';CCP_CARD='all';if(ACTIVE_TAB==='cards')renderAll();else setTab('cards');
    requestAnimationFrame(()=>{const e=document.getElementById('stmtReview');if(e)e.scrollIntoView({block:'center'});});
  }

  registerHook('homeComingUp',()=>{try{return comingUp(calRows(),todayISO());}catch(e){console.error('Statements comingUp failed',e);return[];}});

  registerHook('accountsExtraCol',acc=>{
    if(!acc||!CM()||typeof meStmtAccounts!=='function')return null;
    const ids=new Set(meStmtAccounts(acc.id).map(c=>c.id));if(!ids.size)return null;
    const today=todayISO();
    return calRows().filter(r=>ids.has(r.id)).map(r=>{
      const due=r.due&&!r.paid&&r.due.date>=today?` · Due ${dayLabel(r.due.date)}${r.due.amount!=null?` <span class="amt">${fmtIDR(r.due.amount)}</span>`:''}`:'';
      return`<span class="stmt-next">Next statement ${escH(r.nextText)}${due}</span>${r.status!=='on-time'?statusBadge(r):''}${payBadge(r)}${hintBadge(r)}`;
    }).join('')||null;
  });

  registerHook('cardsHistory',cards=>{
    const c=CM();if(!c||!(c.statements||[]).length)return null;
    // Statement matching lives on the Checks page; History keeps the calendar and the links.
    if(hasChecks())return section('',`<div class="list" style="margin:-10px 0"><button class="list-item" id="stmtToChecks" style="border-top:0" onclick="setTab('checks')">${ic('list-checks')}
      <span class="li-body"><span class="li-title" style="display:block">Statement matching is on Checks</span><span class="li-sub" style="display:block">Lines to sort, alerts to check and each statement against your alerts</span></span>${ic('chevron-right','s16')}</button></div>`)
      +calendarCard()+setupCard(LAST);
    const R=LAST,all=typeof CCP_CARD==='undefined'||CCP_CARD==='all',keys=new Set((cards||[]).map(x=>x.key));
    const ids=new Set();for(const b of R.banks)if(R.links[b]&&(all||keys.has(b)))ids.add(R.links[b]);
    return reviewCard(R,ids)+stmtCard(R,ids)+calendarCard()+setupCard(R);
  });

  const section=(head,body,cls)=>`<div class="grid"><section class="card ${cls||''} span-12">${head}${body}</section></div>`;
  const money=n=>n==null?'—':`<span class="amt">${fmtIDR(n)}</span>`;
  const txName=t=>escH(t.merchantClean||t.merchantRaw||'—');

  function reviewCard(R,ids){
    const pend=R.review.filter(r=>!r.decision&&ids.has(r.account)).sort((a,b)=>cmp(txISO(b.t),txISO(a.t)));
    if(!pend.length)return'';
    const rows=pend.slice(0,30).map(r=>{const st=R.stmts[r.stmtId],k=escAttr(r.key);
      return`<div class="list-item" style="flex-wrap:wrap">
        <span class="li-body" style="flex:1 1 200px"><span class="li-title" style="display:block">${txName(r.t)}</span>
          <span class="li-sub" style="display:block">${dayLabel(txISO(r.t))} · ${escH(r.t.bank)} · not on the ${escH(st?st.label:accLabel(r.account))} statement of ${dayLabel(st&&st.end)}</span></span>
        <span style="font-weight:600;white-space:nowrap">${r.t.amount>0?money(r.t.amount):escH(r.t.amountStr||'—')}</span>
        <span style="display:flex;gap:8px"><button class="btn btn-secondary btn-sm" onclick="ETStatements.decide('${k}','exclude')">Exclude</button>
          <button class="btn btn-ghost btn-sm" onclick="ETStatements.decide('${k}','keep')">Keep</button></span></div>`;}).join('');
    return section(cardHead('triangle-alert','Check these alerts',`${pend.length} alert${pend.length===1?'':'s'} not found on a closed statement · they still count until you exclude them`),
      `<div class="list" id="stmtReview">${rows}</div>${pend.length>30?`<p class="help" style="margin-top:8px">Showing the newest 30.</p>`:''}`);
  }

  function stmtCard(R,ids){
    const amb=Object.keys(R.ambiguous).filter(b=>!R.setLinks[b]);
    const sts=Object.values(R.stmts).filter(s=>ids.has(s.account)&&s.closed).sort((a,b)=>cmp(b.end,a.end)||cmp(a.label,b.label));
    const note=amb.length?`<p class="help" style="color:var(--warn);margin-bottom:8px">${ic('triangle-alert','s16','width:14px;height:14px;vertical-align:-2px')} Choose which card your ${escH(amb.join(', '))} alerts belong to under “Statement links” below.</p>`:'';
    if(!sts.length)return section(cardHead('receipt','Statements vs alerts','Each closed statement checked against your email alerts'),
      note+emptyHTML('receipt',R.accounts.length?'No closed statements in your sync period yet':'No email alerts are linked to a statement yet'));
    const rows=sts.slice(0,24).map(s=>{
      const st=s.status==='reconciled'?`<span class="badge good">Reconciled</span>`:`<span class="badge warn">${s.diffs} difference${s.diffs===1?'':'s'}</span>`;
      return`<button class="list-item" onclick="ETStatements.openStmt('${escAttr(s.id)}')" aria-label="${escH(s.label)} statement of ${dayLabel(s.end)}: ${s.status==='reconciled'?'reconciled':s.diffs+' differences'}. Open">
        <span class="li-body"><span class="li-title" style="display:block">${escH(s.label)} · ${dayLabel(s.end)}</span>
          <span class="li-sub" style="display:block">${dayLabel(s.start)} – ${dayLabel(s.end)} · Statement ${money(s.charges)} · Alerts after fixes ${money(s.after)}${s.fixes?` · ${s.fixes} fix${s.fixes===1?'':'es'}`:''}</span></span>
        ${st}${ic('chevron-right','s16')}</button>`;}).join('');
    return section(cardHead('receipt','Statements vs alerts','Charges on each closed statement against your email alerts after the fixes · tap one for details'),
      note+`<div class="list" id="stmtList">${rows}</div>`);
  }

  function calendarCard(){
    const rows=calRows();if(!rows.length)return'';
    const list=rows.map(r=>{
      const due=r.due?` · Due ${dayLabel(r.due.date)}${r.due.amount!=null?` ${money(r.due.amount)}`:''}${r.due.min!=null?` (min ${money(r.due.min)})`:''}${r.paid?' · paid':''}`:'';
      return`<div class="list-item"><span class="li-body"><span class="li-title" style="display:block">${escH(r.label)}${r.manual?' <span class="badge">Manual</span>':''}${r.whenUsed?' <span class="badge">Only when used</span>':''}</span>
        <span class="li-sub" style="display:block">Last ${dayLabel(r.last)} · Next expected ${escH(r.nextText)}${due}</span>
        <span class="li-sub stmt-reason" style="display:block">${escH(r.reason)}</span></span>${statusBadge(r)}${payBadge(r)}${hintBadge(r)}</div>`;}).join('');
    return section(cardHead('calendar','Statement calendar',`When each statement should arrive, learned from the account’s history · late ${LATE_GRACE} days after the expected window`),`<div class="list" id="stmtCal">${list}</div>`);
  }

  function setupCard(R){
    const c=CM(),accs=[...c.accounts].sort((a,b)=>cmp(a.label||a.id,b.label||b.id));
    const banks=R.banks.map(b=>{
      const cur=R.links[b],set=R.setLinks[b],amb=!set&&R.ambiguous[b],bq=escAttr(b);
      const sub=cur?(set?'Linked by you':'Linked automatically'):amb?'Several statements fit · choose one':set?'Not checked against a statement':'No matching statement found';
      const opts=(amb?`<option value="" disabled selected>Choose a statement…</option>`:'')
        +accs.map(a=>`<option value="${escH(a.id)}"${cur===a.id?' selected':''}>${escH(a.label||a.id)}</option>`).join('')
        +`<option value="__none"${!cur&&!amb?' selected':''}>Not linked</option>`;
      return`<div class="setting-row" style="flex-wrap:wrap"><div style="flex:1 1 180px;min-width:0"><div class="li-title">${escH(b)} alerts</div><div class="li-sub"${amb?' style="color:var(--warn)"':''}>${sub}</div></div>
        <select class="input" style="width:260px;max-width:100%" aria-label="Statement for ${escH(b)} alerts" onchange="ETStatements.setLink('${bq}',this.value)">${opts}</select></div>`;}).join('');
    const man=(STATE.stmtFix||{}).manual||{};
    const manual=accs.filter(a=>c.statements.some(s=>s.account===a.id)).map(a=>`<label class="check" style="padding:6px 0"><input type="checkbox"${live(man[a.id])&&man[a.id].on?' checked':''} onchange="ETStatements.setManual('${escAttr(a.id)}',this.checked)"> ${escH(a.label||a.id)}</label>`).join('');
    const wuMap=(STATE.stmtFix||{}).whenUsed||{},sug=new Set(calRows().filter(r=>r.suggestWhenUsed).map(r=>r.id));
    const whenUsed=accs.filter(a=>c.statements.some(s=>s.account===a.id)).map(a=>`<label class="check" style="padding:6px 0"><input type="checkbox"${live(wuMap[a.id])&&wuMap[a.id].on?' checked':''} onchange="ETStatements.setWhenUsed('${escAttr(a.id)}',this.checked)"> ${escH(a.label||a.id)}${sug.has(a.id)?' <span class="badge stmt-hint">Only when used?</span>':''}</label>`).join('');
    return section(cardHead('settings','Statement links','Which statement each bank’s email alerts are checked against, and which statements you download yourself'),
      `${banks?`<div id="stmtLinks">${banks}</div>`:`<p class="help">No email alerts yet.</p>`}
      <div class="eyebrow" style="margin:16px 0 4px">Statements you download yourself</div>
      <p class="help" style="margin-bottom:4px">These get a download reminder instead of a “late” flag.</p>
      <div style="display:flex;flex-direction:column" id="stmtManual">${manual}</div>
      <div class="eyebrow" style="margin:16px 0 4px">Only sends a statement when used</div>
      <p class="help" style="margin-bottom:4px">Some cards issue a statement only in months they were used. These are never flagged late or missing, and show nothing under Coming up. We suggest it when a statement has skipped 2 or more months more than once, but never switch it on for you.</p>
      <div style="display:flex;flex-direction:column" id="stmtWhenUsed">${whenUsed}</div>`);
  }

  /* ── Statement detail sheet (every fix with its own undo, plus undo all) ── */
  let SHEET=null;
  function stmtBody(id){
    const R=LAST,s=R.stmts[id];if(!s)return emptyHTML('receipt','This statement is no longer in your data');
    const ms=R.matches.filter(m=>m.stmtId===id),changed=ms.filter(m=>Math.round(m.orig||0)!==Math.round(m.amount));
    const as=R.added.filter(a=>a.stmtId===id),rs=R.review.filter(r=>r.stmtId===id);
    const row=(title,sub,amount,btn)=>`<div class="list-item" style="flex-wrap:wrap"><span class="li-body" style="flex:1 1 180px"><span class="li-title" style="display:block">${title}</span><span class="li-sub" style="display:block">${sub}</span></span><span style="font-weight:600;white-space:nowrap">${amount}</span>${btn}</div>`;
    const b=(label,call)=>`<button class="btn btn-ghost btn-sm" onclick="${call}">${label}</button>`;
    const fixRows=changed.map(m=>{const k=escAttr(m.key);
      return row(txName(m.t),`${dayLabel(txISO(m.t))} · alert ${m.orig?fmtIDR(m.orig):(escH(m.t.amountStr||'no rupiah amount'))} · statement ${fmtIDR(m.amount)}${m.off?' · using the alert':''}`,
        money(m.off?m.orig:m.amount),m.off?b('Use statement',`ETStatements.redoMatch('${k}')`):b('Undo',`ETStatements.undoMatch('${k}')`));}).join('');
    const addRows=as.map(a=>{const k=escAttr(a.line.id);
      return row(escH(a.line.counterparty||a.line.desc||'Statement charge'),`${dayLabel(a.line.date)} · ${escH(cashMeta(a.type).label)}${a.excluded?' · removed':a.manual?' · added by you':' · added from the statement'}`,
        money(a.amount),a.excluded?b('Add back',`ETStatements.restoreAdded('${k}')`):b('Remove',`ETStatements.removeAdded('${k}')`));}).join('');
    const revRows=rs.map(r=>{const k=escAttr(r.key),amt=r.orig>0?money(r.orig):escH(r.t.amountStr||'—');
      const btns=r.decision?b('Undo',`ETStatements.decide('${k}',null)`):`<span style="display:flex;gap:8px">${b('Exclude',`ETStatements.decide('${k}','exclude')`)}${b('Keep',`ETStatements.decide('${k}','keep')`)}</span>`;
      return row(txName(r.t),`${dayLabel(txISO(r.t))} · not on this statement${r.decision==='exclude'?' · excluded':r.decision==='keep'?' · kept':''}`,amt,btns);}).join('');
    const part=(title,html)=>html?`<div class="eyebrow" style="margin:16px 0 2px">${title}</div><div class="list">${html}</div>`:'';
    const badgeHTML=s.status==='reconciled'?`<span class="badge good">Reconciled</span>`:`<span class="badge warn">${s.diffs} difference${s.diffs===1?'':'s'}</span>`;
    return`<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">${badgeHTML}<span class="muted">${dayLabel(s.start)} – ${dayLabel(s.end)}</span></div>
      <div class="list" style="margin-top:8px">
        ${row('Statement charges','Spending lines on the statement',money(s.charges),'')}
        ${row('Alerts before fixes','What your email alerts said',money(s.before),'')}
        ${row('Alerts after fixes','What Spending and Credit cards now count',money(s.after),'')}</div>
      <p class="help" style="margin-top:8px">${s.exact} alert${s.exact===1?'':'s'} matched the statement exactly.</p>
      ${part('Amounts fixed',fixRows)}${part('Only on the statement',addRows)}${part('Alerts not on the statement',revRows)}`;
  }
  function stmtFoot(id){
    const R=LAST,on=R.matches.some(m=>m.stmtId===id&&!m.off&&Math.round(m.orig||0)!==Math.round(m.amount))||R.added.some(a=>a.stmtId===id&&!a.excluded)||R.review.some(r=>r.stmtId===id&&r.decision==='exclude');
    const off=R.matches.some(m=>m.stmtId===id&&m.off)||R.added.some(a=>a.stmtId===id&&a.excluded);
    const k=escAttr(id);
    return`${off?`<button class="btn btn-secondary" onclick="ETStatements.reapplyAll('${k}')">Apply all fixes</button>`:''}
      <button class="btn btn-secondary" onclick="ETStatements.undoAll('${k}')"${on?'':' disabled'}>Undo all for this statement</button>`;
  }
  function openStmt(id){
    const s=LAST.stmts[id];
    const api=openSheet({title:s?`${s.label} · ${dayLabel(s.end)}`:'Statement',body:stmtBody(id),foot:stmtFoot(id),wide:true,confirmDiscard:false,onClose:()=>{if(SHEET&&SHEET.api===api)SHEET=null;}});
    SHEET={api,id};
  }
  function updateSheet(){
    if(!SHEET||!document.contains(SHEET.api.el))return;
    const body=SHEET.api.sheet.querySelector('.sheet-body'),foot=SHEET.api.sheet.querySelector('.sheet-foot');
    if(body)body.innerHTML=stmtBody(SHEET.id);if(foot)foot.innerHTML=stmtFoot(SHEET.id);
  }
})();
