import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {recordPartnerPayout} from '@/app/partner-payout-actions';
import {DepartmentForm} from '@/components/DepartmentForm';
import {requireRole} from '@/lib/auth';
import {query,transaction} from '@/lib/db';
import {partnerProfitBalances} from '@/lib/partner-payouts';
import {pakistanToday,paymentMethods} from '@/lib/sales-team';
import {money} from '@/lib/utils';

const pageSize=30;

export default async function PartnerPayouts({searchParams}:{searchParams:Promise<{page?:string}>}){
 await requireRole('ADMIN','MANAGER','ACCOUNTS');
 const [{installed}]=await query<{installed:boolean}>("SELECT to_regclass('partner_profit_payouts') IS NOT NULL AS installed");
 if(!installed)return <section className="card"><h1>Partner payouts</h1><p>The partner payout ledger needs the database migration.</p><Link href="/reports">Back to reports</Link></section>;
 const requested=Number((await searchParams).page);
 const {roi,balances,payouts,page,pages}=await transaction(async tx=>{
  await tx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const totals=await partnerProfitBalances(async (sql,params)=>(await tx.query(sql,params)).rows);
  const [count]=(await tx.query('SELECT COUNT(*) AS total FROM partner_profit_payouts')).rows;
  const pages=Math.max(1,Math.ceil(Number(count.total)/pageSize));
  const page=Number.isSafeInteger(requested)?Math.min(pages,Math.max(1,requested)):1;
  const {rows:payouts}=await tx.query(`SELECT p.*,to_char(p.payment_date,'YYYY-MM-DD') AS paid_on,
   to_char(p.created_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD HH24:MI') AS recorded_at,u.full_name
   FROM partner_profit_payouts p LEFT JOIN users u ON u.id=p.created_by
   ORDER BY p.payment_date DESC,p.id DESC LIMIT $1 OFFSET $2`,[pageSize,(page-1)*pageSize]);
  return {...totals,payouts,page,pages};
 });
 const today=pakistanToday();
 return <>
  <div className="page-title-row"><div className="page-title"><h1>Partner payouts</h1>
   <p>Track payouts against lifetime net profit from collections. Shares update as collections, costs, expenses, and earned broker commission change.</p></div>
   <Link className="btn" href="/reports">Back to reports</Link></div>
  <div className="stats-grid">
   <div className="card stat"><div className="stat-top">Net profit from collections</div><strong>{money(roi.receivedProfit)}</strong></div>
   <div className="card stat"><div className="stat-top">Projected net profit if all customers pay</div><strong>{money(roi.expectedProfit)}</strong></div>
  </div>
  <div className="stats-grid section-gap">{balances.map(row=><section className="card stat" key={row.partner}>
   <h2>Partner {row.partner} ({row.percent}%)</h2>
   <div className="metric-row"><span>Earned from collections</span><b>{money(row.amount)}</b></div>
   <div className="metric-row"><span>Already paid</span><b>{money(row.paid)}</b></div>
   <div className="metric-row"><span>{row.balance<0?'Paid above current share':'Available to pay'}</span><b>{money(Math.abs(row.balance))}</b></div>
   <div className="metric-row"><span>Projected share if all customers pay</span><b>{money(row.projected)}</b></div>
   {row.balance>0&&<details className="section-gap"><summary>Record payout</summary>
    <DepartmentForm action={recordPartnerPayout} key={randomUUID()} submitLabel="Record payout">
     <input type="hidden" name="request_id" value={randomUUID()}/>
     <input type="hidden" name="partner" value={row.partner}/>
     <label className="field">Amount (Rs.)<input type="number" name="amount" min="0.01" max={row.balance} step="0.01" required/></label>
     <label className="field">Payment date<input type="date" name="payment_date" defaultValue={today} max={today} required/></label>
     <label className="field">Method<select name="method">{paymentMethods.filter(method=>method!=='COD').map(method=><option key={method}>{method}</option>)}</select></label>
     <label className="field">Reference<input name="reference" maxLength={120}/></label>
     <label className="field span-2">Note<input name="note" maxLength={500}/></label>
    </DepartmentForm>
   </details>}
  </section>)}</div>
  <section className="card section-gap"><h2>Payout history</h2>
   {payouts.length?<div className="table-wrap"><table><thead><tr><th>Partner</th><th>Paid on</th><th>Amount</th><th>Share at payout</th><th>Method</th><th>Reference and note</th><th>Recorded by</th></tr></thead>
    <tbody>{payouts.map(payout=><tr key={payout.id}><td>Partner {payout.partner}</td><td>{payout.paid_on}</td><td>{money(payout.amount)}</td><td>{money(payout.earned_at_payout)}</td><td>{payout.method}</td>
     <td>{payout.reference||'—'}{payout.note&&<div className="muted">{payout.note}</div>}</td><td>{payout.full_name||'Not recorded'}<div className="muted">{payout.recorded_at} PKT</div></td></tr>)}</tbody></table></div>:<p>No partner payouts recorded.</p>}
   {pages>1&&<nav className="actions section-gap" aria-label="Payout history pages">
    {page>1&&<Link className="btn" href={`/reports/partners?page=${page-1}`}>Previous</Link>}
    <span>Page {page} of {pages}</span>
    {page<pages&&<Link className="btn" href={`/reports/partners?page=${page+1}`}>Next</Link>}
   </nav>}
  </section>
 </>;
}
