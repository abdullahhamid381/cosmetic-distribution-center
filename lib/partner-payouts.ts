import {businessReport,reportFilters} from './report-data';
import {query} from './db';
import {partnerProfitShares,reportRoi} from './report-roi';

export async function partnerProfitBalances(read:typeof query=query){
 const data=await businessReport(reportFilters({}),read);
 const roi=reportRoi({sales:data.profitSales,gross:data.gross,expenses:data.expenses,pending:data.profitPending,
  brokerFull:data.brokerCommission.allocation,brokerReleased:data.brokerCommission.earned});
 const totals=await read<{partner:number;paid:string}>('SELECT partner,SUM(amount) AS paid FROM partner_profit_payouts GROUP BY partner');
 const projected=partnerProfitShares(roi.expectedProfit);
 const balances=partnerProfitShares(roi.receivedProfit).map((share,index)=>{
  const paid=Number(totals.find(row=>row.partner===share.partner)?.paid??0);
  const balance=(Math.round(share.amount*100)-Math.round(paid*100))/100;
  return {...share,paid,balance,projected:projected[index].amount};
 });
 return {roi,balances};
}
