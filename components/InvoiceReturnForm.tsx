'use client';

import {useState} from 'react';
import {createReturn} from '@/app/actions';
import {money} from '@/lib/utils';

type ReturnItem={id:string;product:string;batch:string;remaining:number;maximum:number;unitPrice:number};

export function InvoiceReturnForm({items,outstanding}:{items:ReturnItem[];outstanding:number}){
 const [selected,setSelected]=useState(items[0].id);
 const [quantity,setQuantity]=useState('1');
 const item=items.find(row=>row.id===selected)??items[0];
 const count=Number(quantity);
 const valid=Number.isInteger(count)&&count>0&&count<=item.maximum;
 const credit=Math.round(count*item.unitPrice*100);
 const applied=Math.min(credit,Math.round(outstanding*100));
 return <form action={createReturn} className="form-grid section-gap">
  <label className="field span-2">Invoice product and batch
   <select name="invoice_item_id" value={item.id} onChange={event=>{setSelected(event.target.value);setQuantity('1');}}>
    {items.map(row=><option key={row.id} value={row.id}>{row.product} · {row.batch} ({row.remaining} remaining)</option>)}
   </select>
  </label>
  <label className="field">Quantity to return
   <input type="number" name="quantity" min={1} max={item.maximum} step={1} value={quantity} onChange={event=>setQuantity(event.target.value)} required/>
  </label>
  <label className="field">Reason
   <input name="reason" required placeholder="Unopened / eligible return"/>
  </label>
  <div className="field span-2">
   <p className="card-sub">Maximum return for this line is {item.maximum}. {valid&&<>Return credit {money(credit/100)}. {applied>0&&<>Applied to invoice balance {money(applied/100)}. </>}{credit>applied&&<>Shop credit due {money((credit-applied)/100)}.</>}</>}</p>
   <button className="btn primary" type="submit" disabled={!valid}>Record return and credit</button>
  </div>
 </form>;
}
