/* ExpenseTrack — Last filed SPT (harta), shown on the SPT pack page.
   The owner keeps the asset list of the tax return they actually filed, per tax year, in the private
   state: STATE.sptFiled = {'<year>': {rows:[…], at, file?}} (a cleared year is a dated {deleted:true, at}).
   Each filed row can be linked to one account of the book. The page then compares, per account, the
   filed amount with the book at that year end and the book now (the latest month), lists filed rows
   with no account, and the book's asset accounts that are not in the filed list.
   Rows come in from an Excel file (template from the app) and can be edited, linked and removed here.
   Nothing here writes to the book. Contract: docs/v2-interfaces.md §3 (sptFiled), UX-GUIDELINE §11.12.
   No personal data in this file: the repo is public. Entry points: window.SPTF. */
(function(){
  'use strict';
  const X=window.SPTF={};
  const SCHEMA='et-spt-filed/1',SHEET='Filed SPT';
  const stamp=()=>new Date().toISOString();
  const rid=()=>'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);
  const money=n=>`<span class="amt">${fmtIDR(n)}</span>`;
  const signed=n=>`<span class="amt">${Math.abs(n)<1?fmtIDR(0):(n<0?'−':'+')+fmtIDR(Math.abs(n))}</span>`;
  const cmpCode=(a,b)=>String(a).localeCompare(String(b),'en',{numeric:true});

  /* ── Columns of the Excel file (the template the app makes, and what an import reads) ── */
  const FIELDS=[
    {k:'kode',h:'Code (Kode)',w:12,re:/^kode|^code/},
    {k:'desc',h:'Description (Deskripsi)',w:36,re:/deskripsi|descr|jenis harta/},
    {k:'number',h:'Account number (Nomor akun)',w:28,re:/nomor|account number|no\. ?akun/},
    {k:'holder',h:'In the name of (Atas nama)',w:26,re:/atas nama|in the name/},
    {k:'inst',h:'Bank or institution',w:32,re:/^nama bank|^bank|institusi|institution|penerima/},
    {k:'location',h:'Location (Lokasi)',w:14,re:/lokasi|location/},
    {k:'acqYear',h:'Year acquired (Tahun perolehan)',w:14,re:/tahun|year acquired/},
    {k:'value',h:'Filed amount (Rp)',w:20,num:true,re:/filed amount|^saldo|harga perolehan|nilai dilaporkan/},
    {k:'market',h:'Value now in the SPT (Rp)',w:20,num:true,re:/nilai saat ini|value now/},
    {k:'account',h:'Account in your book',w:18,re:/in your book|akun di buku|book account/},
    {k:'note',h:'Note (Keterangan)',w:30,re:/keterangan|^note/},
  ];
  const TEXT_KEYS=FIELDS.filter(f=>!f.num).map(f=>f.k);

  /* ── Stored record ── */
  function store(){const s=(typeof STATE==='object'&&STATE)||{};if(!s.sptFiled||typeof s.sptFiled!=='object')s.sptFiled={};return s.sptFiled;}
  function rec(year){const r=((typeof STATE==='object'&&STATE&&STATE.sptFiled)||{})[String(year)];return r&&!r.deleted&&Array.isArray(r.rows)?r:null;}
  function save(year,r){store()[String(year)]=r;if(typeof scheduleDriveSave==='function')scheduleDriveSave();}
  function touch(year,mut){const r=rec(year);if(!r)return false;const rows=r.rows.map(x=>({...x}));mut(rows);save(year,{...r,rows,at:stamp()});return true;}
  X.rec=rec;

  /* ── Accounts ── */
  const assetAccounts=()=>(typeof wAccountsAll==='function'?wAccountsAll():[]).filter(a=>a.side==='asset');
  // A code (or old Accurate code, or exact account name) → the account's code in this book, or ''.
  function resolve(text){
    const s=String(text==null?'':text).trim();if(!s)return'';
    if(typeof wAcc==='function'&&wAcc(s))return wAcc(s).side==='asset'?s:'';   // a filed asset never links to a debt
    let accs=[];try{accs=(BOOKS()||{}).accounts||[];}catch(_){}
    const old=accs.find(a=>a.oldCode&&String(a.oldCode)===s);
    if(old&&wAcc(old.id)&&wAcc(old.id).side==='asset')return old.id;
    const low=s.toLowerCase(),byName=assetAccounts().filter(a=>String(a.name||'').trim().toLowerCase()===low);
    return byName.length===1?byName[0].id:'';
  }
  X.resolve=resolve;

  /* ── Comparison ── */
  function yearEndIndex(year){
    const ms=typeof wMonths==='function'?wMonths():[];
    let i=ms.findIndex(m=>m.month===`${year}-12`);
    if(i<0)for(let k=ms.length-1;k>=0;k--)if(ms[k].month.startsWith(year+'-')){i=k;break;}
    return i;
  }
  function compare(year){
    const r=rec(year);if(!r)return null;
    const ms=typeof wMonths==='function'?wMonths():[];
    const yi=yearEndIndex(year),ni=ms.length-1;
    const val=(a,i)=>i<0||!a?null:wValue(a,i,'book');
    const rows=r.rows.map((x,n)=>({...x,no:n+1,value:Number(x.value)||0}));
    // Same amount as an earlier row: often the same money listed twice.
    rows.forEach((x,n)=>{if(Math.abs(x.value)<1)return;x.same=rows.slice(0,n).filter(y=>Math.abs(y.value-x.value)<1).map(y=>y.no);});
    const by=new Map(),unlinked=[];
    for(const x of rows){
      const a=x.account?wAcc(x.account):null;
      if(!a||a.side!=='asset'){unlinked.push(x);continue;}
      const g=by.get(a.id)||{id:a.id,name:a.name,group:a.group,groupLabel:wGroup(a.group).label,side:a.side,suspended:!!a.suspended,rows:[],filed:0};
      g.rows.push(x);g.filed+=x.value;by.set(a.id,g);
    }
    const linked=[...by.values()].map(g=>{const a=wAcc(g.id),ye=val(a,yi),now=val(a,ni);
      return{...g,ye,now,diff:ye==null?null:g.filed-ye,change:now==null?null:now-g.filed};}).sort((p,q)=>cmpCode(p.id,q.id));
    const notIn=assetAccounts().filter(a=>!by.has(a.id)).map(a=>({id:a.id,name:a.name,group:a.group,groupLabel:wGroup(a.group).label,suspended:!!a.suspended,ye:val(a,yi)||0,now:val(a,ni)||0}))
      .filter(a=>Math.abs(a.ye)>=1||Math.abs(a.now)>=1).sort((p,q)=>cmpCode(p.id,q.id));
    const sum=(l,k)=>l.reduce((t,x)=>t+(x[k]||0),0);
    const allAssets=i=>i<0?null:assetAccounts().reduce((t,a)=>t+(wValue(a,i,'book')||0),0);
    const T={filed:sum(rows,'value'),filedLinked:sum(linked,'filed'),ye:sum(linked,'ye'),now:sum(linked,'now'),unlinked:sum(unlinked,'value'),
      notInYe:sum(notIn,'ye'),notInNow:sum(notIn,'now'),bookYe:allAssets(yi),bookNow:allAssets(ni),rows:rows.length,same:rows.filter(x=>x.same&&x.same.length).length};
    T.diff=T.bookYe==null?null:T.filed-T.bookYe;T.change=T.bookNow==null?null:T.bookNow-T.filed;
    return{year:+year,rec:r,rows,linked,unlinked,notIn,totals:T,yeMonth:yi>=0?ms[yi].month:null,nowMonth:ni>=0?ms[ni].month:null,partial:yi>=0&&ms[yi].month!==`${year}-12`};
  }
  X.compare=compare;

  /* ── Excel: template / export and import ── */
  function writeSheets(wb,year){
    const r=rec(year),NUM='#,##0',HDR={bold:true},FILL={type:'pattern',pattern:'solid',fgColor:{argb:'FFE7E6E6'}};
    const head=ws=>{const h=ws.getRow(1);h.font=HDR;h.eachCell(c=>{c.fill=FILL;c.border={bottom:{style:'thin'}};});};
    const ab=wb.getWorksheet('About')?null:wb.addWorksheet('About');
    if(ab){ab.columns=[{header:'Item',width:22},{header:'Value',width:40}];head(ab);
      ab.addRow(['schema',SCHEMA]);ab.addRow(['Tax year',String(year)]);
      ab.addRow(['How to use','One row per asset (harta) as filed. "Account in your book" = the account code; leave it empty if there is none.']);}
    const ws=wb.addWorksheet(SHEET,{views:[{state:'frozen',ySplit:1}]});
    ws.columns=FIELDS.map(f=>({header:f.h,width:f.w,style:f.num?{numFmt:NUM}:{}}));head(ws);
    for(const x of (r?r.rows:[])){const row=ws.addRow(FIELDS.map(f=>f.num?(x[f.k]==null||x[f.k]===''?null:Number(x[f.k])):(x[f.k]==null?'':String(x[f.k]))));
      FIELDS.forEach((f,i)=>{if(!f.num)row.getCell(i+1).numFmt='@';});}
    return ws;
  }
  function writeCompare(wb,year){
    const d=compare(year);if(!d)return;
    const NUM='#,##0',HDR={bold:true},FILL={type:'pattern',pattern:'solid',fgColor:{argb:'FFE7E6E6'}};
    const ws=wb.addWorksheet('Filed vs book',{views:[{state:'frozen',ySplit:1}]});
    ws.columns=[{header:'Account',width:36},{header:'Code',width:12},{header:'Filed rows',width:12},{header:`Filed in SPT ${year} (Rp)`,width:22,style:{numFmt:NUM}},
      {header:`Book ${d.yeMonth||year} (Rp)`,width:20,style:{numFmt:NUM}},{header:'Difference (Rp)',width:18,style:{numFmt:NUM}},
      {header:`Book now ${d.nowMonth||''} (Rp)`,width:22,style:{numFmt:NUM}},{header:'Change since filing (Rp)',width:22,style:{numFmt:NUM}}];
    const h=ws.getRow(1);h.font=HDR;h.eachCell(c=>{c.fill=FILL;c.border={bottom:{style:'thin'}};});
    const code=r=>{r.getCell(2).numFmt='@';};
    d.linked.forEach(g=>code(ws.addRow([g.name,g.id,g.rows.map(x=>x.no).join(', '),g.filed,g.ye,g.diff,g.now,g.change])));
    if(d.unlinked.length){ws.addRow([]);ws.addRow(['Filed rows with no account in your book']).font=HDR;
      d.unlinked.forEach(x=>ws.addRow([[x.desc,x.number,x.inst].filter(Boolean).join(' · '),'',String(x.no),x.value,null,null,null,null]));}
    if(d.notIn.length){ws.addRow([]);ws.addRow(['In your book, not in the filed SPT']).font=HDR;
      d.notIn.forEach(a=>code(ws.addRow([a.name,a.id,'',null,a.ye,null,a.now,null])));}
    ws.addRow([]);const t=ws.addRow(['Total harta','',String(d.totals.rows),d.totals.filed,d.totals.bookYe,d.totals.diff,d.totals.bookNow,d.totals.change]);t.font=HDR;
  }
  X.writeSheets=(wb,year)=>{if(rec(year)){writeSheets(wb,year);writeCompare(wb,year);}};
  async function templateWorkbook(year){const E=await xlLib(),wb=new E.Workbook();writeSheets(wb,year);return wb;}
  X.templateWorkbook=templateWorkbook;
  X.download=async function(year){
    let wb;try{wb=await templateWorkbook(year);}catch(e){toast(e.message||'Could not build the Excel file');return;}
    const buf=await wb.xlsx.writeBuffer(),name=`spt-filed-${year}.xlsx`;
    const blob=new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    toast(rec(year)?`Saved ${name}`:`Saved ${name}: fill it in, then Import`);
  };
  const cellText=v=>{
    if(v==null)return'';
    if(typeof v==='object'){if(v.richText)return v.richText.map(t=>t.text).join('');if('result' in v)return cellText(v.result);if('text' in v)return String(v.text);if(v instanceof Date)return v.toISOString().slice(0,10);return'';}
    return String(v);
  };
  const norm=s=>String(s||'').trim().toLowerCase().replace(/\s+/g,' ');
  // Workbook bytes → {rows, errors, year?}. Pure: no STATE writes, so it can be tested.
  async function read(data,year){
    const E=await xlLib(),wb=new E.Workbook();await wb.xlsx.load(data);
    const about=wb.getWorksheet('About'),meta={};
    if(about)about.eachRow(r=>{meta[norm(cellText(r.getCell(1).value))]=cellText(r.getCell(2).value).trim();});
    if(meta['tax year']&&year!=null&&String(meta['tax year'])!==String(year))
      return{rows:[],errors:[`This file is for tax year ${meta['tax year']}, not ${year}. Pick tax year ${meta['tax year']} at the top first.`]};
    const ws=wb.getWorksheet(SHEET)||wb.worksheets.find(w=>w.name!=='About');
    if(!ws)return{rows:[],errors:['This file has no sheet to read']};
    // Header row: the first of rows 1–5 that has an amount column.
    let hr=0,map={};
    for(let n=1;n<=Math.min(5,ws.rowCount)&&!hr;n++){
      const hdr=[];ws.getRow(n).eachCell((c,i)=>{hdr[i]=norm(cellText(c.value));});
      const m={},used=new Set();
      for(const f of FIELDS){let i=hdr.findIndex(h=>h===norm(f.h));if(i>0){m[f.k]=i;used.add(i);}}
      for(const f of FIELDS){if(m[f.k])continue;const i=hdr.findIndex((h,ix)=>h&&!used.has(ix)&&!/npwp/.test(h)&&f.re.test(h));if(i>0){m[f.k]=i;used.add(i);}}
      if(m.value){hr=n;map=m;}
    }
    if(!hr)return{rows:[],errors:[`No amount column found. Use the template (it has a “${FIELDS.find(f=>f.k==='value').h}” column).`]};
    const rows=[],errors=[];
    ws.eachRow((r,n)=>{
      if(n<=hr)return;
      const x={id:rid()};let any=false;
      for(const f of FIELDS){
        const i=map[f.k];if(!i)continue;const v=r.getCell(i).value;
        if(f.num){const num=v==null||v===''?null:xlNum(v);if(num!=null)any=true;x[f.k]=num;}
        else{const t=cellText(v).trim();if(t)any=true;x[f.k]=t;}
      }
      if(!any)return;
      if(/^total/i.test(x.kode||'')||/^total/i.test(x.desc||''))return;
      if(x.value==null||!Number.isFinite(x.value)){errors.push(`Row ${n}: the filed amount is missing or not a number`);return;}
      if(x.market!=null&&!Number.isFinite(x.market)){errors.push(`Row ${n}: the value now is not a number`);return;}
      x.value=Math.round(x.value);if(x.market!=null)x.market=Math.round(x.market);
      const ref=x.account||'';x.account=resolve(ref);if(ref&&!x.account)x.bookRef=ref;
      for(const k of TEXT_KEYS)if(x[k]==null)x[k]='';
      rows.push(x);
    });
    if(!rows.length&&!errors.length)errors.push('The file has no rows under the header');
    return{rows,errors,year:meta['tax year']||null};
  }
  X.read=read;
  function apply(year,rows,file){save(year,{rows:rows.map(x=>({...x})),at:stamp(),...(file?{file:String(file)}:{})});}
  X.apply=apply;
  X.pick=function(year){
    const i=document.createElement('input');i.type='file';i.accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    i.onchange=async()=>{const f=i.files&&i.files[0];if(!f)return;
      let res;try{res=await read(await f.arrayBuffer(),year);}catch(e){toast('Could not read that file: '+(e.message||e));return;}
      confirmImport(year,res,f.name);};
    i.click();
  };
  function confirmImport(year,res,fileName){
    if(res.errors.length){
      const es=openSheet({title:'Can’t import this file',body:`<p class="muted">Nothing was changed. Fix these in the file and import it again:</p><ul class="sptf-errors" style="margin:8px 0 0 18px">${res.errors.slice(0,12).map(e=>`<li>${escH(e)}</li>`).join('')}</ul>${res.errors.length>12?`<p class="muted">…and ${res.errors.length-12} more.</p>`:''}`,
        foot:'<button class="btn btn-secondary" data-act="close">Close</button>',confirmDiscard:false});
      es.sheet.querySelector('[data-act=close]').onclick=()=>es.close(true);
      return;
    }
    const total=res.rows.reduce((t,x)=>t+x.value,0),linked=res.rows.filter(x=>x.account).length,old=rec(year);
    const sh=openSheet({title:`Import filed SPT ${year}`,confirmDiscard:false,
      body:`<p>${res.rows.length} row${res.rows.length===1?'':'s'} · total <strong>${money(total)}</strong> · ${linked} linked to an account in your book${res.rows.length-linked?`, ${res.rows.length-linked} not linked yet (you can link them on the page)`:''}.</p>
        ${old?`<p class="muted">This replaces the ${old.rows.length} rows you have for tax year ${year} now.</p>`:''}
        <p class="muted">The list is kept privately with your app data. It does not change your book.</p>`,
      foot:`<button class="btn btn-secondary" data-act="cancel">Cancel</button><button class="btn btn-primary" data-act="ok" id="sptfImportOk">Import</button>`});
    sh.sheet.querySelector('[data-act=cancel]').onclick=()=>sh.close(true);
    sh.sheet.querySelector('[data-act=ok]').onclick=()=>{apply(year,res.rows,fileName);sh.close(true);renderAll();toast(`Filed SPT ${year}: ${res.rows.length} rows imported`);};
  }
  X.confirmImport=confirmImport;

  /* ── Row edits ── */
  X.link=function(year,id,code){if(touch(year,rows=>{const x=rows.find(r=>r.id===id);if(x){x.account=code||'';delete x.bookRef;}}))renderAll();};
  X.remove=function(year,id){
    const r=rec(year),x=r&&r.rows.find(y=>y.id===id);if(!x)return;
    if(!confirm(`Remove row “${[x.desc,x.number].filter(Boolean).join(' · ')||'this row'}” from the filed SPT ${year} list?`))return;
    touch(year,rows=>{const i=rows.findIndex(y=>y.id===id);if(i>=0)rows.splice(i,1);});renderAll();
  };
  X.clear=function(year){
    if(!rec(year))return;
    if(!confirm(`Remove the whole filed SPT ${year} list from the app? Your book is not changed.`))return;
    save(year,{deleted:true,at:stamp()});renderAll();toast(`Filed SPT ${year} list removed`);
  };
  const accOptions=sel=>{
    const list=assetAccounts().slice().sort((p,q)=>cmpCode(p.id,q.id));
    return`<option value="">Not linked</option>${list.map(a=>`<option value="${escH(a.id)}"${a.id===sel?' selected':''}>${escH(a.id)} · ${escH(a.name)}</option>`).join('')}`;
  };
  X.edit=function(year,id){
    const r=rec(year),x=id?(r&&r.rows.find(y=>y.id===id)):{};if(id&&!x)return;
    const inp=(f,v)=>`<div class="field"><label class="label" for="sptf_${f.k}">${escH(f.h)}</label>${f.k==='account'?`<select class="input" id="sptf_${f.k}" data-k="account">${accOptions(v||'')}</select>`
      :`<input class="input" id="sptf_${f.k}" data-k="${f.k}" ${f.num?'inputmode="numeric"':''} value="${escH(v==null?'':f.num?fmtNum(v):v)}">`}</div>`;
    const sh=openSheet({title:id?'Edit filed row':`Add a row to filed SPT ${year}`,
      body:`<div class="form-grid">${FIELDS.map(f=>inp(f,x[f.k])).join('')}</div><p class="sptf-err muted" role="alert"></p>`,
      foot:`<button class="btn btn-secondary" data-act="cancel">Cancel</button><button class="btn btn-primary" data-act="ok" id="sptfSave">Save</button>`,
      onEnter:()=>ok()});
    function ok(){
      const v={};sh.sheet.querySelectorAll('[data-k]').forEach(el=>{v[el.dataset.k]=el.value;});
      const num=k=>{const t=String(v[k]||'').trim();return t?meParse(t):null;};
      const value=num('value'),market=num('market');
      if(value==null||!Number.isFinite(value)){sh.sheet.querySelector('.sptf-err').textContent='Type the filed amount in rupiah, for example 25.000.000';return;}
      if(market!=null&&!Number.isFinite(market)){sh.sheet.querySelector('.sptf-err').textContent='The value now must be a number, or empty';return;}
      const row={...x,id:x.id||rid()};
      for(const k of TEXT_KEYS)row[k]=String(v[k]||'').trim();
      row.value=Math.round(value);row.market=market==null?null:Math.round(market);delete row.bookRef;
      if(r)touch(year,rows=>{const i=rows.findIndex(y=>y.id===row.id);if(i>=0)rows[i]=row;else rows.push(row);});
      else apply(year,[row]);
      sh.close(true);renderAll();
    }
    sh.sheet.querySelector('[data-act=cancel]').onclick=()=>sh.close();
    sh.sheet.querySelector('[data-act=ok]').onclick=ok;
  };

  /* ── The section on the SPT pack page ── */
  const ml=k=>k?escH(monthLabel(k)):'—';
  const rowLabel=x=>[x.desc||x.kode,x.number,x.inst].filter(Boolean).map(escH).join(' · ')||'(no description)';
  const diffCell=(v,label)=>v==null?`<td class="num hide-sm" data-label="${label}"><span class="faint">—</span></td>`
    :Math.abs(v)<1?`<td class="num" data-label="${label}"><span class="badge good" title="Matches">${ic('check')} Matches</span></td>`
    :`<td class="num amt" data-label="${label}">${signed(v)}</td>`;
  function section(year){
    const tools=`<button class="btn btn-secondary btn-sm" onclick="SPTF.pick(${+year})">${ic('upload')}Import Excel</button>
      <button class="btn btn-ghost btn-sm" onclick="SPTF.download(${+year})">${ic('download')}${rec(year)?'Download list':'Template'}</button>`;
    const d=compare(year);
    if(!d)return`<div class="grid"><section class="card span-12" id="sptFiled">${cardHead('landmark',`Last filed SPT · tax year ${+year}`,'The asset list (harta) you filed, compared with your book at that year end and now',tools)}
      ${emptyHTML('file-plus',`No filed SPT for tax year ${+year} yet`)}
      <p class="ex-note">Download the template, fill in one row per asset as you filed it (put the account code from your book in “Account in your book”), then Import Excel. Or <button class="link-btn" onclick="SPTF.edit(${+year})">add a row by hand</button>.</p></section></div>`;
    const T=d.totals,ye=d.yeMonth,now=d.nowMonth;
    const kpis=[
      kpiCard({icon:'file-text',label:`Filed in SPT ${d.year}`,value:kpiMoney(T.filed),sub:`<span class="vs">${T.rows} rows${T.same?` · <span class="badge warn">${T.same} with the same amount as another</span>`:''}</span>`}),
      kpiCard({icon:'landmark',label:`Book harta, ${ye?monthLabel(ye):d.year}`,value:T.bookYe==null?'—':kpiMoney(T.bookYe),sub:T.diff==null?'<span class="vs">no book month for this year</span>':`<span class="vs">filed ${signed(T.diff)} vs book</span>`}),
      kpiCard({icon:'wallet',label:`Book harta now, ${now?monthLabel(now):'—'}`,value:T.bookNow==null?'—':kpiMoney(T.bookNow),sub:T.change==null?'':`<span class="vs">${signed(T.change)} since the filed list</span>`}),
      kpiCard({icon:'triangle-alert',label:'To look at',value:`<span>${d.notIn.length+d.unlinked.length}</span>`,sub:`<span class="vs">${d.notIn.length} book account${d.notIn.length===1?'':'s'} not in the SPT · ${d.unlinked.length} filed row${d.unlinked.length===1?'':'s'} not linked</span>`}),
    ].join('');
    const H=`<thead><tr><th scope="col">Account</th><th scope="col" class="num">Filed in SPT</th><th scope="col" class="num">Book ${ml(ye)}</th><th scope="col" class="num">Filed − book</th><th scope="col" class="num">Book now ${ml(now)}</th><th scope="col" class="num">Since filing</th></tr></thead>`;
    const linkedRows=d.linked.map(g=>`<tr><td class="merchant ex-full"><div class="merchant-name">${escH(g.name)}${g.suspended?' <span class="badge susp-badge">Suspended</span>':''}</div><div class="merchant-sub">${escH(g.id)} · filed row${g.rows.length===1?'':'s'} ${g.rows.map(x=>x.no).join(', ')}</div></td>
      <td class="num amt" data-label="Filed in SPT">${money(g.filed)}</td><td class="num amt" data-label="Book ${ml(ye)}">${g.ye==null?'—':money(g.ye)}</td>${diffCell(g.diff,'Filed − book')}
      <td class="num amt" data-label="Book now">${g.now==null?'—':money(g.now)}</td>${diffCell(g.change,'Since filing')}</tr>`).join('');
    const unl=d.unlinked.length?`<tr class="group-row"><th scope="rowgroup" colspan="6">Filed rows with no account in your book</th></tr>${d.unlinked.map(x=>`<tr><td class="merchant ex-full"><div class="merchant-name">${rowLabel(x)}</div><div class="merchant-sub">filed row ${x.no}${x.bookRef?` · “${escH(x.bookRef)}” is not an account in your book`:''}</div></td>
      <td class="num amt" data-label="Filed in SPT">${money(x.value)}</td><td class="num hide-sm"><span class="faint">—</span></td><td class="num hide-sm"><span class="faint">—</span></td><td class="num hide-sm"><span class="faint">—</span></td><td class="num hide-sm"><span class="faint">—</span></td></tr>`).join('')}`:'';
    const notIn=d.notIn.length?`<tr class="group-row"><th scope="rowgroup" colspan="6">In your book, not in the filed SPT</th></tr>${d.notIn.map(a=>`<tr><td class="merchant ex-full"><div class="merchant-name">${escH(a.name)}${a.suspended?' <span class="badge susp-badge">Suspended</span>':''}</div><div class="merchant-sub">${escH(a.id)} · ${escH(a.groupLabel)}</div></td>
      <td class="num hide-sm"><span class="faint">—</span></td><td class="num amt" data-label="Book ${ml(ye)}">${money(a.ye)}</td><td class="num hide-sm"><span class="faint">—</span></td><td class="num amt" data-label="Book now">${money(a.now)}</td><td class="num hide-sm"><span class="faint">—</span></td></tr>`).join('')}`:'';
    const tot=`<tr class="ex-total"><td class="ex-full">Total harta</td><td class="num amt" data-label="Filed in SPT">${money(T.filed)}</td><td class="num amt" data-label="Book ${ml(ye)}">${T.bookYe==null?'—':money(T.bookYe)}</td>${diffCell(T.diff,'Filed − book')}<td class="num amt" data-label="Book now">${T.bookNow==null?'—':money(T.bookNow)}</td>${diffCell(T.change,'Since filing')}</tr>`;
    const cmp=`<div class="table-wrap"><table class="data ex-rows" id="sptfCompare">${H}<tbody>${linkedRows}${unl}${notIn}${tot}</tbody></table></div>`;
    const list=d.rows.map(x=>`<tr data-row="${escH(x.id)}"><td class="num" data-label="#">${x.no}</td>
      <td class="merchant ex-full"><div class="merchant-name">${escH(x.desc||x.kode||'(no description)')}${x.same&&x.same.length?` <span class="badge warn" title="Often the same money listed twice">Same amount as row ${x.same.join(', ')}</span>`:''}</div><div class="merchant-sub">${[x.kode,x.number,x.inst,x.holder].filter(Boolean).map(escH).join(' · ')}</div></td>
      <td class="num amt" data-label="Filed amount">${money(x.value)}</td>
      <td class="ex-in ex-full" data-label="Account in your book"><select class="input" style="text-align:left;width:100%;max-width:340px" aria-label="Account in your book for row ${x.no}" onchange="SPTF.link(${d.year},'${escAttr(x.id)}',this.value)">${accOptions(x.account&&wAcc(x.account)?x.account:'')}</select>${x.bookRef?`<div class="help">“${escH(x.bookRef)}” not found</div>`:''}</td>
      <td data-label=""><button class="icon-btn sm" onclick="SPTF.edit(${d.year},'${escAttr(x.id)}')" aria-label="Edit row ${x.no}" title="Edit">${ic('pencil')}</button><button class="icon-btn sm" onclick="SPTF.remove(${d.year},'${escAttr(x.id)}')" aria-label="Remove row ${x.no}" title="Remove">${ic('trash-2')}</button></td></tr>`).join('');
    const rowsT=`<div class="table-wrap"><table class="data ex-rows" id="sptfRows"><thead><tr><th scope="col" class="num">#</th><th scope="col">Filed row</th><th scope="col" class="num">Filed amount</th><th scope="col">Account in your book</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead><tbody>${list}</tbody></table></div>`;
    const when=d.rec.at?new Date(d.rec.at).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'';
    const warn=d.partial?`<div class="banner warn" style="border-radius:var(--radius-sm);margin-bottom:12px;padding:10px 14px">${ic('triangle-alert')}<span class="msg">December ${d.year} is not in your book yet, so “Book ${ml(ye)}” is the last month it has for ${d.year}.</span></div>`:'';
    return`<div class="grid" id="sptFiledKpis">${kpis}</div>${warn}
      <div class="grid"><section class="card flush span-12" id="sptFiled">${cardHead('landmark',`Last filed SPT · tax year ${d.year}`,`Filed amounts against your book at ${ml(ye)} and now (${ml(now)}). A row that matches shows “Matches”.`,tools)}${cmp}</section></div>
      <div class="grid"><section class="card flush span-12" id="sptFiledRows">${cardHead('file-text','Filed rows',`${T.rows} rows${when?` · updated ${escH(when)}`:''} · link each row to the account in your book that holds that money`,
        `<button class="btn btn-secondary btn-sm" onclick="SPTF.edit(${d.year})">${ic('plus')}Add row</button><button class="btn btn-ghost btn-sm" onclick="SPTF.clear(${d.year})">${ic('trash-2')}Remove list</button>`)}${rowsT}</section></div>
      <p class="ex-note">Filed amount = the saldo for cash and bank, the harga perolehan (cost) for investments, as you put them in the return. Book figures are book values. “Same amount as row …” often means the same money was listed twice. This list is kept privately with your app data and never changes your book.</p>`;
  }
  X.section=section;
})();
