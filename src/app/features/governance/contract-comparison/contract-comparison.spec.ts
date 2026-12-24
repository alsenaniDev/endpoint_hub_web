import { compareContracts, MAX_COMPARISON_BYTES } from './contract-comparison';
const doc=(op:unknown,components?:unknown)=>JSON.stringify({openapi:'3.0.3',paths:{'/users':{get:op}},components});
const response=(schema:unknown)=>({responses:{'200':{description:'ok',content:{'application/json':{schema}}}}});
describe('Local contract comparison',()=>{
  it('finds removed operations and added operations separately',()=>{
    const prev=doc(response({type:'string'}));
    const next=JSON.stringify({openapi:'3.0.3',paths:{'/new':{get:response({type:'string'})}}});
    const r=compareContracts(prev,next);
    expect(r.findings.map(f=>[f.code,f.severity])).toEqual([['removed-operation','breaking'],['added-operation','safe']]);
  });
  it('finds required query parameters and optional additions without overclaiming',()=>{
    const op=response({type:'string'});
    const prev=doc({...op,parameters:[]});
    const next=doc({...op,parameters:[{in:'query',name:'id',required:true,schema:{type:'integer'}},{in:'query',name:'name',schema:{type:'string'}}]});
    const r=compareContracts(prev,next);
    expect(r.findings.filter(f=>f.code==='added-parameter').map(f=>f.severity)).toEqual(['breaking','review']);
  });
  it('finds missing output field and changed type',()=>{
    const a=doc(response({type:'object',properties:{id:{type:'integer'},name:{type:'string'}}}));
    const b=doc(response({type:'object',properties:{id:{type:'string'}}}));
    expect(compareContracts(a,b).findings.map(f=>f.code)).toEqual(['type','removed-field']);
  });
  it('detects changes in supported local component refs',()=>{
    const op=response({$ref:'#/components/schemas/Item'});
    const a=doc(op,{schemas:{Item:{type:'integer'}}});
    const b=doc(op,{schemas:{Item:{type:'string'}}});
    expect(compareContracts(a,b).findings[0].severity).toBe('breaking');
  });
  it('never treats external references or unknown schema keywords as safe',()=>{
    const a=doc(response({$ref:'https://example.invalid/schema.json'}));
    expect(compareContracts(a,a).findings[0].severity).toBe('review');
    const b=doc(response({type:'string',pattern:'^x'}));
    expect(compareContracts(b,b).findings[0].severity).toBe('review');
  });
  it('handles recursive local schema references with review rather than infinite recursion',()=>{
    const op=response({$ref:'#/components/schemas/Node'});
    const a=doc(op,{schemas:{Node:{type:'object',properties:{child:{$ref:'#/components/schemas/Node'}}}}});
    expect(compareContracts(a,a).findings.some(f=>f.severity==='review')).toBeTrue();
  });
  it('rejects oversized and unresolved path references',()=>{
    expect(()=>compareContracts('x'.repeat(MAX_COMPARISON_BYTES+1),'{}')).toThrow();
    expect(()=>compareContracts(JSON.stringify({swagger:'2.0',paths:{'/thing':{$ref:'https://example.invalid/p'}}}),doc(response({type:'string'})))).toThrow();
  });
  it('finds narrowed request enum and new required request fields',()=>{
    const req=(schema:unknown)=>doc({...response({type:'string'}),requestBody:{content:{'application/json':{schema}}}});
    const a=req({type:'object',properties:{name:{type:'string',enum:['a','b']}}});
    const b=req({type:'object',properties:{name:{type:'string',enum:['a']},id:{type:'integer'}},required:['id']});
    expect(compareContracts(a,b).findings.filter(f=>f.severity==='breaking').map(f=>f.code)).toEqual(['enum','required-field']);
  });
});
