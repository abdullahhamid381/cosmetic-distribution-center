import {query} from './db';

export const shopRefundMovements=`
 SELECT id,invoice_id,refund_date AS transaction_date,created_at,method,reference,note,created_by,-amount AS signed_amount,
  'shop_refund'::text AS kind
 FROM shop_refunds
 UNION ALL
 SELECT id,invoice_id,(reversed_at AT TIME ZONE 'Asia/Karachi')::date,reversed_at,method,reference,reversal_reason,reversed_by,amount,
  'shop_refund_reversal'::text
 FROM shop_refunds WHERE reversed_at IS NOT NULL`;

export function shopRefundHistory(scope:{invoiceId?:number;shopId?:number;from?:string;to?:string}={}){
 return query(`SELECT r.id,r.invoice_id,r.amount,r.method,r.reference,r.note,r.reversed_at,r.reversal_reason,
  to_char(r.refund_date,'YYYY-MM-DD') AS refund_date,
  to_char(r.created_at AT TIME ZONE 'Asia/Karachi','YYYY-MM-DD HH24:MI') AS recorded_at,
  i.invoice_no,s.shop_name,u.full_name AS recorded_by
  FROM shop_refunds r JOIN invoices i ON i.id=r.invoice_id JOIN shops s ON s.id=i.shop_id
  LEFT JOIN users u ON u.id=r.created_by
  WHERE ($1::bigint IS NULL OR r.invoice_id=$1) AND ($2::bigint IS NULL OR i.shop_id=$2)
    AND ($3::date IS NULL OR r.refund_date >= $3) AND ($4::date IS NULL OR r.refund_date <= $4)
  ORDER BY r.refund_date DESC,r.id DESC
  LIMIT 100`,[scope.invoiceId??null,scope.shopId??null,scope.from||null,scope.to||null]);
}
