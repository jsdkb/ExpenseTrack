/* ExpenseTrack v5 — Ask Claude, the assistant across the app.
   Contract: docs/v5-assistant.md; UX: UX-GUIDELINE.md §11.13. Loaded after js/extras.js.
   No personal data in this file: the repo is public.

   One chat for the whole app. Claude may open pages (navigate, at once), make small edits and draft
   new entries. Every change goes into ONE change set through the action tools below; none of them
   writes anything. The owner applies the whole set with Apply all and can take it back with Undo
   all. The tool list is closed: there is no tool to delete, hide, void, change rules, change the
   chart of accounts, renumber, close periods, import, restore or change Settings.

   Each request carries the fixed rules and tools, the first-turn context {today, page, filters,
   baseCurrency, text} and only the results of the look-ups Claude asked for. The key is only ever
   sent as the x-api-key header by window.etAI.call (js/entry.js). */
(function(){
  'use strict';

  /* ── Settings that are not personal data ── */
  const MAX_REQ=15,MAX_ITEMS=200,ROWS_CAP=200,TEXT_CAP=40000,TIMEOUT=120000,LOG_MAX=200;
  const UNDO_WHY='Undo of Ask Claude change set';
  const W_DRAWER=420;

  registerIcon('as-send','<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>');
  registerIcon('as-stop','<rect x="6" y="6" width="12" height="12" rx="2"/>');
  registerIcon('as-undo','<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5 5.5 5.5 0 0 1-5.5 5.5H11"/>');
  registerIcon('as-dot','<circle cx="12" cy="12" r="3"/>');
  registerIcon('as-arrow','<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>');
  registerIcon('sparkles','<path d="M9.94 14.06 4 20"/><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M20 3v4"/><path d="M22 5h-4"/>');

  /* ── Styles (existing tokens only, so light and dark both work) ── */
  (function(){
    if(document.getElementById('as-styles'))return;
    const s=document.createElement('style');s.id='as-styles';
    s.textContent=`
    .as-fab{position:fixed;right:24px;bottom:24px;z-index:2400;width:48px;height:48px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;
      background:var(--surface-3);color:var(--accent);border:1px solid var(--border);cursor:pointer;transition:background var(--dur-fast) ease-out}
    .as-fab:hover{background:var(--surface-2)}
    .as-fab svg.i{width:22px;height:22px}
    body.as-open .as-fab{display:none}
    @media (max-width:1023px){body.as-open .toast-host{top:calc(env(safe-area-inset-top) + 12px);bottom:auto}}
    .as-scrim{display:none}
    .as-panel{position:fixed;top:0;right:0;bottom:0;width:${W_DRAWER}px;max-width:100vw;z-index:2500;display:flex;flex-direction:column;
      background:var(--surface-2);border-left:1px solid var(--border);color:var(--text-1);box-sizing:border-box}
    .as-panel[hidden]{display:none}
    .as-handle{display:none}
    .as-head{display:flex;align-items:center;gap:8px;padding:12px 12px 12px 16px;border-bottom:1px solid var(--border);min-width:0}
    .as-head h2{margin:0;font-size:16px;line-height:22px;font-weight:600;white-space:nowrap}
    .as-model{font-size:12px;color:var(--text-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .as-grow{flex:1;min-width:0}
    .as-log{flex:1;overflow-y:auto;overflow-x:hidden;padding:16px;display:flex;flex-direction:column;gap:12px;min-width:0;overscroll-behavior:contain}
    .as-you{align-self:flex-end;max-width:85%;background:var(--surface-3);border:1px solid var(--border);border-radius:var(--radius-md);padding:8px 12px;font-size:14px;line-height:20px;white-space:pre-wrap;overflow-wrap:anywhere}
    .as-claude{font-size:14px;line-height:21px;color:var(--text-1);overflow-wrap:anywhere}
    .as-claude p{margin:0 0 8px}.as-claude p:last-child{margin-bottom:0}
    .as-claude ul,.as-claude ol{margin:0 0 8px;padding-left:20px}
    .as-look,.as-nav{display:flex;gap:6px;align-items:center;font-size:13px;line-height:18px;color:var(--text-3);overflow-wrap:anywhere}
    .as-look svg.i{width:12px;height:12px;flex-shrink:0}
    .as-nav{color:var(--text-2)}
    .as-looks summary{cursor:pointer;font-size:13px;color:var(--text-3);list-style:none}
    .as-looks summary::-webkit-details-marker{display:none}
    .as-looks .as-look{margin:4px 0 0 4px}
    .as-busy{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--text-2)}
    .as-spin{width:14px;height:14px;border-radius:50%;border:2px solid var(--border-strong);border-top-color:var(--accent);animation:spin 1s linear infinite;flex-shrink:0}
    .as-note{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;font-size:13px;line-height:18px;padding:10px 12px;border-radius:var(--radius-sm);background:var(--bad-soft);color:var(--text-1)}
    .as-note.info{background:var(--info-soft)}
    .as-note .as-note-t{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}
    .as-empty{display:flex;flex-direction:column;gap:10px;color:var(--text-2);font-size:14px}
    .as-chips{display:flex;flex-direction:column;gap:6px;align-items:flex-start}
    .as-chips .chip{height:auto;min-height:32px;white-space:normal;text-align:left;line-height:18px;padding:6px 12px}
    .as-recent{margin-top:8px;font-size:13px;color:var(--text-3)}
    .as-recent ul{margin:4px 0 0;padding-left:18px}
    .as-input{display:flex;gap:8px;align-items:flex-end;padding:12px 12px 12px 16px;border-top:1px solid var(--border)}
    .as-input textarea{flex:1;min-width:0;resize:none;height:auto;min-height:40px;max-height:112px;line-height:20px;padding:9px 12px;font:inherit;font-size:14px}
    .as-set{border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface-1);padding:12px;display:flex;flex-direction:column;gap:10px;min-width:0}
    .as-set-h b{font-size:14px}
    .as-sum{font-size:13px;color:var(--text-2);margin-top:2px;overflow-wrap:anywhere}
    .as-grp{display:flex;flex-direction:column;gap:6px;padding-top:8px;border-top:1px solid var(--border);min-width:0}
    .as-grp>.check{font-weight:600;color:var(--text-1);font-size:13px}
    .as-item{display:flex;gap:8px;align-items:flex-start;font-size:13px;line-height:18px;padding:4px 6px;border-radius:var(--radius-xs);min-width:0}
    .as-item.blocked{background:var(--bad-soft)}
    .as-item input{margin-top:2px;flex-shrink:0}
    .as-item-b{flex:1;min-width:0;overflow-wrap:anywhere}
    .as-item-sub{color:var(--text-3)}
    .as-old{color:var(--text-3);text-decoration:line-through}
    .as-new{color:var(--text-1)}
    .as-why{display:block;color:var(--text-1);margin-top:2px}
    .as-jr{width:100%;border-collapse:collapse;font-size:12px;margin-top:4px;table-layout:fixed}
    .as-jr td{padding:2px 4px 2px 0;vertical-align:top;overflow-wrap:anywhere}
    .as-jr td.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap;width:30%}
    .as-jr tr.cr td:first-child{padding-left:14px}
    .as-aff summary{cursor:pointer;font-size:13px;font-weight:600;color:var(--text-1)}
    .as-aff-l{display:flex;gap:8px;justify-content:space-between;font-size:13px;line-height:18px;padding:3px 0;min-width:0}
    .as-aff-l .as-al{min-width:0;overflow-wrap:anywhere;color:var(--text-2)}
    .as-aff-l .as-av{white-space:nowrap;text-align:right}
    .as-warn-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--warn);margin-right:6px;vertical-align:1px}
    .as-foot{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;padding-top:8px;border-top:1px solid var(--border)}
    .as-applied{display:flex;flex-direction:column;gap:6px}
    .as-applied .as-row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
    @media (min-width:1280px){body.as-open .main{margin-right:${W_DRAWER}px}}
    @media (min-width:1024px) and (max-width:1279px){.as-panel{box-shadow:var(--shadow-pop)}}
    @media (max-width:1023px){
      .as-scrim{display:block;position:fixed;inset:0;z-index:2490;background:var(--scrim)}
      .as-scrim[hidden]{display:none}
      .as-panel{top:auto;left:0;right:0;width:auto;height:92vh;height:92dvh;border-left:none;border-top:1px solid var(--border-strong);
        border-radius:var(--radius-lg) var(--radius-lg) 0 0;background:var(--surface-3);box-shadow:var(--shadow-pop);padding-bottom:env(safe-area-inset-bottom)}
      .as-handle{display:block;width:36px;height:4px;border-radius:4px;background:var(--border-strong);margin:8px auto 0;flex-shrink:0}
    }
    @media (max-width:767px){.as-fab{display:none}.as-head{padding:8px 8px 8px 16px}.as-log{padding:12px 16px}.as-input textarea{font-size:16px}}`;
    document.head.appendChild(s);
  })();

  /* ── Small helpers ── */
  const pad=n=>String(n).padStart(2,'0');
  const isoDay=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  const todayISO=()=>isoDay(new Date());
  const thisMonth=()=>todayISO().slice(0,7);
  const stamp=()=>new Date().toISOString();
  const R=n=>Math.round(+n||0);
  const clone=o=>o==null?o:JSON.parse(JSON.stringify(o));
  const has=(o,k)=>!!o&&Object.prototype.hasOwnProperty.call(o,k);
  const validDate=s=>{if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T00:00:00');return!isNaN(d)&&isoDay(d)===s;};
  const validMonth=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(String(s||''));
  const monthEnd=M=>{const[y,m]=M.split('-').map(Number);return`${M}-${pad(new Date(y,m,0).getDate())}`;};
  const txDay=t=>{const d=txDateOf(t);return isNaN(d.getTime())?'':isoDay(d);};
  const merchantOf=t=>t.merchantClean||t.merchantRaw||'Unknown';
  const seeded=()=>typeof ledgerSeeded==='function'&&ledgerSeeded();
  const dayShort=d=>{try{return fmtDay(new Date(String(d).slice(0,10)+'T00:00:00'));}catch(_){return String(d||'');}};
  const mLong=M=>{try{return monthLabel(M,true);}catch(_){return M;}};
  const money=n=>n==null?'—':`<span class="amt">${escH(fmtIDR(R(n)))}</span>`;
  const moneyS=n=>n==null?'—':`<span class="amt">${escH(fmtIDRShort(R(n)))}</span>`;
  const pct=n=>n==null?'—':`<span class="amt">${Math.round(n)}%</span>`;
  const isSheetMode=()=>window.matchMedia('(max-width: 1023px)').matches;
  function bad(msg){const e=new Error(msg);e.toolErr=true;throw e;}
  // "2026-10-01".."2026-10-31" → "October 2026"; else "3 Oct – 9 Oct 2026".
  function rangeLabel(f,t){
    if(f&&t&&f.slice(0,7)===t.slice(0,7)&&f.endsWith('-01')&&t===monthEnd(f.slice(0,7)))return mLong(f.slice(0,7));
    try{return`${fmtDayLong(new Date(f+'T00:00:00')).replace(/ \d{4}$/,'')} – ${fmtDayLong(new Date(t+'T00:00:00'))}`;}catch(_){return`${f} – ${t}`;}
  }
  // from/to as YYYY-MM-DD; YYYY-MM is taken as the month's first / last day.
  function day(v,end,name){
    if(v==null||v==='')return null;v=String(v);
    if(validMonth(v))return end?monthEnd(v):v+'-01';
    if(!validDate(v))bad(`${name||'date'} must be YYYY-MM-DD`);return v;
  }
  function range(i,req){
    const f=day(i.from,false,'from'),t=day(i.to,true,'to');
    if(req&&(!f||!t))bad('from and to are required (YYYY-MM-DD)');
    if(f&&t&&f>t)bad('from is after to');return[f,t];
  }
  const inRange=(d,f,t)=>!!d&&(!f||d>=f)&&(!t||d<=t);
  const allTx=()=>{const m=new Map();for(const t of ALL_TRANSACTIONS_RAW||[])if(t&&t.id)m.set(t.id,t);for(const t of ALL_TRANSACTIONS||[])if(t&&t.id&&!m.has(t.id))m.set(t.id,t);return m;};
  function findTx(id){return(ALL_TRANSACTIONS||[]).find(t=>t.id===id)||(ALL_TRANSACTIONS_RAW||[]).find(t=>t.id===id)||null;}
  const knownCats=()=>[...new Set([...Object.keys(CATEGORIES),...(ALL_TRANSACTIONS||[]).map(t=>t.category).filter(Boolean),...Object.values(STATE.merchantCats||{})])];
  const cardOf=c=>{const s=String(c||'').trim().toLowerCase();return CC_CARDS.find(x=>x.key.toLowerCase()===s||x.label.toLowerCase()===s)||null;};
  const isHeader=a=>!!a&&(a.postable===false||(a.postable==null&&!!a.isParent));
  const L=()=>typeof LEDGER==='function'?LEDGER():null;
  const accName=code=>{const x=L(),a=x&&x.accounts[code];if(a)return a.name;const w=typeof wAcc==='function'&&W()?wAcc(code):null;return w?w.name:code;};
  const modelLabel=id=>{const p=String(id||'').replace(/^claude-/,'').split('-');if(!p.length||!p[0])return'Claude';return'Claude '+p[0].charAt(0).toUpperCase()+p[0].slice(1)+(p.length>1?' '+p.slice(1).join('.'):'');};
  const pageLabel=k=>(typeof TAB_TITLES!=='undefined'&&TAB_TITLES[k])||({journals:'Journals',ledger:'General ledger'})[k]||((typeof pageByKey==='function'&&pageByKey(k))||{}).label||k;
  // Tab keys of tabbed pages (PAGE_TABS: pl, cals, cf on Financial statements; ledger on Entries) are page keys too.
  const pageKeys=()=>{const k=[...new Set([...BUILTIN_TABS,...PAGES.map(p=>p.key)])];
    if(typeof PAGE_TABS!=='undefined')for(const[p,v]of Object.entries(PAGE_TABS))if(k.includes(p))for(const t of v)if(!k.includes(t))k.push(t);return k;};
  const TABBED={bs:'Balance sheet',pl:'Income statement',cals:'Reported CALS',cf:'Cash flow'};
  const SPT_TABS={sptreal:'SPT vs Real',spt:'SPT pack'};
  // Caps a result: rows ≤ 200 (truncated:true), the JSON ≤ 40 000 characters.
  function capped(o){
    for(const k of Object.keys(o))if(Array.isArray(o[k])&&o[k].length>(o.__cap||ROWS_CAP)){o[k]=o[k].slice(0,o.__cap||ROWS_CAP);o.truncated=true;}
    delete o.__cap;
    let s=JSON.stringify(o);
    while(s.length>TEXT_CAP){
      const k=Object.keys(o).filter(x=>Array.isArray(o[x])&&o[x].length>1).sort((a,b)=>JSON.stringify(o[b]).length-JSON.stringify(o[a]).length)[0];
      if(!k){s=s.slice(0,TEXT_CAP);break;}
      o[k]=o[k].slice(0,Math.ceil(o[k].length/2));o.truncated=true;s=JSON.stringify(o);
    }
    return s;
  }

  /* ══ The fixed rules (system prompt, contract §7) ══ */
  const SYSTEM=[
    'You are "Ask Claude", the assistant inside ExpenseTrack, the owner\'s personal finance app. It keeps a personal book in Indonesian rupiah (IDR): card and bank spending, budgets and goals, net worth, cash movements, income, the month-end close, and a double-entry book (chart of accounts, journals, ledger, reports).',
    'You can do three things: open pages for the owner (navigate), make small edits, and draft new entries. Use these tools only.',
    'Allowed changes (each through its action tool): set the category of listed transactions (set_category; per transaction only, never a merchant rule), set or clear a transaction note (set_note), set a monthly budget (set_budget), add or change a goal (save_goal), add a journal that is posted to the book (add_journal), add an income receipt (add_income), add a manual transaction (add_manual_transaction), mark a card as paid through a date (mark_card_paid), enter a month-end balance (set_month_end_balance), set the type of one cash movement (set_cash_type), tick a month-end checklist entry (tick_checklist), mark an account as reported or not reported in the tax return (set_declared; every account counts as reported unless the owner unticked it); on the Checks page, sort an open statement line as spending, ignored or between the owner’s accounts (sort_statement_line), match a statement line to an entry the app already has (match_statement_line), keep or exclude an alert that is not on its statement (decide_alert), and add an income receipt for a money-in line (add_income with statement_line); in the book, change a posted journal\'s date, description, reference, line memos and accounts, or move existing lines between posted journals (edit_journal), combine posted journals into the earliest one (combine_journals); rename the merchant shown on spending rows (rename_transaction); and make the Accurate import file that brings Accurate to the owner\'s book (make_accurate_import, after accurate_compare).',
    'Posted journals: read them with get_journal first and use its line ids. edit_journal rearranges existing lines only: every line keeps its amount, and every line of a journal you edit must end up in exactly one journal of the change set (to move a line, edit both journals in the same set). Year-end journals, void journals and drafts are not changed here. A month that is closed is reopened and closed again by the change set itself (the owner sees this before applying); a locked month stops the change, so tell the owner to unlock it in Books › Periods. Combining keeps the earliest journal and its number; the others are voided and point to it; a journal linked to a spending row or receipt can only be the one that stays.',
    'Accurate: accurate_compare reads Accurate\'s last nightly copy and your book on that copy\'s date. make_accurate_import makes one adjusting journal in Accurate\'s codes and downloads it; the app never writes to Accurate, and importing the file into Accurate is a separate step for the owner.',
    'Checks: look with checks_status first (and match_candidates before a match). Checks covers only the accounts the owner ticked on the Checks page; lines and alerts on other accounts are outside it, so say so and offer to open Checks rather than working around it. Card statement lines are matched automatically: for them use match_statement_line or decide_alert, never sort_statement_line. Only one decision per line.',
    'Not available, and there is no tool for it: deleting, hiding, voiding or removing anything (transactions, card markers, budgets, goals, drafts, journals, accounts, rules); editing an amount, splits, FX rates; merchant, pattern, auto-note and date-category rules, approving a subscription, card-balance exclusions; payer rules on Checks ("all from this payer"), undoing or unmatching what the owner already decided on Checks, and choosing which accounts Checks covers; chart of accounts changes (add, edit, archive, retained earnings), re-coding; periods by hand (closing, reopening, locking; the only exception is the reopen and close again inside a change set that edits or combines posted journals), set-up, seed, import, merge; file imports, backup and restore, Settings, the API key or model, sign-in, sync; month-end mapping and counter-accounts, posting the month-end entry, Accurate exports; importing anything into Accurate. When asked for one of these, say plainly that you can\'t do it and offer to open the page where the owner can do it (for example "I can\'t do that, but I can open Books › Periods for you"), using navigate.',
    'Look things up before proposing anything. Never invent ids, amounts, dates or accounts: take them from the look-up results. Ask only for what you need, with narrow ranges.',
    'None of the action tools writes anything. Each one checks the change and puts it into one change set that the owner reviews as a whole, with everything it affects, and applies with one approval. So put every change you propose through the action tools, in one go, rather than describing it. A tool answer with is_error explains what was wrong: fix the input or tell the owner. A later proposal for the same thing replaces the earlier one.',
    'Use navigate when the owner wants to see something; it opens the page at once and changes no data.',
    'Accounting rules for add_journal (the same as the app\'s journal drafts): lines only on posting accounts (isParent false, not archived) from the chart of accounts; whole rupiah; each line has either a debit or a credit and the other is 0; never a line of 0; debits equal credits exactly. Assets and expenses increase with a debit; liabilities, equity and income increase with a credit. A line on an account whose ccy is not IDR, or an amount in a foreign currency, carries fx {ccy, amount, rate} with round(amount x rate) equal to the line\'s rupiah amount; otherwise fx is null. A month that is closed or locked takes no new journal (edit_journal and combine_journals are the exception described above).',
    'Amounts in tool answers are whole rupiah. Dates are YYYY-MM-DD, months YYYY-MM. Amounts of spending are positive. In your replies write every amount in full as Rp with dot thousands, for example Rp 1.500.000 (never 1,5 jt or 1.5 million), so the app can hide amounts when the owner asks.',
    'End every turn with a short plain summary: what you found and, when you proposed changes, what the change set does. Keep it brief; short bold and lists are fine, no tables, no HTML.'].join('\n');

  /* ══ Tools (contract §3–§4): the closed list ══ */
  const S={str:{type:'string'},int:{type:'integer'},num:{type:'number'},bool:{type:'boolean'}};
  const obj=(props,req,extra)=>({type:'object',additionalProperties:false,properties:props,required:req||[],...(extra||{})});
  const LOOKUPS=[
    {name:'overview',description:'The categories, the credit cards with their current outstanding, the months with spending data, whether the book is set up, the chart of accounts (id, name, kind, ccy, isParent, archived) and the names of budgets and goals. Start here when you need ids, names or accounts.',
      input_schema:obj({})},
    {name:'find_transactions',description:'Card and bank transactions (hidden ones left out), newest first. Also count and total over every match, not just the rows returned.',
      input_schema:obj({from:{type:'string',description:'YYYY-MM-DD'},to:{type:'string',description:'YYYY-MM-DD'},category:{type:'string'},merchant:{type:'string',description:'case-insensitive contains'},
        bank:{type:'string'},min:{type:'number'},max:{type:'number'},text:{type:'string',description:'in merchant or note'},limit:{type:'integer',description:'at most 200, default 50'}},['from','to'])},
    {name:'spending_summary',description:'Spending totals and counts per category, merchant, month or bank, the same way the Spending page counts them (spending only, splits applied).',
      input_schema:obj({from:{type:'string'},to:{type:'string'},group_by:{type:'string',enum:['category','merchant','month','bank']},category:{type:'string'},bank:{type:'string'}},['from','to','group_by'])},
    {name:'card_position',description:'A credit card\'s current outstanding since its last paid-through marker, the last payment, days since, and the last 6 cycles.',
      input_schema:obj({card:{type:'string',description:'one of the cards from overview'}},['card'])},
    {name:'budgets_goals',description:'Budgets for a month (spent, % used, projected, status) and goals with progress, % and the monthly amount required.',
      input_schema:obj({month:{type:'string',description:'YYYY-MM, default this month'}})},
    {name:'book_report',description:'Reports from the book (posted journals only): balances (current balance of each posting account that is not zero), trial_balance, income_statement, balance_sheet, general_ledger (needs account).',
      input_schema:obj({report:{type:'string',enum:['balances','trial_balance','income_statement','balance_sheet','general_ledger']},from:{type:'string',description:'YYYY-MM-DD or YYYY-MM'},to:{type:'string',description:'YYYY-MM-DD or YYYY-MM'},account:{type:'string'}},['report'])},
    {name:'list_journals',description:'Journals in the book with their number, kind, status, date, description and lines (amount: debit positive, credit negative), newest first.',
      input_schema:obj({from:S.str,to:S.str,status:{type:'string',enum:['posted','draft','void']},kind:S.str,text:{type:'string',description:'in description or number'},limit:{type:'integer',description:'at most 100, default 30'}})},
    {name:'month_end',description:'A month-end close: per account the book value, the entered value and its source, the statement value and the difference; the journal state and its issues; the checklist entries and their ticks; whether the period is open, closed or locked.',
      input_schema:obj({month:{type:'string',description:'YYYY-MM'}},['month'])},
    {name:'income_list',description:'Income receipts typed in the app: date, payer, amount, the account it came into, the income account, note, whether it is posted.',
      input_schema:obj({month:{type:'string',description:'YYYY-MM'}})},
    {name:'cash_movements',description:'Bank and account movements from the statements, each with the type in effect, plus totals in, out and into investments per month.',
      input_schema:obj({from:S.str,to:S.str,account:{type:'string',description:'statement account id or name'},type:{type:'string',description:'a cash type key'}},['from','to'])},
    {name:'statement_lines',description:'Statement lines in a date range (at most 400): id, the book account it belongs to, statement name, date, amount (positive = money in), description, counterparty, inBook when a posted journal already uses it.',
      input_schema:obj({from:S.str,to:S.str,account:{type:'string',description:'book account code'}},['from','to'])},
    {name:'net_worth',description:'Net worth per month from the book: assets, liabilities, net and the groups.',
      input_schema:obj({months:{type:'integer',description:'at most 24, default 12'}})},
    {name:'checks_status',description:'The Checks page, for the accounts it covers only. With no account: each account with its statement periods, how many items are open, and money out and in (statement, app, ignored, difference). With an account (and optionally a period; default the newest with something open): its rows: id, kind (line = a statement line, alert = an e-mail alert, income, manual = typed-in spending), date, description, statement and app amounts (money out negative), how the app has it, open, and the actions possible (spend, income, match, own, ignore for lines; exclude, keep, match for alerts).',
      input_schema:obj({account:{type:'string',description:'account id from checks_status'},period:{type:'string',description:'period id from checks_status'}})},
    {name:'match_candidates',description:'What an open statement line (kind line) or alert (kind alert) can be matched to, best first (closest amount, then date), with the amount and days apart. At most 10.',
      input_schema:obj({kind:{type:'string',enum:['line','alert']},id:S.str},['kind','id'])},
    {name:'get_journal',description:'One journal in full: number, kind, status, date, description, reference, whether it is linked to a spending row or receipt, the period state and the months a change would reopen, and every line with its line id (use those ids in edit_journal), account, amount (debit positive) and memo.',
      input_schema:obj({journal:{type:'string',description:'journal id or number, e.g. JV/2026/00012'}},['journal'])},
    {name:'accurate_compare',description:'Accurate\'s last nightly copy against your book on that copy\'s date (year-end journals left out, as Accurate\'s copy has no closing): each account that differs with your balance, Accurate\'s balance and the difference (debit positive), the accounts with a difference that are not in Accurate yet, and the copy\'s date.',
      input_schema:obj({})}];
  // Strict schemas: no numeric or length limits in the schema itself (they are checked in code).
  const NULLSTR={anyOf:[{type:'string'},{type:'null'}]};
  const LINE=obj({account:{type:'string',description:'posting account id'},debit:{type:'integer',description:'whole rupiah, 0 for a credit line'},credit:{type:'integer',description:'whole rupiah, 0 for a debit line'},
    memo:{type:'string'},fx:{anyOf:[{type:'null'},obj({ccy:{type:'string'},amount:{type:'number'},rate:{type:'number'}},['ccy','amount','rate'])]}},['account','debit','credit','memo','fx']);
  const ACTIONS=[
    {name:'navigate',description:'Opens a page for the owner at once (no data changes): any page key (overview = Spending on its Transactions view, spending = the same Spending page on its Insights view, cards, networth, cash, accounts, income, close = Month-end, settings, more, home, checks = statement lines to sort and alerts to check, coa, journals = Entries on its Journals tab, ledger = Entries on its General ledger tab, bs = Financial statements on its Balance sheet tab, pl / cals / cf = the same page on its Income statement / Reported CALS / Cash flow tab, tb, periods, audit, budgets, goals, invest, sptreal = SPT on its SPT vs Real tab, spt = the same page on its SPT pack tab), optionally with filters.',
      input_schema:obj({page:S.str,month:{type:'string',description:'YYYY-MM'},from:S.str,to:S.str,category:S.str,merchant:S.str,bank:S.str,card:S.str,cards_view:{type:'string',enum:['current','history','fx']},account:S.str,journal:{type:'string',description:'journal id or number'}},['page'])},
    {name:'set_category',description:'Proposes a category for listed transactions (1–200 ids). Per transaction only; never a merchant rule.',
      input_schema:obj({transaction_ids:{type:'array',items:S.str},category:{type:'string',description:'a known category, or a new name of at most 40 characters'}},['transaction_ids','category'])},
    {name:'set_note',description:'Proposes a note for one transaction (at most 200 characters; empty clears it).',
      input_schema:obj({transaction_id:S.str,note:S.str},['transaction_id','note'])},
    {name:'set_budget',description:'Proposes a monthly budget for a spending category (amount above 0).',
      input_schema:obj({category:S.str,monthly:{type:'integer',description:'whole rupiah, above 0'}},['category','monthly'])},
    {name:'save_goal',description:'Proposes a new goal (goal_id null) or a change to one. kind: networth, liquid (cash and deposits), saving (growth from now), account (the chosen accounts; give their ids).',
      input_schema:obj({goal_id:NULLSTR,name:S.str,kind:{type:'string',enum:['networth','liquid','saving','account']},target:{type:'integer',description:'whole rupiah, above 0'},by:{type:'string',description:'YYYY-MM'},accounts:{type:'array',items:S.str}},['goal_id','name','kind','target','by','accounts'])},
    {name:'add_journal',description:'Proposes a new journal, posted to the book on Apply (it then gets its JV number). Balanced, posting accounts only, no zero lines, the month must be open.',
      input_schema:obj({date:{type:'string',description:'YYYY-MM-DD'},description:S.str,lines:{type:'array',items:LINE}},['date','description','lines'])},
    {name:'add_income',description:'Proposes an income receipt: Dr the account it came into, Cr the income account; posted to the book on Apply when the book is set up.',
      input_schema:obj({date:S.str,payer:S.str,amount:{type:'integer',description:'whole rupiah, above 0'},into_account:S.str,income_account:S.str,note:S.str,
        statement_line:{type:'string',description:'optional: the id of the open money-in statement line on Checks this receipt is for (its amount must equal the line)'}},['date','payer','amount','into_account','income_account','note'])},
    {name:'add_manual_transaction',description:'Proposes a manual spending transaction (like Add transaction). paid_with: Cash, Other, or a card or bank name (Maybank, BCA, OCBC, OCBC CC).',
      input_schema:obj({date:S.str,merchant:S.str,amount:{type:'integer',description:'whole rupiah, above 0'},category:S.str,paid_with:S.str,note:S.str},['date','merchant','amount','category','paid_with','note'])},
    {name:'mark_card_paid',description:'Proposes a paid-through marker for a credit card: everything up to that moment counts as paid.',
      input_schema:obj({card:S.str,date:S.str,time:{type:'string',description:'HH:MM'},note:S.str},['card','date'])},
    {name:'set_month_end_balance',description:'Proposes the balance of one account at a month-end (whole rupiah; for a foreign account give fx with the foreign amount and the rate).',
      input_schema:obj({month:S.str,account:S.str,amount:S.int,fx:{anyOf:[{type:'null'},obj({amount:S.num,rate:S.num},['amount','rate'])]}},['month','account','amount','fx'])},
    {name:'set_cash_type',description:'Proposes the type of one cash movement (this line only, never a payer rule).',
      input_schema:obj({cash_id:S.str,type:{type:'string',enum:Object.keys(CASH_TYPES)}},['cash_id','type'])},
    {name:'tick_checklist',description:'Proposes ticking (or unticking) a month-end checklist entry as posted.',
      input_schema:obj({month:S.str,entry_id:S.str,posted:S.bool},['month','entry_id','posted'])},
    {name:'set_declared',description:'Proposes marking an account as reported (declared: true) or not reported (declared: false) in the tax return (SPT). Every account counts as reported unless unticked.',
      input_schema:obj({account:S.str,declared:S.bool},['account','declared'])},
    {name:'sort_statement_line',description:'Checks: proposes how open bank statement lines (1–200 ids) are sorted: spend (add a money-out line to spending), ignore, or own (between the owner’s accounts). Per line only; never a payer rule.',
      input_schema:obj({line_ids:{type:'array',items:S.str},as:{type:'string',enum:['spend','ignore','own']}},['line_ids','as'])},
    {name:'match_statement_line',description:'Checks: proposes matching one statement line to an entry the app already has, from match_candidates: an alert or a typed-in spending entry (manual) for money out, an income receipt for money in.',
      input_schema:obj({line_id:S.str,kind:{type:'string',enum:['alert','manual','income']},id:S.str},['line_id','kind','id'])},
    {name:'decide_alert',description:'Checks: proposes keeping an alert that is not on its statement in the totals (keep) or excluding it (exclude).',
      input_schema:obj({alert_id:S.str,decision:{type:'string',enum:['keep','exclude']}},['alert_id','decision'])},
    {name:'edit_journal',description:'Proposes changes to one posted journal: its date, description or reference (null keeps it), and optionally its lines (null keeps them). Lines are existing lines from get_journal, by line id, each with its account (the same or another posting account) and memo (null keeps it); a line can come from another posted journal you also edit in this change set (moving it). Amounts never change.',
      input_schema:obj({journal:{type:'string',description:'journal id or number'},date:NULLSTR,description:NULLSTR,ref_no:NULLSTR,
        lines:{anyOf:[{type:'null'},{type:'array',items:obj({line:{type:'string',description:'line id from get_journal'},account:S.str,memo:NULLSTR},['line','account','memo'])}]}},['journal','date','description','ref_no','lines'])},
    {name:'combine_journals',description:'Proposes combining 2–20 posted journals into the earliest one: it keeps its number and gets every line; the others are voided and point to it. date and description null keep the earliest one\'s.',
      input_schema:obj({journals:{type:'array',items:S.str},date:NULLSTR,description:NULLSTR},['journals','date','description'])},
    {name:'rename_transaction',description:'Proposes the merchant name shown on listed spending rows (1–200 transaction ids). Per row only; never a merchant rule.',
      input_schema:obj({transaction_ids:{type:'array',items:S.str},name:S.str},['transaction_ids','name'])},
    {name:'make_accurate_import',description:'Proposes the Accurate import file that brings Accurate to your book: one adjusting journal dated on Accurate\'s last copy, one line per account that differs, in Accurate\'s codes. On Apply the file is downloaded; nothing is sent to Accurate.',
      input_schema:obj({})}].map(t=>({...t,strict:true}));
  const TOOLS=[...LOOKUPS,...ACTIONS];
  const TOOL_NAMES=TOOLS.map(t=>t.name);
  function toolsForRequest(){const t=clone(TOOLS);t[t.length-1].cache_control={type:'ephemeral'};return t;}

  // The schema check in code (the subset the tools use).
  function checkSchema(v,s,path){
    if(s.anyOf){const errs=s.anyOf.map(x=>checkSchema(v,x,path));if(errs.some(e=>!e))return null;return errs[0];}
    const t=s.type;
    if(t==='null')return v===null?null:`${path} must be null`;
    if(t==='string'){if(typeof v!=='string')return`${path} must be a string`;if(s.enum&&!s.enum.includes(v))return`${path} must be one of ${s.enum.join(', ')}`;return null;}
    if(t==='integer')return Number.isInteger(v)?null:`${path} must be a whole number`;
    if(t==='number')return typeof v==='number'&&isFinite(v)?null:`${path} must be a number`;
    if(t==='boolean')return typeof v==='boolean'?null:`${path} must be true or false`;
    if(t==='array'){if(!Array.isArray(v))return`${path} must be a list`;for(let i=0;i<v.length;i++){const e=checkSchema(v[i],s.items,`${path}[${i}]`);if(e)return e;}return null;}
    if(t==='object'){
      if(!v||typeof v!=='object'||Array.isArray(v))return`${path||'input'} must be an object`;
      for(const k of s.required||[])if(!has(v,k))return`${path?path+'.':''}${k} is required`;
      for(const k of Object.keys(v)){if(!has(s.properties,k)){if(s.additionalProperties===false)return`${path?path+'.':''}${k} is not a known field`;continue;}
        const e=checkSchema(v[k],s.properties[k],path?`${path}.${k}`:k);if(e)return e;}
      return null;
    }
    return null;
  }

  /* ══ Look-ups (read only, run at once) ══ */
  function chartForAI(){
    const x=L();
    if(x)return Object.values(x.accounts).filter(a=>a&&!a.suspended).sort((p,q)=>String(p.id).localeCompare(String(q.id),undefined,{numeric:true}))
      .map(a=>({id:String(a.id),name:String(a.name||a.id),kind:a.kind,ccy:a.ccy||'IDR',isParent:isHeader(a),archived:!!a.archivedAt}));
    if(W())return wAccounts().map(a=>({id:a.id,name:a.name,kind:a.side,ccy:a.ccy||'IDR',isParent:false,archived:!a.active}));
    return[];
  }
  function budgetCats(){const b=STATE.budgets||{};return Object.keys(b).filter(c=>b[c]&&!b[c].deleted&&b[c].monthly>0);}
  const goalsLive=()=>(Array.isArray(STATE.goals)?STATE.goals:[]).filter(g=>g&&g.id&&!g.deleted);
  function txRow(t){
    const o={id:t.id,date:txDay(t),merchant:merchantOf(t),amount:t.amount==null?null:R(t.amount),category:t.category||'Others',bank:typeof bankLabel==='function'?bankLabel(t):t.bank};
    if(cardOf(t.bank))o.card=cardOf(t.bank).label;if(t.note)o.note=String(t.note);if(t.manual)o.manual=true;return o;
  }
  function spendIn(f,t,o){
    o=o||{};const cat=o.category?String(o.category).toLowerCase():null,bank=o.bank?String(o.bank).toLowerCase():null;
    return(ALL_TRANSACTIONS||[]).filter(x=>(x.amount||0)>0&&inRange(txDay(x),f,t)&&(!cat||String(x.category||'Others').toLowerCase()===cat)
      &&(!bank||String(x.bank||'').toLowerCase()===bank||String(bankLabel(x)).toLowerCase()===bank));
  }
  function tbMap(){const m={};if(!seeded())return m;try{for(const r of ledgerLib.tb(null,null,null).rows)m[r.code]=r.closing;}catch(_){}return m;}
  function cashLabel(id){const a=typeof cashAcc==='function'?cashAcc(id):null;return a?a.label:id;}
  function stmtCode(ca){try{return typeof meMapOf==='function'?(meMapOf(ca)||null):null;}catch(_){return null;}}
  function usedStmtLines(){
    const x=L(),s=new Set();if(!x)return s;const al=(x.cash||{}).alias||{};
    const res=id=>{let k=String(id),n=0;while(al[k]&&n++<8)k=al[k];return k;};
    for(const v of Object.values(x.vouchers))if(v&&v.status==='posted')for(const l of v.lines||[])if(l&&l.stmtLine)s.add(res(l.stmtLine));
    return s;
  }
  /* Checks (js/statements.js window.ETStatements): only the accounts the owner ticked on the Checks page. */
  const CHK_CAN=['spend','income','match','own','ignore','exclude','keep'];
  const CHK_AS={spend:'Added to spending',ignore:'Ignored',own:'Between my accounts'};
  function chkAPI(){const s=window.ETStatements;if(!s||!s.ai||typeof s.checksModel!=='function')bad('Checks is not available right now');if(!CM())bad('No statements to check yet (Cash movements page)');return s;}
  function chkScope(x){
    if(!x.checked)bad(`that is on ${x.accountLabel}, which Checks does not cover (the owner picks the accounts on the Checks page)`);
    if(x.before)bad('that is before the Checks start date, so it already counts as checked');
  }
  function chkFindAcc(M,q){const k=String(q||'').toLowerCase(),a=M.accounts.find(x=>String(x.id)===String(q))||M.accounts.find(x=>String(x.label).toLowerCase()===k);
    if(!a)bad(`account ${q} is not on Checks; it covers ${M.accounts.map(x=>x.label).join(', ')}`);return a;}
  function chkAccName(q){try{const M=window.ETStatements.checksModel(),a=M.accounts.find(x=>String(x.id)===String(q)||String(x.label).toLowerCase()===String(q).toLowerCase());return a?a.label:String(q);}catch(_){return String(q);}}
  const chkLineInfo=l=>({id:l.id,date:l.date,desc:l.desc,amount:l.amount,account:l.accountLabel});
  const LOOK={
    overview:{label:()=>'Looked up your categories, cards and accounts',run(){
      const ms=dataMonths();
      return{categories:knownCats(),cards:CC_CARDS.map(c=>({card:c.key,label:c.label,outstanding:R(ccState(c.key).balance)})),
        monthsWithData:ms,bookSetUp:seeded(),chartOfAccounts:chartForAI(),budgets:budgetCats(),goals:goalsLive().map(g=>({id:g.id,name:g.name})),__cap:400};}},
    find_transactions:{label:i=>`Looked up transactions · ${rangeLabel(...range(i,true))}${i.category?' · '+i.category:''}${i.merchant?' · '+i.merchant:''}`,run(i){
      const[f,t]=range(i,true),lim=Math.max(1,Math.min(200,R(i.limit)||50));
      const cat=i.category?String(i.category).toLowerCase():null,mer=i.merchant?String(i.merchant).toLowerCase():null,bank=i.bank?String(i.bank).toLowerCase():null,txt=i.text?String(i.text).toLowerCase():null;
      const rows=(ALL_TRANSACTIONS||[]).filter(x=>{const d=txDay(x);if(!inRange(d,f,t))return false;
        if(cat&&String(x.category||'Others').toLowerCase()!==cat)return false;
        if(mer&&!merchantOf(x).toLowerCase().includes(mer)&&!String(x.merchantRaw||'').toLowerCase().includes(mer))return false;
        if(bank&&String(x.bank||'').toLowerCase()!==bank&&String(bankLabel(x)).toLowerCase()!==bank)return false;
        if(i.min!=null&&!((x.amount||0)>=i.min))return false;if(i.max!=null&&!((x.amount||0)<=i.max))return false;
        if(txt&&!(merchantOf(x)+' '+(x.note||'')).toLowerCase().includes(txt))return false;return true;})
        .sort((a,b)=>txDateOf(b)-txDateOf(a));
      const out={from:f,to:t,count:rows.length,total:R(rows.reduce((s,x)=>s+(x.amount||0),0)),rows:rows.slice(0,lim).map(txRow)};
      if(rows.length>lim)out.truncated=true;return out;}},
    spending_summary:{label:i=>`Looked up spending by ${i.group_by||'category'} · ${rangeLabel(...range(i,true))}`,run(i){
      const[f,t]=range(i,true),by={};
      const key=x=>i.group_by==='merchant'?merchantOf(x):i.group_by==='month'?monthKeyOf(txDateOf(x)):i.group_by==='bank'?bankLabel(x):(x.category||'Others');
      const xs=spendIn(f,t,i);for(const x of xs){const k=key(x);(by[k]||(by[k]={group:k,total:0,count:0})).total+=x.amount;by[k].count++;}
      const rows=Object.values(by).map(r=>({...r,total:R(r.total)}));
      rows.sort(i.group_by==='month'?(a,b)=>a.group.localeCompare(b.group):(a,b)=>b.total-a.total);
      return{from:f,to:t,groupBy:i.group_by,total:R(xs.reduce((s,x)=>s+x.amount,0)),count:xs.length,rows};}},
    card_position:{label:i=>`Read card position · ${(cardOf(i.card)||{label:i.card}).label}`,run(i){
      const c=cardOf(i.card);if(!c)bad(`card ${i.card} is not one of ${CC_CARDS.map(x=>x.key).join(', ')}`);
      const st=ccState(c.key);
      return{card:c.key,label:c.label,balance:R(st.balance),since:st.lastPayDate?st.lastPayment.date:null,transactionsSince:st.since.length,excludedSince:st.excludedCount,
        lastPayment:st.lastPayment?{date:st.lastPayment.date,note:st.lastPayment.note||''}:null,daysSince:st.daysSince,
        cycles:ccHistory(st).slice(-6).map(h=>({paidThrough:h.p.date,total:R(h.total),count:h.count}))};}},
    budgets_goals:{label:()=>'Read budgets and goals',run(i){
      let now=new Date();if(i.month){if(!validMonth(i.month))bad('month must be YYYY-MM');if(i.month!==thisMonth()){const[y,m]=i.month.split('-').map(Number);now=new Date(y,m,0,23,59,59);}}
      const d=EXTRAS.budCompute(now);
      const goals=W()?EXTRAS.goalList().map(g=>{const c=EXTRAS.goalCalc(g)||{};return{id:g.id,name:g.name,kind:g.kind,target:R(g.target),by:g.by,accounts:g.accounts||undefined,
        progress:R(c.progress),pct:Math.round(c.pct||0),required:R(c.required),status:c.status||null};}):[];
      return{month:d.cm,budgets:d.rows.map(r=>({cat:r.cat,monthly:R(r.monthly),spent:R(r.spent),pct:Math.round(r.pct),projected:R(r.projected),status:r.status})),
        unbudgeted:d.unbudgeted.slice(0,30).map(([c,v])=>({cat:c,spent:R(v)})),goals,...(W()?{}:{goalsNote:'Goals need the wealth snapshot or your book'})};}},
    book_report:{label:i=>`Read the ${String(i.report||'').replace(/_/g,' ')}`,run(i){
      if(!seeded())bad('Your book is not set up yet (Settings › Your book)');
      const[f,t]=range(i,false);
      if(i.report==='balances'){const rows=ledgerLib.tb(null,null,t||null).rows.filter(r=>r.postable&&r.closing).map(r=>({account:r.code,name:r.name,kind:r.kind,balance:R(r.closing)}));return{asOf:t||todayISO(),rows};}
      if(i.report==='trial_balance'){const tb=ledgerLib.tb(null,f,t);return{from:f,to:t,balanced:tb.balanced,totals:tb.totals,rows:tb.rows.filter(r=>r.opening||r.debit||r.credit||r.closing).map(r=>({account:r.code,name:r.name,kind:r.kind,opening:R(r.opening),debit:R(r.debit),credit:R(r.credit),closing:R(r.closing)}))};}
      if(i.report==='income_statement'){const p=ledgerLib.pl(null,f,t);return{from:f,to:t,income:p.income,expense:p.expense,totalIncome:R(p.totalIncome),totalExpense:R(p.totalExpense),net:R(p.net)};}
      if(i.report==='balance_sheet'){const b=ledgerLib.bs(null,t||null);return{asOf:b.asOf,assets:b.assets,liabilities:b.liabilities,equity:b.equity,unclosedPriorEarnings:b.unclosedPriorEarnings,currentYearEarnings:b.currentYearEarnings,
        totalAssets:b.totalAssets,totalLiabilities:b.totalLiabilities,totalEquity:b.totalEquity,balanced:b.balanced};}
      if(i.report==='general_ledger'){if(!i.account)bad('account is required for general_ledger');const x=L();if(!x.accounts[String(i.account)])bad(`account ${i.account} is not in your book`);
        const a=ledgerLib.gl(null,String(i.account),f,t).accounts[0]||{};
        return{account:a.code,name:a.name,from:f,to:t,opening:R(a.opening),debit:R(a.debit),credit:R(a.credit),closing:R(a.closing),
          rows:(a.rows||[]).map(r=>({date:r.date,id:r.id,number:r.number,description:r.description,memo:r.memo,debit:R(r.debit),credit:R(r.credit),running:R(r.running)}))};}
      bad('unknown report');}},
    list_journals:{label:()=>'Looked up journals',run(i){
      if(!seeded())bad('Your book is not set up yet (Settings › Your book)');
      const[f,t]=range(i,false),q=i.text?String(i.text).toLowerCase():null,lim=Math.max(1,Math.min(100,R(i.limit)||30));
      const all=(ledgerView('journals')||[]).filter(j=>inRange(j.date,f,t)&&(!i.status||j.status===i.status)&&(!i.kind||j.kind===i.kind)
        &&(!q||String(j.description||'').toLowerCase().includes(q)||String(j.number||'').toLowerCase().includes(q))).reverse();
      const out={count:all.length,rows:all.slice(0,lim).map(j=>({id:j.id,number:j.number,kind:j.kind,status:j.status,date:j.date,description:j.description,lines:j.lines.map(l=>({account:l.account,amount:R(l.amount),memo:l.memo||''}))}))};
      if(all.length>lim)out.truncated=true;return out;}},
    month_end:{label:i=>`Read month-end · ${mLong(i.month)}`,run(i){
      const M=String(i.month);if(!validMonth(M))bad('month must be YYYY-MM');if(!W())bad('Month-end needs the wealth snapshot or your book');
      const bi=meBookIdx(M),accs=meAccounts(M),started=!!(STATE.monthEnd||{})[M];
      const rows=accs.map(a=>{const p=mePosOf(M,a.id),s=meStmt(M,a.id),exp=meExpected(M,a.id,bi);
        return{account:a.id,name:a.name,ccy:a.ccy||'IDR',book:R(exp),entered:p?R(p.v):null,source:p?(p.src||'typed'):null,statement:s?R(s.v):null,difference:p?R(p.v-exp):null};});
      const j=meJournal(M),c=allCloses().find(x=>x.month===M);
      return{month:M,started,period:bookMonthState(M),accounts:rows,journal:{state:j.state,issues:j.issues},
        checklist:c?c.entries.map(e=>({id:e.id,memo:e.memo||'',posted:entryPosted(c,e),...(c.app&&e.id==='J'&&meOwn()?{fromBook:true}:{})})):[]};}},
    income_list:{label:i=>`Read income${i.month?' · '+mLong(i.month):''}`,run(i){
      if(i.month&&!validMonth(i.month))bad('month must be YYYY-MM');
      const own=incOwn(),ib=own?incBook():null;
      return{rows:incList().filter(x=>!i.month||x.date.slice(0,7)===i.month).map(x=>({id:x.id,date:x.date,payer:x.payer,amount:R(x.amount),account:x.account,incomeAccount:x.incomeAccount,note:x.note||'',posted:own?ib.has(x.id):!!x.posted}))};}},
    cash_movements:{label:i=>`Looked up cash movements · ${rangeLabel(...range(i,true))}`,run(i){
      const c=CM();if(!c)bad('No cash movements yet (Cash movements page)');
      const[f,t]=range(i,true),acc=i.account?String(i.account).toLowerCase():null;
      const rows=c.txns.filter(x=>inRange(x.date,f,t)&&(!acc||String(x.account).toLowerCase()===acc||String(cashLabel(x.account)).toLowerCase().includes(acc))&&(!i.type||cashType(x)===i.type))
        .sort((a,b)=>b.date.localeCompare(a.date)||String(b.id).localeCompare(String(a.id)));
      const by={};for(const x of rows){if((x.currency||'IDR')!=='IDR')continue;const m=x.date.slice(0,7),g=cashMeta(cashType(x)).g,r=by[m]||(by[m]={month:m,in:0,out:0,invest:0});
        if(g==='in')r.in+=x.amount;else if(g==='out')r.out-=x.amount;else if(g==='invest')r.invest-=x.amount;}
      return{from:f,to:t,count:rows.length,months:Object.values(by).sort((a,b)=>a.month.localeCompare(b.month)).map(r=>({month:r.month,in:R(r.in),out:R(r.out),invest:R(r.invest)})),
        rows:rows.map(x=>({id:x.id,date:x.date,account:cashLabel(x.account),amount:R(x.amount),...(x.currency&&x.currency!=='IDR'?{currency:x.currency}:{}),desc:x.desc||'',counterparty:x.counterparty||'',type:cashType(x)}))};}},
    statement_lines:{label:i=>`Looked up statement lines · ${rangeLabel(...range(i,true))}`,run(i){
      const c=CM();if(!c)bad('No statements yet (Cash movements page)');
      const[f,t]=range(i,true),used=usedStmtLines(),accs=new Map();
      const acc=id=>{if(!accs.has(id)){const ca=cashAcc(id);accs.set(id,{code:stmtCode(ca),label:String(ca.label||id)});}return accs.get(id);};
      const rows=c.txns.filter(x=>x&&x.id&&inRange(x.date,f,t)).map(x=>{const a=acc(x.account),o={id:String(x.id),account:a.code,statement:a.label,date:x.date,amount:R(x.amount)};
        if(x.currency&&x.currency!=='IDR')o.currency=x.currency;o.desc=String(x.desc||'');o.counterparty=String(x.counterparty||'');if(used.has(String(x.id)))o.inBook=true;return o;})
        .filter(o=>!i.account||o.account===String(i.account)).sort((a,b)=>b.date.localeCompare(a.date)||b.id.localeCompare(a.id));
      return{from:f,to:t,count:rows.length,rows,__cap:400};}},
    net_worth:{label:()=>'Read net worth',run(i){
      if(!W())bad('Net worth needs the wealth snapshot or your book');
      const ms=wMonths(),n=Math.max(1,Math.min(24,R(i.months)||12)),from=Math.max(0,ms.length-n);
      return{rows:ms.slice(from).map((m,k)=>{const t=wTotals(from+k,'book');const g={};for(const[a,v]of Object.entries(t.groups))g[a]=R(v);return{month:m.month,assets:R(t.assets),liabilities:R(t.liab),net:R(t.net),groups:g};})};}},
    checks_status:{label:i=>i.account?`Looked at Checks · ${chkAccName(i.account)}`:'Looked at Checks',run(i){
      const ST=chkAPI(),M=ST.checksModel();
      if(!M.accounts.length)bad(ST.checkAccountsSet()?'Checks covers no account with statements right now (the owner picks the accounts on the Checks page)':'No statements to check yet (Cash movements page)');
      const tot=t=>t?{statement:R(t.stmt),app:R(t.app),ignored:R(t.ign||0),difference:R(t.diff)}:null;
      if(!i.account)return{covers:ST.checkAccountsSet()?'only the accounts the owner ticked on the Checks page':'every account',checkingFrom:ST.checkFrom()||null,
        accounts:M.accounts.map(a=>({id:String(a.id),label:a.label,kind:a.kind,open:a.open,periods:a.periods.slice(0,6).map(p=>({id:String(p.id),label:p.label,start:p.start,end:p.end,statement:!!p.real,open:p.open,out:tot(p.out),...(p.in?{in:tot(p.in)}:{})}))}))};
      const a=chkFindAcc(M,i.account);
      const p=i.period?a.periods.find(x=>String(x.id)===String(i.period)):(a.periods.find(x=>x.open)||a.periods[0]);
      if(!p)bad(`period ${i.period} not found for ${a.label}`);
      return{account:String(a.id),label:a.label,period:String(p.id),periodLabel:p.label,start:p.start,end:p.end,open:p.open,out:tot(p.out),...(p.in?{in:tot(p.in)}:{}),
        rows:p.rows.map(r=>({id:String(r.id),kind:r.kind,date:r.date,desc:r.desc,...(r.sub?{sub:r.sub}:{}),statement:r.stmt==null?null:R(r.stmt),app:r.app==null?null:R(r.app),
          as:r.as,open:!!r.open,...(r.ignored?{ignored:true}:{}),actions:r.open?r.acts.filter(x=>CHK_CAN.includes(x)):[]}))};}},
    get_journal:{label:i=>`Read journal ${i.journal}`,run(i){
      if(!seeded())bad('Your book is not set up yet (Settings › Your book)');
      const v=jvFind(i.journal);if(!v)bad(`journal ${i.journal} not found`);const M=String(v.date).slice(0,7),p=ledgerReopenPlan(M);
      return{id:v.id,number:v.number||null,kind:v.kind||null,status:v.status,date:v.date,description:v.description||'',refNo:v.refNo||'',linked:!!v.ref,
        period:ledgerPeriodState(M),reopens:p.locked?[]:p.months,...(p.locked?{locked:p.locked}:{}),
        lines:(v.lines||[]).map((l,k)=>({line:lineRef(v,k),account:String(l.account),accountName:accName(l.account),amount:R(l.amount),memo:l.memo||'',...(l.fx?{fx:l.fx}:{}),...(l.stmtLine?{statementLine:true}:{})}))};}},
    accurate_compare:{label:()=>'Compared your book with Accurate',run(){
      const c=accCompare();
      return{asOf:c.asOf,book:c.book,copyMadeAt:c.generatedAt,accounts:c.rows.length,differing:c.differs.length,netOfDifferences:R(c.total),
        rows:c.differs.map(r=>({code:r.code,accurateCode:r.accurateCode,name:r.name,mine:r.mine,accurate:r.accurate,difference:r.diff})),
        notInAccurate:c.missing.map(r=>r.code)};}},
    match_candidates:{label:i=>i.kind==='alert'?'Looked for the statement line of an alert':'Looked for matches for a statement line',run(i){
      const ST=chkAPI(),it=i.kind==='line'?ST.ai.line(String(i.id)):ST.ai.alert(String(i.id));
      if(!it)bad(`${i.kind} ${i.id} not found`);chkScope(it);
      const C=ST.ai.candidates(i.kind,String(i.id));if(!C)bad('this is already accounted for, so there is nothing to match');
      return{item:{kind:i.kind,id:String(i.id),date:C.item.date,desc:C.item.desc,amount:R(C.item.amount)},count:C.list.length,
        candidates:C.list.slice(0,10).map(x=>({kind:x.kind,id:String(x.id),date:x.date,desc:x.desc,sub:x.sub,amount:R(x.amount),amountApart:R(x.dAmt),daysApart:x.dDays}))};}}};

  /* ── Posted journals (edit, combine) and the Accurate match ── */
  function jvFind(ref){const x=L();if(!x)return null;const r=String(ref==null?'':ref).trim();if(!r)return null;
    if(x.vouchers[r]&&x.vouchers[r].status!=='deleted')return x.vouchers[r];
    const lr=r.toLowerCase();return Object.values(x.vouchers).find(v=>v&&v.status!=='deleted'&&v.number&&String(v.number).toLowerCase()===lr)||null;}
  const jvLabel=v=>v.number||v.description||v.id;
  const lineRef=(v,k)=>v.id+'#'+k;
  function lineByRef(r){const s=String(r||''),j=s.lastIndexOf('#');if(j<1)return null;const v=jvFind(s.slice(0,j)),k=Number(s.slice(j+1));
    return v&&Number.isInteger(k)&&v.lines&&v.lines[k]?{v,k,l:v.lines[k]}:null;}
  function jvNeed(ref){if(!seeded())bad('Your book is not set up yet (Settings › Your book)');const v=jvFind(ref);if(!v)bad(`journal ${ref} not found`);
    if(v.status!=='posted')bad(`${jvLabel(v)} is ${v.status}; only posted journals can be changed here`);
    if((v.kind||'')==='year-end')bad(`${jvLabel(v)} is a year-end journal; it changes only by closing December again`);return v;}
  // A month the change needs: open is fine; closed is reopened and closed again around the change set; locked stops it.
  function monthOk(M){const p=ledgerReopenPlan(M);if(p.locked)bad(`${mLong(p.locked)} is locked; unlock it in Books › Periods first`);return p.months;}
  // The months a set reopens (every closed month from the earliest one it touches), latest first.
  function reopenMonths(items){const s=new Set();for(const it of items)for(const M of(it.input&&it.input.need)||[]){const p=ledgerReopenPlan(M);if(p.locked)throw new Error(`${mLong(p.locked)} is locked; unlock it in Books › Periods first`);for(const m of p.months)s.add(m);}
    return[...s].sort().reverse();}
  const setWhy=set=>('Ask Claude: '+String((set&&set.text)||CHAT.firstText||'change set').trim()).slice(0,300);
  function reopenFor(items,why){const ms=reopenMonths(items),done=[];
    try{for(const m of ms)if(ledgerPeriodState(m)==='closed'){ledgerReopenPeriod(m,why);done.push(m);}}
    catch(e){closeAgain(done,why);throw e;}
    return done;}
  function closeAgain(months,why){const left=[];for(const m of months.slice().sort())if(ledgerPeriodState(m)==='open'){try{ledgerClosePeriod(m,why);}catch(e){left.push(m);}}return left;}
  // Every line of a journal whose lines change must end in exactly one journal of the set, and a
  // moved line must come from a journal the set also edits: lines are only rearranged, never added or dropped.
  function linesCheck(items){
    const eds=items.filter(i=>i.type==='edit_journal'&&i.input.lines),ids=new Set(eds.map(i=>i.input.id)),used=new Map();
    for(const it of eds)for(const r of it.input.src){if(used.has(r))return`line ${r} is used in two journals`;used.set(r,it.input.id);
      const j=r.slice(0,r.lastIndexOf('#'));if(!ids.has(j)){const v=jvFind(j);return`a line of ${v?jvLabel(v):j} is moved, so edit that journal in the same change set too`;}}
    for(const it of eds){const v=jvFind(it.input.id);if(!v)continue;for(let k=0;k<(v.lines||[]).length;k++)if(!used.has(lineRef(v,k)))return`line ${k+1} of ${jvLabel(v)} would be dropped; every line must stay in one of the journals`;}
    if(items.some(i=>i.type==='make_accurate_import')&&items.some(i=>i.type==='edit_journal'||i.type==='combine_journals'))return'the Accurate import file is made from the book as it is now, so apply the journal changes first and ask for the file in a new change set';
    for(const it of items)if(it.type==='combine_journals')for(const id of it.claims||[])if(items.some(o=>o!==it&&(o.claims||[]).includes(id)))return`${jvLabel(jvFind(id)||{id})} is in two changes of this set`;
    return null;}
  function accCompare(){if(!seeded())bad('Your book is not set up yet (Settings › Your book)');
    if(typeof BOOKS_DATA==='undefined'||!BOOKS_DATA)bad('No Accurate copy is loaded yet: it comes with the nightly books.json (Settings › Your book)');
    return ledgerAccurateCompare(BOOKS_DATA);}
  const matchSig=(date,lines)=>date+'#'+lines.map(l=>`${ledgerResolveCode(l.account)}:${Math.round(l.amount)}`).sort().join(',');
  function downloadJSON(name,data){const blob=new Blob([JSON.stringify(data,null,1)],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}

  /* ══ Action tools: validate against the live data, then queue (contract §4) ══ */
  const GROUPS=[['cat','Categories'],['note','Notes'],['budget','Budgets'],['goal','Goals'],['journal','Journals'],['income','Income'],['manual','Manual transactions'],
    ['card','Card paid-through'],['me','Month-end balances'],['cash','Cash movement types'],['tick','Checklist and SPT ticks'],['checks','Checks'],['jedit','Posted journals'],['txname','Names'],['accurate','Accurate']];
  const ORDER=['set_category','set_note','set_budget','save_goal','add_journal','add_income','add_manual_transaction','mark_card_paid','set_month_end_balance','set_cash_type','tick_checklist','set_declared','sort_statement_line','match_statement_line','decide_alert','rename_transaction','combine_journals','edit_journal','make_accurate_import'];
  const PAY_WITH=['Cash','Other','Maybank','BCA','OCBC','OCBC CC'];
  const lockMsg=m=>/\b(is|which is) (closed|locked)\b/.test(String(m||''));
  const voucherOf=i=>({date:i.date,description:String(i.description||'').slice(0,500),lines:i.lines.map(l=>{
    const o={account:String(l.account),amount:R(l.debit)-R(l.credit),memo:String(l.memo||'').slice(0,200)};if(l.fx)o.fx={ccy:String(l.fx.ccy||'').toUpperCase(),amount:Math.abs(+l.fx.amount),rate:+l.fx.rate};return o;})});
  function postableAcc(code,kinds){
    const x=L();if(!x)return'Your book is not set up yet (Settings › Your book)';
    const a=x.accounts[String(code)];if(!a)return`account ${code} is not in your book`;
    if(isHeader(a))return`${code} is a parent account (a header); use one of the accounts under it`;
    if(a.archivedAt)return`${code} is archived`;if(a.suspended)return`${code} is suspended`;
    if(kinds&&!kinds.includes(a.kind))return`${code} is a ${a.kind} account; it needs to be ${kinds.join(' or ')}`;
    return null;
  }
  // T[type]: norm(input) → normalised input (throws with the reason); make(input) → the item's
  // before/after/summary/target; apply(item) / changed(item) / undo(item) for Apply all and Undo all.
  const T={
    set_category:{g:'cat',
      norm(i){const tx=findTx(i.id);if(!tx)bad(`transaction ${i.id} not found`);const c=String(i.category||'').trim();if(!c)bad('category is empty');if(c.length>40&&!knownCats().includes(c))bad('a new category name has at most 40 characters');return{id:i.id,category:c};},
      make(i){const t=findTx(i.id);return{target:'cat:'+i.id,before:t.category||'Others',after:i.category,tx:{date:txDay(t),merchant:merchantOf(t),amount:t.amount==null?null:R(t.amount),month:monthKeyOf(txDateOf(t))},
        summary:`Category · ${merchantOf(t)} ${dayShort(txDay(t))} · ${t.category||'Others'} → ${i.category}`};},
      apply(it){const id=it.input.id,cat=it.after,ov=getCatOverrides(),u=it.u={had:has(ov,id),prev:ov[id],txs:[]};ov[id]=cat;
        const txs=[...new Set([(ALL_TRANSACTIONS||[]).find(t=>t.id===id),(ALL_TRANSACTIONS_RAW||[]).find(t=>t.id===id)].filter(Boolean))];
        if(txs[0]&&txs[0].category!==cat){const at=stamp(),e={id:`${id}@${at}`,tx:id,m:txs[0].merchantClean||'',raw:txs[0].merchantRaw||'',from:txs[0].category||'',to:cat,at,rule:false};
          STATE.catChangeLog=[...(STATE.catChangeLog||[]),e].slice(-CAT_LOG_MAX);u.log=e.id;}
        for(const t of txs){u.txs.push([t,t.category]);t.category=cat;}},
      changed:it=>getCatOverrides()[it.input.id]!==it.after,
      undo(it){const ov=getCatOverrides(),u=it.u;if(u.had)ov[it.input.id]=u.prev;else delete ov[it.input.id];
        if(u.log)STATE.catChangeLog=(STATE.catChangeLog||[]).filter(e=>e.id!==u.log);for(const[t,c]of u.txs)if(t.category===it.after)t.category=c;}},
    set_note:{g:'note',
      norm(i){if(!findTx(i.transaction_id))bad(`transaction ${i.transaction_id} not found`);const n=String(i.note||'').trim();if(n.length>200)bad('a note has at most 200 characters');return{id:i.transaction_id,note:n};},
      make(i){const t=findTx(i.id),cur=has(STATE.notes,i.id)?STATE.notes[i.id]:(t.note||'');
        return{target:'note:'+i.id,before:cur||'',after:i.note,tx:{date:txDay(t),merchant:merchantOf(t),amount:t.amount==null?null:R(t.amount)},summary:`Note · ${merchantOf(t)} ${dayShort(txDay(t))} · ${i.note?'“'+i.note.slice(0,60)+'”':'cleared'}`};},
      apply(it){const n=getNotes(),id=it.input.id,u=it.u={had:has(n,id),prev:n[id],txs:[]};if(it.after)n[id]=it.after;else delete n[id];
        for(const t of new Set([(ALL_TRANSACTIONS||[]).find(t=>t.id===id),(ALL_TRANSACTIONS_RAW||[]).find(t=>t.id===id)].filter(Boolean))){u.txs.push([t,t.note]);t.note=it.after||undefined;}},
      changed:it=>(getNotes()[it.input.id]||'')!==(it.after||''),
      undo(it){const n=getNotes(),u=it.u;if(u.had)n[it.input.id]=u.prev;else delete n[it.input.id];for(const[t,v]of u.txs)t.note=v;}},
    set_budget:{g:'budget',
      norm(i){const c=String(i.category||'').trim();if(!c)bad('category is empty');if(!(Number.isInteger(i.monthly)&&i.monthly>0))bad('the monthly budget must be a whole amount above 0');return{category:c,monthly:i.monthly};},
      make(i){const b=(STATE.budgets||{})[i.category],cur=b&&!b.deleted&&b.monthly>0?R(b.monthly):null;
        return{target:'budget:'+i.category,before:cur,after:i.monthly,summary:`Budget · ${i.category} · ${cur?fmtIDR(cur):'none'} → ${fmtIDR(i.monthly)}`};},
      apply(it){const b=STATE.budgets||(STATE.budgets={}),c=it.input.category,prev=b[c],at=stamp();it.u={prev:clone(prev),at};
        b[c]={monthly:it.input.monthly,since:(prev&&!prev.deleted&&prev.since)||thisMonth(),at};},
      changed:it=>{const b=(STATE.budgets||{})[it.input.category];return!b||b.at!==it.u.at||b.monthly!==it.input.monthly;},
      undo(it){const b=STATE.budgets||(STATE.budgets={});b[it.input.category]=it.u.prev?{...it.u.prev,at:stamp()}:{deleted:true,at:stamp()};}},
    save_goal:{g:'goal',
      norm(i){if(!W())bad('Goals need the wealth snapshot or your book');
        const name=String(i.name||'').trim().slice(0,60);if(!name)bad('name is empty');if(!['networth','liquid','saving','account'].includes(i.kind))bad('unknown goal kind');
        if(!(Number.isInteger(i.target)&&i.target>0))bad('target must be a whole amount above 0');if(!validMonth(i.by))bad('by must be YYYY-MM');
        const accounts=i.kind==='account'?[...new Set((i.accounts||[]).map(String))]:[];
        if(i.kind==='account'){if(!accounts.length)bad('a goal on chosen accounts needs at least one account');const miss=accounts.filter(a=>!wAcc(a));if(miss.length)bad(`account ${miss[0]} not found`);}
        if(i.goal_id!=null&&!goalsLive().some(g=>g.id===i.goal_id))bad(`goal ${i.goal_id} not found`);
        return{goal_id:i.goal_id==null?null:String(i.goal_id),name,kind:i.kind,target:i.target,by:i.by,accounts};},
      make(i){const old=i.goal_id?goalsLive().find(g=>g.id===i.goal_id):null;
        return{target:'goal:'+(i.goal_id||'new:'+i.name.toLowerCase()),before:old?{name:old.name,target:R(old.target),by:old.by}:null,after:{name:i.name,target:i.target,by:i.by},
          summary:old?`Goal · ${old.name} · ${fmtIDR(old.target)} by ${old.by} → ${fmtIDR(i.target)} by ${i.by}`:`New goal · ${i.name} · ${fmtIDR(i.target)} by ${i.by}`};},
      goalOf(i,old){return{id:old?old.id:'new',name:i.name,kind:i.kind,target:i.target,by:i.by,...(i.kind==='account'?{accounts:i.accounts}:{}),since:old&&old.since?old.since:thisMonth(),at:stamp()};},
      apply(it){const list=Array.isArray(STATE.goals)?STATE.goals:(STATE.goals=[]),i=it.input,old=i.goal_id?list.find(g=>g.id===i.goal_id&&!g.deleted):null;
        const g=T.save_goal.goalOf(i,old);if(!old)g.id='g'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
        it.u={id:g.id,old:clone(old),at:g.at};it.ref=g.id;if(old)list[list.indexOf(old)]=g;else list.push(g);},
      changed:it=>{const g=(STATE.goals||[]).find(x=>x.id===it.u.id);return!g||g.at!==it.u.at;},
      undo(it){const l=STATE.goals||[],j=l.findIndex(x=>x.id===it.u.id);if(j<0)return;l[j]=it.u.old?{...it.u.old,at:stamp()}:{id:it.u.id,deleted:true,at:stamp()};}},
    add_journal:{g:'journal',
      norm(i){if(!seeded())bad('Your book is not set up yet (Settings › Your book)');
        if(!validDate(i.date))bad('date must be YYYY-MM-DD');const d=String(i.description||'').trim();if(!d)bad('description is empty');
        if(!Array.isArray(i.lines)||i.lines.length<2)bad('a journal needs at least two lines');
        i.lines.forEach((l,k)=>{if(!(Number.isInteger(l.debit)&&l.debit>=0&&Number.isInteger(l.credit)&&l.credit>=0))bad(`line ${k+1}: debit and credit are whole amounts of 0 or more`);
          if(l.debit&&l.credit)bad(`line ${k+1}: enter either a debit or a credit, not both`);});
        const n={date:i.date,description:d.slice(0,500),lines:i.lines.map(l=>({account:String(l.account).trim(),debit:l.debit,credit:l.credit,memo:String(l.memo||'').slice(0,200),fx:l.fx?{ccy:String(l.fx.ccy||'').toUpperCase(),amount:l.fx.amount,rate:l.fx.rate}:null}))};
        const errs=ledgerValidate(voucherOf(n));if(errs.length)bad(errs.join('; '));return n;},
      make(i){const dr=i.lines.reduce((s,l)=>s+l.debit,0);return{target:'journal:'+Math.random().toString(36).slice(2,9),before:null,after:{total:dr},summary:`Journal · ${dayShort(i.date)} · ${i.description} · ${fmtIDR(dr)}`};},
      apply(it,set){const id=ledgerPost({...voucherOf(it.input),prompt:String(set.text||'').slice(0,2000),batch:'as-'+set.id},{kind:'ai',why:'Ask Claude'});
        const v=L().vouchers[id];it.u={id,updatedAt:v.updatedAt};it.ref=id;it.number=v.number;},
      changed:it=>{const v=(L()||{vouchers:{}}).vouchers[it.u.id];return!v||v.status!=='posted'||v.updatedAt!==it.u.updatedAt;},
      undo(it){ledgerVoid(it.u.id,UNDO_WHY);}},
    add_income:{g:'income',
      norm(i){if(!W()&&!seeded())bad('Income needs the wealth snapshot or your book');
        if(!validDate(i.date))bad('date must be YYYY-MM-DD');const payer=meText(i.payer,60);if(!payer)bad('payer is empty');
        if(!(Number.isInteger(i.amount)&&i.amount>0))bad('amount must be a whole amount above 0');
        const into=String(i.into_account||'').trim(),inc=String(i.income_account||'').trim();
        if(seeded()){const e1=postableAcc(into,['asset']);if(e1)bad(e1);const e2=postableAcc(inc,['income']);if(e2)bad(e2);}
        else{if(!incIntoAccounts().some(a=>a.id===into))bad(`account ${into} can't take income`);if(!meLedger().some(l=>l.id===inc&&l.kind==='income'))bad(`${inc} is not an income account`);}
        const M=i.date.slice(0,7),st=bookMonthState(M);if(st!=='open')bad(`${mLong(M)} is ${st}; reopen it in Books › Periods to post into it`);
        let line=null;
        if(i.statement_line!=null&&String(i.statement_line).trim()!==''){
          const l=chkAPI().ai.line(String(i.statement_line).trim());if(!l)bad(`statement line ${i.statement_line} not found`);chkScope(l);
          if(!l.open||!l.moneyIn)bad(`line ${l.id} is not an open money-in line on Checks`);
          if(i.amount!==R(l.amount))bad(`amount must equal the statement line: ${fmtIDR(R(l.amount))}`);line=l.id;}
        return{date:i.date,payer,amount:i.amount,account:into,incomeAccount:inc,note:meText(i.note,60),...(line?{stmtLine:line}:{})};},
      make(i){return{target:i.stmtLine?'chkline:'+i.stmtLine:'income:'+Math.random().toString(36).slice(2,9),before:null,after:{amount:i.amount},
        summary:`Income · ${dayShort(i.date)} · ${i.payer} · ${fmtIDR(i.amount)} into ${i.account}${i.stmtLine?' · for a statement line on Checks':''}`};},
      apply(it){const s=incStore(),id='inc-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),i=it.input;
        const x={id,date:i.date,payer:i.payer,amount:i.amount,account:i.account,incomeAccount:i.incomeAccount,note:i.note,...(i.stmtLine?{stmtLine:i.stmtLine}:{}),at:stamp()};
        s[id]=x;it.u={id};it.ref=id;
        if(incOwn()){try{incPostOne(x);}catch(e){delete s[id];throw e;}const v=L().vouchers[x.postedId];it.number=v&&v.number;it.u.vid=x.postedId;}
        it.u.at=x.at;},
      changed:it=>{const x=(STATE.income||{})[it.u.id];return!x||x.deleted||x.at!==it.u.at;},
      undo(it){const s=incStore();if(it.u.vid){const v=L()&&L().vouchers[it.u.vid];if(v&&v.status==='posted')ledgerVoid(it.u.vid,UNDO_WHY);}s[it.u.id]={id:it.u.id,deleted:true,at:stamp()};}},
    add_manual_transaction:{g:'manual',
      norm(i){if(!validDate(i.date))bad('date must be YYYY-MM-DD');const m=String(i.merchant||'').trim().slice(0,80);if(!m)bad('merchant is empty');
        if(!(Number.isInteger(i.amount)&&i.amount>0))bad('amount must be a whole amount above 0');const c=String(i.category||'').trim()||'Others';if(c.length>40&&!knownCats().includes(c))bad('a new category name has at most 40 characters');
        const p=PAY_WITH.find(x=>x.toLowerCase()===String(i.paid_with||'').trim().toLowerCase())||(cardOf(i.paid_with)||{}).key;if(!p)bad(`paid_with must be one of ${PAY_WITH.join(', ')}`);
        return{date:i.date,merchant:m,amount:i.amount,category:c,paid_with:p,note:String(i.note||'').trim().slice(0,200)};},
      make(i){return{target:'manual:'+Math.random().toString(36).slice(2,9),before:null,after:{amount:i.amount},summary:`Manual transaction · ${dayShort(i.date)} · ${i.merchant} · ${fmtIDR(i.amount)} · ${i.category}`};},
      apply(it){const i=it.input,id='manual_'+Date.now()+'_'+Math.random().toString(36).slice(2,7);
        const tx={id,merchantRaw:i.merchant,merchantClean:i.merchant,category:i.category,bank:(i.paid_with==='Cash'||i.paid_with==='Other')?'Manual':i.paid_with,
          amount:i.amount,amountStr:'IDR '+i.amount.toLocaleString('id-ID'),status:'Approved',txDate:i.date,msgDate:i.date,type:'transaction',note:i.note||undefined,manual:true,manualBank:i.paid_with};
        getManualTxns().push(tx);if(i.note)getNotes()[id]=i.note;ALL_TRANSACTIONS.push(tx);ALL_TRANSACTIONS.sort(sortByDateDesc);
        it.u={id,json:JSON.stringify(tx)};it.ref=id;},
      changed:it=>{const m=getManualTxns().find(t=>t.id===it.u.id);return!m||JSON.stringify(m)!==it.u.json;},
      undo(it){const id=it.u.id,ms=getManualTxns(),k=ms.findIndex(t=>t.id===id);if(k>=0)ms.splice(k,1);
        const n=getNotes();if(it.input.note&&n[id]===it.input.note)delete n[id];ALL_TRANSACTIONS=ALL_TRANSACTIONS.filter(t=>t.id!==id);}},
    mark_card_paid:{g:'card',
      norm(i){const c=cardOf(i.card);if(!c)bad(`card ${i.card} is not one of ${CC_CARDS.map(x=>x.key).join(', ')}`);if(!validDate(i.date))bad('date must be YYYY-MM-DD');
        if(i.time!=null&&i.time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(i.time))bad('time must be HH:MM');
        return{card:c.key,date:i.date,time:i.time||'',note:String(i.note||'').trim().slice(0,120)};},
      dt:i=>i.time?`${i.date}T${i.time}:00`:`${i.date}T23:59:59`,
      make(i){const st=ccState(i.card),c=cardOf(i.card);return{target:'card:'+i.card,before:st.lastPayment?st.lastPayment.date:null,after:T.mark_card_paid.dt(i),
        summary:`Card paid-through · ${c.label} · ${st.lastPayment?fmtDateTime(st.lastPayment.date):'none'} → ${fmtDateTime(T.mark_card_paid.dt(i))}`};},
      apply(it){const i=it.input,p={id:'ccp_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),date:T.mark_card_paid.dt(i),note:i.note,card:i.card};
        const a=getCCPayments();a.push(p);a.sort((x,y)=>new Date(x.date)-new Date(y.date));it.u={id:p.id,json:JSON.stringify(p)};it.ref=p.id;},
      changed:it=>{const p=getCCPayments().find(x=>x.id===it.u.id);return!p||JSON.stringify(p)!==it.u.json;},
      undo(it){const a=getCCPayments(),k=a.findIndex(x=>x.id===it.u.id);if(k>=0)a.splice(k,1);}},
    set_month_end_balance:{g:'me',
      norm(i){const M=String(i.month||'');if(!validMonth(M))bad('month must be YYYY-MM');if(!W())bad('Month-end needs the wealth snapshot or your book');
        const a=meAccounts(M).find(x=>x.id===String(i.account));if(!a)bad(`account ${i.account} is not on the ${mLong(M)} list`);
        if(bookMonthState(M)==='locked')bad(`${mLong(M)} is locked; unlock it in Books › Periods first`);
        if(!Number.isInteger(i.amount))bad('amount must be whole rupiah');
        let fx=null;if(i.fx){if(!(+i.fx.amount>=0&&+i.fx.rate>0))bad('fx needs an amount and a rate above 0');fx={amt:+i.fx.amount,rate:+i.fx.rate};}
        else if((a.ccy||'IDR')!=='IDR')bad(`${a.id} is a ${a.ccy} account: give fx with the ${a.ccy} amount and the rate`);
        return{month:M,account:a.id,amount:fx?R(fx.amt*fx.rate):i.amount,fx};},
      make(i){const p=mePosOf(i.month,i.account);return{target:`me:${i.month}:${i.account}`,before:p?R(p.v):null,after:i.amount,
        summary:`Month-end · ${mLong(i.month)} · ${accName(i.account)} · ${p?fmtIDR(p.v):'empty'} → ${fmtIDR(i.amount)}`};},
      apply(it){const i=it.input,s=meStore(),created=!s[i.month];if(created)s[i.month]={pos:{},market:{},startedAt:stamp()};
        const st=meClose0(i.month),prev=st.pos[i.account],at=stamp();it.u={created,had:has(st.pos,i.account),prev:clone(prev),at};
        st.pos[i.account]={v:i.amount,...(i.fx?{fx:{...i.fx}}:{}),src:'typed',at};},
      changed:it=>{const st=meClose0(it.input.month),p=st&&st.pos[it.input.account];return!p||p.at!==it.u.at;},
      undo(it){const st=meClose0(it.input.month);if(!st)return;st.pos[it.input.account]=it.u.had?{...it.u.prev,at:stamp()}:{v:null,src:'typed',at:stamp()};}},
    set_cash_type:{g:'cash',
      norm(i){const t=CM()?cashTx(i.cash_id):null;if(!t)bad(`cash line ${i.cash_id} not found`);if(!CASH_TYPES[i.type])bad('unknown cash type');return{id:i.cash_id,type:i.type};},
      make(i){const t=cashTx(i.id),cur=cashType(t);return{target:'cash:'+i.id,before:cur,after:i.type,line:{date:t.date,desc:t.desc||t.counterparty||'',amount:R(t.amount),month:t.date.slice(0,7)},
        summary:`Cash type · ${dayShort(t.date)} ${t.desc||t.counterparty||''} · ${cashMeta(cur).label} → ${cashMeta(i.type).label}`};},
      value(i){const t=cashTx(i.id),pr=STATE.cashPayerRules||{};return i.type===(pr[cashPayerKey(t)]||t.type)?null:i.type;},
      apply(it){const ov=STATE.cashTypeOverrides||(STATE.cashTypeOverrides={}),v=T.set_cash_type.value(it.input);it.u={prev:ov[it.input.id]||null,v};ov[it.input.id]=v;},
      changed:it=>((STATE.cashTypeOverrides||{})[it.input.id]||null)!==it.u.v,
      undo(it){(STATE.cashTypeOverrides||(STATE.cashTypeOverrides={}))[it.input.id]=it.u.prev;}},
    tick_checklist:{g:'tick',
      norm(i){const M=String(i.month||'');if(!validMonth(M))bad('month must be YYYY-MM');if(!W())bad('The checklist needs the wealth snapshot or your book');
        const c=allCloses().find(x=>x.month===M);const e=c&&c.entries.find(x=>x.id===String(i.entry_id));if(!e)bad(`entry ${i.entry_id} is not on the ${mLong(M)} checklist`);
        if(c.app&&e.id==='J'&&meOwn())bad('The app journal J is ticked by your book itself: it counts as posted once it is posted there');
        return{month:M,entry:e.id,posted:!!i.posted};},
      cur(i){const c=allCloses().find(x=>x.month===i.month),e=c.entries.find(x=>x.id===i.entry);return entryPosted(c,e);},
      make(i){const b=T.tick_checklist.cur(i);return{target:`tick:${i.month}:${i.entry}`,before:b,after:i.posted,summary:`Checklist · ${mLong(i.month)} · entry ${i.entry} · ${b?'posted':'not posted'} → ${i.posted?'posted':'not posted'}`};},
      apply(it){const t=STATE.closeTicks||(STATE.closeTicks={}),m=t[it.input.month]||(t[it.input.month]={});it.u={had:has(m,it.input.entry),prev:m[it.input.entry]};m[it.input.entry]=it.input.posted;},
      changed:it=>((STATE.closeTicks||{})[it.input.month]||{})[it.input.entry]!==it.input.posted,
      undo(it){const m=(STATE.closeTicks||{})[it.input.month];if(!m)return;if(it.u.had)m[it.input.entry]=it.u.prev;else delete m[it.input.entry];}},
    set_declared:{g:'tick',
      norm(i){if(!W()||!wAcc(String(i.account)))bad(`account ${i.account} not found`);return{account:String(i.account),declared:!!i.declared};},
      make(i){const b=(STATE.declared||{})[i.account]!==false;return{target:'declared:'+i.account,before:b,after:i.declared,summary:`SPT · ${accName(i.account)} · ${b?'reported':'not reported'} → ${i.declared?'reported':'not reported'}`};},
      apply(it){if(typeof keepSptTick==='function')keepSptTick(it.input.account);const d=STATE.declared||(STATE.declared={});it.u={had:has(d,it.input.account),prev:d[it.input.account]};d[it.input.account]=it.input.declared;},
      changed:it=>((STATE.declared||{})[it.input.account]!==false)!==it.input.declared,
      undo(it){if(typeof keepSptTick==='function')keepSptTick(it.input.account);const d=STATE.declared||(STATE.declared={});if(it.u.had)d[it.input.account]=it.u.prev;else delete d[it.input.account];}},
    // Checks (UX §11.14): the same writes as the page's buttons, through ETStatements.ai (no toast,
    // no render); each keeps the earlier entry so Undo all can put it back.
    sort_statement_line:{g:'checks',
      norm(i){const l=chkAPI().ai.line(String(i.id));if(!l)bad(`statement line ${i.id} not found`);chkScope(l);
        if(l.card)bad(`${l.id} is a card statement line: those are matched automatically; use match_statement_line or decide_alert`);
        if(!l.open)bad(`line ${l.id} is already accounted for (${l.sorted?CHK_AS[l.sorted].toLowerCase():l.matched?'matched':l.added?'added to spending':'in the app or the book'})`);
        if(!CHK_AS[i.as])bad('as must be spend, ignore or own');
        if(i.as==='spend'&&!l.charge)bad(`line ${l.id} is not money out, so it can't be added to spending`);
        return{id:l.id,as:i.as};},
      make(i){const l=chkAPI().ai.line(i.id);return{target:'chkline:'+i.id,before:'Not in yet',after:CHK_AS[i.as],line:chkLineInfo(l),
        summary:`Checks · ${dayShort(l.date)} ${l.desc} · ${fmtIDR(Math.abs(l.amount))} → ${CHK_AS[i.as]}`};},
      apply(it){const A=chkAPI().ai,id=it.input.id,ov=STATE.cashTypeOverrides||(STATE.cashTypeOverrides={});
        it.u={prev:A.get('sort',id),tag:it.input.as==='own'?{had:has(ov,id),v:ov[id]}:null};
        if(it.input.as==='own')ov[id]='own-transfer';
        it.u.at=A.put('sort',id,{as:it.input.as});},
      changed:it=>{const v=chkAPI().ai.get('sort',it.input.id);return!v||v.at!==it.u.at;},
      // A reset is stored as null, never deleted, so it wins over the other device's older value.
      undo(it){const id=it.input.id;chkAPI().ai.reset('sort',id,it.u.prev);
        if(it.u.tag)(STATE.cashTypeOverrides||(STATE.cashTypeOverrides={}))[id]=it.u.tag.had?it.u.tag.v:null;}},
    match_statement_line:{g:'checks',
      norm(i){const A=chkAPI().ai,l=A.line(String(i.line_id));if(!l)bad(`statement line ${i.line_id} not found`);chkScope(l);
        const C=A.candidates('line',l.id);if(!C)bad(`line ${l.id} is already accounted for, so it can't be matched`);
        const x=C.list.find(c=>c.kind===i.kind&&String(c.id)===String(i.id));
        if(!x)bad(`${i.kind} ${i.id} is not a possible match for line ${l.id}; look with match_candidates`);
        return{line:l.id,kind:i.kind,id:String(x.id)};},
      make(i){const A=chkAPI().ai,l=A.line(i.line),C=A.candidates('line',i.line),x=C&&C.list.find(c=>c.kind===i.kind&&String(c.id)===i.id);
        const w=x?{date:x.date,desc:x.desc,amount:R(x.amount)}:{date:'',desc:i.id,amount:null};
        return{target:'chkline:'+i.line,partner:i.kind+':'+i.id,before:'Not in yet',after:'Matched',line:chkLineInfo(l),with:w,
          summary:`Checks · ${dayShort(l.date)} ${l.desc} · ${fmtIDR(Math.abs(l.amount))} → matched to ${w.desc}${w.date?' '+dayShort(w.date):''}`};},
      apply(it){const i=it.input;
        if(i.kind==='income'){const s=incStore(),x=s[i.id];if(!x||x.deleted)throw new Error(`income ${i.id} is gone`);
          const at=stamp(),nx={...x,stmtLine:i.line,stmtMatch:{at,prev:{stmtLine:x.stmtLine||null,unlinked:!!x.unlinked}},at};delete nx.unlinked;
          it.u={prev:clone(x),at};s[i.id]=nx;return;}
        const A=chkAPI().ai;it.u={prev:A.get('pair',i.line)};it.u.at=A.put('pair',i.line,{key:i.id});},
      changed:it=>{const i=it.input;if(i.kind==='income'){const x=incStore()[i.id];return!x||x.at!==it.u.at;}const v=chkAPI().ai.get('pair',i.line);return!v||v.at!==it.u.at;},
      undo(it){const i=it.input;if(i.kind==='income'){incStore()[i.id]={...it.u.prev,at:stamp()};return;}chkAPI().ai.reset('pair',i.line,it.u.prev);}},
    decide_alert:{g:'checks',
      norm(i){const a=chkAPI().ai.alert(String(i.alert_id));if(!a)bad(`alert ${i.alert_id} is not one waiting on Checks (an alert missing from its statement)`);chkScope(a);
        if(a.decision)bad(`alert ${a.key} is already decided (${a.decision==='keep'?'kept':'excluded'})`);
        if(i.decision!=='keep'&&i.decision!=='exclude')bad('decision must be keep or exclude');return{id:a.key,decision:i.decision};},
      make(i){const a=chkAPI().ai.alert(i.id);return{target:'chkalert:'+i.id,before:'Not on statement',after:i.decision==='keep'?'Kept in your totals':'Excluded from your totals',
        line:{id:a.key,date:a.date,desc:a.desc,amount:-a.amount,account:a.accountLabel},
        summary:`Checks · alert ${dayShort(a.date)} ${a.desc} · ${fmtIDR(a.amount)} → ${i.decision==='keep'?'kept':'excluded'}`};},
      apply(it){const A=chkAPI().ai;it.u={prev:A.get('review',it.input.id)};it.u.at=A.put('review',it.input.id,{decision:it.input.decision});},
      changed:it=>{const v=chkAPI().ai.get('review',it.input.id);return!v||v.at!==it.u.at;},
      undo(it){chkAPI().ai.reset('review',it.input.id,it.u.prev);}},
    edit_journal:{g:'jedit',
      norm(i){const v=jvNeed(i.journal);
        const date=i.date==null||i.date===''?v.date:String(i.date).trim();if(!validDate(date))bad('date must be YYYY-MM-DD');
        if(i.description!=null&&!String(i.description).trim())bad('description is empty');
        const description=i.description==null?(v.description||''):String(i.description).trim().slice(0,500),refNo=i.ref_no==null?(v.refNo||''):String(i.ref_no).trim().slice(0,40);
        let lines=null,src=null;
        if(i.lines!=null){if(!Array.isArray(i.lines)||i.lines.length<2)bad('a journal needs at least two lines');
          src=[];lines=i.lines.map((x,n)=>{const f=lineByRef(x.line);if(!f)bad(`line ${n+1}: ${x.line} is not a line of a journal in your book`);
            if(f.v.status!=='posted'||(f.v.kind||'')==='year-end')bad(`line ${n+1}: ${x.line} belongs to ${jvLabel(f.v)}, which can't be changed here`);
            const r=lineRef(f.v,f.k);if(src.includes(r))bad(`line ${n+1}: ${r} is used twice`);src.push(r);
            const acc=String(x.account==null||x.account===''?f.l.account:x.account).trim();if(acc!==String(f.l.account)){const e=postableAcc(acc);if(e)bad(`line ${n+1}: ${e}`);}
            const o={...clone(f.l),account:acc};if(x.memo!=null)o.memo=String(x.memo).slice(0,200);return o;});
          const errs=ledgerValidate({date,lines});if(errs.length)bad(errs.join('; '));}
        if(date===v.date&&description===(v.description||'')&&refNo===(v.refNo||'')&&!lines)bad(`nothing to change on ${jvLabel(v)}`);
        const need=[...new Set([String(v.date).slice(0,7),date.slice(0,7)])];for(const M of need)monthOk(M);
        return{id:v.id,journal:v.id,date,description,refNo,lines,src,need};},
      make(i){const v=jvFind(i.id),ch=[];if(i.date!==v.date)ch.push(`date ${dayShort(v.date)} → ${dayShort(i.date)}`);
        if(i.description!==(v.description||''))ch.push('description');if(i.refNo!==(v.refNo||''))ch.push('reference');if(i.lines)ch.push('lines');
        return{target:'jv:'+i.id,claims:[i.id],jno:jvLabel(v),before:{date:v.date,description:v.description||'',refNo:v.refNo||'',lines:clone(v.lines)},after:{date:i.date,description:i.description,refNo:i.refNo,lines:i.lines},
          summary:`Journal ${jvLabel(v)} · ${ch.join(', ')}`};},
      apply(it,set){const i=it.input,cur=L().vouchers[i.id];it.u={before:{date:cur.date,description:cur.description||'',refNo:cur.refNo||'',lines:clone(cur.lines)}};
        ledgerEdit(i.id,{date:i.date,description:i.description,refNo:i.refNo,...(i.lines?{lines:clone(i.lines)}:{})},setWhy(set));
        it.u.updatedAt=L().vouchers[i.id].updatedAt;it.ref=i.id;},
      changed:it=>{const v=(L()||{vouchers:{}}).vouchers[it.input.id];return!v||v.status!=='posted'||v.updatedAt!==it.u.updatedAt;},
      undo(it){ledgerEdit(it.input.id,clone(it.u.before),UNDO_WHY);}},
    combine_journals:{g:'jedit',
      norm(i){const ids=[...new Set((i.journals||[]).map(String))];if(ids.length<2)bad('give at least two journals to combine');if(ids.length>20)bad('combine at most 20 journals at once');
        const vs=ids.map(jvNeed);if(new Set(vs.map(v=>v.id)).size!==vs.length)bad('the same journal is listed twice');
        vs.sort((a,b)=>String(a.date).localeCompare(String(b.date))||String(a.number||'').localeCompare(String(b.number||''),undefined,{numeric:true}));
        const first=vs[0],rest=vs.slice(1),linked=rest.find(v=>v.ref);
        if(linked)bad(`${jvLabel(linked)} is linked to a spending row or receipt; only the earliest journal stays, so combining would unlink it`);
        const date=i.date==null||i.date===''?first.date:String(i.date).trim();if(!validDate(date))bad('date must be YYYY-MM-DD');
        const description=i.description==null||!String(i.description).trim()?(first.description||''):String(i.description).trim().slice(0,500);
        const lines=vs.flatMap(v=>clone(v.lines||[]));const errs=ledgerValidate({date,lines});if(errs.length)bad(errs.join('; '));
        const need=[...new Set([...vs.map(v=>String(v.date).slice(0,7)),date.slice(0,7)])];for(const M of need)monthOk(M);
        return{first:first.id,rest:rest.map(v=>v.id),date,description,lines,need};},
      make(i){const f=jvFind(i.first),ids=[i.first,...i.rest],dr=i.lines.reduce((s,l)=>s+(l.amount>0?R(l.amount):0),0);
        return{target:'jvc:'+ids.slice().sort().join(','),claims:ids,jno:jvLabel(f),before:{count:ids.length,numbers:ids.map(id=>jvLabel(jvFind(id)))},after:{date:i.date,description:i.description,total:dr},
          summary:`Combine ${ids.length} journals into ${jvLabel(f)} · ${fmtIDR(dr)}`};},
      apply(it,set){const i=it.input,x=L(),f=x.vouchers[i.first],why=setWhy(set),u=it.u={before:{date:f.date,description:f.description||'',refNo:f.refNo||'',lines:clone(f.lines)},voided:[],edited:false};
        try{for(const id of i.rest){ledgerVoid(id,`Combined into ${jvLabel(f)} · ${why}`.slice(0,200));u.voided.push(id);}
          ledgerEdit(i.first,{date:i.date,description:i.description,lines:clone(i.lines)},why);u.edited=true;}
        catch(e){try{T.combine_journals.undo(it);}catch(_){}throw e;}
        u.updatedAt=L().vouchers[i.first].updatedAt;u.at=Object.fromEntries(i.rest.map(id=>[id,L().vouchers[id].updatedAt]));it.ref=i.first;},
      changed:it=>{const x=L()||{vouchers:{}},f=x.vouchers[it.input.first];if(!f||f.status!=='posted'||f.updatedAt!==it.u.updatedAt)return true;
        return it.input.rest.some(id=>{const v=x.vouchers[id];return!v||v.status!=='void'||v.updatedAt!==it.u.at[id];});},
      undo(it){const u=it.u;if(u.edited){ledgerEdit(it.input.first,clone(u.before),UNDO_WHY);u.edited=false;}
        for(const id of u.voided.slice().reverse())ledgerRestore(id,UNDO_WHY);u.voided=[];}},
    rename_transaction:{g:'txname',
      norm(i){const t=findTx(i.id);if(!t)bad(`transaction ${i.id} not found`);const n=String(i.name||'').trim();if(!n)bad('name is empty');if(n.length>80)bad('a name has at most 80 characters');return{id:i.id,name:n};},
      make(i){const t=findTx(i.id);return{target:'txname:'+i.id,before:merchantOf(t),after:i.name,tx:{date:txDay(t),amount:t.amount==null?null:R(t.amount)},summary:`Name · ${merchantOf(t)} ${dayShort(txDay(t))} → ${i.name}`};},
      apply(it){const e=STATE.txEdits||(STATE.txEdits={}),id=it.input.id,u=it.u={had:has(e,id),prev:clone(e[id]),txs:[]};e[id]={...(e[id]||{}),merchantClean:it.after};
        for(const t of new Set([(ALL_TRANSACTIONS||[]).find(t=>t.id===id),(ALL_TRANSACTIONS_RAW||[]).find(t=>t.id===id)].filter(Boolean))){u.txs.push([t,t.merchantClean]);t.merchantClean=it.after;}},
      changed:it=>((STATE.txEdits||{})[it.input.id]||{}).merchantClean!==it.after,
      undo(it){const e=STATE.txEdits||(STATE.txEdits={}),u=it.u;if(u.had)e[it.input.id]=u.prev;else delete e[it.input.id];for(const[t,v]of u.txs)if(t.merchantClean===it.after)t.merchantClean=v;}},
    make_accurate_import:{g:'accurate',
      norm(){const c=accCompare();
        if(c.missing.length)bad(`${c.missing.length} account${c.missing.length===1?'':'s'} with a difference ${c.missing.length===1?'is':'are'} not in Accurate yet (${c.missing.slice(0,5).map(r=>r.code).join(', ')}); create ${c.missing.length===1?'it':'them'} in Accurate first (Chart of accounts › Create in Accurate)`);
        if(!c.differs.length)bad(`Accurate already matches your book on ${c.asOf}`);
        const lines=c.differs.map(r=>({account:String(r.accurateCode),amount:R(r.diff),memo:`${r.code} ${r.name}`.slice(0,200)})),left=-lines.reduce((s,l)=>s+l.amount,0);
        if(left){if(Math.abs(left)>lines.length)bad(`the differences don't net to zero (${fmtIDR(Math.abs(left))} apart), so the two books don't hold the same lines; check the Accurate copy first`);
          const da=String((typeof meCfg==='function'&&meCfg().diffAccount)||'');if(!da)bad('choose where unexplained differences go (Month-end › Entry settings) first');
          const ac=c.codes[ledgerResolveCode(da)];if(!ac)bad(`the differences account ${da} is not in Accurate`);
          const ex=lines.find(l=>l.account===String(ac));if(ex)ex.amount+=left;else lines.push({account:String(ac),amount:left,memo:'Rounding'});}
        const ls=lines.filter(l=>l.amount);
        return{asOf:c.asOf,book:c.book,description:`Match to ExpenseTrack book ${c.asOf}`,lines:ls,count:c.differs.length};},
      make(i){const dr=i.lines.reduce((s,l)=>s+(l.amount>0?l.amount:0),0);
        return{target:'accurate:match',before:null,after:{lines:i.lines.length,asOf:i.asOf,total:dr},summary:`Accurate import file · ${i.lines.length} line${i.lines.length===1?'':'s'} · as of ${dayShort(i.asOf)} · ${fmtIDR(dr)}`};},
      apply(it){const i=it.input,file=`${String(i.book||'book').replace(/[^A-Za-z0-9_-]/g,'').slice(0,20)||'book'}-match-${i.asOf}.json`;
        downloadJSON(file,[{date:i.asOf,description:i.description,lines:i.lines}]);
        const m=STATE.accurateMatch||(STATE.accurateMatch={}),key='m'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),at=stamp();
        m[key]={sig:matchSig(i.asOf,i.lines),asOf:i.asOf,file,lines:i.lines.length,at};it.u={key,at};it.file=file;},
      changed:it=>{const e=(STATE.accurateMatch||{})[it.u.key];return!e||e.deleted||e.at!==it.u.at;},
      undo(it){const m=STATE.accurateMatch||(STATE.accurateMatch={});m[it.u.key]={deleted:true,at:stamp()};}}};
  // set_category's tool input is a list; each id becomes its own item.
  function propose(name,input,set){
    if(name==='set_category'){
      const ids=input.transaction_ids;if(!ids.length)bad('transaction_ids is empty');if(ids.length>200)bad('at most 200 transactions at once');
      const cat=String(input.category||'').trim();if(!cat)bad('category is empty');if(cat.length>40&&!knownCats().includes(cat))bad('a new category name has at most 40 characters');
      const miss=ids.filter(id=>!findTx(id));if(miss.length)bad(`transaction ${miss[0]} not found${miss.length>1?` (and ${miss.length-1} more)`:''}`);
      const uniq=[...new Set(ids)],same=uniq.filter(id=>(findTx(id).category||'Others')===cat&&!set.items.some(x=>x.target==='cat:'+id));
      const todo=uniq.filter(id=>!same.includes(id));
      if(set.items.filter(x=>!todo.some(id=>x.target==='cat:'+id)).length+todo.length>MAX_ITEMS)bad(`a change set holds at most ${MAX_ITEMS} changes`);
      const items=todo.map(id=>queue(set,'set_category',T.set_category.norm({id,category:cat})));
      return{items,extra:same.length?{unchanged:same}:{}};
    }
    if(name==='sort_statement_line'){
      const ids=[...new Set(input.line_ids.map(String))];if(!ids.length)bad('line_ids is empty');if(ids.length>200)bad('at most 200 lines at once');
      const ns=ids.map(id=>T.sort_statement_line.norm({id,as:input.as}));
      if(set.items.filter(x=>!ns.some(n=>x.target==='chkline:'+n.id)).length+ns.length>MAX_ITEMS)bad(`a change set holds at most ${MAX_ITEMS} changes`);
      return{items:ns.map(n=>queue(set,'sort_statement_line',n)),extra:{}};
    }
    if(name==='rename_transaction'){
      const ids=[...new Set(input.transaction_ids.map(String))];if(!ids.length)bad('transaction_ids is empty');if(ids.length>200)bad('at most 200 transactions at once');
      const ns=ids.map(id=>T.rename_transaction.norm({id,name:input.name}));
      if(set.items.filter(x=>!ns.some(n=>x.target==='txname:'+n.id)).length+ns.length>MAX_ITEMS)bad(`a change set holds at most ${MAX_ITEMS} changes`);
      return{items:ns.map(n=>queue(set,'rename_transaction',n)),extra:{}};
    }
    const n=T[name].norm(input);
    const jx=t=>t==='edit_journal'||t==='combine_journals';
    if(name==='make_accurate_import'&&set.items.some(x=>jx(x.type)))bad('this change set also changes posted journals; the Accurate file is made from the book as it is now, so apply those first and ask for the file afterwards');
    if(jx(name)&&set.items.some(x=>x.type==='make_accurate_import'))bad('this change set already holds the Accurate import file, made from the book as it is now; apply it first, then change the journals in a new change set');
    // A posted journal is in at most one edit or combine of a change set.
    if(name==='edit_journal'||name==='combine_journals'){
      const mine=name==='edit_journal'?[n.id]:[n.first,...n.rest],tgt=name==='edit_journal'?'jv:'+n.id:'jvc:'+mine.slice().sort().join(',');
      const clash=set.items.find(x=>x.target!==tgt&&(x.claims||[]).some(id=>mine.includes(id)));
      if(clash)bad(`${jvLabel(jvFind(mine.find(id=>clash.claims.includes(id)))||{id:''})} is already in another change of this set (${clash.summary})`);
    }
    // One partner per match, and an alert is either matched or kept/excluded, in one change set.
    if(name==='match_statement_line'){
      if(set.items.some(x=>x.partner===n.kind+':'+n.id&&x.target!=='chkline:'+n.line))bad(`${n.kind} ${n.id} is already matched to another line in this change set`);
      if(n.kind==='alert'&&set.items.some(x=>x.target==='chkalert:'+n.id))bad(`alert ${n.id} already has a keep or exclude in this change set`);
    }
    if(name==='decide_alert'&&set.items.some(x=>x.partner==='alert:'+n.id))bad(`alert ${n.id} is already matched to a line in this change set`);
    const it=queue(set,name,n,true);
    if(name==='edit_journal'&&n.lines){const w=linesCheck(set.items);if(w)return{items:[it],extra:{pending:w+'. Propose the matching edit before the owner applies.'}};}
    return{items:[it],extra:{}};
  }
  function queue(set,type,input,checkCap){
    const m=T[type].make(input),it={no:++set.seq,type,input,ticked:true,blocked:null,...m};
    const k=set.items.findIndex(x=>x.target===it.target);
    if(k>=0)set.items[k]=it;else{if(checkCap&&set.items.length>=MAX_ITEMS)bad(`a change set holds at most ${MAX_ITEMS} changes`);set.items.push(it);}
    set.touched=true;return it;
  }
  function recheck(it){try{T[it.type].norm(it.type==='set_category'?{id:it.input.id,category:it.input.category}:rawOf(it));return null;}catch(e){return String(e&&e.message||e);}}
  // The normalised input back in the tool's shape, for a re-check against the live data.
  function rawOf(it){const i=it.input;
    switch(it.type){
      case'set_note':return{transaction_id:i.id,note:i.note};
      case'add_income':return{date:i.date,payer:i.payer,amount:i.amount,into_account:i.account,income_account:i.incomeAccount,note:i.note,...(i.stmtLine?{statement_line:i.stmtLine}:{})};
      case'match_statement_line':return{line_id:i.line,kind:i.kind,id:i.id};
      case'decide_alert':return{alert_id:i.id,decision:i.decision};
      case'edit_journal':return{journal:i.id,date:i.date,description:i.description,ref_no:i.refNo,lines:i.lines?i.src.map((r,k)=>({line:r,account:i.lines[k].account,memo:i.lines[k].memo||''})):null};
      case'combine_journals':return{journals:[i.first,...i.rest],date:i.date,description:i.description};
      case'rename_transaction':return{id:i.id,name:i.name};
      case'make_accurate_import':return{};
      case'set_month_end_balance':return{month:i.month,account:i.account,amount:i.amount,fx:i.fx?{amount:i.fx.amt,rate:i.fx.rate}:null};
      case'set_cash_type':return{cash_id:i.id,type:i.type};
      case'tick_checklist':return{month:i.month,entry_id:i.entry,posted:i.posted};
      default:return i;}
  }

  /* ══ Everything affected: simulated on copies of only the slice involved (contract §5) ══ */
  function affectedOf(items){
    const out=[],add=(key,label,before,after,fmt,warn,keep)=>{if(before===after&&fmt!=='text'&&!keep)return;out.push({key,label,before,after,fmt,warn:warn==null?moved(before,after,fmt):warn});};
    const by=t=>items.filter(i=>i.type===t);
    // Categories and manual transactions: each affected category per affected month; budgets this month.
    const cats=by('set_category'),mans=by('add_manual_transaction'),buds=by('set_budget');
    const cm=thisMonth(),delta={},months=new Set(),touched=new Set();
    const bump=(m,c,v)=>{const k=m+'|'+c;delta[k]=(delta[k]||0)+v;months.add(m);touched.add(c);};
    for(const it of cats){const t=findTx(it.input.id);if(!t||!(t.amount>0))continue;const m=monthKeyOf(txDateOf(t));bump(m,it.before,-t.amount);bump(m,it.after,t.amount);}
    for(const it of mans){const d=new Date(it.input.date);bump(monthKeyOf(isNaN(d)?new Date(it.input.date+'T00:00:00'):d),it.input.category,it.input.amount);}
    if(months.size){
      const base={};for(const t of ALL_TRANSACTIONS||[]){if(!(t.amount>0))continue;const m=monthKeyOf(txDateOf(t));if(!months.has(m))continue;const c=t.category||'Others';if(!touched.has(c))continue;base[m+'|'+c]=(base[m+'|'+c]||0)+t.amount;}
      for(const k of Object.keys(delta).sort()){if(!R(delta[k]))continue;const[m,c]=k.split('|'),b=R(base[k]||0);add('cat:'+k,`${monthLabel(m).replace(/ \d{4}$/,'')} ${c}`,b,b+R(delta[k]),'money');}
    }
    const budCats=new Set([...buds.map(i=>i.input.category),...[...touched].filter(c=>months.has(cm))]);
    if(budCats.size){
      let spent={};try{spent=EXTRAS.spentIn(cm,new Date());}catch(_){}
      for(const c of budCats){
        const rec=(STATE.budgets||{})[c],cur=rec&&!rec.deleted&&rec.monthly>0?R(rec.monthly):null,bi=buds.find(i=>i.input.category===c),nb=bi?bi.input.monthly:cur;
        if(nb==null)continue;
        const s0=R(spent[c]||0),s1=s0+R(delta[cm+'|'+c]||0);
        if(bi)add('budamt:'+c,`${c} budget`,cur,nb,'money',false);
        if(s1!==s0)add('budspent:'+c,`${c} spent this month`,s0,s1,'money',false);
        const p0=cur?s0/cur*100:null,p1=s1/nb*100;
        out.push({key:'bud:'+c,label:`${c} budget used this month`,before:p0,after:p1,fmt:'pct',warn:p1>100&&!(p0>100),over:p1>100});
      }
    }
    // Goals: target, by-date and the monthly amount required.
    for(const it of by('save_goal')){
      const i=it.input,old=i.goal_id?goalsLive().find(g=>g.id===i.goal_id):null,ng=T.save_goal.goalOf(i,old);
      const c0=old?EXTRAS.goalCalc(old):null,c1=W()?EXTRAS.goalCalc(ng):null;
      add('goalt:'+it.target,`${i.name} target`,old?R(old.target):null,i.target,'money',false);
      if(!old||old.by!==i.by)out.push({key:'goalb:'+it.target,label:`${i.name} by`,before:old?mLong(old.by):null,after:mLong(i.by),fmt:'text'});
      if(c1)add('goalr:'+it.target,`${i.name} needed per month`,c0?R(c0.required):null,R(c1.required),'money',false);
    }
    // Journals and income: the balance of each account touched.
    const bal={},inc=by('add_income');
    for(const it of by('add_journal'))for(const l of voucherOf(it.input).lines)bal[l.account]=(bal[l.account]||0)+l.amount;
    if(seeded())for(const it of inc){bal[it.input.account]=(bal[it.input.account]||0)+it.input.amount;bal[it.input.incomeAccount]=(bal[it.input.incomeAccount]||0)-it.input.amount;}
    if(Object.keys(bal).length){const tb=tbMap();for(const code of Object.keys(bal).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){const b=R(tb[code]||0);add('bal:'+code,`${code} · ${accName(code)}`,b,b+R(bal[code]),'money');}}
    if(!seeded()&&inc.length){const per={};for(const it of inc){const m=it.input.date.slice(0,7);per[m]=(per[m]||0)+it.input.amount;}
      for(const m of Object.keys(per)){const b=R(incList().filter(x=>x.date.slice(0,7)===m).reduce((s,x)=>s+x.amount,0));add('inc:'+m,`Income ${mLong(m)}`,b,b+per[m],'money');}}
    // Posted journals changed: the balance of each account whose lines move; the months reopened.
    const jed=items.filter(it=>it.type==='edit_journal'||it.type==='combine_journals'),jb={};
    for(const it of jed)if(it.type==='edit_journal'&&it.input.lines){
      for(const l of it.input.lines)jb[l.account]=(jb[l.account]||0)+R(l.amount);
      for(const r of it.input.src){const f=lineByRef(r);if(f)jb[f.l.account]=(jb[f.l.account]||0)-R(f.l.amount);}}
    if(Object.keys(jb).some(k=>R(jb[k]))){const tb=tbMap();for(const code of Object.keys(jb).sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}))){if(!R(jb[code]))continue;const b=R(tb[code]||0);add('jbal:'+code,`${code} · ${accName(code)}`,b,b+R(jb[code]),'money');}}
    if(jed.length){let ms=[];try{ms=reopenMonths(jed).reverse();}catch(_){}
      if(ms.length)out.push({key:'reopen',label:ms.length===1?`${mLong(ms[0])} · period`:`${mLong(ms[0])} – ${mLong(ms[ms.length-1])} · ${ms.length} periods`,before:'Closed',after:'Reopened, then closed again',fmt:'text'});
      for(const m of ms)if(m.endsWith('-12'))out.push({key:'yearend:'+m,label:`Year-end journal ${m.slice(0,4)}`,before:'Posted',after:'Voided and posted again',fmt:'text'});
      for(const it of jed.filter(i=>i.type==='combine_journals'))out.push({key:'jvc:'+it.target,label:`${it.jno} · lines`,before:String((jvFind(it.input.first)||{lines:[]}).lines.length),after:String(it.input.lines.length),fmt:'text'});}
    for(const it of by('make_accurate_import'))out.push({key:'accurate',label:`Accurate import file · as of ${dayShort(it.input.asOf)}`,before:null,after:`${it.input.lines.length} line${it.input.lines.length===1?'':'s'}, downloaded on Apply`,fmt:'text'});
    // Card paid-through: the card's current outstanding.
    for(const it of by('mark_card_paid')){
      const st=ccState(it.input.card),ex=getCCPosExcluded(),nd=new Date(T.mark_card_paid.dt(it.input)),last=st.lastPayDate&&st.lastPayDate>nd?st.lastPayDate:nd;
      const after=st.all.filter(t=>txDateOf(t)>last&&!ex.has(t.id)).reduce((s,t)=>s+ccGross(t),0);
      add('card:'+it.input.card,`${cardOf(it.input.card).label} outstanding`,R(st.balance),R(after),'money');
    }
    // Month-end balance: that account's difference to the book.
    for(const it of by('set_month_end_balance')){const i=it.input,bi=meBookIdx(i.month),exp=meExpected(i.month,i.account,bi),p=mePosOf(i.month,i.account);
      add(`me:${i.month}:${i.account}`,`${accName(i.account)} difference to book · ${monthLabel(i.month)}`,p?R(p.v-exp):null,R(i.amount-exp),'money',false);}
    // Cash type: that month's in, out and invest totals.
    const cash=by('set_cash_type');
    if(cash.length){const ov={};for(const it of cash)ov[it.input.id]=it.input.type;
      const ms=[...new Set(cash.map(it=>(cashTx(it.input.id)||{date:''}).date.slice(0,7)).filter(Boolean))].sort();
      for(const m of ms){const b=cashTotals(m),a={in:0,out:0,invest:0};
        for(const t of cashMonthTxns(m)){if(t.currency!=='IDR')continue;const g=cashMeta(ov[t.id]||cashType(t)).g;if(g==='in')a.in+=t.amount;else if(g==='out')a.out-=t.amount;else if(g==='invest')a.invest-=t.amount;}
        for(const[k,l]of[['in','money in'],['out','money out'],['invest','into investments']])add(`cash:${m}:${k}`,`${monthLabel(m)} ${l}`,R(b[k]),R(a[k]),'money',null,true);}}
    // Ticks: the checklist step's state.
    for(const it of by('tick_checklist'))out.push({key:it.target,label:`${monthLabel(it.input.month)} checklist entry ${it.input.entry}`,before:it.before?'Posted':'Not posted',after:it.after?'Posted':'Not posted',fmt:'text'});
    for(const it of by('set_declared'))out.push({key:it.target,label:`${accName(it.input.account)} in the SPT`,before:it.before?'Reported':'Not reported',after:it.after?'Reported':'Not reported',fmt:'text'});
    // Checks: per account and statement period, how many items stay open and each side's difference
    // (statement − app − ignored), worked out from the rows as they are now.
    const chk=items.filter(it=>T[it.type].g==='checks'||(it.type==='add_income'&&it.input.stmtLine));
    if(chk.length)try{
      const M=window.ETStatements.checksModel(),where=new Map(),per=new Map();
      for(const a of M.accounts)for(const p of a.periods)for(const r of p.rows)where.set(r.kind+':'+r.id,{a,p,r});
      for(const it of chk){
        const i=it.input,key=it.type==='decide_alert'?'alert:'+i.id:'line:'+(it.type==='add_income'?i.stmtLine:it.type==='match_statement_line'?i.line:i.id);
        const w=where.get(key);if(!w)continue;
        const k=w.a.id+'|'+w.p.id;if(!per.has(k))per.set(k,{a:w.a,p:w.p,open:0,d:{out:0,in:0}});
        const e=per.get(k),f=w.r.flow;if(w.r.open)e.open++;if(!f)continue;
        // How far the difference falls: spend puts the line in the app, ignore counts it as ignored,
        // own takes it off the statement side; a match or income puts the entry in the app; an
        // excluded alert leaves the app, so the difference grows.
        e.d[f]+=it.type==='decide_alert'?(i.decision==='exclude'?-Math.abs(w.r.app||0):0):it.type==='match_statement_line'?Math.abs(it.with.amount||0):it.type==='add_income'?i.amount:Math.abs(w.r.stmt||0);
      }
      for(const[k,e]of per){const lab=`${e.a.label} · ${e.p.label}`;
        if(e.open)out.push({key:'chkopen:'+k,label:`${lab} · open on Checks`,before:String(e.p.open),after:String(Math.max(0,e.p.open-e.open)),fmt:'text'});
        for(const f of['out','in']){if(!e.d[f]||!e.p[f])continue;const b=R(e.p[f].diff);
          add(`chkdiff:${k}:${f}`,`${lab} · ${f==='in'?'money in':e.a.kind==='card'?'charges':'money out'} difference`,b,b-R(e.d[f]),'money',false);}
      }
    }catch(e){console.error('Ask Claude: Checks affected lines failed',e);}
    return out;
  }
  function moved(b,a,fmt){if(fmt!=='money'||a==null)return false;if(!b)return!!a;return Math.abs(a-b)/Math.abs(b)>0.2;}
  const affJSON=lines=>lines.map(l=>({label:l.label,before:l.fmt==='pct'&&l.before!=null?Math.round(l.before):l.before,after:l.fmt==='pct'?Math.round(l.after):l.after,...(l.fmt==='pct'?{unit:'%'}:{}),...(l.warn?{warn:true}:{})}));

  /* ══ The chat (this tab only; nothing saved) ══ */
  let CHAT=newChat(),SET=null,SEQ=0;
  function newChat(){return{msgs:[],view:[],busy:false,ctl:null,lastText:'',firstText:''};}
  const newSet=()=>({id:Date.now().toString(36)+(++SEQ),items:[],seq:0,summary:'',text:'',touched:false});
  const UI={open:false,el:null};

  function firstTurn(text){
    const tab=ACTIVE_TAB,f={};let page=tab;
    if(tab==='cards'){page=`cards › ${CARDS_SUB}`;f.card=CCP_CARD;}
    if(tab==='overview'||tab==='spending'){const b=getRangeBounds(ACTIVE_RANGE);f.period=periodLabel();if(b){f.from=isoDay(b[0]);f.to=isoDay(b[1]);}
      f.bank=ACTIVE_BANK;f.categories=[...ACTIVE_CATEGORIES];if(ACTIVE_MERCHANT)f.merchant=ACTIVE_MERCHANT;}
    if(tab==='close'&&typeof CLOSE_SEL!=='undefined'&&CLOSE_SEL)f.month=CLOSE_SEL;
    if(tab==='income'&&typeof INC_MONTH!=='undefined'&&INC_MONTH)f.month=INC_MONTH;
    return{today:todayISO(),page,filters:f,baseCurrency:'IDR',text:String(text)};
  }
  function request(){
    return{model:etAI.model(),max_tokens:16000,system:[{type:'text',text:SYSTEM,cache_control:{type:'ephemeral'}}],tools:toolsForRequest(),
      tool_choice:{type:'auto'},output_config:{effort:'medium'},messages:CHAT.msgs};
  }
  function aiErr(kind,msg){const e=new Error(msg);e.kind=kind;return e;}
  async function runTool(b,set,looks){
    const name=b.name;let input=b.input;
    const res=(content,isErr)=>({type:'tool_result',tool_use_id:b.id,content,...(isErr?{is_error:true}:{})});
    try{
      if(typeof input==='string')input=JSON.parse(input);
      if(!TOOL_NAMES.includes(name))return res(`There is no tool named ${name}.`,true);
      const sch=TOOLS.find(t=>t.name===name).input_schema,e=checkSchema(input==null?{}:input,sch,'');if(e)return res(e,true);
      input=input||{};
      if(LOOK[name]){let label='';try{label=LOOK[name].label(input);}catch(_){label='Looked something up';}
        const out=LOOK[name].run(input);looks.push(label);CHAT.view.push({t:'look',label});render();return res(capped(out));}
      if(name==='navigate'){const label=navigate(input);CHAT.view.push({t:'nav',label});render();return res(JSON.stringify({opened:label}));}
      const r=propose(name,input,set);
      const aff=affJSON(affectedOf(r.items));
      return res(capped({queued:r.items.length===1?r.items[0].no:r.items.map(i=>i.no),summary:r.items.length===1?r.items[0].summary:!r.items.length?'Nothing to change':name==='sort_statement_line'?`Checks · ${r.items.length} lines → ${CHK_AS[input.as]}`:name==='rename_transaction'?`Names · ${r.items.length} rows → ${input.name}`:`Category · ${r.items.length} transactions → ${input.category}`,affected:aff,...r.extra}));
    }catch(e){return res(String(e&&e.toolErr?e.message:'That didn’t work: '+(e&&e.message||e)).slice(0,500),true);}
  }
  async function send(text){
    text=String(text||'').trim();if(!text||CHAT.busy)return;
    if(!etAI.state().hasKey){render();return;}
    const snap=CHAT.msgs.length,first=!snap;
    CHAT.msgs.push({role:'user',content:first?JSON.stringify(firstTurn(text)):text});
    if(!CHAT.firstText)CHAT.firstText=text;CHAT.lastText=text;
    CHAT.view.push({t:'you',text});
    const pending=SET&&!SET.applied?clone(SET):newSet();pending.touched=false;if(!pending.text)pending.text=text.slice(0,200);
    const looks=[],ctl=new AbortController();CHAT.busy=true;CHAT.ctl=ctl;render();
    let reply='';
    try{
      for(let n=0;;n++){
        if(n>=MAX_REQ)throw aiErr('steps','This needed too many steps — try a narrower request.');
        const data=await etAI.call(request(),TIMEOUT,ctl.signal);
        const content=Array.isArray(data.content)?data.content:[];
        CHAT.msgs.push({role:'assistant',content});
        const sr=data.stop_reason;
        if(sr==='refusal')throw aiErr('refusal','Claude declined this one.');
        if(sr==='max_tokens')throw aiErr('cut','Claude’s answer was cut off before it finished.');
        const txt=content.filter(c=>c&&c.type==='text'&&c.text).map(c=>c.text).join('\n').trim();
        if(txt){reply=txt;CHAT.view.push({t:'claude',text:txt});render();}
        if(sr==='tool_use'){
          const results=[];for(const b of content)if(b&&b.type==='tool_use')results.push(await runTool(b,pending,looks));
          if(!results.length)break;
          CHAT.msgs.push({role:'user',content:results});continue;
        }
        if(sr==='pause_turn')continue;
        break;
      }
      if(pending.touched){
        pending.items.sort((a,b)=>a.no-b.no);pending.summary=(reply.split('\n').find(l=>l.trim())||'').replace(/[*_#`>]/g,'').trim().slice(0,200);
        CHAT.view=CHAT.view.filter(v=>!(v.t==='set'&&v.set===SET));
        SET=pending.items.length?pending:null;if(SET)CHAT.view.push({t:'set',set:SET});
      }
    }catch(e){
      // A failed turn leaves the conversation as it was before it and drops the set it was building.
      CHAT.msgs.length=snap;
      const kind=e&&e.kind||'error',msg=e&&e.message?String(e.message):'Something went wrong.';
      CHAT.view.push(kind==='aborted'?{t:'note',tone:'info',text:'Stopped. Nothing was changed.'}:{t:'err',kind,text:msg,retry:text});
    }finally{CHAT.busy=false;CHAT.ctl=null;render(true);}
  }
  function stop(){if(CHAT.ctl)CHAT.ctl.abort();}

  /* ── navigate (runs at once; no data changes) ── */
  function navigate(i){
    const k=String(i.page||'').trim();if(!pageKeys().includes(k))bad(`there is no page ${k}`);
    const parts=[pageLabel(k)];
    const go=()=>{if(typeof closeAllSheets==='function')closeAllSheets();if(ACTIVE_TAB===k&&!(typeof tabPageOf==='function'&&tabPageOf(k)))renderAll();else setTab(k);};
    if(k==='overview'||k==='spending'){
      // One Spending page (UX §11.2): `spending` opens its Insights view, `overview` Transactions.
      const view=k==='spending'?'insights':'tx';parts.push(view==='insights'?'Insights':'Transactions');
      let f=null,t=null;if(i.month){if(!validMonth(i.month))bad('month must be YYYY-MM');f=i.month+'-01';t=monthEnd(i.month);}
      else if(i.from||i.to){[f,t]=range(i,true);}
      if(f){CUSTOM_FROM=f;CUSTOM_TO=t;ACTIVE_RANGE='custom';parts.push(rangeLabel(f,t));}
      if(f||i.category||i.merchant||i.bank){ACTIVE_CATEGORIES=new Set(i.category?[String(i.category)]:[]);ACTIVE_MERCHANT=i.merchant?String(i.merchant):null;if(i.bank)ACTIVE_BANK=String(i.bank);}
      if(i.category)parts.push(String(i.category));if(i.merchant)parts.push(String(i.merchant));if(i.bank)parts.push(String(i.bank));
      TX_LIMIT=50;if(typeof closeAllSheets==='function')closeAllSheets();setSpendView(view);window.scrollTo(0,0);
    }else if(k==='cards'){
      if(i.cards_view)CARDS_SUB=i.cards_view;if(i.card){const c=cardOf(i.card);if(!c)bad(`card ${i.card} is not one of ${CC_CARDS.map(x=>x.key).join(', ')}`);CCP_CARD=c.key;parts.push(c.label);}
      parts.push({current:'Current cycle',history:'History',fx:'Foreign currency'}[CARDS_SUB]||CARDS_SUB);go();
    }else if(SPT_TABS[k]){
      parts.splice(0,1,'SPT',SPT_TABS[k]);go();
    }else if(TABBED[k]){
      parts.splice(0,1,'Financial statements',TABBED[k]);
      if(typeof closeAllSheets==='function')closeAllSheets();setTab(k);
    }else if(k==='journals'&&i.journal){
      const j=(ledgerView('journals')||[]).find(x=>x.id===i.journal||x.number===i.journal||x.key===i.journal);if(!j)bad(`journal ${i.journal} not found`);
      closeAllSheets();openVoucher(j.id);parts.push(j.number||j.description||'draft');
    }else if(k==='journals'&&(i.from||i.to||i.month)){
      const[f,t]=i.month?[i.month+'-01',monthEnd(i.month)]:range(i,false);closeAllSheets();openJournals({from:f||'',to:t||''});if(f||t)parts.push(rangeLabel(f||t,t||f));
    }else if(k==='ledger'&&(i.account||i.from||i.to||i.month)){
      if(i.account&&!(L()&&L().accounts[String(i.account)]))bad(`account ${i.account} is not in your book`);
      const[f,t]=i.month?[i.month+'-01',monthEnd(i.month)]:range(i,false);closeAllSheets();openLedger(i.account?String(i.account):null,f,t);
      if(i.account)parts.push(`${i.account} · ${accName(String(i.account))}`);if(f||t)parts.push(rangeLabel(f||t,t||f));
    }else{
      if(i.month&&!validMonth(i.month))bad('month must be YYYY-MM');
      if(k==='close'&&i.month){CLOSE_SEL=i.month;parts.push(mLong(i.month));}
      if(k==='income'&&i.month){INC_MONTH=i.month;parts.push(mLong(i.month));}
      if(k==='cash'&&i.month){CM_MONTH=i.month;parts.push(mLong(i.month));}
      if(k==='accounts'&&i.account){ACC_SEL=String(i.account);parts.push(accName(String(i.account)));}
      go();
    }
    // On phones (the sheet covers the page) the sheet closes so the page can be seen.
    if(isSheetMode())setTimeout(()=>close(false),0);
    return parts.join(' · ');
  }

  /* ══ Apply all and Undo all (contract §6) ══ */
  function applyAll(){
    const set=SET;if(!set||set.applied||CHAT.busy)return;
    for(const it of set.items)it.blocked=it.ticked?recheck(it):null;
    const todo=ORDER.flatMap(t=>set.items.filter(i=>i.type===t&&i.ticked));
    if(!todo.length||set.items.some(i=>i.ticked&&i.blocked)){render();return;}
    // Lines moving between journals: a journal that gives lines away is changed first.
    const gain=it=>it.input.lines?it.input.lines.length-(((jvFind(it.input.id)||{}).lines)||[]).length:0;
    const ej=todo.filter(i=>i.type==='edit_journal').sort((a,b)=>gain(a)-gain(b));for(let k=0,q=0;k<todo.length;k++)if(todo[k].type==='edit_journal')todo[k]=ej[q++];
    const lx=linesCheck(todo);if(lx){CHAT.view.push({t:'err',kind:'apply',text:`Nothing was applied: ${lx}.`});render();return;}
    // Closed months the set changes are reopened first and closed again after it (owner's rule, 2026-12-10).
    const why=setWhy(set);let reopened=[];
    try{reopened=reopenFor(todo,why);}catch(e){scheduleDriveSave();renderAll();CHAT.view.push({t:'err',kind:'apply',text:`Nothing was applied: ${String(e&&e.errors?e.errors.join(' · '):e&&e.message||e)}`});render();return;}
    const done=[];let fail=null;
    for(const it of todo){try{T[it.type].apply(it,set);done.push(it);}catch(e){fail={it,msg:String(e&&e.errors?e.errors.join(' · '):e&&e.message||e)};break;}}
    if(fail){
      for(const it of done.slice().reverse())try{T[it.type].undo(it);}catch(e){console.error('Ask Claude rollback failed',e);}
      const left0=closeAgain(reopened,why);
      if(left0.length)CHAT.view.push({t:'note',tone:'warn',text:`${left0.map(mLong).join(', ')} stayed open: closing ${left0.length===1?'it':'them'} again didn’t work. Close ${left0.length===1?'it':'them'} in Books › Periods.`});
      scheduleDriveSave();renderAll();
      CHAT.view.push({t:'err',kind:'apply',text:`Nothing was applied: ${fail.it.summary} failed (${fail.msg}). Every change made before it was taken back.`});render();return;
    }
    const at=stamp(),log={id:'as-'+set.id,at,text:String(set.text||CHAT.firstText||'').slice(0,200),items:done.map(i=>({type:i.type,summary:i.summary,ref:i.ref||i.target}))};
    STATE.aiLog=[...(Array.isArray(STATE.aiLog)?STATE.aiLog:[]),log].slice(-LOG_MAX);
    const left=closeAgain(reopened,why);
    set.applied={at,items:done,logId:log.id,undoneAt:null,skipped:[],reopened};
    if(left.length)CHAT.view.push({t:'note',tone:'warn',text:`${left.map(mLong).join(', ')} stayed open: closing ${left.length===1?'it':'them'} again didn’t work. Close ${left.length===1?'it':'them'} in Books › Periods.`});
    scheduleDriveSave();renderAll();
    toast(`Applied ${done.length} change${done.length===1?'':'s'}`,{action:'Undo',onAction:()=>undoAll(set),duration:8000});
    SET=null;render(true);
  }
  function undoAll(set){
    const a=set&&set.applied;if(!a||a.undoneAt)return;
    const skipped=[];let reopened=[];
    try{reopened=reopenFor(a.items,UNDO_WHY);}catch(e){console.error('Ask Claude: reopen for undo failed',e);}
    for(const it of a.items.slice().reverse()){
      if(T[it.type].changed(it)){skipped.push({summary:it.summary,why:'changed since'});continue;}
      try{T[it.type].undo(it);}catch(e){const m=String(e&&e.errors?e.errors.join(' · '):e&&e.message||e);skipped.push({summary:it.summary,why:m});}
    }
    const left=closeAgain(reopened,UNDO_WHY);
    if(left.length)CHAT.view.push({t:'note',tone:'warn',text:`${left.map(mLong).join(', ')} stayed open after the undo: closing ${left.length===1?'it':'them'} again didn’t work. Close ${left.length===1?'it':'them'} in Books › Periods.`});
    a.undoneAt=stamp();a.skipped=skipped;
    const log=(STATE.aiLog||[]).find(x=>x.id===a.logId);if(log)log.undoneAt=a.undoneAt;
    scheduleDriveSave();renderAll();
    toast(skipped.length?`Undid ${a.items.length-skipped.length} of ${a.items.length} changes · ${skipped.length} skipped`:`Undid ${a.items.length} change${a.items.length===1?'':'s'}`);
    render();
  }
  function leaveAll(){if(!SET||SET.applied)return;CHAT.view=CHAT.view.filter(v=>!(v.t==='set'&&v.set===SET));CHAT.view.push({t:'note',tone:'info',text:`Left out ${SET.items.length} change${SET.items.length===1?'':'s'}. Nothing was changed.`});SET=null;render();}

  /* ══ Rendering ══ */
  // Safe minimal markdown: everything escaped first, then bold, lists and line breaks; figures blur
  // with Hide amounts.
  const amt=h=>h.replace(/(Rp\s?[−-]?\d[\d.,]*(?:\s?(?:jt|rb|M))?|[−-]?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?\s?(?:jt|juta|rb|ribu|k|million|M)\b|\d{5,}(?![-\d]))/g,'<span class="amt">$1</span>');
  const amtText=s=>amt(escH(String(s==null?'':s)));
  function md(s){
    const esc=escH(String(s||'')),blocks=[];let list=null,para=[];
    const inl=h=>amt(h.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|[^*])\*(?!\s)([^*]+?)\*(?!\*)/g,'$1<i>$2</i>').replace(/`([^`]+)`/g,'<code>$1</code>'));
    const flush=()=>{if(para.length){blocks.push(`<p>${para.map(inl).join('<br>')}</p>`);para=[];}if(list){blocks.push(`<${list.t}>${list.items.map(x=>`<li>${inl(x)}</li>`).join('')}</${list.t}>`);list=null;}};
    for(const raw of esc.split(/\r?\n/)){
      const l=raw.replace(/^#{1,6}\s+/,'');let m;
      if(!l.trim()){flush();continue;}
      if((m=/^\s*[-*•]\s+(.*)$/.exec(l))){if(para.length){const p=para;para=[];blocks.push(`<p>${p.map(inl).join('<br>')}</p>`);}if(!list||list.t!=='ul'){flush();list={t:'ul',items:[]};}list.items.push(m[1]);continue;}
      if((m=/^\s*\d+[.)]\s+(.*)$/.exec(l))){if(para.length){const p=para;para=[];blocks.push(`<p>${p.map(inl).join('<br>')}</p>`);}if(!list||list.t!=='ol'){flush();list={t:'ol',items:[]};}list.items.push(m[1]);continue;}
      if(list)flush();para.push(l);
    }
    flush();return blocks.join('');
  }
  const ba=(b,a,fmtB,fmtA)=>`${b==null||b===''?'<span class="as-old">—</span>':`<s class="as-old">${fmtB(b)}</s>`} → <span class="as-new">${fmtA(a)}</span>`;
  const txt=v=>escH(String(v));
  function itemHTML(it){
    const i=it.input;
    switch(it.type){
      case'set_category':return`${escH(dayShort(it.tx.date))} · ${escH(it.tx.merchant)} · ${money(it.tx.amount)}<br>${ba(it.before,it.after,txt,txt)}`;
      case'set_note':return`${escH(dayShort(it.tx.date))} · ${escH(it.tx.merchant)} · ${money(it.tx.amount)}<br>${ba(it.before?'“'+it.before+'”':null,it.after?'“'+it.after+'”':'(no note)',txt,txt)}`;
      case'set_budget':return`${escH(i.category)} · per month<br>${ba(it.before,it.after,money,money)}`;
      case'save_goal':return`${escH(i.name)} <span class="as-item-sub">· ${escH({networth:'Net worth',liquid:'Cash & deposits',saving:'Saving',account:'Chosen accounts'}[i.kind])}</span><br>${ba(it.before?`${fmtIDR(it.before.target)} by ${mLong(it.before.by)}`:null,`${fmtIDR(i.target)} by ${mLong(i.by)}`,v=>`<span class="amt">${escH(v)}</span>`,v=>`<span class="amt">${escH(v)}</span>`)}`;
      case'add_journal':{const ls=voucherOf(i).lines,dr=ls.filter(l=>l.amount>0),cr=ls.filter(l=>l.amount<0);
        return`<b>${escH(it.number||'JV/…')}</b> <span class="as-item-sub">${it.number?'':'(given when posted)'}</span> · ${escH(dayShort(i.date))} · ${escH(i.description)}
          <table class="as-jr"><tbody>${dr.map(l=>`<tr><td>Dr ${escH(l.account)} ${escH(accName(l.account))}</td><td class="num">${money(l.amount)}</td><td class="num"></td></tr>`).join('')}
          ${cr.map(l=>`<tr class="cr"><td>Cr ${escH(l.account)} ${escH(accName(l.account))}</td><td class="num"></td><td class="num">${money(-l.amount)}</td></tr>`).join('')}</tbody></table>`;}
      case'add_income':return`${escH(dayShort(i.date))} · ${escH(i.payer)} · ${money(i.amount)}<br><span class="as-item-sub">into ${escH(i.account)} ${escH(accName(i.account))} · from ${escH(i.incomeAccount)} ${escH(accName(i.incomeAccount))}${i.note?' · '+escH(i.note):''}${it.number?' · '+escH(it.number):seeded()?' · JV/… (given when posted)':''}</span>`;
      case'add_manual_transaction':return`${escH(dayShort(i.date))} · ${escH(i.merchant)} · ${money(i.amount)}<br><span class="as-item-sub">${escH(i.category)} · ${escH(i.paid_with)}${i.note?' · '+escH(i.note):''}</span>`;
      case'mark_card_paid':return`${escH(cardOf(i.card).label)} paid through<br>${ba(it.before,it.after,v=>escH(fmtDateTime(v)),v=>escH(fmtDateTime(v)))}`;
      case'set_month_end_balance':return`${escH(mLong(i.month))} · ${escH(i.account)} ${escH(accName(i.account))}<br>${ba(it.before,it.after,money,money)}`;
      case'set_cash_type':return`${escH(dayShort(it.line.date))} · ${escH(it.line.desc)} · ${money(it.line.amount)}<br>${ba(cashMeta(it.before).label,cashMeta(it.after).label,txt,txt)}`;
      case'tick_checklist':return`${escH(mLong(i.month))} · entry ${escH(i.entry)}<br>${ba(it.before?'Posted':'Not posted',it.after?'Posted':'Not posted',txt,txt)}`;
      case'set_declared':return`${escH(i.account)} ${escH(accName(i.account))} in the SPT<br>${ba(it.before?'Reported':'Not reported',it.after?'Reported':'Not reported',txt,txt)}`;
      case'sort_statement_line':case'decide_alert':return`${escH(dayShort(it.line.date))} · ${escH(it.line.desc)} · ${money(it.line.amount)}<br><span class="as-item-sub">${escH(it.line.account)}</span><br>${ba(it.before,it.after,txt,txt)}`;
      case'edit_journal':{const b=it.before,a=it.after,parts=[];
        if(a.date!==b.date)parts.push(`Date ${ba(dayShort(b.date),dayShort(a.date),txt,txt)}`);
        if(a.description!==b.description)parts.push(`Description ${ba(b.description||'—',a.description,txt,txt)}`);
        if(a.refNo!==b.refNo)parts.push(`Reference ${ba(b.refNo||'—',a.refNo||'—',txt,txt)}`);
        if(a.lines)parts.push(`Lines: ${a.lines.map(l=>`${escH(l.account)} ${money(Math.abs(R(l.amount)))} ${l.amount<0?'Cr':'Dr'}${l.memo?' · '+escH(l.memo):''}`).join('; ')}`);
        return`<b>${escH(it.jno)}</b><br>${parts.join('<br>')}`;}
      case'combine_journals':return`Into <b>${escH(it.jno)}</b> · ${escH(dayShort(it.after.date))} · ${escH(it.after.description)} · ${money(it.after.total)}<br><span class="as-item-sub">Voided and pointing to it: ${it.before.numbers.slice(1).map(escH).join(', ')}</span>`;
      case'rename_transaction':return`${escH(dayShort(it.tx.date))}${it.tx.amount!=null?' · '+money(it.tx.amount):''}<br>${ba(it.before,it.after,txt,txt)}`;
      case'make_accurate_import':return`One adjusting journal dated ${escH(dayShort(i.asOf))} · ${i.lines.length} account${i.lines.length===1?'':'s'} · ${money(it.after.total)}<br><span class="as-item-sub">Downloaded on Apply; importing it into Accurate is a separate step.</span>`;
      case'match_statement_line':return`${escH(dayShort(it.line.date))} · ${escH(it.line.desc)} · ${money(it.line.amount)}<br><span class="as-item-sub">${escH(it.line.account)}</span><br>${ba(it.before,'Matched to '+[it.with.desc,it.with.date?dayShort(it.with.date):''].filter(Boolean).join(' · '),txt,txt)}${it.with.amount!=null?' · '+money(it.with.amount):''}`;
    }
    return escH(it.summary);
  }
  function blockedHTML(it){
    if(!it.blocked)return'';const lock=lockMsg(it.blocked);
    const page=lock?'periods':{set_category:'overview',set_note:'overview',set_budget:'budgets',save_goal:'goals',add_journal:'journals',add_income:'income',add_manual_transaction:'overview',
      mark_card_paid:'cards',set_month_end_balance:'close',set_cash_type:'cash',tick_checklist:'close',set_declared:'accounts',
      sort_statement_line:'checks',match_statement_line:'checks',decide_alert:'checks',edit_journal:'journals',combine_journals:'journals',rename_transaction:'overview',make_accurate_import:'journals'}[it.type];
    const why=lock?`${it.blocked.replace(/;.*$/,'')} — reopen it in Books › Periods first`:it.blocked;
    return`<span class="as-why" role="status">${escH(why)} <button class="bk-link" data-as="go" data-page="${escH(page)}">${escH(lock?'Periods':pageLabel(page))}</button></span>`;
  }
  function setHTML(set){
    if(set.applied)return appliedHTML(set);
    for(const it of set.items)it.blocked=recheck(it);
    const ticked=set.items.filter(i=>i.ticked),anyBlocked=ticked.some(i=>i.blocked);
    const groups=GROUPS.map(([g,label])=>{
      const its=set.items.filter(i=>T[i.type].g===g).sort((a,b)=>ORDER.indexOf(a.type)-ORDER.indexOf(b.type)||a.no-b.no);if(!its.length)return'';
      const all=its.every(i=>i.ticked),some=its.some(i=>i.ticked);
      const row=it=>`<div class="as-item${it.blocked?' blocked':''}" data-no="${it.no}">${its.length>1?`<input type="checkbox" data-as-item="${it.no}" aria-label="Include: ${escH(it.summary)}" ${it.ticked?'checked':''} ${it.blocked&&!it.ticked?'disabled':''}>`:''}
        <div class="as-item-b">${itemHTML(it)}${blockedHTML(it)}</div></div>`;
      const head=g==='cat'?`Categories · ${its.length} transaction${its.length===1?'':'s'}`:its.length>1?`${label} · ${its.length}`:label;
      const blk=its.length===1&&its[0].blocked&&!its[0].ticked;
      const rows=its.length>5&&(g==='cat'||g==='note'||g==='cash')?its.slice(0,5).map(row).join('')+`<details><summary class="as-item-sub" style="cursor:pointer">Show all ${its.length}</summary>${its.slice(5).map(row).join('')}</details>`:its.map(row).join('');
      return`<div class="as-grp" data-g="${g}"><label class="check"><input type="checkbox" data-as-grp="${g}" ${all?'checked':''} ${blk?'disabled':''} ${!all&&some?'data-mixed="1"':''}> ${escH(head)}</label>${rows}</div>`;
    }).join('');
    const aff=affectedOf(ticked);
    const affHTML=aff.length?`<details class="as-aff"${aff.length<=6?' open':''}><summary>Everything affected</summary>${aff.map(l=>{
      const f=l.fmt==='money'?(l.before!=null&&fmtIDRShort(R(l.before))===fmtIDRShort(R(l.after))?money:moneyS):l.fmt==='pct'?pct:v=>v==null?'—':escH(v);
      const badge=l.fmt==='pct'?` <span class="badge ${l.over?'bad':'good'}">${l.over?'Over budget':'On track'}</span>`:'';
      return`<div class="as-aff-l" data-key="${escH(l.key)}"${l.warn?' data-warn="1"':''}><span class="as-al">${l.warn?'<span class="as-warn-dot" title="Moves a lot" aria-label="Moves a lot"></span>':''}${escH(l.label)}</span><span class="as-av">${l.before==null?'—':f(l.before)} → ${f(l.after)}${badge}</span></div>`;}).join('')}</details>`:'';
    return`<section class="as-set" id="asSet" data-set="${escH(set.id)}">
      <div class="as-set-h"><b>Change set · ${set.items.length} change${set.items.length===1?'':'s'}</b>${set.summary?`<div class="as-sum">${md(set.summary).replace(/^<p>|<\/p>$/g,'')}</div>`:''}</div>
      ${groups}${affHTML}
      <div class="as-foot"><button class="btn btn-secondary btn-sm" data-as="leave" id="asLeave">Leave all out</button>
        <button class="btn btn-primary btn-sm" data-as="apply" id="asApply" ${!ticked.length||anyBlocked||CHAT.busy?'disabled':''}>Apply all (${ticked.length})</button></div></section>`;
  }
  function appliedHTML(set){
    const a=set.applied,t=new Date(a.at),hm=`${pad(t.getHours())}:${pad(t.getMinutes())}`;
    return`<section class="as-set as-applied" data-set="${escH(set.id)}" data-applied="1">
      <div class="as-row"><b>${a.undoneAt?'Undone':'Applied'} · ${a.items.length} change${a.items.length===1?'':'s'} · ${hm}</b><span class="as-grow"></span>
        ${a.undoneAt?'':`<button class="btn btn-secondary btn-sm" data-as="undo" data-set="${escH(set.id)}" id="asUndo">${ic('as-undo','s16')}Undo all</button>`}</div>
      ${a.items.some(i=>i.number)?`<div class="as-item-sub">${a.items.filter(i=>i.number).map(i=>escH(i.number)).join(' · ')}</div>`:''}
      ${a.skipped&&a.skipped.length?`<div class="as-note" id="asSkipped"><span class="as-note-t">Not undone (${a.skipped.length}): ${a.skipped.map(s=>`${amtText(s.summary)} — ${amtText(s.why)}`).join('; ')}</span></div>`:''}</section>`;
  }
  const CHIPS={overview:['Recategorise this month’s ride-hailing trips','Which categories grew most this month?','Add a cash expense from today'],
    budgets:['Suggest budgets from my last 3 months','Which budgets am I on pace to overspend?','Set a budget for Groceries'],
    journals:['Record a transfer between my accounts','Show this month’s journals','Find journals for a description'],
    cards:['How much do I owe on each card?','Mark my card as paid today','Show the last card cycles'],
    close:['What is still missing for this month-end?','Enter a balance for an account','Tick the entries already posted'],
    cash:['What came in this month?','Retype a cash movement','Show money out by type'],
    income:['Record income received today','What income came in this month?','Post my income to the book'],
    goals:['Am I on track for my goals?','Add a net-worth goal','Change a goal’s target'],
    _:['What did I spend most on this month?','Show my net worth trend','Open the trial balance']};
  function emptyHTML(){
    const chips=CHIPS[ACTIVE_TAB]||CHIPS._,log=(Array.isArray(STATE.aiLog)?STATE.aiLog:[]).slice(-5).reverse();
    return`<div class="as-empty" id="asEmpty"><div>Ask me to find, fix or add something.</div>
      <div class="as-chips">${chips.map(c=>`<button class="chip" data-as="chip" data-text="${escH(c)}">${escH(c)}</button>`).join('')}</div>
      ${log.length?`<div class="as-recent" id="asRecent">Recent change sets<ul>${log.map(l=>`<li>${escH(fmtDateTime(l.at))} · ${l.items.length} change${l.items.length===1?'':'s'}${l.undoneAt?' · undone':''}${l.text?` · “${escH(l.text.slice(0,60))}”`:''}</li>`).join('')}</ul></div>`:''}</div>`;
  }
  function logHTML(){
    const v=CHAT.view,out=[];
    for(let k=0;k<v.length;k++){
      const e=v[k];
      if(e.t==='look'){let j=k;while(j<v.length&&v[j].t==='look')j++;const run=v.slice(k,j);k=j-1;
        const line=x=>`<div class="as-look">${ic('as-dot')}<span>${escH(x.label)}</span></div>`;
        out.push(run.length>3?`<details class="as-looks"><summary>${ic('as-dot','s16')} ${run.length} look-ups</summary>${run.map(line).join('')}</details>`:run.map(line).join(''));continue;}
      if(e.t==='you')out.push(`<div class="as-you">${escH(e.text)}</div>`);
      else if(e.t==='claude')out.push(`<div class="as-claude">${md(e.text)}</div>`);
      else if(e.t==='nav')out.push(`<div class="as-nav">${ic('as-arrow','s16')}<span>Opened ${escH(e.label)}</span></div>`);
      else if(e.t==='set')out.push(setHTML(e.set));
      else if(e.t==='note')out.push(`<div class="as-note info" role="status"><span class="as-note-t">${escH(e.text)}</span></div>`);
      else if(e.t==='err')out.push(`<div class="as-note" role="alert" data-kind="${escH(e.kind)}"><span class="as-note-t">${amtText(e.text)}</span>${e.kind==='nokey'||e.kind==='auth'?`<button class="btn btn-secondary btn-sm" data-as="settings">Open Settings</button>`:''}${e.retry&&e.kind!=='nokey'?`<button class="btn btn-secondary btn-sm" data-as="retry" data-text="${escH(e.retry)}">Try again</button>`:''}</div>`);
    }
    if(CHAT.busy)out.push(`<div class="as-busy" id="asBusy" role="status"><span class="as-spin" aria-hidden="true"></span><span>Claude is thinking…</span><button class="btn btn-ghost btn-sm" data-as="stop" id="asStop">${ic('as-stop','s16')}Stop</button></div>`);
    return out.join('');
  }
  function noKeyHTML(){
    const st=etAI.state();
    if(st.status!=='ready'&&!st.hasKey)return`<div class="as-empty" id="asLoading">Checking for your API key…</div>`;
    return`<div class="as-empty" id="asNoKey"><div>Add your Anthropic API key in Settings › AI to use Claude.</div><div><button class="btn btn-primary btn-sm" data-as="settings" id="asOpenSettings">Open Settings</button></div></div>`;
  }
  function render(scrollEnd){
    const p=UI.el;if(!p||!UI.open)return;
    const hasKey=etAI.state().hasKey,log=p.querySelector('#asLog'),near=log.scrollHeight-log.scrollTop-log.clientHeight<80;
    p.querySelector('#asModel').textContent=modelLabel(etAI.model());
    log.innerHTML=!hasKey&&!CHAT.view.length?noKeyHTML():CHAT.view.length?logHTML():emptyHTML();
    const ta=p.querySelector('#asText'),sb=p.querySelector('#asSend');
    ta.disabled=!hasKey;sb.disabled=!hasKey||CHAT.busy;ta.placeholder=hasKey?'Ask Claude…':'Add your API key in Settings › AI first';
    p.querySelectorAll('[data-mixed]').forEach(b=>{b.indeterminate=true;});
    if(scrollEnd||near)log.scrollTop=log.scrollHeight;
  }

  /* ── The panel, the button and the phone top-bar icon ── */
  function build(){
    if(UI.el)return UI.el;
    const fab=document.createElement('button');fab.className='as-fab';fab.id='asFab';fab.type='button';fab.title='Ask Claude (Ctrl+K)';fab.setAttribute('aria-label','Ask Claude (Ctrl+K)');
    fab.innerHTML=ic('sparkles');fab.addEventListener('click',()=>open());document.body.appendChild(fab);
    const scrim=document.createElement('div');scrim.className='as-scrim';scrim.id='asScrim';scrim.hidden=true;scrim.addEventListener('click',()=>close());document.body.appendChild(scrim);
    const p=document.createElement('aside');p.className='as-panel';p.id='asPanel';p.hidden=true;p.setAttribute('role','dialog');p.setAttribute('aria-label','Ask Claude');
    p.innerHTML=`<div class="as-handle" aria-hidden="true"></div>
      <header class="as-head"><h2>Ask Claude</h2><span class="as-model" id="asModel"></span><span class="as-grow"></span>
        <button class="btn btn-ghost btn-sm" type="button" data-as="new" id="asNew">New chat</button>
        <button class="icon-btn sm" type="button" data-as="close" id="asClose" aria-label="Close Ask Claude">${ic('x')}</button></header>
      <div class="as-log" id="asLog" aria-live="polite"></div>
      <div class="as-input"><textarea class="input" id="asText" rows="1" aria-label="Ask Claude" placeholder="Ask Claude…"></textarea>
        <button class="icon-btn" type="button" data-as="send" id="asSend" aria-label="Send">${ic('as-send')}</button></div>`;
    document.body.appendChild(p);UI.el=p;
    const ta=p.querySelector('#asText');
    const grow=()=>{ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight+2,112)+'px';};
    ta.addEventListener('input',grow);
    ta.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();const v=ta.value;if(!v.trim()||CHAT.busy)return;ta.value='';grow();send(v);}});
    p.addEventListener('click',e=>{
      const b=e.target.closest('[data-as]');if(!b||b.disabled)return;const a=b.dataset.as;
      if(a==='close')close();else if(a==='new'){if(CHAT.busy)stop();CHAT=newChat();SET=null;render();}
      else if(a==='send'){const v=ta.value;if(!v.trim())return;ta.value='';grow();send(v);}
      else if(a==='stop')stop();else if(a==='chip'){ta.value=b.dataset.text||'';grow();ta.focus();}
      else if(a==='retry')send(b.dataset.text);else if(a==='apply')applyAll();else if(a==='leave')leaveAll();
      else if(a==='undo'){const v=CHAT.view.find(x=>x.t==='set'&&x.set.id===b.dataset.set);if(v)undoAll(v.set);}
      else if(a==='settings'){close(false);setTab('settings');setTimeout(()=>{const s=document.getElementById('set-ai');if(s)s.scrollIntoView({block:'start'});},60);}
      else if(a==='go'){setTab(b.dataset.page);if(isSheetMode())close(false);}
    });
    p.addEventListener('change',e=>{
      const t=e.target;if(!SET||SET.applied)return;
      if(t.dataset.asItem){const it=SET.items.find(i=>String(i.no)===t.dataset.asItem);if(it)it.ticked=t.checked;render();}
      else if(t.dataset.asGrp){for(const it of SET.items)if(T[it.type].g===t.dataset.asGrp&&!(t.checked&&it.blocked))it.ticked=t.checked;render();}
    });
    return p;
  }
  function placeTopIcon(){
    if(document.getElementById('asTopBtn'))return;
    const bar=document.querySelector('.topbar'),add=document.getElementById('topAdd');if(!bar)return;
    const b=document.createElement('button');b.className='icon-btn';b.id='asTopBtn';b.type='button';b.setAttribute('aria-label','Ask Claude');b.title='Ask Claude';
    b.innerHTML=ic('sparkles','s20');b.addEventListener('click',()=>open());
    if(add&&add.parentNode===bar)bar.insertBefore(b,add);else bar.appendChild(b);
  }
  function open(){
    const p=build();UI.open=true;p.hidden=false;document.body.classList.add('as-open');
    const sc=document.getElementById('asScrim');if(sc)sc.hidden=false;
    Promise.resolve(etAI.ensure&&etAI.ensure()).then(()=>render()).catch(()=>render());
    render(true);
    if(!window.matchMedia('(max-width: 767px)').matches)setTimeout(()=>{const t=p.querySelector('#asText');if(t&&!t.disabled)t.focus();},30);
  }
  function close(){
    if(!UI.el)return;UI.open=false;UI.el.hidden=true;document.body.classList.remove('as-open');
    const sc=document.getElementById('asScrim');if(sc)sc.hidden=true;
  }
  const toggle=()=>UI.open?close():open();
  document.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&!e.altKey&&String(e.key||'').toLowerCase()==='k'){e.preventDefault();e.stopPropagation();toggle();return;}
    if(e.key==='Escape'&&UI.open&&!(typeof SHEETS!=='undefined'&&SHEETS.length)&&!(typeof OPEN_MENU!=='undefined'&&OPEN_MENU)){e.preventDefault();close();}
  },true);
  function init(){build();placeTopIcon();}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
  // The top bar is static markup; this only puts the icon back if something ever rebuilt it.
  registerHook('beforeRender',()=>{if(!document.getElementById('asTopBtn'))placeTopIcon();});

  // For tests and other modules: facts only, never the key.
  window.etAssistant={open,close,toggle,send,stop,applyAll,leaveAll,
    undoLast(){const v=[...CHAT.view].reverse().find(x=>x.t==='set'&&x.set.applied&&!x.set.applied.undoneAt);if(v)undoAll(v.set);},
    tools:()=>TOOL_NAMES.slice(),system:()=>SYSTEM,request:()=>clone(request()),
    state:()=>({open:UI.open,busy:CHAT.busy,messages:CHAT.msgs.length,view:CHAT.view.map(v=>v.t),
      set:SET?{id:SET.id,summary:SET.summary,items:SET.items.map(i=>({no:i.no,type:i.type,target:i.target,before:i.before,after:i.after,summary:i.summary,ticked:i.ticked,blocked:i.blocked}))}:null}),
    affected:()=>SET?affJSON(affectedOf(SET.items.filter(i=>i.ticked))):[]};
})();
