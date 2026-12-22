import { MockScenario } from './mock-api.service';
import { MockContractDraft, buildMockContract } from './mock-contract-draft';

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
  delay: number; pageParameter: string; sizeParameter: string; pageSize: number;
  itemsKey: string; totalKey: string; pageKey: string; sizeKey: string; pagesKey: string;
}
export const newField = (key = '', type: FieldType = 'string'): VisualField =>
  ({key,type,value:'',required:true,itemType:'object',children:[]});
export const newParameter = (): VisualParameter =>
  ({key:'',location:'query',type:'string',value:'',required:false});
export const newVisualDraft = (): VisualDraft => ({
  parameters:[],requestBody:false,body:[],shape:'object',
  response:[newField('id','integer'),newField('name')],count:30,delay:0,
  pageParameter:'page',sizeParameter:'pageSize',pageSize:10,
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
        scenario.pagination={items:ptr(items),totalCount:ptr(totalKey),pageNumber:ptr(pageKey),pageSize:ptr(sizeKey),totalPages:ptr(pagesKey),pageParameter:page,sizeParameter:size,totalRecords,defaultPage:1,defaultPageSize:pageSize};
        break;
      }
      default: throw new Error('Invalid response shape');
    }
  }
  if(bodyless && visual.delay !== 0) scenario={statusCode:Number(operation.responseStatus),source:'Generated',delayMilliseconds:integer(visual.delay,0,60000)};
  const draft={...operation,parameters:JSON.stringify(params),requestSchema:visual.requestBody?JSON.stringify(objectSchema(visual.body,false)):'',responseSchema:JSON.stringify(schema),responseExample:''};
  return {contract:buildMockContract(name,draft),scenario};
}

// A manual operation has one request contract and one or more documented response codes.
// Every response uses its own independently configurable scenario; only the first starts active.
export interface AdditionalVisualResponse { status: number; name: string; visual: VisualDraft; }
export interface InitialVisualScenario { scenario: MockScenario; name?: string; activate?: boolean; }

export function buildVisualResponses(name:string, operation:MockContractDraft, primary:VisualDraft,
    additional:AdditionalVisualResponse[], primaryName=''): {contract:Record<string,unknown>; initial:InitialVisualScenario[]} {
  const first = buildVisualMock(name,operation,primary);
  if (!additional.length) return {contract:first.contract,initial:first.scenario ? [{scenario:first.scenario}] : []};
  if (additional.length > 9) throw new Error('Too many response scenarios');
  const contract = first.contract;
  type Operation = {responses:Record<string,unknown>; parameters?:Record<string,unknown>[]};
  const opOf = (c:Record<string,unknown>) => (c['paths'] as Record<string,Record<string,Operation>>)[operation.path.trim()][operation.method.toLowerCase()];
  const target = opOf(contract);
  const statuses = new Set<number>([Number(operation.responseStatus)]);
  const names = new Set<string>();
  const initial:InitialVisualScenario[]=[];
  const addInitial=(status:number, label:string, result:ReturnType<typeof buildVisualMock>, activate:boolean) => {
    const scenarioName=label.trim() || 'HTTP '+status;
    if(scenarioName.length>80 || /[\u0000-\u001f\u007f]/.test(scenarioName) || names.has(scenarioName.toLowerCase())) throw new Error('Duplicate or invalid scenario name');
    names.add(scenarioName.toLowerCase());
    initial.push({scenario:result.scenario ?? {statusCode:status,source:'Generated',delayMilliseconds:0},name:scenarioName,activate});
  };
  addInitial(Number(operation.responseStatus),primaryName,first,true);
  for(const item of additional) {
    const status=Number(item.status);
    if(statuses.has(status)) throw new Error('Duplicate response status');
    statuses.add(status);
    const result=buildVisualMock(name,{...operation,responseStatus:status},{...item.visual,parameters:primary.parameters,requestBody:primary.requestBody,body:primary.body});
    const op=opOf(result.contract);
    target.responses[String(status)]=op.responses[String(status)];
    // Pagination introduces documented query parameters. Unite them without allowing incompatible definitions.
    for(const parameter of op.parameters ?? []) {
      const current=target.parameters?.find(p=>p['in']===parameter['in'] && p['name']===parameter['name']);
      if(!current) { (target.parameters ??= []).push(parameter); continue; }
      const a=current['schema'] as Record<string,unknown>, b=parameter['schema'] as Record<string,unknown>;
      if(a['type']!==b['type'] || current['required']!==parameter['required']) throw new Error('Conflicting response query parameters');
      for(const key of ['minimum','maximum']) {
        if(a[key]!==undefined && b[key]!==undefined && a[key]!==b[key]) throw new Error('Conflicting pagination parameters');
        if(a[key]===undefined && b[key]!==undefined) a[key]=b[key];
      }
    }
    addInitial(status,item.name,result,false);
  }
  return {contract,initial};
}
