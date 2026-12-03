'use server';

import {revalidatePath} from 'next/cache';
import {unstable_rethrow} from 'next/navigation';
import type {DepartmentFormState} from '@/components/DepartmentForm';
import {requireRole} from '@/lib/auth';
import {transaction} from '@/lib/db';
import {pakistanToday,paymentMethods,validDate} from '@/lib/sales-team';
import type {PoolClient} from 'pg';

class RefundError extends Error {}
const cents=(amount:unknown)=>Math.round(Number(amount)*100);

async function lockInvoice(tx:PoolClient,id:number){
 const {rows:[invoice]}=await tx.query('SELECT id,shop_id,total,paid_total,credit_total,refunded_total FROM invoices WHERE id=$1 FOR UPDATE',[id]);
 if(!invoice)throw new RefundError('Invoice not found.');
 return invoice;
}

function refresh(invoiceId:number,shopId:string){
 revalidatePath('/invoices/'+invoiceId,'layout');
 revalidatePath('/shops/'+shopId);
 revalidatePath('/payments');
 revalidatePath('/reports');
 revalidatePath('/dashboard');
 revalidatePath('/balance');
 revalidatePath('/','layout');
}

export async function recordShopRefund(_:DepartmentFormState,form:FormData):Promise<DepartmentFormState>{
 const user=await requireRole('ADMIN','MANAGER','ACCOUNTS');
 const invoiceId=Number(form.get('invoice_id'));
 const raw=String(form.get('amount')??'').trim(),requestId=String(form.get('request_id')??'');
 const method=String(form.get('method')??''),date=String(form.get('refund_date')??'');
 const reference=String(form.get('reference')??'').trim(),note=String(form.get('note')??'').trim();
 if(!Number.isSafeInteger(invoiceId)||invoiceId<1||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(requestId))
  return {error:'Reopen the invoice before recording a refund.'};
 if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)||cents(raw)<=0)return {error:'Enter a positive refund amount with up to two decimal places.'};
 if(!paymentMethods.some(value=>value===method&&value!=='COD')||reference.length>120||note.length>500)
  return {error:'Choose a valid method and check the reference and note lengths.'};
 try{validDate(date);}catch{return {error:'Enter a valid refund date.'};}
 if(date>pakistanToday())return {error:'The refund date cannot be in the future.'};
 try{
  const shopId=await transaction(async tx=>{
   const invoice=await lockInvoice(tx,invoiceId);
   const {rows:[prior]}=await tx.query(`SELECT *,to_char(refund_date,'YYYY-MM-DD') AS date FROM shop_refunds WHERE request_id=$1`,[requestId]);
   if(prior){
    if(Number(prior.invoice_id)!==invoiceId||Number(prior.created_by)!==user.id||cents(prior.amount)!==cents(raw)||
       prior.method!==method||prior.date!==date||prior.reference!==reference||prior.note!==note)
     throw new RefundError('This refund request was already used. Reopen the form before recording a new refund.');
    return invoice.shop_id;
   }
   const available=cents(invoice.paid_total)+cents(invoice.credit_total)-cents(invoice.total)-cents(invoice.refunded_total);
   if(cents(raw)>available)throw new RefundError('The refund exceeds the shop credit due on this invoice.');
   const {rows:[refund]}=await tx.query(`INSERT INTO shop_refunds(invoice_id,request_id,amount,refund_date,method,reference,note,created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,[invoiceId,requestId,raw,date,method,reference,note,user.id]);
   await tx.query('UPDATE invoices SET refunded_total=refunded_total+$1 WHERE id=$2',[raw,invoiceId]);
   await tx.query('INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5)',
    [user.id,'RECORD_REFUND','shop_refund',refund.id,JSON.stringify({invoiceId,amount:Number(raw),date,method,reference})]);
   return invoice.shop_id;
  });
  refresh(invoiceId,shopId);
  return {success:'Refund recorded.'};
 }catch(error){
  unstable_rethrow(error);
  return {error:error instanceof RefundError?error.message:'Could not record the refund. Try again.'};
 }
}

export async function reverseShopRefund(_:DepartmentFormState,form:FormData):Promise<DepartmentFormState>{
 const user=await requireRole('ADMIN');
 const id=Number(form.get('refund_id')),invoiceId=Number(form.get('invoice_id'));
 const reason=String(form.get('reason')??'').trim();
 if(!Number.isSafeInteger(id)||id<1||!Number.isSafeInteger(invoiceId)||invoiceId<1||!reason||reason.length>500)
  return {error:'Enter a reason for reversing the refund.'};
 try{
  const shopId=await transaction(async tx=>{
   const invoice=await lockInvoice(tx,invoiceId);
   const {rows:[refund]}=await tx.query(`UPDATE shop_refunds SET reversed_at=NOW(),reversed_by=$1,reversal_reason=$2
    WHERE id=$3 AND invoice_id=$4 AND reversed_at IS NULL RETURNING amount`,[user.id,reason,id,invoiceId]);
   if(!refund)throw new RefundError('This refund has already been reversed or is unavailable.');
   await tx.query('UPDATE invoices SET refunded_total=refunded_total-$1 WHERE id=$2',[refund.amount,invoiceId]);
   await tx.query('INSERT INTO audit_logs(user_id,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5)',
    [user.id,'REVERSE_REFUND','shop_refund',id,JSON.stringify({invoiceId,amount:Number(refund.amount),reason})]);
   return invoice.shop_id;
  });
  refresh(invoiceId,shopId);
  return {success:'Refund reversed. The shop credit is available again.'};
 }catch(error){
  unstable_rethrow(error);
  return {error:error instanceof RefundError?error.message:'Could not reverse the refund. Try again.'};
 }
}
