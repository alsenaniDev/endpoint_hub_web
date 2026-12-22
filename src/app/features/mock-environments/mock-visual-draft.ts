import { MockScenario, MockScenarioContract } from './mock-api.service';
import { MockContractDraft, buildMockContract, newMockContractDraft } from './mock-contract-draft';

export type ScalarType = 'string' | 'integer' | 'number' | 'boolean' | 'null';
export type FieldType = ScalarType | 'object' | 'array';
export interface VisualField {
  key: string; type: FieldType; value: string; required: boolean;
  itemType: ScalarType | 'object'; children: VisualField[];
}
export interface VisualParameter {
  key: string; location: 'path' | 'query' | 'header'; type: Exclude<ScalarType,'null'>;
  value: string; required: boolean;
}
export interface VisualDraft {
  parameters: VisualParameter[]; requestBody: boolean; body: VisualField[];
  shape: 'object' | 'list' | 'paginated'; response: VisualField[]; count: number;
  delay: number; pageParameter: string; sizeParameter: string; pageSize: number; defaultPage:number;
  itemsKey: string; totalKey: string; pageKey: string; sizeKey: string; pagesKey: string;
}
export const newField = (key = '', type: FieldType = 'string'): VisualField =>
  ({key,type,value:'',required:true,itemType:'object',children:[]});
export const newParameter = (): VisualParameter =>
  ({key:'',location:'query',type:'string',value:'',required:false});
export const newVisualDraft = (): VisualDraft => ({
  parameters:[],requestBody:false,body:[],shape:'object',
  response:[newField('id','integer'),newField('name')],count:30,delay:0,
  pageParameter:'page',sizeParameter:'pageSize',pageSize:10,defaultPage:1,
  itemsKey:'items',totalKey:'totalCount',pageKey:'pageNumber',sizeKey:'pageSize',pagesKey:'totalPages'
});
const scalars = ['string','integer','number','boolean','null'];
const schemaTypes = [...scalars,'object','array'];
function keyOf(value:string):string {
  const result = value.trim();
  if (!result || result.length > 128 || /[\u0000-\u001f\u007f]/.test(result) || ['__proto__','prototype','constructor'].includes(result)) throw new Error('Invalid key');
  return result;
}
function typedValue(type:ScalarType, value:string):unknown {
  if (type === 'string') return value;
  if (type === 'boolean') {
    if (value === 'true') return true;
    if (value === 'false') return false;
    throw new Error('Invalid boolean');
  }
  if (type === 'null') { if (value !== 'null') throw new Error('Invalid null'); return null; }
  if (!value.trim() || !/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value.trim())) throw new Error('Invalid number');
  const n = Number(value);
  if (!Number.isFinite(n) || (type === 'integer' && !Number.isSafeInteger(n))) throw new Error('Invalid number');
  return n;
}
function objectSchema(fields:VisualField[], response:boolean, depth = 0):Record<string,unknown> {
  if (depth > 8 || fields.length > 100) throw new Error('Too many fields');
  const properties:Record<string,unknown> = Object.create(null);
  const required:string[] = [];
  for (const field of fields) {
    const key = keyOf(field.key);
    if (Object.prototype.hasOwnProperty.call(properties,key) || !schemaTypes.includes(field.type)) throw new Error('Duplicate or invalid field');
    let schema:Record<string,unknown> = {type:field.type};
    if (field.type === 'object') schema = objectSchema(field.children,response,depth+1);
    else if (field.type === 'array') {
      if (!scalars.includes(field.itemType) && field.itemType !== 'object') throw new Error('Invalid array item type');
      schema['items'] = field.itemType === 'object' ? objectSchema(field.children,response,depth+1) : {type:field.itemType};
    } else if (field.value !== '') schema[response ? 'const' : 'example'] = typedValue(field.type,field.value);
    properties[key] = schema;
    if (field.required) required.push(key);
  }
  return {type:'object',properties, ...(required.length ? {required} : {})};
}
const integer = (n:number,min:number,max:number) => {
  if (!Number.isInteger(n) || n < min || n > max) throw new Error('Invalid count');
  return n;
};
const ptr = (key:string) => '/' + key.replace(/~/g,'~0').replace(/\//g,'~1');
export function buildVisualMock(name:string, operation:MockContractDraft, visual:VisualDraft): {contract:Record<string,unknown>;scenario?:MockScenario} {
  const params:Record<string,unknown>[]=[];
  const unique = new Set<string>();
  const pathNames = new Set(Array.from(operation.path.matchAll(/\{([^{}]+)\}/g),match => match[1]));
  for (const p of visual.parameters) {
    const key = keyOf(p.key);
    if (!['path','query','header'].includes(p.location) || !['string','integer','number','boolean'].includes(p.type)) throw new Error('Invalid parameter');
    if (p.location === 'header' && !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key)) throw new Error('Invalid header');
    if (p.location === 'path' && !pathNames.has(key)) throw new Error('Missing route parameter');
    pathNames.delete(p.location === 'path' ? key : '');
    const signature = p.location + ':' + (p.location === 'header' ? key.toLowerCase() : key);
    if (unique.has(signature)) throw new Error('Duplicate parameter');
    unique.add(signature);
    const param:Record<string,unknown> = {name:key,in:p.location,required:p.location === 'path' || p.required,schema:{type:p.type}};
    if(p.value !== '') param['example']=typedValue(p.type,p.value);
    params.push(param);
  }
  // Route placeholders are always required, even if omitted from the visual parameter table.
  for (const key of pathNames) params.push({name:keyOf(key),in:'path',required:true,schema:{type:'string'}});
  const bodyless = operation.method === 'HEAD' || [204,205,304].includes(Number(operation.responseStatus));
  let schema:Record<string,unknown> = {type:'object'};
  let scenario:MockScenario|undefined;
  if (!bodyless) {
    const item = objectSchema(visual.response,true);
    const delay = integer(visual.delay,0,60000);
    scenario = {statusCode:Number(operation.responseStatus),source:'Generated',delayMilliseconds:delay};
    switch(visual.shape) {
      case 'object': schema=item; if (delay===0) scenario=undefined; break;
      case 'list': schema={type:'array',items:item}; scenario.arrayItems=integer(visual.count,0,100); break;
      case 'paginated': {
        const page = keyOf(visual.pageParameter), size = keyOf(visual.sizeParameter);
        if (page === size) throw new Error('Duplicate paging parameter');
        const pageSize = integer(visual.pageSize,1,100);
        const totalRecords = integer(visual.count,0,10000);
        for(const [key,minimum,maximum] of [[page,1,2147483647],[size,1,100]] as const) {
          const existing = params.find(p => p['in']==='query' && p['name']===key);
          if (existing) {
            if ((existing['schema'] as Record<string,unknown>)['type'] !== 'integer') throw new Error('Pagination requires integer parameters');
            existing['schema'] = {type:'integer',minimum,maximum};
          } else params.push({name:key,in:'query',required:false,schema:{type:'integer',minimum,maximum}});
        }
        const names = [visual.itemsKey,visual.totalKey,visual.pageKey,visual.sizeKey,visual.pagesKey].map(keyOf);
        if (new Set(names).size !== names.length) throw new Error('Duplicate pagination fields');
        const [items,totalKey,pageKey,sizeKey,pagesKey]=names;
        const properties = Object.fromEntries(names.map((key,index) => [key,index===0 ? {type:'array',items:item} : {type:'integer'}]));
        schema={type:'object',properties,required:names};
        scenario.pagination={items:ptr(items),totalCount:ptr(totalKey),pageNumber:ptr(pageKey),pageSize:ptr(sizeKey),totalPages:ptr(pagesKey),pageParameter:page,sizeParameter:size,totalRecords,defaultPage:integer(visual.defaultPage,1,2147483647),defaultPageSize:pageSize};
        break;
      }
      default: throw new Error('Invalid response shape');
    }
  }
  if(bodyless && visual.delay !== 0) scenario={statusCode:Number(operation.responseStatus),source:'Generated',delayMilliseconds:integer(visual.delay,0,60000)};
  const draft={...operation,parameters:JSON.stringify(params),requestSchema:visual.requestBody?JSON.stringify(objectSchema(visual.body,false)):'',responseSchema:JSON.stringify(schema),responseExample:''};
  return {contract:buildMockContract(name,draft),scenario};
}

// Keep the endpoint route and security in the base document; each named scenario owns its data contract.
export interface AdditionalVisualResponse { status: number; name: string; visual: VisualDraft; }
export interface InitialVisualScenario { scenario: MockScenario; name?: string; activate?: boolean; contract?:MockScenarioContract; }
type Operation = {responses:Record<string,unknown>; parameters?:unknown[]; requestBody?:Record<string,unknown>};
function operationOf(c:Record<string,unknown>,method:string,path:string):Operation{
  return (c['paths'] as Record<string,Record<string,Operation>>)[path.trim()][method.toLowerCase()];
}
function extractContract(op:Operation):MockScenarioContract {
  return {responses:structuredClone(op.responses),...(op.parameters?{parameters:structuredClone(op.parameters)}:{}),
    ...(op.requestBody?{requestBody:structuredClone(op.requestBody)}:{})};
}
export function buildIndependentScenario(method:string,path:string,status:number,visual:VisualDraft):{scenario:MockScenario;contract:MockScenarioContract}{
  const draft={...newMockContractDraft(),method,path,responseStatus:status};
  const built=buildVisualMock('Scenario',draft,visual);
  return {scenario:built.scenario??{statusCode:status,source:'Generated',delayMilliseconds:0},contract:extractContract(operationOf(built.contract,method,path))};
}
export function buildVisualResponses(name:string, operation:MockContractDraft, primary:VisualDraft,
    additional:AdditionalVisualResponse[], primaryName=''): {contract:Record<string,unknown>; initial:InitialVisualScenario[]} {
  const first=buildVisualMock(name,operation,primary);
  const contract=first.contract,target=operationOf(contract,operation.method,operation.path);
  const firstContract=extractContract(target);
  if(!additional.length && !first.scenario && !primaryName.trim())return {contract,initial:[]};
  if(additional.length>9)throw new Error('Too many response scenarios');
  const initial:InitialVisualScenario[]=[], names=new Set<string>();
  const add=(status:number,label:string,result:ReturnType<typeof buildIndependentScenario>,activate:boolean)=>{
    let scenarioName=label.trim()||'HTTP '+status;
    if(!label.trim())for(let n=2;names.has(scenarioName.toLowerCase());n++)scenarioName='HTTP '+status+' ('+n+')';
    if(scenarioName.length>80||/[\u0000-\u001f\u007f]/.test(scenarioName)||names.has(scenarioName.toLowerCase()))throw new Error('Duplicate or invalid scenario name');
    names.add(scenarioName.toLowerCase());
    initial.push({scenario:result.scenario,contract:result.contract,name:scenarioName,activate});
  };
  add(Number(operation.responseStatus),primaryName,{scenario:first.scenario??{statusCode:Number(operation.responseStatus),source:'Generated',delayMilliseconds:0},contract:firstContract},true);
  for(const item of additional){
    const status=Number(item.status),result=buildIndependentScenario(operation.method,operation.path,status,item.visual);
    // The base contract remains backward compatible for status discovery. The active scenario
    // replaces its request and response fields rather than merging its parameters with others.
    if(!Object.prototype.hasOwnProperty.call(target.responses,String(status)))target.responses[String(status)]=structuredClone(result.contract.responses[String(status)]);
    add(status,item.name,result,false);
  }
  return {contract,initial};
}

// Re-open the visual editor only for representable inline schemas. Never silently drop
// constraints/references from an advanced imported contract.
export function visualFromScenarioContract(contract:MockScenarioContract, scenario:MockScenario):VisualDraft|null {
  try{
    if(scenario.source!=='Generated')return null;
    const visual=newVisualDraft();visual.response=[];visual.delay=scenario.delayMilliseconds;
    const obj=(value:unknown):Record<string,any>=>{
      if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Expected object');
      return value as Record<string,any>;
    };
    const keys=(value:Record<string,any>,allowed:string[])=>{
      if(Object.keys(value).some(key=>!allowed.includes(key)))throw new Error('Advanced schema');
    };
    const scalar=(schema:Record<string,any>,response:boolean):string=>{
      keys(schema,['type',response?'const':'example']);
      const value=schema[response?'const':'example'];
      if(value===undefined)return '';
      if(typeof value==='object'&&value!==null)throw new Error('Invalid scalar');
      if(value==='')throw new Error('Fixed empty value is not editable');
      return String(value);
    };
    const fields=(schema:Record<string,any>,response:boolean,depth=0):VisualField[]=>{
      if(depth>8||schema['type']!=='object')throw new Error('Unsupported object');
      keys(schema,['type','properties','required']);
      const properties=obj(schema['properties']??{});
      const required=Array.isArray(schema['required'])?schema['required']:[];
      return Object.entries(properties).map(([key,raw])=>{
        const fieldSchema=obj(raw);
        if(!schemaTypes.includes(fieldSchema['type']))throw new Error('Unsupported type');
        const item=newField(key,fieldSchema['type']);item.required=required.includes(key);
        if(item.type==='object')item.children=fields(fieldSchema,response,depth+1);
        else if(item.type==='array'){
          keys(fieldSchema,['type','items']);
          const itemSchema=obj(fieldSchema['items']);
          if(itemSchema['type']==='object'){item.itemType='object';item.children=fields(itemSchema,response,depth+1);}
          else{keys(itemSchema,['type']);if(!scalars.includes(itemSchema['type']))throw new Error('Advanced array');item.itemType=itemSchema['type'];}
        }else item.value=scalar(fieldSchema,response);
        return item;
      });
    };
    const rootField=(pointer:string|undefined):string=>{
      if(!pointer||!pointer.startsWith('/')||pointer.slice(1).includes('/'))throw new Error('Advanced pagination mapping');
      return pointer.slice(1).replace(/~1/g,'/').replace(/~0/g,'~');
    };
    const pagination=scenario.pagination;
    for(const raw of contract.parameters??[]){
      const parameter=obj(raw);keys(parameter,['name','in','required','schema','example']);
      if(!['query','header','path'].includes(parameter['in'])||typeof parameter['name']!=='string')throw new Error('Advanced parameter');
      const schema=obj(parameter['schema']);
      const paging=pagination&&parameter['in']==='query'&&[pagination.pageParameter,pagination.sizeParameter].includes(parameter['name']);
      if(paging){
        keys(schema,['type','minimum','maximum']);
        if(schema['type']!=='integer'||schema['minimum']!==1||schema['maximum']!==(parameter['name']===pagination!.pageParameter?2147483647:100))throw new Error('Advanced paging constraint');
      }else keys(schema,['type']);
      if(!['string','integer','number','boolean'].includes(schema['type']))throw new Error('Advanced parameter type');
      visual.parameters.push({key:parameter['name'],location:parameter['in'],type:schema['type'],value:parameter['example']===undefined?'':String(parameter['example']),required:!!parameter['required']});
    }
    if(contract.requestBody){
      const body=obj(contract.requestBody);keys(body,['required','content']);
      if(body['required']!==true)throw new Error('Optional request body is not editable');
      const content=obj(body['content']);keys(content,['application/json']);
      const media=obj(content['application/json']);keys(media,['schema']);
      visual.requestBody=true;visual.body=fields(obj(media['schema']),false);
    }
    const response=obj(contract.responses[String(scenario.statusCode)]);
    keys(response,['description','content']);
    if(response['content']===undefined)return visual;
    const content=obj(response['content']);keys(content,['application/json']);
    const media=obj(content['application/json']);keys(media,['schema']);
    const schema=obj(media['schema']);
    if(pagination){
      if(pagination.itemSchemaPointer)throw new Error('Advanced pagination mapping');
      keys(schema,['type','properties','required']);
      if(schema['type']!=='object')throw new Error('Expected paginated object');
      const props=obj(schema['properties']);
      visual.shape='paginated';visual.count=pagination.totalRecords;visual.pageSize=pagination.defaultPageSize;visual.defaultPage=pagination.defaultPage;
      visual.pageParameter=pagination.pageParameter;visual.sizeParameter=pagination.sizeParameter;
      visual.itemsKey=rootField(pagination.items);visual.totalKey=rootField(pagination.totalCount);visual.pageKey=rootField(pagination.pageNumber);
      visual.sizeKey=rootField(pagination.pageSize);visual.pagesKey=rootField(pagination.totalPages);
      const names=[visual.itemsKey,visual.totalKey,visual.pageKey,visual.sizeKey,visual.pagesKey];
      if(Object.keys(props).length!==names.length||!Array.isArray(schema['required'])||names.some(k=>!schema['required'].includes(k)))throw new Error('Advanced pagination fields');
      const array=obj(props[visual.itemsKey]);keys(array,['type','items']);
      if(array['type']!=='array')throw new Error('Expected array');
      names.slice(1).forEach(k=>{const field=obj(props[k]);keys(field,['type']);if(field['type']!=='integer')throw new Error('Advanced metadata');});
      visual.response=fields(obj(array['items']),true);
    }else if(schema['type']==='array'){
      keys(schema,['type','items']);visual.shape='list';visual.count=scenario.arrayItems??1;visual.response=fields(obj(schema['items']),true);
    }else{
      visual.shape='object';visual.response=fields(schema,true);
    }
    return visual;
  }catch{return null;}
}

/** Infer only structure from a chosen literal response, never change its request contract. */
export function buildCustomResponseContract(base:MockScenarioContract, scenario:MockScenario, version:string): MockScenarioContract {
  const raw=scenario.customJson;
  if(!raw || raw.length>262144 || [204,205,304].includes(scenario.statusCode)) throw new Error('Invalid custom body');
  const value:unknown=JSON.parse(raw);
  let nodes=0;
  function infer(item:unknown, depth=0):Record<string,unknown> {
    if(depth>12 || ++nodes>12000) throw new Error('Custom JSON too complex');
    if(item===null) return version.startsWith('3.0')?{type:'string',nullable:true}:{type:'null'};
    if(Array.isArray(item)){
      const variants=new Map<string,Record<string,unknown>>();
      for(const element of item){
        const schema=infer(element,depth+1);
        variants.set(JSON.stringify(schema),schema);
        if(variants.size>32) throw new Error('Too many different array shapes');
      }
      const choices=[...variants.values()];
      return {type:'array',items:choices.length>1?{anyOf:choices}:choices[0]??{}};
    }
    if(typeof item==='object'){
      const entries=Object.entries(item as Record<string,unknown>);
      if(entries.length>200) throw new Error('Too many response fields');
      const properties=Object.fromEntries(entries.map(([key,child])=>[key,infer(child,depth+1)]));
      return {type:'object',properties,...(entries.length?{required:entries.map(([key])=>key)}:{})};
    }
    return {type:typeof item==='number'?(Number.isInteger(item)?'integer':'number'):typeof item};
  }
  const media=scenario.mediaType?.trim()||'application/json';
  if(!/^application\/(?:json|[a-z0-9.!#$&^_-]+\+json)$/i.test(media)) throw new Error('JSON media type required');
  const code=String(scenario.statusCode);
  const prior=base.responses[code] as Record<string,unknown>|undefined;
  const contract:MockScenarioContract={...structuredClone(base),responses:{...structuredClone(base.responses),
    [code]:{description:typeof prior?.['description']==='string'?prior['description']:'Custom mock response',
      ...(prior?.['headers']?{headers:structuredClone(prior['headers'])}:{}),
      content:{[media]:{schema:infer(value)}}}}};
  if(new TextEncoder().encode(JSON.stringify(contract)).length>128*1024) throw new Error('Custom response schema too large');
  return contract;
}
