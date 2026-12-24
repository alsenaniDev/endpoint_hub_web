export const MAX_COMPARISON_BYTES = 2 * 1024 * 1024;
const METHODS = ['get','put','post','delete','options','head','patch','trace'];
type Obj = Record<string, unknown>;
export type Severity = 'breaking'|'safe'|'review';
export interface Finding { severity: Severity; operation: string; location: string; code: string; before: string; after: string }
export interface ContractComparison { findings: Finding[]; previousOperations: number; nextOperations: number; matched: number }
type Operation = { doc: Obj; path: Obj; value: Obj };
const own = (obj:Obj,key:string) => Object.prototype.hasOwnProperty.call(obj,key);
const object = (v:unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v:unknown) => v === undefined ? '—' : typeof v === 'string' ? v.slice(0,180) : JSON.stringify(v)?.slice(0,180) ?? '—';
const eq = (a:unknown,b:unknown) => JSON.stringify(a) === JSON.stringify(b);
const allowedAnnotations = ['title','description','example','examples','$comment','externalDocs'];
const schemaKeys = ['type','properties','required','enum','items','additionalProperties',...allowedAnnotations];
const parameterKeys = ['in','name','required','schema','type','enum','items','description','example','examples'];
const operationKeys = ['parameters','requestBody','responses','summary','description','operationId','tags','externalDocs'];
export class ComparisonError extends Error {}
export function compareContracts(previous: string, next: string): ContractComparison {
  const findings: Finding[] = [];
  let work = 0;
  const tick = () => { if (++work > 50000) throw new ComparisonError('complex'); };
  const add = (severity:Severity,operation:string,location:string,code:string,before?:unknown,after?:unknown) => {
    if (findings.length >= 1500) throw new ComparisonError('complex');
    findings.push({severity,operation,location,code,before:text(before),after:text(after)});
  };
  const parse = (input:string, side:string):Obj => {
    if (input.length > MAX_COMPARISON_BYTES || new TextEncoder().encode(input).length > MAX_COMPARISON_BYTES) throw new ComparisonError(side+'-size');
    let doc:unknown;
    try { doc=JSON.parse(input); } catch { throw new ComparisonError(side+'-invalid'); }
    if (!object(doc) || !(doc['swagger'] === '2.0' && !own(doc,'openapi') || !own(doc,'swagger') && typeof doc['openapi'] === 'string' && /^3\.[01]\.\d+$/.test(doc['openapi'])) || !object(doc['paths'])) throw new ComparisonError(side+'-invalid');
    // Bound the complete JSON tree before using recursive comparisons or serialization.
    const stack: {v:unknown; depth:number}[] = [{v:doc,depth:0}];
    while (stack.length) {
      const {v,depth}=stack.pop()!; tick();
      if(depth>45) throw new ComparisonError('complex');
      if(v && typeof v==='object') for(const child of Object.values(v)) stack.push({v:child,depth:depth+1});
    }
    return doc;
  };
  const resolve = (doc:Obj, raw:unknown): Obj|undefined => {
    const seen=new Set<unknown>();
    let v=raw;
    while(object(v) && own(v,'$ref')) {
      tick();
      if(seen.has(v) || seen.size>=20 || Object.keys(v).length!==1 || typeof v['$ref']!=='string' || !v['$ref'].startsWith('#/')) return undefined;
      seen.add(v);
      try {
        const parts=decodeURIComponent(v['$ref'].slice(2)).split('/').map(t=>t.replace(/~1/g,'/').replace(/~0/g,'~'));
        v=doc;
        for(const p of parts) { if(!object(v) || !own(v,p)){v=undefined;break;} v=v[p]; }
      } catch { return undefined; }
    }
    return object(v)?v:undefined;
  };
  const collect=(doc:Obj):Map<string,Operation>=>{
    const map=new Map<string,Operation>();
    for(const [path,raw] of Object.entries(doc['paths'] as Obj)){
      tick(); if(path.startsWith('x-')) continue;
      if(!path.startsWith('/') || path.length>2048 || /[\u0000-\u0020\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/u.test(path)) throw new ComparisonError('invalid-path');
      const item=resolve(doc,raw);
      if(!item) throw new ComparisonError('unsupported-path');
      for(const method of METHODS){
        if(!own(item,method)) continue;
        const v=resolve(doc,item[method]);
        if(!v) throw new ComparisonError('unsupported-path');
        if(map.size>=5000) throw new ComparisonError('complex');
        map.set(method.toUpperCase()+' '+path,{doc,path:item,value:v});
      }
    }
    return map;
  };
  const a=parse(previous,'previous'), b=parse(next,'next');
  const oldOps=collect(a), newOps=collect(b);
  const review=(op:string,loc:string,before?:unknown,after?:unknown)=>add('review',op,loc,'unsupported',before,after);
  if (a['openapi']!==b['openapi'] || a['swagger']!==b['swagger']) review('—','OpenAPI version',a['openapi']??a['swagger'],b['openapi']??b['swagger']);
  for(const key of ['servers','host','basePath','schemes','security','securityDefinitions','consumes','produces','webhooks']){
    if(!eq(a[key],b[key])) review('—',key,a[key],b[key]);
  }
  if(!eq(object(a['components'])?a['components']['securitySchemes']:undefined,object(b['components'])?b['components']['securitySchemes']:undefined)) review('—','components.securitySchemes');
  const schema=(op:string,loc:string,oldRaw:unknown,newRaw:unknown,left:Obj,right:Obj,input:boolean,depth=0):void=>{
    tick();
    if(depth>20){review(op,loc);return;}
    if(oldRaw===undefined && newRaw===undefined) return;
    const x=resolve(left,oldRaw), y=resolve(right,newRaw);
    if(!x || !y){review(op,loc);return;}
    if(Object.keys(x).some(k=>!schemaKeys.includes(k)) || Object.keys(y).some(k=>!schemaKeys.includes(k))){
      // Even unchanged unsupported keywords may hide changed component definitions.
      review(op,loc);
      return;
    }
    const xt=x['type'], yt=y['type'];
    if(typeof xt!=='string' || typeof yt!=='string' || !['object','array','string','integer','number','boolean','null'].includes(xt) || !['object','array','string','integer','number','boolean','null'].includes(yt)){review(op,loc);return;}
    if(xt!==yt){
      const wider=input && xt==='integer' && yt==='number';
      add(wider?'safe':'breaking',op,loc,'type',xt,yt); return;
    }
    const xe=x['enum'], ye=y['enum'];
    if(xe!==undefined || ye!==undefined){
      const scalar=(v:unknown)=>Array.isArray(v)&&v.length<=200&&v.every(t=>t===null||['string','number','boolean'].includes(typeof t));
      if(xe!==undefined&&!scalar(xe)||ye!==undefined&&!scalar(ye)){review(op,loc+'.enum');}
      else if(!eq(xe,ye)){
        const oldValues=xe as unknown[]|undefined, newValues=ye as unknown[]|undefined;
        if(input){
          const narrower=!!newValues&&(!oldValues||oldValues.some(v=>!newValues.some(n=>eq(v,n))));
          add(narrower?'breaking':'safe',op,loc,'enum',xe,ye);
        }else{
          const wider=!!oldValues&&(!newValues||newValues.some(v=>!oldValues.some(n=>eq(v,n))));
          add(wider?'breaking':'review',op,loc,'enum',xe,ye);
        }
      }
    }
    if(!eq(x['additionalProperties'],y['additionalProperties']) || object(x['additionalProperties']) || object(y['additionalProperties'])) review(op,loc+'.additionalProperties');
    if(xt==='array') schema(op,loc+'[]',x['items'],y['items'],left,right,input,depth+1);
    if(xt!=='object') return;
    const xp=x['properties'],yp=y['properties'];
    if(xp!==undefined&&!object(xp)||yp!==undefined&&!object(yp)){review(op,loc);return;}
    const xpObj=object(xp)?xp:{}, ypObj=object(yp)?yp:{};
    const names=(raw:unknown):string[]|undefined=>raw===undefined?[]:Array.isArray(raw)&&raw.every(s=>typeof s==='string')?raw:undefined;
    const xr=names(x['required']),yr=names(y['required']);
    if(!xr || !yr || xr.some(n=>!own(xpObj,n)) || yr.some(n=>!own(ypObj,n))){review(op,loc+'.required');return;}
    for(const key of new Set([...Object.keys(xpObj),...Object.keys(ypObj)])){
      tick(); const field=loc+'.'+key;
      if(!own(ypObj,key)){add(input?'review':'breaking',op,field,'removed-field',key);continue;}
      if(!own(xpObj,key)){
        add(input&&yr.includes(key)?'breaking':'review',op,field,input&&yr.includes(key)?'required-field':'added-field',undefined,key);continue;
      }
      const was=xr.includes(key), now=yr.includes(key);
      if(was!==now) add(input?now?'breaking':'safe':now?'review':'breaking',op,field,'required',was,now);
      schema(op,field,xpObj[key],ypObj[key],left,right,input,depth+1);
    }
  };
  const parameters=(o:Operation):Map<string,Obj>|undefined=>{
    const map=new Map<string,Obj>();
    for(const raw of [o.path['parameters'],o.value['parameters']]){
      if(raw===undefined) continue;
      if(!Array.isArray(raw)) return undefined;
      const local=new Set<string>();
      for(const p of raw){tick();const v=resolve(o.doc,p);
        if(!v || typeof v['name']!=='string' || typeof v['in']!=='string' || !['query','path','header','cookie','body','formData'].includes(v['in']) || v['required']!==undefined && typeof v['required']!=='boolean') return undefined;
        const key=v['in']+':'+v['name']; if(local.has(key))return undefined;local.add(key);map.set(key,v);
      }
    }
    return map;
  };
  const contents=(op:string,loc:string,x:unknown,y:unknown,l:Obj,r:Obj,input:boolean)=>{
    if(!object(x)||!object(y)){review(op,loc);return;}
    for(const m of new Set([...Object.keys(x),...Object.keys(y)])){
      tick();const left=x[m],right=y[m];
      if(!own(y,m)){add('breaking',op,loc+' '+m,'removed-media',m);continue;}
      if(!own(x,m)){add('review',op,loc+' '+m,'added-media',undefined,m);continue;}
      if(!object(left)||!object(right)||Object.keys(left).some(k=>!['schema','example','examples'].includes(k))||Object.keys(right).some(k=>!['schema','example','examples'].includes(k))){review(op,loc+' '+m);continue;}
      schema(op,loc+' '+m,left['schema'],right['schema'],l,r,input);
    }
  };
  let matched=0;
  for(const [op,p] of oldOps){
    const q=newOps.get(op);
    if(!q){add('breaking',op,'operation','removed-operation',op);continue;}
    matched++;
    if(Object.keys(p.value).some(k=>!operationKeys.includes(k)) || Object.keys(q.value).some(k=>!operationKeys.includes(k))) review(op,'operation settings');
    const ps=parameters(p),qs=parameters(q);
    if(!ps||!qs)review(op,'parameters');
    else for(const key of new Set([...ps.keys(),...qs.keys()])){
      const x=ps.get(key),y=qs.get(key),location='parameter '+key;
      if(!y){add('review',op,location,'removed-parameter',key);continue;}
      if(!x){add(y['required']===true||y['in']==='path'?'breaking':'review',op,location,'added-parameter',undefined,key);continue;}
      if(Object.keys(x).some(k=>!parameterKeys.includes(k))||Object.keys(y).some(k=>!parameterKeys.includes(k))){review(op,location);continue;}
      if(x['required']!==y['required'] && (x['required']===true || y['required']===true)) add(y['required']===true?'breaking':'safe',op,location,'required',!!x['required'],!!y['required']);
      const shape=(v:Obj)=>v['schema']??Object.fromEntries(['type','enum','items'].filter(k=>own(v,k)).map(k=>[k,v[k]]));
      schema(op,location,shape(x),shape(y),p.doc,q.doc,true);
    }
    if(p.value['requestBody']!==undefined||q.value['requestBody']!==undefined){
      const x=resolve(p.doc,p.value['requestBody']),y=resolve(q.doc,q.value['requestBody']);
      if(!x||!y){if(y?.['required']===true&&p.value['requestBody']===undefined)add('breaking',op,'requestBody','required',false,true);else review(op,'requestBody');}
      else{
        if(Object.keys(x).some(k=>!['required','description','content'].includes(k))||Object.keys(y).some(k=>!['required','description','content'].includes(k)))review(op,'requestBody');
        if((x['required']===true)!==(y['required']===true))add(y['required']===true?'breaking':'safe',op,'requestBody','required',!!x['required'],!!y['required']);
        contents(op,'requestBody',x['content'],y['content'],p.doc,q.doc,true);
      }
    }
    const pr=p.value['responses'],qr=q.value['responses'];
    if(!object(pr)||!object(qr)){review(op,'responses');continue;}
    for(const status of new Set([...Object.keys(pr),...Object.keys(qr)])){
      if(status.startsWith('x-'))continue;
      const loc='response '+status;
      if(!own(qr,status)){add('breaking',op,loc,'removed-status',status);continue;}
      if(!own(pr,status)){add('review',op,loc,'added-status',undefined,status);continue;}
      const x=resolve(p.doc,pr[status]),y=resolve(q.doc,qr[status]);
      if(!x||!y){review(op,loc);continue;}
      if(Object.keys(x).some(k=>!['description','schema','content','examples'].includes(k))||Object.keys(y).some(k=>!['description','schema','content','examples'].includes(k)))review(op,loc);
      if(x['content']!==undefined||y['content']!==undefined)contents(op,loc,x['content'],y['content'],p.doc,q.doc,false);
      if(x['schema']!==undefined||y['schema']!==undefined)schema(op,loc,x['schema'],y['schema'],p.doc,q.doc,false);
    }
  }
  const templatedMethods=new Set([...oldOps.keys()].filter(k=>k.includes('{')).map(k=>k.split(' ')[0]));
  for(const op of newOps.keys())if(!oldOps.has(op)){
    // Templated/literal path routing can overlap; do not claim such additions are safe.
    const templated=op.includes('{') || templatedMethods.has(op.split(' ')[0]);
    add(templated?'review':'safe',op,'operation','added-operation',undefined,op);
  }
  return {findings,previousOperations:oldOps.size,nextOperations:newOps.size,matched};
}
