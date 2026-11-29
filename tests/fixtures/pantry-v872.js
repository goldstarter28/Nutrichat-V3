'use strict';
const P=require('../../pantry-v86'),R=require('../../coach-food-resolver-v81'),A=require('../../coach-actions-v73'),App=require('../../app-actions-v73');
require('../../diary-v5');require('../../planner-v72');
const clone=x=>JSON.parse(JSON.stringify(x));
const fixtures=[['flour','Farina di frumento, tipo 00',['farina 00','farina']],['egg','Uovo di gallina intero',['uova','uovo']],['milk','Latte intero, UHT',['latte']],['chocolate','Cioccolato fondente',[]],['apple','Apple, fresh',['mela','mele']],['banana','Banana, raw',['banana','banane']],['rice','Riso, brillato',['riso']],['butter','Burro',[]],['sugar','Zucchero, saccarosio',['zucchero']]];
function fixture({pantry=[],shopping=null,writeFailure,viewFailure,archive=fixtures.map(([id,name,aliases])=>({id,name,aliases,servingGrams:100,label:{kcal:100}}))}={}){
 let state={today:'2026-11-29',foods:clone(archive),logs:[],recipes:[],profile:{plannerV72:{pantry:clone(pantry),plans:[]},...(shopping?{shoppingV73:clone(shopping)}:{})},goals:[],qualityState:{},meals:[]};
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{if(writeFailure?.(k,v,data)==='drop')return;data.set(k,v);},removeItem:k=>data.delete(k)};
 let i=0,commits=0;const catalogue={index:[],portions:require('../../config/standard-portions.json'),lexicon:{variants:q=>({mela:['Apple, fresh'],mele:['Apple, fresh'],banane:['Banana, raw']}[q]||[])}};
 const adapter=App.create({getState:()=>state,setState:v=>{if(viewFailure?.(v))throw Error('view failure');state=v;},storage,recipeCatalog:()=>catalogue,recipeCandidates:item=>R.match(item,null,{catalog:catalogue}),searchFoods:async q=>({items:[],total:0}),resolveFood:async id=>null,now:()=> '2026-11-29T19:00:00.000Z',newId:()=> 'v872-'+(++i)});
 const originalCommit=adapter.commit;adapter.commit=async(...args)=>{commits++;return originalCommit(...args);};
 const session=A.createSession({...adapter,versionV86:true},()=>({}));return {session,adapter,storage,data,get state(){return state;},set state(v){state=v;},get commits(){return commits;}};
}
const cmd=(f,command)=>f.session.prepare({operation:'pantry_command_v86',command},{local:true});
const grams=(f,id)=>f.state.profile.plannerV72.pantry.find(x=>x.foodId===id)?.grams;
const stock=(id,grams)=>({foodId:id,name:fixtures.find(x=>x[0]===id)?.[1]||id,grams,expiry:''});
module.exports={fixture,cmd,grams,stock,P};
