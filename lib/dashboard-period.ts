export function dashboardPeriod(input:string|undefined,now=new Date(),custom?:{from?:string;to?:string}) {
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Karachi',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now);
 const part=(name:string)=>parts.find(p=>p.type===name)!.value;
 const today=`${part('year')}-${part('month')}-${part('day')}`;
 const monthStart=today.slice(0,7)+'-01';
 if(input==='custom'){
  const validDate=(value:unknown):value is string=>typeof value==='string'&&/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)&&
   Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  const {from,to}=custom??{};
  if(validDate(from)&&validDate(to)&&from<=to)return {period:'custom',from,to};
  return {period:'custom',from:monthStart,to:today,error:'Choose valid From and To dates in chronological order. Showing this month.'};
 }
 const labels:Record<string,string>={today:'Today',week:'This week',month:'This month',year:'This year',all:'All time'};
 const period=input&&Object.hasOwn(labels,input)?input:'month';
 const monday=new Date(today+'T00:00:00Z');monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
 const from=period==='all'?null:period==='today'?today:period==='week'?monday.toISOString().slice(0,10):period==='year'?today.slice(0,4)+'-01-01':monthStart;
 return {period,label:labels[period],from,to:today};
}
