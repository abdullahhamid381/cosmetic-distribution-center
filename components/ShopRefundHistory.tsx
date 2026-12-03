import Link from 'next/link';
import {reverseShopRefund} from '@/app/shop-refund-actions';
import {DepartmentForm} from '@/components/DepartmentForm';
import type {shopRefundHistory} from '@/lib/shop-refunds';
import {formatDate,money} from '@/lib/utils';

export function ShopRefundHistory({refunds,canReverse=false}:{refunds:Awaited<ReturnType<typeof shopRefundHistory>>;canReverse?:boolean}){
 return <section className="card section-gap" id="refund-history"><h2>Shop refund history</h2>
  <p className="card-sub">Up to 100 recent refunds in this view. Reversed entries remain in the history.</p>
  {refunds.length?<div className="table-wrap"><table>
   <thead><tr><th>Refund</th><th>Shop / invoice</th><th>Date</th><th>Amount</th><th>Method</th><th>Reference / note</th><th>Recorded by</th><th>Status</th></tr></thead>
   <tbody>{refunds.map(r=><tr key={r.id}>
    <td>RFD-{String(r.id).padStart(6,'0')}</td><td>{r.shop_name}<div><Link href={`/invoices/${r.invoice_id}#refund-history`}>{r.invoice_no}</Link></div></td>
    <td>{formatDate(r.refund_date)}</td><td>{money(r.amount)}</td><td>{r.method}</td>
    <td>{r.reference||'—'}{r.note&&<div className="muted">{r.note}</div>}</td>
    <td>{r.recorded_by||'Not recorded'}<div className="muted">{r.recorded_at} PKT</div></td>
    <td>{r.reversed_at?<>Reversed<div className="muted">{r.reversal_reason}</div></>:<>Recorded
     {canReverse&&<details><summary>Reverse entry</summary><DepartmentForm action={reverseShopRefund} submitLabel="Reverse refund">
      <input type="hidden" name="refund_id" value={r.id}/><input type="hidden" name="invoice_id" value={r.invoice_id}/>
      <label className="field">Reason<input name="reason" maxLength={500} required/></label>
     </DepartmentForm></details>}
    </>}</td>
   </tr>)}</tbody></table></div>:<p className="empty">No shop refunds recorded.</p>}
 </section>;
}
