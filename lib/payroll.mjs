export const daysInMonth = month => {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw Error("Choose a valid month");
  const [y,m] = month.split("-").map(Number);
  return new Date(Date.UTC(y,m,0)).getUTCDate();
};
export const monthDates = month => Array.from({length:daysInMonth(month)},(_,i)=>month+"-"+String(i+1).padStart(2,"0"));
export const money = n => { const s=String(n??"").trim(); if(!/^\d+(?:\.\d{1,2})?$/.test(s))return NaN; const [whole,fraction=""]=s.split(".");return Number(whole)*100+Number(fraction.padEnd(2,"0")); };
export const amount = n => n/100;
export const salaryOn = (employee, date) => {
  const revisions = [...employee.revisions].sort((a,b)=>a.effectiveDate.localeCompare(b.effectiveDate));
  return revisions.filter(r=>r.effectiveDate<=date).at(-1)?.amount ?? revisions[0]?.previous ?? employee.salary;
};
export const summarizeDaily = (daily, month, employee) => {
  const counts = {present:0,absent:0,half:0,paidLeave:0,holidays:0,weeklyOff:0,unpaidLeave:0};
  const keys = {Present:"present",Absent:"absent","Half-day":"half","Paid leave":"paidLeave",Holiday:"holidays","Weekly off":"weeklyOff","Unpaid leave":"unpaidLeave"};
  for(const entry of daily) if(entry.date.startsWith(month)&&entry.date>=employee.joiningDate&&(!employee.leavingDate||entry.date<=employee.leavingDate)&&keys[entry.status]) counts[keys[entry.status]]++;
  return counts;
};
export function calculatePayroll({employee, attendance, daily=[], month, settings, advanceBalance=0, bonus=0, overtime=0, allowance=0, otherDeduction=0, recovery=null}) {
  const dates=monthDates(month), eligible=dates.filter(d=>d>=employee.joiningDate&&(!employee.leavingDate||d<=employee.leavingDate));
  if (!eligible.length) throw Error("Employee is not eligible in this month");
  const divisor=settings.method==="fixed30"?30:settings.method==="custom"?settings.customDays:dates.length;
  if (!Number.isInteger(divisor)||divisor<1||divisor>31) throw Error("Invalid salary calculation days");
  const isDaily=attendance.method==="daily";
  const summary=isDaily?summarizeDaily(daily,month,employee):attendance;
  const keys=["present","absent","half","paidLeave","holidays","weeklyOff","unpaidLeave"];
  for(const k of keys) if(!Number.isFinite(summary[k])||summary[k]<0) throw Error("Invalid attendance values");
  const total=keys.reduce((s,k)=>s+summary[k],0);
  if(total>eligible.length) throw Error("Attendance exceeds eligible calendar days");
  const halfWeight=settings.halfWeight??0.5;
  const weights={Present:1,"Half-day":halfWeight,"Paid leave":1,Holiday:1,"Weekly off":settings.method==="custom"?0:1};
  const payable=summary.present+summary.half*halfWeight+summary.paidLeave+summary.holidays+(settings.method==="custom"?0:summary.weeklyOff);
  const hasRevision=eligible.some(d=>salaryOn(employee,d)!==salaryOn(employee,eligible[0]));
  if(hasRevision&&!isDaily) throw Error("Mid-month salary changes require daily attendance for accurate calculation");
  let earned=0;
  if(isDaily) {
    const unique=new Map(daily.map(d=>[d.date,d.status]));
    earned=eligible.reduce((s,d)=>s+salaryOn(employee,d)*(weights[unique.get(d)]??0)/divisor,0);
    if(payable>divisor) earned*=divisor/payable;
  } else earned=salaryOn(employee,eligible[0])*Math.min(payable,divisor)/divisor;
  earned=Math.round(earned);
  if([bonus,overtime,allowance,otherDeduction,advanceBalance].some(v=>!Number.isSafeInteger(v)||v<0)) throw Error("Invalid monetary amount");
  const gross=earned+bonus+overtime+allowance;
  if(otherDeduction>gross) throw Error("Other deductions exceed gross salary");
  const advanceDeduction=Math.min(advanceBalance,gross-otherDeduction,recovery===null?advanceBalance:Math.max(0,recovery));
  return {salary:salaryOn(employee,eligible.at(-1)),calculationDays:divisor,payableDays:Math.min(payable,divisor),present:summary.present,absent:summary.absent,half:summary.half,paidLeave:summary.paidLeave,earned,bonus,overtime,allowance,otherDeduction,advanceDeduction,net:gross-otherDeduction-advanceDeduction};
}

