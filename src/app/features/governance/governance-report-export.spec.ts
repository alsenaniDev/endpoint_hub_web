import { evidenceCsv, evidenceCsvCell, evidenceHtml, governanceEvidenceDocument, governanceRunDocument } from './governance-report-export';
import { ComplianceReportDto, GovernanceEvidenceDashboard } from '../../core/models/models';

const counts={applicable:10,passed:3,failed:1,missing:3,stale:1,unverified:1,notApplicable:1,verified:4,coverage:50,compliance:75};
const snapshot:GovernanceEvidenceDashboard={asOf:'2026-12-23T12:00:00Z',windowStart:'2026-11-23T12:00:00Z',endpoints:2,uncoveredEndpoints:1,counts,
  resources:[{teamId:'hidden-team-id',teamName:'=SUM(1,2)',systemId:'hidden-system-id',systemName:'<img src=x onerror=alert(1)>',environmentId:'hidden-env-id',environmentName:'QA',endpoints:2,counts}],
  findings:[{runId:'hidden-run-id',standardName:'<script>bad</script>',ruleName:'+1+1',path:'/orders',method:'POST',systemName:'Orders',environmentName:'QA',severity:'Error',evaluatedAt:'2026-12-23T11:00:00Z'}],totalFindings:51};
describe('Governance report export',()=>{
  it('keeps compliance, coverage, missing evidence and truncated findings explicit',()=>{
    const doc=governanceEvidenceDocument(snapshot,'Org','All systems','en');
    expect(doc.sections[0].rows).toContain(['Compliance: passed / verified','75%']);
    expect(doc.sections[0].rows).toContain(['Coverage: assessed / expected','50%']);
    expect(doc.sections[2].title).toContain('1/51');
    expect(evidenceCsv(doc)).toContain('No applicable active rules');
    expect(evidenceHtml(doc)).not.toContain('hidden-team-id');
    expect(evidenceCsv(doc)).not.toContain('hidden-run-id');
  });
  it('escapes untrusted HTML and prevents spreadsheet formula interpretation',()=>{
    const doc=governanceEvidenceDocument(snapshot,'<script>evil</script>','QA','en');
    expect(evidenceHtml(doc)).not.toContain('<script>');
    expect(evidenceHtml(doc)).not.toContain('<img src=x');
    expect(evidenceHtml(doc)).toContain('&lt;script&gt;');
    expect(evidenceCsvCell(' =SUM(1,2)')).toBe('"\' =SUM(1,2)"');
    expect(evidenceCsvCell('@cmd')).toBe('"\'@cmd"');
    expect(evidenceCsvCell('a"b')).toBe('"a""b"');
    expect(evidenceCsvCell(-2)).toBe('"-2"');
  });
  it('renders real chart values, labels samples, and exposes mobile card labels offline',()=>{
    const doc=governanceEvidenceDocument(snapshot,'Org','All systems','en');
    const html=evidenceHtml(doc);
    expect(html).toContain('Visual overview');
    expect(html).toContain('--fill:75%');expect(html).toContain('--fill:50%');
    expect(html).toContain('1 / 51 priority findings shown; not a full severity distribution');
    expect(html).toContain('data-label="Environment"');
    expect(html).toContain('max-width:700px');expect(html).toContain('default-src');
    expect(html).not.toContain('<script');expect(html).not.toContain('<img src=x');
    expect(html).not.toContain('https://');
    const absent=evidenceHtml(governanceEvidenceDocument({...snapshot,counts:{...counts,compliance:null,coverage:null}},'Org','All systems','en'));
    expect(absent).toContain('Not evaluated');
  });

  it('generates Arabic RTL printable content and preserves absent scores',()=>{
    const doc=governanceEvidenceDocument({...snapshot,counts:{...counts,compliance:null,coverage:null}},'مؤسسة','جميع الأنظمة','ar');
    const html=evidenceHtml(doc);expect(html).toContain('lang="ar" dir="rtl"');expect(html).toContain('تقرير أدلة');
    expect(html).toContain('—');expect(html).toContain('@page');
  });
  it('exports all returned run findings and skipped details, independent of screen filters',()=>{
    const issue={id:'hidden-finding',endpointId:'hidden-endpoint',endpointPath:'/x',endpointMethod:'POST',ruleId:'hidden-rule',ruleName:'Status rule',ruleType:'StatusCode' as const,status:'Failed' as const,severity:'Error' as const,message:'Missing',suggestedFix:'Document response'};
    const r:ComplianceReportDto={runId:'hidden-run-id',standardId:'hidden-standard',standardName:'Contract',runDate:'2026-12-23T12:00:00Z',totalEndpoints:2,passedEndpoints:0,failedEndpoints:1,overallScore:0,severityBreakdown:[],endpointSummaries:[
      {endpointId:'hidden-endpoint',path:'/x',method:'POST',complianceScore:0,passedRules:0,failedRules:1,skippedRules:1,errors:1,warnings:0,violations:[issue],skippedDetails:[{...issue,ruleName:'Review manually',status:'Skipped'}]},
      {endpointId:'another-hidden-id',path:'/y',method:'GET',complianceScore:null,passedRules:0,failedRules:0,skippedRules:0,errors:0,warnings:0,violations:[]}
    ]};
    const doc=governanceRunDocument(r,'Org','en');
    expect(doc.sections[1].rows.length).toBe(2);expect(doc.sections[2].rows.length).toBe(2);
    expect(evidenceCsv(doc)).toContain('Review manually');expect(evidenceCsv(doc)).toContain('/y');expect(evidenceCsv(doc)).not.toContain('hidden-endpoint');
    expect(evidenceHtml(doc)).toContain('not an immutable policy snapshot');
  });
});
