import {randomUUID} from 'node:crypto';
import {recordShopRefund} from '@/app/shop-refund-actions';
import {DepartmentForm} from '@/components/DepartmentForm';
import {paymentMethods} from '@/lib/sales-team';
import {ShopRefundHistory} from '@/components/ShopRefundHistory';
import {shopRefundHistory} from '@/lib/shop-refunds';
import {InvoiceLineDiscount} from '@/components/InvoiceLineDiscount';
import {pakistanToday} from '@/lib/closing-period';
import {DispatchCostBreakdown} from '@/components/DispatchCostBreakdown';
import {BankDetails} from '@/components/BankDetails';
import {ShopBrokerBreakdown} from '@/components/ShopBrokerBreakdown';
import {bankSettings} from '@/lib/bank-settings';
import {PaymentReceiptInput} from '@/components/PaymentReceiptInput';
import {RecordActions} from '@/components/RecordActions';
import Link from 'next/link';
import {requireRole} from '@/lib/auth';
import {notFound} from 'next/navigation';
import {recordPayment} from '@/app/actions';
import {InvoiceReturnForm} from '@/components/InvoiceReturnForm';
import {query} from '@/lib/db';
import {requireUser} from '@/lib/auth';
import {formatDate,money} from '@/lib/utils';
import {shopBrokerFinancials} from '@/lib/shop-broker';
export default async function InvoiceDetail({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<{returned?:string}>}){await requireRole('ADMIN','MANAGER','ACCOUNTS');
 const today=pakistanToday();
 const {returned}=await searchParams;
 const {id}=await params;const invoiceId=Number(id);if(!Number.isSafeInteger(invoiceId)||invoiceId<1)notFound();
 const [rows,items,allocations,returns,user,refunds]=await Promise.all([
 query(`SELECT i.*,s.shop_name,s.phone,s.address,s.city,d.delivery_no,d.status AS delivery_status FROM invoices i JOIN shops s ON s.id=i.shop_id LEFT JOIN deliveries d ON d.id=i.delivery_id WHERE i.id=$1`,[invoiceId]),
 query(`SELECT ii.*,p.name AS product_name,p.sku,b.batch_number,COALESCE(ret.quantity,0) AS returned_quantity FROM invoice_items ii JOIN products p ON p.id=ii.product_id JOIN batches b ON b.id=ii.batch_id LEFT JOIN LATERAL (SELECT SUM(quantity) AS quantity FROM sales_return_items WHERE invoice_item_id=ii.id) ret ON true WHERE ii.invoice_id=$1 ORDER BY ii.id`,[invoiceId]),
 query(`SELECT a.*,p.payment_no,p.method,p.payment_date,EXISTS(SELECT 1 FROM payment_receipts pr WHERE pr.payment_id=p.id) AS has_receipt FROM payment_allocations a JOIN payments p ON p.id=a.payment_id WHERE a.invoice_id=$1 ORDER BY p.payment_date DESC,a.id DESC`,[invoiceId]),
 query(`SELECT r.*,to_char(r.created_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD') AS return_date,
  details.products FROM sales_returns r LEFT JOIN LATERAL (
   SELECT string_agg(p.name||' ? '||b.batch_number||' ? '||ri.quantity, ', ' ORDER BY ri.id) AS products
   FROM sales_return_items ri JOIN invoice_items ii ON ii.id=ri.invoice_item_id
   JOIN products p ON p.id=ii.product_id JOIN batches b ON b.id=ii.batch_id WHERE ri.return_id=r.id
  ) details ON true WHERE r.invoice_id=$1 ORDER BY r.id DESC`,[invoiceId]),requireUser(),shopRefundHistory({invoiceId})]);
 const inv=rows[0];if(!inv) notFound();
 const hasManufacturingCosts=items.length>0&&items.every(item=>item.manufacturing_unit_cost!=null);
 const manufacturingTotal=hasManufacturingCosts
  ? items.reduce((total,item)=>total+Math.round(Number(item.manufacturing_unit_cost)*100)*Number(item.quantity),0)/100
  : null;
 const grossProfit=manufacturingTotal===null
  ? null
  : (Math.round(Number(inv.total)*100)-Math.round(manufacturingTotal*100))/100;
 const brokerProfit=inv.broker_id?shopBrokerFinancials({
  total:inv.total,paid_total:inv.paid_total,credit_total:inv.credit_total,
  broker_pct:inv.broker_pct??0,retail_net:inv.subtotal,
 }).allocation:0;
 const netProfit=grossProfit===null?null:(Math.round(grossProfit*100)-Math.round(brokerProfit*100))/100;
 const bank=await bankSettings();
 const balance=(Math.round(Number(inv.total)*100)-Math.round(Number(inv.paid_total)*100)-Math.round(Number(inv.credit_total)*100))/100;
 const outstanding=Math.max(0,balance),shopCreditDue=Math.max(0,-Math.round(balance*100)-Math.round(Number(inv.refunded_total)*100))/100;
 const refunded=Number(inv.refunded_total);
 const refundStatus=shopCreditDue>0?(refunded>0?'Partially refunded':'Not yet refunded'):refunded>0?'Yes, fully refunded':null;
 const canPay=['ADMIN','MANAGER','ACCOUNTS'].includes(user.role),canReturn=['ADMIN','MANAGER'].includes(user.role);
 const remainingCreditCents=Math.round(Number(inv.total)*100)-Math.round(Number(inv.credit_total)*100);
 const returnItems=items.map(i=>{
  const remaining=Math.max(0,Number(i.quantity)-Number(i.returned_quantity));
  const unitCents=Math.round(Number(i.applied_unit_price)*100);
  const maximum=unitCents>0?Math.min(remaining,Math.floor(remainingCreditCents/unitCents)):0;
  return {id:String(i.id),product:i.product_name,batch:i.batch_number,remaining,maximum,unitPrice:unitCents/100};
 }).filter(item=>item.maximum>0);
 return <><div className="page-title-row"><div className="page-title"><span className="eyebrow"><Link href="/invoices">INVOICES</Link> / DETAILS</span><h1>{inv.invoice_no}</h1><p>{inv.shop_name} · Issued {formatDate(inv.issue_date)} · Due {formatDate(inv.due_date)}</p></div><div className="actions">{outstanding>0&&<Link className="btn primary" href={`/invoices/${invoiceId}/request`}>Request balance payment</Link>}{shopCreditDue>0&&<Link className="btn outline" href="#record-refund">Record refund</Link>}{canReturn&&<Link className="btn outline" href="#record-return">Record return</Link>}<RecordActions entity="invoices" id={invoiceId}/><Link href={`/invoices/${invoiceId}/print`} className="btn dark">Print options ↗</Link><Link href="/invoices" className="btn">Back to Invoices</Link></div></div>
 {returned==='1'&&<div className="notice section-gap" role="status">Return recorded. The invoice credit and original batch stock have been updated.</div>}
 <div className="stats-grid">{[['Invoice Amount',money(inv.total)],['Payments Received',money(inv.paid_total)],['Return Credits',money(inv.credit_total)],['Pending Balance',money(outstanding)],...(Number(inv.refunded_total)>0?[['Refunded',money(inv.refunded_total)]]:[]),...(shopCreditDue>0?[['Shop Credit Due',money(shopCreditDue)]]:[])].map(([a,b])=><div className="card stat" key={a}><div className="stat-top">{a}</div><strong>{b}</strong></div>)}</div>
 <DispatchCostBreakdown invoiceId={invoiceId}/><ShopBrokerBreakdown invoiceId={invoiceId}/><div className="card"><div className="card-header"><div><h2>Invoice line items & shop discount percentages</h2><p className="card-sub">Pricing captured at invoice creation. Later pricing changes do not affect these records.</p></div><span className="badge blue">{inv.delivery_no}</span></div><div className="table-wrap"><table><thead><tr><th>Product</th><th>Batch</th><th>Quantity</th><th className="no-print">Original Manufacturing Cost / Unit</th><th>Retail Price</th><th>Trade Price</th><th>Shop Discount %</th><th>Actual Shop Price</th><th>Line Total</th></tr></thead><tbody>{items.map(i=><tr key={i.id}><td className="table-name">{i.product_name}<div className="muted">{i.sku}</div></td><td className="mono">{i.batch_number}</td><td>{i.quantity}</td><td className="no-print">{i.manufacturing_unit_cost==null?'Not recorded':money(i.manufacturing_unit_cost)}</td><td>{money(i.retail_unit_price)}</td><td>{money(i.trade_unit_price)}</td><td><InvoiceLineDiscount effective={Number(i.discount_pct)} first={i.first_discount_pct==null?undefined:Number(i.first_discount_pct)} second={Number(i.second_discount_pct??0)}/></td><td><b>{money(i.applied_unit_price)}</b></td><td><b>{money(i.line_total)}</b></td></tr>)}</tbody></table></div><div className="invoice-total section-gap"><div className="no-print"><span>Total manufacturing cost (invoiced units)</span><b>{manufacturingTotal===null?'Not available':money(manufacturingTotal)}</b></div><div><span>Retail value</span><b>{money(inv.subtotal)}</b></div><div><span>Discount</span><b>− {money(inv.discount_total)}</b></div><div className="final"><span>Invoice total</span><b>{money(inv.total)}</b></div><div className="no-print"><span>Gross profit (invoiced units)</span><b>{grossProfit===null?'Not available':money(grossProfit)}</b></div><div className="no-print"><span>Broker profit (full commission)</span><b>{money(brokerProfit)}</b></div><div className="no-print"><span>My net profit (invoiced units)</span><b>{netProfit===null?'Not available':money(netProfit)}</b></div><div><span>Payment received</span><b>{money(inv.paid_total)}</b></div><div><span>Return credit</span><b>{money(inv.credit_total)}</b></div>{refundStatus&&<>
 <div><span>Refund status</span><b>{refundStatus}</b></div>
 <div><span>Paid back to shop</span><b>{money(refunded)}</b></div>
 <div><span>Still to pay back</span><b>{money(shopCreditDue)}</b></div>
 </>}<div className="final"><span>Balance due</span><b>{money(outstanding)}</b></div></div></div>
 <BankDetails bank={bank}/><div className="columns section-gap"><div className="stack"><div className="card"><h2>Payment allocation history</h2><div className="table-wrap section-gap"><table><thead><tr><th>Receipt</th><th>Method</th><th>Date</th><th>Allocated</th><th>Attachment</th><th>Actions</th></tr></thead><tbody>{allocations.map(a=><tr key={a.id}><td className="mono"><Link href={`/payments/${a.payment_id}/print`}>{a.payment_no}</Link></td><td>{a.method}</td><td>{formatDate(a.payment_date)}</td><td className="money-positive">{money(a.amount)}</td><td>{a.has_receipt?<a className="btn outline" href={`/api/payments/${a.payment_id}/receipt`} target="_blank" rel="noopener noreferrer">View receipt</a>:<span className="muted">No attachment</span>}</td><td><Link className="btn primary" href={`/payments/${a.payment_id}/print`}>Generate receipt</Link><RecordActions entity="payments" id={a.payment_id}/></td></tr>)}</tbody></table>{!allocations.length&&<div className="empty">No payment recorded against this invoice.</div>}</div></div><div className="card"><h2>Return credits</h2><div className="table-wrap section-gap"><table><thead><tr><th>Return</th><th>Products returned</th><th>Reason</th><th>Credit</th><th>Actions</th></tr></thead><tbody>{returns.map(r=><tr key={r.id}><td>{r.return_no}<div className="muted">{formatDate(r.return_date)}</div></td><td>{r.products||'?'}</td><td>{r.reason}</td><td>{money(r.total_credit)}</td><td><RecordActions entity="returns" id={r.id}/></td></tr>)}</tbody></table>{!returns.length&&<div className="empty">No returns recorded.</div>}</div></div></div>
 <div className="stack">{canPay&&outstanding>0&&<div className="card"><h2>Record payment for this invoice</h2><form action={recordPayment} className="form-grid section-gap"><input type="hidden" name="shop_id" value={inv.shop_id}/><input type="hidden" name="invoice_id" value={invoiceId}/><div className="field"><label>Amount (max {money(outstanding)})</label><input type="number" name="amount" min="0.01" max={outstanding} step="0.01" required/></div><div className="field"><label htmlFor="payment-received-date">Payment received date</label><input id="payment-received-date" name="payment_date" type="date" defaultValue={today} max={today} required/></div><div className="field"><label>Payment method</label><select name="method">{['CASH','BANK','EASYPAISA','JAZZCASH','CHEQUE','OTHER'].map(m=><option key={m}>{m}</option>)}</select></div><div className="field"><label>Transaction / reference</label><input name="reference"/></div><div className="field"><label>Notes</label><input name="note"/></div><PaymentReceiptInput/><button type="submit" className="btn primary">Record Payment</button></form></div>}
 {canReturn&&<section className="card" id="record-return"><h2>Record a product return</h2>
 <p className="card-sub">Saleable returns go back into their original batch. The credit clears any open balance first. Any excess is shown as shop credit due.</p>
 {returnItems.length?<InvoiceReturnForm items={returnItems} outstanding={outstanding}/>:<p className="empty">No remaining items are eligible for a return credit.</p>}
 </section>}
 {(shopCreditDue>0||Number(inv.refunded_total)>0)&&<section className="card" id="record-refund"><h2>Was the return amount paid back to the shop?</h2>
  <p><b>{refundStatus}</b></p>
  <div className="metric-row"><span>Paid back to the shop</span><b>{money(inv.refunded_total)}</b></div>
  <div className="metric-row"><span>Still to pay back</span><b>{money(shopCreditDue)}</b></div>
  {shopCreditDue>0&&<details className="section-gap"><summary>{Number(inv.refunded_total)>0?'Record another refund':'Yes, record the amount I paid back'}</summary>
  <DepartmentForm action={recordShopRefund} key={String(inv.refunded_total)} submitLabel="Record refund">
   <input type="hidden" name="invoice_id" value={invoiceId}/><input type="hidden" name="request_id" value={randomUUID()}/>
   <label className="field">Refund amount<input name="amount" type="number" min="0.01" max={shopCreditDue} step="0.01" required/></label>
   <label className="field">Refund date<input name="refund_date" type="date" defaultValue={today} max={today} required/></label>
   <label className="field">Method<select name="method">{paymentMethods.filter(method=>method!=='COD').map(method=><option key={method}>{method}</option>)}</select></label>
   <label className="field">Reference<input name="reference" maxLength={120}/></label>
   <label className="field span-2">Note<input name="note" maxLength={500}/></label>
  </DepartmentForm>
  </details>}
 </section>}</div></div>
 <ShopRefundHistory refunds={refunds} canReverse={user.role==='ADMIN'}/></>;
}
