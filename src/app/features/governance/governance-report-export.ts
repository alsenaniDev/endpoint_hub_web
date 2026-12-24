import { ComplianceReportDto, GovernanceEvidenceDashboard } from '../../core/models/models';

type Cell=string|number|null|undefined;
type ChartTone='pass'|'fail'|'missing'|'stale'|'unknown'|'na'|'blue'|'critical'|'warning'|'info';
interface ChartDatum { label:string; value:number; tone:ChartTone; }
interface RateChart { kind:'rate'; title:string; value:number|null; detail:string; tone:ChartTone; }
interface SeriesChart { kind:'distribution'|'bars'; title:string; detail:string; data:ChartDatum[]; }
type EvidenceChart=RateChart|SeriesChart;

export interface EvidenceSection { title:string; headers:string[]; rows:Cell[][]; }
export interface EvidenceDocument { title:string; organization:string; scope:string; period:string;
  language:'ar'|'en'; sections:EvidenceSection[]; charts?:EvidenceChart[]; notes:string[]; filename:string; }
const b=(lang:'ar'|'en',en:string,ar:string)=>lang==='ar'?ar:en;
const pct=(x:number|null)=>x==null?'—':String(x)+'%';
const stamp=(v:string)=>{const normalized=/Z$|[+-]\d{2}:\d{2}$|[+-]\d{4}$/.test(v)?v:v+'Z';const d=new Date(normalized);return Number.isFinite(d.valueOf())?d.toISOString().replace('T',' ').replace(/\.\d{3}Z$/,' UTC'):v;};
const fileDate=(v:string)=>/^\d{4}-\d{2}-\d{2}/.exec(v)?.[0]??'report';
const severity=(lang:'ar'|'en',v:string)=>b(lang,v,({Critical:'حرج',Error:'خطأ',Warning:'تحذير',Info:'معلومة'} as Record<string,string>)[v]??v);
export function governanceEvidenceDocument(d:GovernanceEvidenceDashboard,org:string,scope:string,lang:'ar'|'en'):EvidenceDocument{
  const t=(en:string,ar:string)=>b(lang,en,ar), c=d.counts;
  return {title:t('API governance evidence report','تقرير أدلة حوكمة واجهات البرمجة'),organization:org,scope,
    period:stamp(d.windowStart)+' — '+stamp(d.asOf),language:lang,filename:'governance-evidence-'+fileDate(d.asOf),charts:evidenceCharts(d,lang),
    sections:[
      {title:t('Executive summary','الملخص التنفيذي'),headers:[t('Metric','المؤشر'),t('Value','القيمة')],rows:[
        [t('Compliance: passed / verified','الالتزام: المجتاز / المؤكد'),pct(c.compliance)],
        [t('Coverage: assessed / expected','التغطية: المقيّم / المتوقع'),pct(c.coverage)],
        [t('Endpoints in scope','نقاط النهاية في النطاق'),d.endpoints],[t('No applicable active rules','نقاط بلا قواعد مفعلة منطبقة'),d.uncoveredEndpoints],
        [t('Expected rule checks','الفحوص المتوقعة'),c.applicable],[t('Passed','مجتاز'),c.passed],[t('Failed','مخالف'),c.failed],
        [t('Missing evidence','بلا دليل'),c.missing],[t('Stale after changes','دليل قديم'),c.stale],[t('Unverified','غير مؤكد'),c.unverified],
        [t('Not applicable','غير منطبق'),c.notApplicable]]},
      {title:t('Resource breakdown','التفصيل حسب الموارد'),
        headers:[t('Team','الفريق'),t('System','النظام'),t('Environment','البيئة'),t('Endpoints','النقاط'),t('Expected','متوقع'),t('Passed','مجتاز'),t('Failed','مخالف'),t('Missing','بلا دليل'),t('Stale','قديم'),t('Unverified','غير مؤكد'),t('N/A','غير منطبق'),t('Coverage','التغطية'),t('Compliance','الالتزام')],
        rows:d.resources.map(r=>[r.teamName,r.systemName,r.environmentName,r.endpoints,r.counts.applicable,r.counts.passed,r.counts.failed,r.counts.missing,r.counts.stale,r.counts.unverified,r.counts.notApplicable,pct(r.counts.coverage),pct(r.counts.compliance)])},
      {title:t('Priority findings','المخالفات حسب الأولوية')+' ('+d.findings.length+'/'+d.totalFindings+')',
        headers:[t('Severity','الخطورة'),t('Standard','المعيار'),t('Rule','القاعدة'),t('System','النظام'),t('Environment','البيئة'),t('Method','الطريقة'),t('Path','المسار'),t('Evaluated at (UTC)','تاريخ الفحص (UTC)')],
        rows:d.findings.map(f=>[severity(lang,f.severity),f.standardName,f.ruleName,f.systemName,f.environmentName,f.method,f.path,stamp(f.evaluatedAt)])}
    ], notes:[t('Rolling saved contract evidence; not a live security scan or certification.','الأدلة المحفوظة لفحوص العقود، وليست فحصًا أمنيًا مباشرًا أو شهادة امتثال.'),
      t('Missing, stale and skipped evidence is not counted as passed. Coverage includes documented non-applicable checks.','لا يُحتسب الدليل الناقص أو القديم أو المتخطى كنجاح. التغطية تشمل الفحوص غير المنطبقة الموثقة.'),
      t('Priority findings are limited to the returned highest-priority records; the total count is shown. Open the individual saved run for more detail.','تعرض المخالفات ذات الأولوية السجلات المحدودة المسترجعة، مع العدد الإجمالي. راجع تقرير كل فحص للتفاصيل.'),
      t('This file is a snapshot of current report data, not an immutable or signed audit record.','هذا الملف لقطة من بيانات التقرير الحالية، وليس سجل تدقيق غير قابل للتغيير أو موقعًا.')]};
}
export function governanceRunDocument(r:ComplianceReportDto,org:string,lang:'ar'|'en'):EvidenceDocument {
  const t=(en:string,ar:string)=>b(lang,en,ar);
  const endpointRows:Cell[][]=r.endpointSummaries.map(e=>[e.method,e.path,e.passedRules,e.failedRules,e.skippedRules,e.notApplicableRules??0,pct(e.complianceScore)]);
  const findings:Cell[][]=[];
  for(const e of r.endpointSummaries)for(const v of [...e.violations,...(e.skippedDetails??[])])
    findings.push([e.method,e.path,v.ruleName,v.status==='Failed'?t('Failed','مخالف'):t('Unverified','غير مؤكد'),severity(lang,v.severity),v.message??'',v.suggestedFix??'']);
  return {title:t('API standard evaluation report','تقرير فحص معيار واجهات البرمجة'),organization:org,scope:r.standardName,
    period:stamp(r.runDate),language:lang,filename:'governance-run-'+fileDate(r.runDate),charts:runCharts(r,lang),
    sections:[
      {title:t('Saved evaluation summary','ملخص الفحص المحفوظ'),headers:[t('Metric','المؤشر'),t('Value','القيمة')],rows:[
        [t('Standard','المعيار'),r.standardName],[t('Saved endpoint compliance','التزام نقاط النهاية المحفوظ'),pct(r.overallScore)],
        [t('Total endpoints','إجمالي النقاط'),r.totalEndpoints],[t('Passed endpoints','النقاط المجتازة'),r.passedEndpoints],
        [t('Failed endpoints','النقاط المخالفة'),r.failedEndpoints],[t('Unverified endpoints','النقاط غير المؤكدة'),Math.max(0,r.totalEndpoints-r.passedEndpoints-r.failedEndpoints)]]},
      {title:t('Endpoint outcomes','نتائج نقاط النهاية'),headers:[t('Method','الطريقة'),t('Path','المسار'),t('Passed rules','مجتاز'),t('Failed rules','مخالف'),t('Skipped rules','متخطى'),t('Not applicable','غير منطبق'),t('Rule score','درجة القواعد')],rows:endpointRows},
      {title:t('Violations and unverified checks','المخالفات والفحوص غير المؤكدة'),headers:[t('Method','الطريقة'),t('Path','المسار'),t('Rule','القاعدة'),t('Outcome','النتيجة'),t('Severity','الخطورة'),t('Finding','الملاحظة'),t('Suggested fix','الإصلاح المقترح')],rows:findings}
    ],notes:[t('Exports all returned endpoint summaries and recorded violation/skipped details for this run, not just the current screen filters.','يصدّر ملخصات النقاط وتفاصيل المخالفات والفحوص المتخطاة المسترجعة لهذا الفحص، وليس فلتر الشاشة فقط.'),
      t('Stored outcomes use saved evaluation results. Endpoint and rule names may reflect current metadata; this is not an immutable policy snapshot.','النتائج مبنية على الفحص المحفوظ. قد تعكس أسماء النقاط والقواعد البيانات الحالية؛ وليست لقطة سياسة غير قابلة للتغيير.'),
      t('A missing or unevaluated score is not compliance. Contract checks do not prove runtime security or certification.','غياب النتيجة أو عدم الفحص لا يعني الامتثال. فحوص العقود لا تثبت أمن التشغيل أو الحصول على شهادة.')]};
}
function evidenceCharts(d:GovernanceEvidenceDashboard,lang:'ar'|'en'):EvidenceChart[]{
  const t=(en:string,ar:string)=>b(lang,en,ar),c=d.counts;
  const ranking=[...d.resources].sort((a,b)=>b.counts.failed-a.counts.failed).filter(r=>r.counts.failed>0).slice(0,8);
  const shown=d.findings.length;
  const severityData=(['Critical','Error','Warning','Info'] as const).map((s,i)=>({label:severity(lang,s),value:d.findings.filter(f=>f.severity===s).length,tone:(['critical','fail','warning','info'] as const)[i]}));
  return [
    {kind:'rate',title:t('Verified compliance','الالتزام المؤكد'),value:c.compliance,detail:lang==='ar'?c.passed+' من '+c.verified+' فحص مؤكد مجتاز':c.passed+' / '+c.verified+' verified checks passed',tone:'pass'},
    {kind:'rate',title:t('Evaluation coverage','تغطية الفحص'),value:c.coverage,detail:lang==='ar'?(c.verified+c.notApplicable)+' من '+c.applicable+' فحص مقيّم':(c.verified+c.notApplicable)+' / '+c.applicable+' assessed checks',tone:'blue'},
    {kind:'distribution',title:t('Rule check outcomes','توزيع نتائج القواعد'),detail:c.applicable+' '+t('expected checks','فحص متوقع'),data:[
      {label:t('Passed','مجتاز'),value:c.passed,tone:'pass'},{label:t('Failed','مخالف'),value:c.failed,tone:'fail'},
      {label:t('Missing','بلا دليل'),value:c.missing,tone:'missing'},{label:t('Stale','قديم'),value:c.stale,tone:'stale'},
      {label:t('Unverified','غير مؤكد'),value:c.unverified,tone:'unknown'},{label:t('Not applicable','غير منطبق'),value:c.notApplicable,tone:'na'}]},
    {kind:'bars',title:t('Severity of displayed findings','خطورة المخالفات المعروضة'),detail:lang==='ar'?shown+' من '+d.totalFindings+' مخالفة ذات أولوية معروضة؛ ليست توزيع كل المخالفات':shown+' / '+d.totalFindings+' priority findings shown; not a full severity distribution',data:severityData},
    {kind:'bars',title:t('Resources with most violations','الموارد ذات المخالفات الأكثر'),detail:t('Top 8 environments by failed rule checks; full results below.','أعلى ٨ بيئات بحسب فشل القواعد؛ التفاصيل الكاملة أدناه.'),data:ranking.map(r=>({label:r.teamName+' / '+r.systemName+' / '+r.environmentName,value:r.counts.failed,tone:'fail'}))}
  ];
}
function runCharts(r:ComplianceReportDto,lang:'ar'|'en'):EvidenceChart[]{
  const t=(en:string,ar:string)=>b(lang,en,ar), unknown=Math.max(0,r.totalEndpoints-r.passedEndpoints-r.failedEndpoints);
  return [
    {kind:'rate',title:t('Saved endpoint compliance','التزام نقاط النهاية المحفوظ'),value:r.overallScore,detail:lang==='ar'?r.passedEndpoints+' من '+r.totalEndpoints+' نقطة مجتازة':r.passedEndpoints+' / '+r.totalEndpoints+' endpoints passed',tone:'pass'},
    {kind:'distribution',title:t('Endpoint outcomes','توزيع نتائج نقاط النهاية'),detail:r.totalEndpoints+' '+t('endpoints in this run','نقطة في هذا الفحص'),data:[
      {label:t('Passed','مجتاز'),value:r.passedEndpoints,tone:'pass'},{label:t('Failed','مخالف'),value:r.failedEndpoints,tone:'fail'},
      {label:t('Unverified','غير مؤكد'),value:unknown,tone:'unknown'}]},
    {kind:'bars',title:t('Violation severity','خطورة المخالفات'),detail:t('Recorded failed rule checks in this run.','فحوص القواعد المخالفة المسجلة في هذا الفحص.'),data:(['Critical','Error','Warning','Info'] as const).map((s,i)=>({label:severity(lang,s),value:r.severityBreakdown.filter(x=>x.severity===s).reduce((n,x)=>n+x.failedCount,0),tone:(['critical','fail','warning','info'] as const)[i]}))}
  ];
}

export function escapeEvidenceHtml(v:Cell):string{return String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]!));}
export function evidenceCsvCell(v:Cell):string {
  let s=String(v??'');
  // Render user-controlled strings as spreadsheet text, not formulas.
  if(typeof v==='string'&&/^[\s\u0000-\u001f\u200b-\u200f\ufeff]*[=+\-@＝＋－＠]/.test(s))s="'"+s;
  if(typeof v==='string'&&/^[\t\r\n]/.test(s)&&!s.startsWith("'"))s="'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
export function evidenceCsv(doc:EvidenceDocument):string{
  const t=(en:string,ar:string)=>b(doc.language,en,ar);
  const rows:Cell[][]=[[doc.title],[t('Organization','المؤسسة'),doc.organization],[t('Scope','النطاق'),doc.scope],[t('Period (UTC)','الفترة (UTC)'),doc.period]];
  for(const s of doc.sections){rows.push([], [s.title],s.headers,...s.rows);}
  rows.push([], [t('Notes','ملاحظات')],...doc.notes.map(n=>[n]));
  return '\ufeff'+rows.map(row=>row.map(evidenceCsvCell).join(',')).join('\r\n');
}
const color:Record<ChartTone,string>={pass:'#13846d',fail:'#d34b50',missing:'#a9b4c5',stale:'#d59a35',unknown:'#776abc',na:'#71879c',blue:'#2077b9',critical:'#a92f50',warning:'#d79525',info:'#6093bf'};
function chartHtml(chart:EvidenceChart,lang:'ar'|'en'):string{
  const h=escapeEvidenceHtml,t=(en:string,ar:string)=>b(lang,en,ar);
  const exact=(n:number)=>Number.isFinite(n)&&n>=0?n:0;
  const cap=(n:number)=>Math.min(100,Math.max(0,exact(n)));
  const header='<article class="chart"><h3>'+h(chart.title)+'</h3><p class="hint">'+h(chart.detail)+'</p>';
  if(chart.kind==='rate'){
    const value=chart.value==null||!Number.isFinite(chart.value)?null:cap(chart.value);
    return header+'<div class="rate"><div class="ring" style="--fill:'+String(value??0)+'%;--tone:'+color[chart.tone]+'"><span><strong>'+h(value===null?'—':pct(value))+'</strong><small>'+h(value===null?t('Not evaluated','غير مقيّم'):t('of 100%','من ١٠٠٪'))+'</small></span></div><div class="rate-description">'+h(value===null?t('No determinate evidence for this score.','لا يوجد دليل مؤكد لهذه الدرجة.'):'')+'</div></div></article>';
  }
  const data=chart.data.map(x=>({...x,value:exact(x.value)}));const sum=data.reduce((n,x)=>n+x.value,0);
  if(chart.kind==='distribution'){
    const segments=sum>0?'<div class="segments" aria-hidden="true">'+data.filter(x=>x.value>0).map(x=>'<span style="width:'+String(100*x.value/sum)+'%;background:'+color[x.tone]+'"></span>').join('')+'</div>':'<div class="empty-chart">'+h(t('No recorded counts','لا توجد أعداد مسجلة'))+'</div>';
    return header+segments+'<div class="legend">'+data.map(x=>'<div><span class="dot" style="background:'+color[x.tone]+'"></span><span>'+h(x.label)+'</span><strong>'+h(x.value)+'</strong></div>').join('')+'</div></article>';
  }
  const max=Math.max(0,...data.map(x=>x.value));
  return header+(max>0?'<div class="bars">'+data.map(x=>'<div class="bar"><div><span>'+h(x.label)+'</span><strong>'+h(x.value)+'</strong></div><div class="track"><span style="width:'+String(100*x.value/max)+'%;background:'+color[x.tone]+'"></span></div></div>').join('')+'</div>':'<p class="empty-chart">'+h(t('No recorded findings in this set','لا توجد مخالفات مسجلة في هذه المجموعة'))+'</p>')+'</article>';
}
export function evidenceHtml(doc:EvidenceDocument):string{
  const t=(en:string,ar:string)=>b(doc.language,en,ar), h=escapeEvidenceHtml;
  const nav=doc.sections.map((s,i)=>'<a href="#section-'+i+'">'+h(s.title)+'</a>').join('');
  const tables=doc.sections.map((s,index)=>{
    const heading='<section class="report-section" id="section-'+index+'"><div class="section-title"><h2>'+h(s.title)+'</h2><span>'+h(s.rows.length)+' '+h(t('records','سجل'))+'</span></div>';
    if(index===0&&s.headers.length===2)return heading+'<div class="summary-grid">'+s.rows.map(row=>'<article><span>'+h(row[0])+'</span><strong><bdi dir="auto">'+h(row[1])+'</bdi></strong></article>').join('')+'</div></section>';
    return heading+'<div class="table"><table><thead><tr>'+s.headers.map(x=>'<th scope="col">'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+
      (s.rows.length?s.rows.map(row=>'<tr>'+row.map((x,i)=>'<td data-label="'+h(s.headers[i]??'')+'"><bdi dir="auto">'+h(x)+'</bdi></td>').join('')+'</tr>').join(''):'<tr><td colspan="'+s.headers.length+'" class="no-records">'+h(t('No records','لا توجد سجلات'))+'</td></tr>')+'</tbody></table></div></section>';
  }).join('');
  const css=`
    @page{size:A4 landscape;margin:12mm}*{box-sizing:border-box}html{scroll-behavior:smooth}body{font:14px/1.65 system-ui,Arial,Tahoma,sans-serif;color:#193349;background:#eef3f7;margin:0;overflow-wrap:anywhere}
    .shell{width:min(100%,1440px);margin-inline:auto;padding:24px}.hero{background:linear-gradient(125deg,#102a45,#124e69);color:white;padding:26px;border-radius:18px;box-shadow:0 8px 24px #12354b22}.brand{color:#7bdddf;font-size:12px;font-weight:750;letter-spacing:1.8px}.hero h1{font-size:clamp(23px,3.2vw,36px);line-height:1.3;margin:9px 0 20px}.hero p{margin:0}.meta{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:10px}.meta div{background:#ffffff17;border:1px solid #ffffff22;border-radius:9px;padding:10px;min-width:0}.meta small{display:block;color:#d0e6ee;font-size:11px}.meta strong{display:block;font-size:13px;margin-top:2px}
    nav{display:flex;flex-wrap:wrap;gap:8px;padding:14px 0}nav a{color:#285c76;background:white;text-decoration:none;padding:8px 12px;font-weight:650;border:1px solid #d6e2ea;border-radius:8px;font-size:12px;max-width:100%}nav a:focus-visible{outline:3px solid #138db7;outline-offset:2px}
    .report-section,.visual-section,.notes{background:#fff;border:1px solid #dbe5ec;border-radius:14px;padding:18px;margin-bottom:15px;min-width:0;scroll-margin-top:14px}.section-title{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;margin-bottom:14px}.section-title span{font-size:11px;color:#526a7e;background:#eff5f8;padding:4px 8px;border-radius:20px}h2,h3,p{margin:0}h2{font-size:19px;color:#123951}h3{font-size:14px;color:#173a51}.hint{font-size:12px;color:#587184;margin-top:3px;line-height:1.55}
    .chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,290px),1fr));gap:12px}.chart{border:1px solid #dce6ed;border-radius:12px;padding:15px;background:#fcfdfe;min-width:0;break-inside:avoid}.rate{display:flex;align-items:center;justify-content:center;gap:10px;margin-top:15px;flex-wrap:wrap}.ring{width:126px;height:126px;border-radius:50%;background:conic-gradient(var(--tone) var(--fill),#e3ebf1 0);display:grid;place-items:center;flex-shrink:0}.ring>span{background:#fcfdfe;width:105px;height:105px;display:grid;place-content:center;text-align:center;border-radius:50%}.ring strong{font-size:23px;line-height:1.1}.ring small{font-size:10px;color:#587184;margin-top:5px}.rate-description:empty{display:none}.rate-description{font-size:12px;color:#4a6579;max-width:150px}.segments{height:18px;border-radius:7px;display:flex;overflow:hidden;gap:1px;background:#e3ebf1;margin:16px 0 10px}.segments span{min-width:0;height:100%;flex-shrink:1}.legend{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,105px),1fr));gap:5px}.legend>div{display:flex;align-items:center;gap:6px;font-size:11px;color:#385568;min-width:0}.legend strong{margin-inline-start:auto;color:#193349;font-size:12px}.dot{width:9px;height:9px;border-radius:3px;flex:0 0 9px}.bars{display:grid;gap:9px;margin-top:13px}.bar>div:first-child{display:flex;justify-content:space-between;gap:6px;font-size:11px}.bar span{min-width:0}.track{height:7px;border-radius:9px;background:#e6edf3;overflow:hidden;margin-top:4px}.track span{display:block;height:100%;border-radius:9px}.empty-chart{padding:15px 5px;color:#526a7e;font-size:12px}
    .summary-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr));gap:9px}.summary-grid article{border:1px solid #dce6ed;border-radius:10px;background:#f7fafc;padding:12px;display:flex;flex-direction:column;gap:6px;min-width:0;break-inside:avoid}.summary-grid span{font-size:12px;color:#526a7e}.summary-grid strong{font-size:19px;line-height:1.25;color:#173a51}
    .table{overflow-x:auto;max-width:100%;border:1px solid #dbe5ec;border-radius:10px}table{border-collapse:collapse;width:100%;min-width:640px;table-layout:auto;font-size:12px}thead{display:table-header-group}th,td{text-align:start;vertical-align:top;border-bottom:1px solid #dce6ed;padding:9px;overflow-wrap:anywhere;max-width:340px;white-space:pre-wrap}th{background:#eaf2f7;color:#24495e;font-weight:700}tbody tr:nth-child(even){background:#f7fafb}tr{break-inside:avoid}td.no-records{text-align:center;color:#526a7e;padding:20px}.notes ul{padding-inline-start:20px;color:#4a6579;font-size:12px;line-height:1.8}.foot{font-size:12px;color:#526a7e;padding:4px;text-align:center}
    @media screen and (max-width:700px){.shell{padding:12px}.hero{padding:18px;border-radius:13px}.report-section,.visual-section,.notes{padding:12px}.chart{padding:12px}.ring{width:116px;height:116px}.ring>span{width:97px;height:97px}.summary-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.table{border:0;overflow:visible}table,tbody{display:block;min-width:0;width:100%}thead{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)}tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));background:white!important;border:1px solid #dce6ed;border-radius:10px;padding:8px;margin-bottom:9px;gap:4px}td{display:block;max-width:none;min-width:0;border:0;padding:5px 6px;font-size:12px;white-space:normal}td::before{content:attr(data-label);display:block;color:#526a7e;font-size:10px;font-weight:650;margin-bottom:3px}td.no-records{grid-column:1/-1}td.no-records::before{display:none}}
    @media screen and (max-width:360px){.summary-grid,tbody tr{grid-template-columns:minmax(0,1fr)}}
    @media print{html{scroll-behavior:auto}body{background:white;font-size:10px}.shell{padding:0;max-width:none}.hero{box-shadow:none;background:white;color:#193349;padding:0 0 10px;border-radius:0;border-bottom:2px solid #2077b9}.hero h1{font-size:22px;margin:4px 0 8px}.brand{color:#2077b9}.meta{display:flex;gap:7px}.meta div{border:0;background:white;padding:0 12px 0 0}.meta small{color:#526a7e}nav,.foot{display:none}.visual-section,.report-section,.notes{padding:8px;border:0;margin:6px 0}h2{font-size:14px;break-after:avoid}.chart-grid{grid-template-columns:repeat(3,minmax(0,1fr))}.chart{padding:8px}.ring{width:83px;height:83px}.ring>span{width:70px;height:70px}.ring strong{font-size:16px}.summary-grid{grid-template-columns:repeat(5,minmax(0,1fr))}.summary-grid article{padding:6px}.summary-grid strong{font-size:14px}.summary-grid span,.hint{font-size:10px}.table{overflow:visible;border-radius:0}table{min-width:0;font-size:9px;table-layout:fixed}th,td{padding:4px}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}}
  `;
  const charts=doc.charts??[];
  return '<!doctype html><html lang="'+doc.language+'" dir="'+(doc.language==='ar'?'rtl':'ltr')+'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+h(doc.title)+'</title><style>'+css+'</style></head><body><main class="shell"><header class="hero"><div class="brand">ENDPOINTS HUB / '+h(t('GOVERNANCE','الحوكمة'))+'</div><h1>'+h(doc.title)+'</h1><div class="meta"><div><small>'+h(t('Organization','المؤسسة'))+'</small><strong><bdi dir="auto">'+h(doc.organization)+'</bdi></strong></div><div><small>'+h(t('Scope','النطاق'))+'</small><strong><bdi dir="auto">'+h(doc.scope)+'</bdi></strong></div><div><small>'+h(t('Period (UTC)','الفترة (UTC)'))+'</small><strong><bdi dir="ltr">'+h(doc.period)+'</bdi></strong></div></div></header><nav aria-label="'+h(t('Report contents','محتويات التقرير'))+'">'+(charts.length?'<a href="#overview">'+h(t('Visual overview','الملخص البصري'))+'</a>':'')+nav+'<a href="#notes">'+h(t('Evidence notes','ملاحظات الأدلة'))+'</a></nav>'+
    (charts.length?'<section id="overview" class="visual-section"><div class="section-title"><h2>'+h(t('Visual overview','الملخص البصري'))+'</h2></div><div class="chart-grid">'+charts.map(c=>chartHtml(c,doc.language)).join('')+'</div></section>':'')+tables+
    '<aside class="notes" id="notes"><h2>'+h(t('Evidence notes','ملاحظات الأدلة'))+'</h2><ul>'+doc.notes.map(n=>'<li>'+h(n)+'</li>').join('')+'</ul></aside><footer class="foot">'+h(t('Standalone report · Works offline · Use your browser print menu to save a PDF.','تقرير مستقل · يعمل دون اتصال · يمكنك حفظ PDF من قائمة الطباعة في المتصفح.'))+'</footer></main></body></html>';
}
export function downloadEvidenceCsv(doc:EvidenceDocument):void{
  downloadReportFile(evidenceCsv(doc),doc.filename+'.csv','text/csv;charset=utf-8');
}
export function downloadEvidenceHtml(doc:EvidenceDocument):void{
  downloadReportFile(evidenceHtml(doc),doc.filename+'.html','text/html;charset=utf-8');
}
function downloadReportFile(content:string,filename:string,mime:string):void{
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
