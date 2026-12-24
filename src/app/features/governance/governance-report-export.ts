import { ComplianceReportDto, GovernanceEvidenceDashboard } from '../../core/models/models';

type Cell=string|number|null|undefined;
export interface EvidenceSection { title:string; headers:string[]; rows:Cell[][]; }
export interface EvidenceDocument { title:string; organization:string; scope:string; period:string;
  language:'ar'|'en'; sections:EvidenceSection[]; notes:string[]; filename:string; }
const b=(lang:'ar'|'en',en:string,ar:string)=>lang==='ar'?ar:en;
const pct=(x:number|null)=>x==null?'—':String(x)+'%';
const stamp=(v:string)=>{const normalized=/Z$|[+-]\d{2}:\d{2}$|[+-]\d{4}$/.test(v)?v:v+'Z';const d=new Date(normalized);return Number.isFinite(d.valueOf())?d.toISOString().replace('T',' ').replace(/\.\d{3}Z$/,' UTC'):v;};
const fileDate=(v:string)=>/^\d{4}-\d{2}-\d{2}/.exec(v)?.[0]??'report';
const severity=(lang:'ar'|'en',v:string)=>b(lang,v,({Critical:'حرج',Error:'خطأ',Warning:'تحذير',Info:'معلومة'} as Record<string,string>)[v]??v);
export function governanceEvidenceDocument(d:GovernanceEvidenceDashboard,org:string,scope:string,lang:'ar'|'en'):EvidenceDocument{
  const t=(en:string,ar:string)=>b(lang,en,ar), c=d.counts;
  return {title:t('API governance evidence report','تقرير أدلة حوكمة واجهات البرمجة'),organization:org,scope,
    period:stamp(d.windowStart)+' — '+stamp(d.asOf),language:lang,filename:'governance-evidence-'+fileDate(d.asOf),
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
    period:stamp(r.runDate),language:lang,filename:'governance-run-'+fileDate(r.runDate),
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
export function evidenceHtml(doc:EvidenceDocument):string{
  const t=(en:string,ar:string)=>b(doc.language,en,ar), h=escapeEvidenceHtml;
  const tables=doc.sections.map((s,index)=>index===0&&s.headers.length===2?'<section><h2>'+h(s.title)+'</h2><div class="summary-grid">'+s.rows.map(row=>'<article><span>'+h(row[0])+'</span><strong><bdi dir="auto">'+h(row[1])+'</bdi></strong></article>').join('')+'</div></section>':'<section><h2>'+h(s.title)+'</h2><div class="table"><table><thead><tr>'+s.headers.map(x=>'<th scope="col">'+h(x)+'</th>').join('')+'</tr></thead><tbody>'+
    (s.rows.length?s.rows.map(row=>'<tr>'+row.map(x=>'<td><bdi dir="auto">'+h(x)+'</bdi></td>').join('')+'</tr>').join(''):'<tr><td colspan="'+s.headers.length+'">'+h(t('No records','لا توجد سجلات'))+'</td></tr>')+'</tbody></table></div></section>').join('');
  return '<!doctype html><html lang="'+doc.language+'" dir="'+(doc.language==='ar'?'rtl':'ltr')+'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+h(doc.title)+'</title><style>'+
    '@page{size:A4 landscape;margin:13mm}*{box-sizing:border-box}body{font:12px/1.65 Arial,Tahoma,sans-serif;color:#11253b;background:#fff;margin:24px}header{border-bottom:3px solid #087da6;padding:12px 0 16px;margin-bottom:20px}.brand{color:#087da6;font-weight:bold;letter-spacing:1px}h1{font-size:25px;margin:6px 0}h2{font-size:16px;color:#087da6;margin:18px 0 8px;break-after:avoid}p{margin:4px 0}table{border-collapse:collapse;width:100%;table-layout:fixed}thead{display:table-header-group}th,td{text-align:start;vertical-align:top;border:1px solid #d4e0e7;padding:6px;overflow-wrap:anywhere;white-space:pre-wrap}th{background:#eef4f8;font-weight:700}tr{break-inside:avoid}tbody tr:nth-child(even){background:#f7fafb}.notes{border-top:1px solid #d4e0e7;margin-top:18px;color:#405a6b}ul{padding-inline-start:20px}.summary-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;break-inside:avoid}.summary-grid article{border:1px solid #d4e0e7;border-radius:5px;background:#f7fafb;padding:8px 10px;display:flex;flex-direction:column;gap:2px;min-width:0}.summary-grid span{font-size:11px;color:#405a6b}.summary-grid strong{font-size:16px;overflow-wrap:anywhere}.table{overflow-x:auto}@media print{body{margin:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}.table{overflow:visible}}'+
    '</style></head><body><header><div class="brand">ENDPOINTS HUB</div><h1>'+h(doc.title)+'</h1><p><strong>'+h(t('Organization','المؤسسة'))+':</strong> '+h(doc.organization)+'</p><p><strong>'+h(t('Scope','النطاق'))+':</strong> '+h(doc.scope)+'</p><p><strong>'+h(t('Period (UTC)','الفترة (UTC)'))+':</strong> '+'<bdi dir="ltr">'+h(doc.period)+'</bdi></p></header>'+tables+
    '<aside class="notes"><h2>'+h(t('Evidence notes','ملاحظات الأدلة'))+'</h2><ul>'+doc.notes.map(n=>'<li>'+h(n)+'</li>').join('')+'</ul></aside></body></html>';
}
export function downloadEvidenceCsv(doc:EvidenceDocument):void{
  const url=URL.createObjectURL(new Blob([evidenceCsv(doc)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=doc.filename+'.csv';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function printEvidencePdf(doc:EvidenceDocument):boolean{
  const popup=window.open('','_blank');
  if(!popup)return false;
  try{
    popup.opener=null;
    popup.document.open();popup.document.write(evidenceHtml(doc));popup.document.close();
    popup.focus();popup.print();return true;
  }catch{popup.close();return false;}
}
