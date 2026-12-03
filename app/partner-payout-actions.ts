'use server';

import {revalidatePath} from 'next/cache';
import {unstable_rethrow} from 'next/navigation';
import type {DepartmentFormState} from '@/components/DepartmentForm';
import {requireRole} from '@/lib/auth';
import {transaction} from '@/lib/db';
import {partnerProfitBalances} from '@/lib/partner-payouts';
import {pakistanToday,paymentMethods,validDate} from '@/lib/sales-team';

class PayoutError extends Error {}

export async function recordPartnerPayout(_:DepartmentFormState,form:FormData):Promise<DepartmentFormState>{
 const user=await requireRole('ADMIN','MANAGER','ACCOUNTS');
 const read=(key:string)=>String(form.get(key)??'').trim();
 const partner=Number(read('partner')),raw=read('amount'),requestId=read('request_id');
 const method=read('method'),paymentDate=read('payment_date'),reference=read('reference'),note=read('note');
 if(![1,2,3].includes(partner)||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId))
  return {error:'Reopen the partner payout form and try again.'};
 if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)||Number(raw)<=0)return {error:'Enter a positive payout amount with up to two decimal places.'};
 if(!paymentMethods.some(value=>value===method&&value!=='COD')||reference.length>120||note.length>500)
  return {error:'Choose a valid payment method and check the reference and note lengths.'};
 try{validDate(paymentDate);}catch{return {error:'Enter a valid payout date.'};}
 if(paymentDate>pakistanToday())return {error:'The payout date cannot be in the future.'};
 const value=Number(raw),cents=Math.round(value*100);
 try{
  await transaction(async tx=>{
   await tx.query('SELECT pg_advisory_xact_lock(27183, 1)');
   const [existing]=(await tx.query(`SELECT partner,amount,method,reference,note,created_by,to_char(payment_date,'YYYY-MM-DD') AS payment_date
    FROM partner_profit_payouts WHERE request_id=$1`,[requestId])).rows;
   if(existing){
    if(Number(existing.created_by)!==user.id||existing.partner!==partner||Math.round(Number(existing.amount)*100)!==cents||
      existing.method!==method||existing.payment_date!==paymentDate||existing.reference!==reference||existing.note!==note)
     throw new PayoutError('This payout request was already used. Reopen the form before recording another payment.');
    return;
   }
   const {balances}=await partnerProfitBalances(async (sql,params)=>(await tx.query(sql,params)).rows);
   const balance=balances.find(row=>row.partner===partner);
   if(!balance||cents>Math.round(balance.balance*100))throw new PayoutError('This payout exceeds the partner’s current available profit.');
   const [payout]=(await tx.query(`INSERT INTO partner_profit_payouts
    (request_id,partner,amount,payment_date,method,reference,note,earned_at_payout,created_by)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[requestId,partner,value,paymentDate,method,reference,note,balance.amount,user.id])).rows;
   await tx.query('INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5)',
    [user.id,'PAYOUT','partner_profit_payout',payout.id,JSON.stringify({partner,amount:value,earned_at_payout:balance.amount,payment_date:paymentDate,method,reference})]);
  });
  revalidatePath('/reports/partners');
  return {success:'Partner payout recorded.'};
 }catch(error){
  unstable_rethrow(error);
  return {error:error instanceof PayoutError?error.message:'Could not record the payout. Check the entries and try again.'};
 }
}
