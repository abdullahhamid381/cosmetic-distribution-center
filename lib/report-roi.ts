export function reportRoi(input:{sales:number;gross:number;expenses:number;pending:number;brokerFull:number;brokerReleased:number}){
 const cents=(n:number)=>Math.round(n*100);
 const productCost=Math.max(0,cents(input.sales)-cents(input.gross));
 const investment=productCost+cents(input.expenses);
 const expected=cents(input.gross)-cents(input.expenses)-cents(input.brokerFull);
 const received=cents(input.gross)-cents(input.expenses)-cents(input.pending)-cents(input.brokerReleased);
 const roi=(profit:number)=>investment>0?Math.round(profit/investment*10000)/100:null;
 return {productCost:productCost/100,investment:investment/100,expectedProfit:expected/100,receivedProfit:received/100,expectedRoi:roi(expected),receivedRoi:roi(received)};
}
export function roiLabel(value:number|null){return value===null?'N/A':value.toFixed(2)+'%';}

export function partnerProfitShares(netProfit:number){
 const cents=Math.max(0,Math.round(netProfit*100));
 const shares=[55,35,10].map((percent,index)=>{
  const exact=cents*percent;
  return {partner:index+1,percent,cents:Math.floor(exact/100),remainder:exact%100};
 });
 const unallocated=cents-shares.reduce((total,share)=>total+share.cents,0);
 const ranked=[...shares].sort((a,b)=>b.remainder-a.remainder);
 for(const share of ranked.slice(0,unallocated))share.cents++;
 return shares.map(({partner,percent,cents})=>({partner,percent,amount:cents/100}));
}
