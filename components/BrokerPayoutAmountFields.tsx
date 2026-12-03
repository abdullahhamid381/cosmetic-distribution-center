'use client';

import {useState} from 'react';
import {money} from '@/lib/utils';

export function BrokerPayoutAmountFields({brokers,initialBroker}:{brokers:{id:string;name:string;due:number}[];initialBroker?:string}){
 const [id,setId]=useState(brokers.some(b=>b.id===initialBroker)?initialBroker!:'');
 const broker=brokers.find(b=>b.id===id);
 return <>
  <label className="field">Broker
   <select name="broker_id" value={broker?.id??''} onChange={event=>setId(event.target.value)} required>
    <option value="">Select broker</option>
    {brokers.map(b=><option key={b.id} value={b.id}>{b.name} · pending {money(b.due)}</option>)}
   </select>
  </label>
  <label className="field">Amount to release
   <input key={broker?.id} name="amount" type="number" min="0.01" max={broker?.due} step="0.01" required/>
   {broker&&<small className="muted">Available to release {money(broker.due)}</small>}
  </label>
 </>;
}
