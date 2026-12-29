import {authorized,denied} from "../../../lib/session.mjs";
import {databaseProblem} from "../../../lib/database-problem.mjs";
import {NextResponse} from "next/server";
import {db,checkDatabase} from "../../../lib/db";
import {calculatePayroll,daysInMonth,monthDates,money,salaryOn} from "../../../lib/payroll.mjs";
import {randomUUID} from "node:crypto";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const fail=(message)=>{throw Error(message)};
const str=(v,max=1000)=>String(v??"").trim().slice(0,max);
const required=(v,label)=>str(v)||fail(label+" is required");
const date=v=>{const s=String(v??"");if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail("Invalid date");return s};
const month=v=>{daysInMonth(v);return v};
const paise=v=>{const n=money(v);if(!Number.isSafeInteger(n)||n<0||n>2147483647)fail("Invalid money amount");return n};
const positive=v=>{const n=paise(v);if(!n)fail("Amount must be positive");return n};
const count=v=>{const n=Number(v??0);if(!Number.isFinite(n)||n<0||n>31)fail("Invalid attendance");return n};
const mode=v=>["Cash","UPI","Bank Transfer","Cheque","Other"].includes(v)?v:fail("Invalid payment mode");
const statuses=["Present","Absent","Half-day","Paid leave","Unpaid leave","Weekly off","Holiday"];
const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const currentMonth=()=>today().slice(0,7);
async function snapshot(t=db){
 const [employees,attendance,daily,advances,payroll,settings,holidays,audit]=await Promise.all([
 t.employee.findMany({include:{revisions:{orderBy:{effectiveDate:"asc"}}},orderBy:{name:"asc"}}),
 t.attendance.findMany(),t.dailyAttendance.findMany(),t.advance.findMany({include:{recoveries:true},orderBy:{date:"desc"}}),
 t.payroll.findMany({include:{payments:true,recoveries:true},orderBy:{month:"desc"}}),
 t.settings.upsert({where:{id:1},update:{},create:{id:1}}),t.holiday.findMany(),t.audit.findMany({orderBy:{createdAt:"desc"},take:100})]);
 return {employees,attendance,daily,advances,payroll,settings,holidays,audit};
}
const employeeFields=p=>({name:required(p.name,"Employee name"),phone:str(p.phone),email:str(p.email),address:str(p.address),department:required(p.department,"Department"),designation:required(p.designation,"Designation"),joiningDate:date(p.joiningDate),bankAccount:str(p.bankAccount),bankName:str(p.bankName),ifsc:str(p.ifsc),upi:str(p.upi),photo:str(p.photo,1000000),notes:str(p.notes)});
const eligible=(e,m)=>e.joiningDate<=monthDates(m).at(-1)&&(!e.leavingDate||e.leavingDate>=m+"-01");
const audit=(t,action,details)=>t.audit.create({data:{action,details:JSON.stringify(details)}});
async function payrollAction(t,p,finalize){
 const m=month(p.month),e=await t.employee.findUnique({where:{id:p.employeeId},include:{revisions:true}});
 if(!e||!eligible(e,m))fail("Employee not eligible for the month");
 const old=await t.payroll.findUnique({where:{employeeId_month:{employeeId:e.id,month:m}}});
 if(old&&old.status!=="Draft")fail("Finalized payroll cannot be changed"); if(finalize&&!old)fail("Save and review a draft before finalizing");
 const attendance=await t.attendance.findUnique({where:{employeeId_month:{employeeId:e.id,month:m}}});
 if(!attendance)fail("Save attendance before generating payroll");
 const daily=await t.dailyAttendance.findMany({where:{employeeId:e.id,date:{startsWith:m}}});
 const settings=await t.settings.upsert({where:{id:1},update:{},create:{id:1}});
 const advances=await t.advance.findMany({where:{employeeId:e.id,deductionMonth:{lte:m},date:{lte:monthDates(m).at(-1)}},include:{recoveries:true},orderBy:[{date:"asc"},{id:"asc"}]});
 const balances=advances.map(a=>({...a,balance:a.amount-a.recoveries.reduce((v,r)=>v+r.amount,0)}));
 const calc=calculatePayroll({employee:e,attendance,daily,month:m,settings,advanceBalance:balances.reduce((v,a)=>v+a.balance,0),bonus:paise(p.bonus??0),overtime:paise(p.overtime??0),allowance:paise(p.allowance??0),otherDeduction:paise(p.otherDeduction??0),recovery:p.recovery===""||p.recovery==null?null:paise(p.recovery)});
 if(finalize&&Object.keys(calc).some(k=>Math.abs(calc[k]-old[k])>0.000001))fail("Draft calculation changed. Save a fresh draft before finalizing"); const data={...calc,employeeName:e.name,employeeCode:e.code,department:e.department,designation:e.designation,status:finalize?"Finalized":"Draft"};
 const row=await t.payroll.upsert({where:{employeeId_month:{employeeId:e.id,month:m}},create:{employeeId:e.id,month:m,...data},update:data});
 if(finalize){
  let remaining=calc.advanceDeduction;
  for(const a of balances){const n=Math.min(remaining,a.balance);if(n>0){await t.recovery.create({data:{advanceId:a.id,payrollId:row.id,amount:n}});remaining-=n}}
 }
 await audit(t,finalize?"Finalize payroll":"Save payroll draft",{employee:e.code,month:m,net:calc.net});
 return row;
}
export async function GET(req){
 if(!authorized(req))return denied();
 try{checkDatabase();return NextResponse.json(await snapshot(),{headers:{"Cache-Control":"no-store"}})}catch(e){return NextResponse.json({error:databaseProblem(e)},{status:e.code==="HRMS_PRIVATE"?403:503,headers:{"Cache-Control":"no-store"}})}
}
export async function POST(req){
 if(!authorized(req))return denied();
 try{
 checkDatabase();
 const origin=req.headers.get("origin");
 if(origin&&new URL(origin).host!==req.headers.get("host"))fail("Cross-origin request rejected");
 if(!req.headers.get("content-type")?.includes("application/json"))fail("JSON request required");
 const {action,payload:p={}}=await req.json();
 const result=await db.$transaction(async t=>{ const execute=async()=>{
 switch(action){
 case "employee.create":{
  const fields=employeeFields(p),salary=positive(p.salary);
  return t.employee.create({data:{...fields,salary,code:"EMP-"+randomUUID().slice(0,8).toUpperCase()}})
 }
 case "employee.update":{
  const fields=employeeFields(p),e=await t.employee.findUniqueOrThrow({where:{id:p.id}});
  if(e.leavingDate&&fields.joiningDate>e.leavingDate)fail("Joining date is after leaving date");
  return t.employee.update({where:{id:p.id},data:fields});
 }
 case "employee.archive":{
  const e=await t.employee.findUniqueOrThrow({where:{id:p.id}});
  const leavingDate=p.active?null:date(p.leavingDate||today());
  if(leavingDate&&leavingDate<e.joiningDate)fail("Leaving cannot precede joining");
  return t.employee.update({where:{id:p.id},data:{active:Boolean(p.active),leavingDate}})
 }
 case "salary.revise":{
  const e=await t.employee.findUniqueOrThrow({where:{id:p.employeeId},include:{revisions:true}});
  const effectiveDate=date(p.effectiveDate),amount=positive(p.amount);
  if(effectiveDate<e.joiningDate)fail("Salary effective date precedes joining");
  if(e.revisions.some(r=>r.effectiveDate>=effectiveDate))fail("Enter revisions in chronological order");
  const previous=salaryOn(e,effectiveDate);
  const revision=await t.salaryRevision.create({data:{employeeId:e.id,previous,amount,effectiveDate,reason:required(p.reason,"Reason")}});
  await t.employee.update({where:{id:e.id},data:{salary:amount}});
  return revision
 }
 case "attendance.save":{
  const m=month(p.month),e=await t.employee.findUniqueOrThrow({where:{id:p.employeeId}});
  const payroll=await t.payroll.findUnique({where:{employeeId_month:{employeeId:e.id,month:m}}});
  if(payroll&&payroll.status!=="Draft")fail("Attendance is locked for finalized payroll");
  const eligibleDates=monthDates(m).filter(d=>d>=e.joiningDate&&(!e.leavingDate||d<=e.leavingDate));
  if(!eligibleDates.length)fail("No eligible days");
  const method=p.method==="daily"?"daily":"monthly";
  const counts={present:count(p.present),absent:count(p.absent),half:count(p.half),paidLeave:count(p.paidLeave),holidays:count(p.holidays),weeklyOff:count(p.weeklyOff),unpaidLeave:count(p.unpaidLeave)};
  if(method==="monthly"&&Object.values(counts).reduce((a,b)=>a+b,0)>eligibleDates.length)fail("Attendance exceeds eligible days");
  if(method==="daily"){
   const entries=p.entries??[];
   if(!Array.isArray(entries)||new Set(entries.map(x=>x.date)).size!==entries.length||entries.some(x=>!eligibleDates.includes(x.date)||!statuses.includes(x.status)))fail("Invalid daily attendance");
   await t.dailyAttendance.deleteMany({where:{employeeId:e.id,date:{startsWith:m}}});
   if(entries.length)await t.dailyAttendance.createMany({data:entries.map(x=>({employeeId:e.id,date:x.date,status:x.status}))});
  }
  const data={...counts,method,calculationDays:daysInMonth(m)};
  return t.attendance.upsert({where:{employeeId_month:{employeeId:e.id,month:m}},update:data,create:{...data,employeeId:e.id,month:m}})
 }
 case "advance.create":{
  const amount=positive(p.amount),d=date(p.date),m=month(p.deductionMonth);
  if(m<d.slice(0,7))fail("Deduction month precedes advance date");
  return t.advance.create({data:{employeeId:p.employeeId,amount,date:d,deductionMonth:m,mode:mode(p.mode),reference:str(p.reference),notes:str(p.notes)}})
 }
 case "payroll.draft":return payrollAction(t,p,false);
 case "payroll.finalize":return payrollAction(t,p,true);
 case "payroll.bulk":{
  const m=month(p.month),employees=await t.employee.findMany();
  const rows=[];
  for(const e of employees.filter(e=>eligible(e,m))){
   const existing=await t.payroll.findUnique({where:{employeeId_month:{employeeId:e.id,month:m}}});
   if(existing&&existing.status!=="Draft")continue; if(p.finalize&&!existing)continue;
   const att=await t.attendance.findUnique({where:{employeeId_month:{employeeId:e.id,month:m}}});
   if(!att)continue;
   const params=existing?{bonus:existing.bonus/100,overtime:existing.overtime/100,allowance:existing.allowance/100,otherDeduction:existing.otherDeduction/100,recovery:existing.advanceDeduction/100}:{};
   rows.push(await payrollAction(t,{...params,employeeId:e.id,month:m},Boolean(p.finalize)));
  }
  return rows
 }
 case "payroll.reopen":{
  const row=await t.payroll.findUniqueOrThrow({where:{id:p.id},include:{payments:true}});
  if(row.payments.length)fail("Paid payroll cannot be reopened; record a separate correction");
  const reason=required(p.reason,"Reopening reason");
  await t.recovery.deleteMany({where:{payrollId:row.id}});
  await audit(t,"Reopen payroll",{id:row.id,reason});
  return t.payroll.update({where:{id:row.id},data:{status:"Draft"}})
 }
 case "payment.create":{
  const row=await t.payroll.findUniqueOrThrow({where:{id:p.payrollId},include:{payments:true}});
  if(row.status==="Draft")fail("Finalize payroll first");
  const amount=positive(p.amount),paid=row.payments.reduce((v,r)=>v+r.amount,0),d=date(p.date),reference=str(p.reference),paymentMode=mode(p.mode);
  if(amount>row.net-paid)fail("Payment exceeds remaining balance");
  if(row.payments.some(x=>x.amount===amount&&x.date===d&&x.mode===paymentMode&&x.reference===reference))fail("Possible duplicate payment");
  const payment=await t.payment.create({data:{payrollId:row.id,amount,date:d,mode:paymentMode,reference,notes:str(p.notes)}});
  await t.payroll.update({where:{id:row.id},data:{status:paid+amount===row.net?"Paid":"Partially Paid"}});
  return payment;
 }
 case "settings.save":{
  const customDays=Number(p.customDays),halfWeight=Number(p.halfWeight);
  if(!Number.isInteger(customDays)||customDays<1||customDays>31||!Number.isFinite(halfWeight)||halfWeight<0||halfWeight>1||!["calendar","fixed30","custom"].includes(p.method))fail("Invalid payroll settings");
  const data={company:required(p.company,"Company name"),address:str(p.address),phone:str(p.phone),email:str(p.email),signatory:str(p.signatory),logo:str(p.logo,1000000),method:p.method,customDays,halfWeight,weeklyOff:str(p.weeklyOff),footer:str(p.footer)};
  return t.settings.upsert({where:{id:1},update:data,create:{...data,id:1}})
 }
 case "holiday.add":return t.holiday.create({data:{date:date(p.date),name:required(p.name,"Holiday name")}});
 case "holiday.delete":return t.holiday.delete({where:{id:p.id}});
 case "employees.import":{
  if(!Array.isArray(p.rows)||p.rows.length>250||!p.rows.length)fail("Import 1–250 employees at a time");
  const existing=await t.employee.findMany({select:{name:true,phone:true}});
  const keys=new Set(existing.map(e=>e.name.toLowerCase()+"|"+e.phone));
  const rows=p.rows.map(row=>{const fields=employeeFields(row),key=fields.name.toLowerCase()+"|"+fields.phone;if(keys.has(key))fail("Duplicate employee: "+fields.name);keys.add(key);return {...fields,salary:positive(row.salary),code:"EMP-"+randomUUID().slice(0,8).toUpperCase()}});
  return t.employee.createMany({data:rows})
 }
 default:fail("Unknown operation");
 }
 }; const result=await execute(); if(!["payroll.draft","payroll.finalize","payroll.bulk","payroll.reopen"].includes(action))await audit(t,action,{id:result?.id??null}); return result; },{isolationLevel:"Serializable",timeout:30000});

 return NextResponse.json({ok:true,result});
 }catch(e){const validation=e instanceof Error && e.name==="Error" && !e.code; return NextResponse.json({error:validation?e.message:databaseProblem(e)},{status:validation?400:503})}
}

