const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const ts=require('typescript');

function load(file,imports={}){
 const exports={};
 const {outputText}=ts.transpileModule(readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 new Function('require','exports',outputText)(name=>imports[name]??require(name),exports);
 return exports;
}

test('partner balances grow with collections while prior payouts remain recorded',async()=>{
 let outstanding=400;
 const {partnerProfitBalances}=load('lib/partner-payouts.ts',{
  './report-data':{reportFilters:()=>({}),businessReport:async()=>({
   profitSales:2000,gross:1200,expenses:100,profitPending:outstanding,brokerCommission:{allocation:100,earned:100},
  })},
  './report-roi':load('lib/report-roi.ts'),
  './db':{query:async()=>[{partner:1,paid:'200.00'}]},
 });
 const before=(await partnerProfitBalances()).balances[0];
 assert.equal(before.amount,330);
 assert.equal(before.paid,200);
 assert.equal(before.balance,130);
 outstanding=0;
 const after=(await partnerProfitBalances()).balances[0];
 assert.equal(after.amount,550);
 assert.equal(after.paid,200);
 assert.equal(after.balance,350);
 outstanding=800;
 assert.equal((await partnerProfitBalances()).balances[0].balance,-90);
});

test('a payout checks the live balance and identical retries do not record another payout',async()=>{
 const rows=new Map(),events=[];
 const {recordPartnerPayout}=load('app/partner-payout-actions.ts',{
  'next/cache':{revalidatePath:()=>{}},'next/navigation':{unstable_rethrow:()=>{}},
  '@/lib/auth':{requireRole:async()=>({id:7})},
  '@/lib/sales-team':load('lib/sales-team.ts'),
  '@/lib/partner-payouts':{partnerProfitBalances:async()=>({balances:[{
   partner:1,amount:55,balance:55-[...rows.values()].reduce((sum,row)=>sum+row.amount,0),
  }]})},
  '@/lib/db':{transaction:async work=>work({query:async(sql,args)=>{
   if(sql.includes('pg_advisory_xact_lock'))return {rows:[]};
   if(sql.includes('WHERE request_id'))return {rows:rows.has(args[0])?[rows.get(args[0])]:[]};
   if(sql.startsWith('INSERT INTO partner_profit_payouts')){
    const [id,partner,amount,payment_date,method,reference,note,,created_by]=args;
    rows.set(id,{partner,amount,payment_date,method,reference,note,created_by});
    return {rows:[{id:rows.size}]};
   }
   if(sql.startsWith('INSERT INTO audit_logs')){events.push(args);return {rows:[]};}
   throw new Error(sql);
  }})},
 });
 const pay=(amount,id)=>{
  const form=new FormData();
  for(const [key,value] of Object.entries({partner:'1',amount,request_id:id,method:'CASH',payment_date:'2026-01-01'}))form.set(key,String(value));
  return recordPartnerPayout({},form);
 };
 const id='00000000-0000-4000-8000-000000000001';
 assert.ok((await pay(40,id)).success);
 assert.ok((await pay(40,id)).success);
 assert.match((await pay(16,'00000000-0000-4000-8000-000000000002')).error,/exceeds/);
 assert.equal(rows.size,1);
 assert.equal(events.length,1);
});
