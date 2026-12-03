const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const ts=require('typescript');

test('refunds reduce available credit once and reversal preserves the record',async()=>{
 const invoice={id:1,shop_id:'2',total:1000,paid_total:1000,credit_total:300,refunded_total:0};
 let refund;
 const audit=[];
 const query=async(sql,args)=>{
  if(sql.startsWith('SELECT id,shop_id'))return {rows:[invoice]};
  if(sql.includes('WHERE request_id'))return {rows:refund?.request_id===args[0]?[refund]:[]};
  if(sql.startsWith('INSERT INTO shop_refunds')){
   const [invoice_id,request_id,amount,date,method,reference,note,created_by]=args;
   refund={id:8,invoice_id,request_id,amount,date,method,reference,note,created_by};
   return {rows:[refund]};
  }
  if(sql.startsWith('UPDATE shop_refunds')){
   if(refund.reversed)return {rows:[]};
   refund.reversed=true;
   return {rows:[refund]};
  }
  if(sql.startsWith('UPDATE invoices')){invoice.refunded_total+=sql.includes('refunded_total+$1')?Number(args[0]):-Number(args[0]);return {rows:[]};}
  if(sql.startsWith('INSERT INTO audit_logs')){audit.push(args[1]);return {rows:[]};}
  throw new Error(sql);
 };
 const imports={
  'next/cache':{revalidatePath:()=>{}},'next/navigation':{unstable_rethrow:()=>{}},
  '@/lib/auth':{requireRole:async()=>({id:9})},'@/lib/db':{transaction:async work=>work({query})},
  '@/lib/sales-team':{pakistanToday:()=> '2026-10-30',paymentMethods:['CASH'],validDate:value=>value},
 };
 const exports={};
 const source=ts.transpileModule(readFileSync('app/shop-refund-actions.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','exports',source)(name=>imports[name],exports);
 function form(fields){
  const result=new FormData();
  for(const [key,value] of Object.entries(fields))result.set(key,String(value));
  return result;
 }
 const request={invoice_id:1,request_id:'00000000-0000-4000-8000-000000000001',amount:200,method:'CASH',refund_date:'2026-10-01'};
 assert.ok((await exports.recordShopRefund({},form(request))).success);
 assert.ok((await exports.recordShopRefund({},form(request))).success);
 assert.equal(invoice.refunded_total,200);
 const tooMuch={...request,request_id:'00000000-0000-4000-8000-000000000002',amount:101};
 assert.match((await exports.recordShopRefund({},form(tooMuch))).error,/exceeds/);
 assert.ok((await exports.reverseShopRefund({},form({invoice_id:1,refund_id:8,reason:'Entered twice'}))).success);
 assert.equal(invoice.refunded_total,0);
 assert.equal(refund.reversed,true);
 assert.deepEqual(audit,['RECORD_REFUND','REVERSE_REFUND']);
});
