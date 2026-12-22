import { RuleType, RuleTarget } from '../../core/models/models';

export type GuidedCheck = 'naming'|'required'|'status'|'schema'|'methods'|'pagination'|'advanced';
export const httpMethods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS','TRACE'];
export const requiredTargets: RuleTarget[] = ['Summary','Description','Tag','OperationId','Security'];
export const regexTargets: RuleTarget[] = ['Path','Method','Tag','Summary','Description','OperationId'];
export const namingPatterns = {
  lowercase: '(?-i:^[a-z0-9/{}_.-]+$)',
  kebab: '(?-i:^/(?:[a-z0-9]+(?:-[a-z0-9]+)*|\\{[a-z0-9]+\\})(?:/(?:[a-z0-9]+(?:-[a-z0-9]+)*|\\{[a-z0-9]+\\}))*$)',
  snake: '(?-i:^/(?:[a-z0-9]+(?:_[a-z0-9]+)*|\\{[a-z0-9]+\\})(?:/(?:[a-z0-9]+(?:_[a-z0-9]+)*|\\{[a-z0-9]+\\}))*$)'
};
export interface GuidedConfig { kind:GuidedCheck; naming:keyof typeof namingPatterns; target:RuleTarget; method:string; values:string[]; }
export function initialGuided(kind:GuidedCheck):GuidedConfig {
  return {kind,naming:'lowercase',target:kind==='required'?'Summary':'Path',method:'POST',
    values:kind==='status'?['201']:kind==='pagination'?['page','pageSize']:kind==='schema'?['traceId']:kind==='methods'?['GET','POST']:[]};
}
function keys(values:string[]):string[]|null {
  const clean=values.map(v=>v.trim());
  return clean.length>0&&clean.length<=50&&clean.every(v=>v.length>0&&v.length<=120)&&new Set(clean).size===clean.length?clean:null;
}
export function buildGuided(c:GuidedConfig):{ruleType:RuleType,target:RuleTarget,expression:string}|null {
  const list=keys(c.values);
  switch(c.kind){
    case 'naming':return namingPatterns[c.naming]?{ruleType:'Regex',target:'Path',expression:namingPatterns[c.naming]}:null;
    case 'required':return requiredTargets.includes(c.target)?{ruleType:'RequiredField',target:c.target,expression:''}:null;
    case 'status':return list&&list.every(v=>/^[1-5]\d{2}$/.test(v))&&(c.method===''||httpMethods.includes(c.method))?
      {ruleType:'StatusCode',target:'StatusCode',expression:JSON.stringify({...c.method?{method:c.method}:{},required:list})}:null;
    case 'schema':return list&&list.every(v=>/^[^\s"']+$/.test(v))?{ruleType:'ResponseSchema',target:'ResponseSchema',expression:JSON.stringify({requiredFields:list})}:null;
    case 'methods':return list&&list.every(v=>httpMethods.includes(v))?{ruleType:'HttpMethod',target:'Method',expression:JSON.stringify({allowedMethods:list})}:null;
    case 'pagination':return list&&list.every(v=>/^[a-zA-Z0-9_.-]+$/.test(v))?{ruleType:'Pagination',target:'Parameters',expression:JSON.stringify({requiredParams:list})}:null;
    default:return null;
  }
}
// Never silently rewrite existing unfamiliar JSON/regex: fall back to advanced editor.
export function hydrateGuided(type:RuleType,target:RuleTarget,expression:string):GuidedConfig|null {
  if(type==='Regex'&&target==='Path'){
    const naming=(Object.keys(namingPatterns) as (keyof typeof namingPatterns)[]).find(k=>namingPatterns[k]===expression);
    return naming?{...initialGuided('naming'),naming}:null;
  }
  if(type==='RequiredField'&&requiredTargets.includes(target)&&!expression.trim())return {...initialGuided('required'),target};
  try {
    const o=JSON.parse(expression);if(!o||typeof o!=='object'||Array.isArray(o))return null;
    if(type==='StatusCode'&&target==='StatusCode'&&Object.keys(o).every(k=>['method','required','requiredStatusCodes'].includes(k))&&!(o.required&&o.requiredStatusCodes)){
      const v=o.required??o.requiredStatusCodes;if(!Array.isArray(v)||!v.every((x:unknown)=>typeof x==='string'||typeof x==='number'))return null;
      const c={...initialGuided('status'),method:o.method??'',values:v.map(String)};return buildGuided(c)?c:null;
    }
    const mapping = type==='ResponseSchema'&&target==='ResponseSchema'?['schema','requiredFields']:type==='Pagination'&&target==='Parameters'?['pagination','requiredParams']:type==='HttpMethod'&&target==='Method'?['methods','allowedMethods']:null;
    if(mapping&&Object.keys(o).length===1&&Array.isArray(o[mapping[1]])&&o[mapping[1]].every((v:unknown)=>typeof v==='string')){
      const c={...initialGuided(mapping[0] as GuidedCheck),values:o[mapping[1]]};return buildGuided(c)?c:null;
    }
  }catch{}
  return null;
}
