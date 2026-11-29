'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// Execute the shipped function, not a second implementation of the cache.
const source=fs.readFileSync(path.join(__dirname,'..','app.js'),'utf8');
const start=source.indexOf('async function loadMasterDetail(row){');
const end=source.indexOf('\nfunction masterGrade(',start);
assert.ok(start>=0&&end>start,'The actual Master DB loader must be found in app.js');
const loaderSource=source.slice(start,end);
const baseDeclaration=source.match(/^const MASTER_BASE=.*;$/m)?.[0];
const cacheDeclaration=source.match(/^const masterChunkCache=new Map\(\);$/m)?.[0];
assert.ok(baseDeclaration&&cacheDeclaration,'Use the actual base URL and cache declaration');

function harness(fetcher){
 const context=vm.createContext({fetch:fetcher});
 vm.runInContext(baseDeclaration+'\n'+cacheDeclaration+'\n'+loaderSource+'\nglobalThis.loader=loadMasterDetail;globalThis.cache=masterChunkCache;',context,{filename:'app.js:loadMasterDetail'});
 return {load:context.loader,cache:context.cache};
}
const ok=data=>({ok:true,json:async()=>data});

test('V81 real Master loader retries the same chunk after Load failed without reloading the app',async()=>{
 const urls=[],detail={name:'Fixture A',n:{}};
 const h=harness(url=>{
  urls.push(url);
  return urls.length===1?Promise.reject(new TypeError('Load failed')):Promise.resolve(ok({'101':detail}));
 });
 await assert.rejects(h.load({id:101,chunk:3}),/Load failed/);
 assert.equal(h.cache.size,0,'A rejected chunk must not remain cached');
 assert.equal(await h.load({id:101,chunk:3}),detail);
 assert.deepEqual(urls,['./data/master/chunks/03.json','./data/master/chunks/03.json']);
 assert.equal(await h.load({id:101,chunk:3}),detail);
 assert.equal(urls.length,2,'A recovered successful chunk remains cached');
});

test('V81 real Master loader deduplicates concurrent requests for different rows in one chunk',async()=>{
 let fetchCount=0,release;
 const response=new Promise(resolve=>{release=resolve;});
 const first={name:'Fixture A'},second={name:'Fixture B'};
 const h=harness(()=>{fetchCount++;return response;});
 const a=h.load({id:'101',chunk:4}),b=h.load({id:'102',chunk:4});
 assert.equal(fetchCount,1,'Both pending requests must share the same fetch');
 release(ok({'101':first,'102':second}));
 const results=await Promise.all([a,b]);
 assert.equal(results[0],first);
 assert.equal(results[1],second);
 assert.equal(await h.load({id:'102',chunk:4}),second);
 assert.equal(fetchCount,1);
});

test('V81 real Master loader permits retry after malformed JSON or an invalid chunk shape',async()=>{
 const failures=[
  {response:{ok:true,json:async()=>{throw new SyntaxError('Unexpected token in JSON');}},error:/Unexpected token/},
  {response:ok([]),error:/Chunk Master DB non valido/}
 ];
 for(const failure of failures){
  let fetchCount=0;const detail={name:'Recovered fixture'};
  const h=harness(()=>Promise.resolve(++fetchCount===1?failure.response:ok({'201':detail})));
  await assert.rejects(h.load({id:201,chunk:7}),failure.error);
  assert.equal(h.cache.size,0);
  assert.equal(await h.load({id:201,chunk:7}),detail);
  assert.equal(fetchCount,2);
 }
});
