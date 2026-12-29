import {authorized,denied} from "../../../lib/session.mjs";
import {databaseProblem} from "../../../lib/database-problem.mjs";
import {db,checkDatabase} from "../../../lib/db";
import {summarizeDaily} from "../../../lib/payroll.mjs";
import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rupees=n=>Number((n/100).toFixed(2));
const fmt=n=>new Intl.NumberFormat("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}).format(rupees(n));
const paid=r=>r.payments.reduce((s,p)=>s+p.amount,0);
const recover=a=>a.recoveries.reduce((s,p)=>s+p.amount,0);
const respond=(bytes,type,name)=>new Response(bytes,{headers:{"Content-Type":type,"Content-Disposition":'attachment; filename="'+name+'"',"Cache-Control":"no-store"}});
function csvCell(v){let s=String(v??"");if(/^[=+@-]/.test(s)&&typeof v!=="number")s="'"+s;return '"'+s.replaceAll('"','""')+'"'}
const titleFor={payroll:"Salary sheet",employees:"Employee directory",advances:"Advance ledger",payments:"Salary payment report",attendance:"Attendance report",revisions:"Salary revisions",pending:"Pending salary report",departments:"Department payroll report"};
function words(n){const ones=["","One","Two","Three","Four","Five","Six","Seven","Eight","Nine","Ten","Eleven","Twelve","Thirteen","Fourteen","Fifteen","Sixteen","Seventeen","Eighteen","Nineteen"];const tens=["","","Twenty","Thirty","Forty","Fifty","Sixty","Seventy","Eighty","Ninety"];if(n<20)return ones[n];if(n<100)return tens[Math.floor(n/10)]+" "+ones[n%10];if(n<1000)return ones[Math.floor(n/100)]+" Hundred "+words(n%100);for(const [size,label] of [[10000000,"Crore"],[100000,"Lakh"],[1000,"Thousand"]])if(n>=size)return words(Math.floor(n/size))+" "+label+" "+words(n%size);return ""}
function pdfBytes(doc,fill){return new Promise((resolve,reject)=>{const chunks=[];doc.on("data",c=>chunks.push(c));doc.on("end",()=>resolve(Buffer.concat(chunks)));doc.on("error",reject);fill(doc);doc.end()})}
export async function GET(req){
 if(!authorized(req))return denied();
 try{
 checkDatabase();
 const url=new URL(req.url),type=url.searchParams.get("type")||"payroll",format=url.searchParams.get("format")||"xlsx",month=url.searchParams.get("month")||new Date().toISOString().slice(0,7),id=url.searchParams.get("id");
 if(!/^\d{4}(-(?:0[1-9]|1[0-2]))?$/.test(month))throw Error("Invalid report period");
 const settings=await db.settings.findUnique({where:{id:1}})||{company:"School HRMS",address:"",signatory:"",footer:""};
 if(type==="backup"){
  const [employees,revisions,attendance,daily,advances,recoveries,payroll,payments,holidays,audit]=await Promise.all([db.employee.findMany(),db.salaryRevision.findMany(),db.attendance.findMany(),db.dailyAttendance.findMany(),db.advance.findMany(),db.recovery.findMany(),db.payroll.findMany(),db.payment.findMany(),db.holiday.findMany(),db.audit.findMany()]);
  return respond(JSON.stringify({schemaVersion:1,exportedAt:new Date().toISOString(),employees,revisions,attendance,daily,advances,recoveries,payroll,payments,settings,holidays,audit},null,2),"application/json","hrms-backup.json")
 }
 if(type==="slip"||type==="receipt"){
  const payment=type==="receipt"?await db.payment.findUnique({where:{id},include:{payroll:{include:{payments:true}}}}):null;
  const r=type==="receipt"?payment?.payroll:await db.payroll.findUnique({where:{id},include:{payments:true}});
  if(!r)throw Error("Record not found");
  const doc=new PDFDocument({size:"A4",margin:45});
  const bytes=await pdfBytes(doc,d=>{
   d.fillColor("#173052").fontSize(24).text(settings.company,{align:"center"}).fontSize(10).fillColor("#52617a").text(settings.address,{align:"center"}).moveDown(1.5);
   d.fillColor("#173052").fontSize(18).text(type==="slip"?"SALARY SLIP":"SALARY PAYMENT RECEIPT",{align:"center"}).moveDown(.5);
   d.fontSize(11).fillColor("#222").text("Period: "+r.month+"     Employee ID: "+r.employeeCode).text("Employee: "+r.employeeName).text("Department: "+r.department+"     Designation: "+r.designation).text("Status: "+r.status).moveDown();
   const rows=type==="receipt"?[["Payment date",payment.date],["Payment mode",payment.mode],["Reference",payment.reference||"-"],["Payment amount","INR "+fmt(payment.amount)],["Remaining balance","INR "+fmt(r.net-paid(r))]]:[["Fixed monthly salary","INR "+fmt(r.salary)],["Calculation days",r.calculationDays],["Present days",r.present],["Half-days",r.half],["Payable days",r.payableDays],["Earned salary","INR "+fmt(r.earned)],["Bonus","INR "+fmt(r.bonus)],["Overtime","INR "+fmt(r.overtime)],["Allowances","INR "+fmt(r.allowance)],["Advance recovery","INR "+fmt(r.advanceDeduction)],["Other deductions","INR "+fmt(r.otherDeduction)],["Net payable salary","INR "+fmt(r.net)],["Salary paid","INR "+fmt(paid(r))],["Pending balance","INR "+fmt(r.net-paid(r))]];
   rows.forEach(([label,value],i)=>{const y=d.y;if(i%2===0)d.rect(45,y-3,505,22).fill("#eef3fa");d.fillColor("#222").fontSize(10).text(label,55,y,{continued:false,width:280});d.text(String(value),335,y,{width:200,align:"right"});d.y=y+23});
   const n=type==="receipt"?payment.amount:r.net;d.moveDown().fontSize(10).text("Amount in words: "+(words(Math.floor(n/100)).trim()||"Zero")+" Rupees"+(n%100?" and "+words(n%100).trim()+" Paise":"")+" Only").moveDown(2).text("Authorized signature: "+settings.signatory+"                          Employee signature: __________________").moveDown(1).fillColor("#52617a").text(settings.footer,{align:"center"});
  });
  return respond(bytes,"application/pdf",type+"-"+r.employeeCode+"-"+r.month+".pdf")
 }
 let headers=[],rows=[],moneyColumns=[];
 if(["payroll","pending","departments"].includes(type)){
  let list=await db.payroll.findMany({where:{month:{startsWith:month}},include:{payments:true},orderBy:[{month:"asc"},{employeeName:"asc"}]});
  if(type==="pending")list=list.filter(r=>r.net>paid(r));
  if(type==="departments"){headers=["Department","Net salary (INR)"];const groups={};for(const r of list)groups[r.department]=(groups[r.department]??0)+r.net;rows=Object.entries(groups).map(([k,v])=>[k,rupees(v)]);moneyColumns=[1]}
  else {headers=["S.No.","Period","Employee ID","Employee Name","Department","Designation","Fixed Salary","Calculation Days","Present","Absent","Half-days","Paid leave","Payable days","Per-day Salary","Earned Salary","Bonus","Overtime","Allowances","Advance Deduction","Other Deductions","Net Payable","Amount Paid","Pending Amount","Status","Signature"];rows=list.map((r,i)=>[i+1,r.month,r.employeeCode,r.employeeName,r.department,r.designation,rupees(r.salary),r.calculationDays,r.present,r.absent,r.half,r.paidLeave,r.payableDays,rupees(r.salary/r.calculationDays),rupees(r.earned),rupees(r.bonus),rupees(r.overtime),rupees(r.allowance),rupees(r.advanceDeduction),rupees(r.otherDeduction),rupees(r.net),rupees(paid(r)),rupees(r.net-paid(r)),r.status,""]);moneyColumns=[6,13,14,15,16,17,18,19,20,21,22]}
 }else if(type==="employees"){headers=["Employee ID","Name","Mobile","Department","Designation","Joining Date","Salary (INR)","Status"];rows=(await db.employee.findMany({orderBy:{name:"asc"}})).map(e=>[e.code,e.name,e.phone,e.department,e.designation,e.joiningDate,rupees(e.salary),e.active?"Active":"Inactive"]);moneyColumns=[6]}
 else if(type==="advances"){headers=["Employee","Date","Deduction month","Amount (INR)","Recovered","Outstanding","Mode","Reference"];rows=(await db.advance.findMany({where:{date:{startsWith:month}},include:{employee:true,recoveries:true}})).map(a=>[a.employee.name,a.date,a.deductionMonth,rupees(a.amount),rupees(recover(a)),rupees(a.amount-recover(a)),a.mode,a.reference]);moneyColumns=[3,4,5]}
 else if(type==="payments"){headers=["Employee","Payroll month","Date","Amount (INR)","Mode","Reference"];rows=(await db.payment.findMany({where:{payroll:{month:{startsWith:month}}},include:{payroll:true}})).map(p=>[p.payroll.employeeName,p.payroll.month,p.date,rupees(p.amount),p.mode,p.reference]);moneyColumns=[3]}
 else if(type==="attendance"){headers=["Employee","Period","Method","Present","Absent","Half-days","Paid leave","Holiday","Weekly off","Unpaid leave"];const list=await db.attendance.findMany({where:{month:{startsWith:month}},include:{employee:{include:{daily:true}}}});rows=list.map(a=>{const s=a.method==="daily"?summarizeDaily(a.employee.daily,a.month,a.employee):a;return[a.employee.name,a.month,a.method,s.present,s.absent,s.half,s.paidLeave,s.holidays,s.weeklyOff,s.unpaidLeave]})}
 else if(type==="revisions"){headers=["Employee","Effective date","Previous salary","New salary","Reason"];rows=(await db.salaryRevision.findMany({where:{effectiveDate:{startsWith:month}},include:{employee:true}})).map(r=>[r.employee.name,r.effectiveDate,rupees(r.previous),rupees(r.amount),r.reason]);moneyColumns=[2,3]}
 else throw Error("Unknown report type");
 const filename=type+"-"+month;
 if(format==="csv")return respond("\uFEFF"+[headers,...rows].map(r=>r.map(csvCell).join(",")).join("\r\n"),"text/csv;charset=utf-8",filename+".csv");
 if(format==="xlsx"){const book=new ExcelJS.Workbook(),sheet=book.addWorksheet(titleFor[type].slice(0,31));sheet.addRow([settings.company+" | "+titleFor[type]+" | "+month]);sheet.mergeCells(1,1,1,headers.length);sheet.getRow(1).font={bold:true,size:15,color:{argb:"FF173052"}};sheet.addRow(headers);sheet.getRow(2).eachCell(c=>{c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF173052"}};c.font={bold:true,color:{argb:"FFFFFFFF"}};c.alignment={wrapText:true}});for(const row of rows)sheet.addRow(row);sheet.columns.forEach((c,i)=>{c.width=Math.max(12,Math.min(28,headers[i].length+4,...rows.map(r=>String(r[i]??"").length+2)));if(moneyColumns.includes(i))c.numFmt='"INR " #,##0.00'});sheet.views=[{state:"frozen",ySplit:2}];sheet.autoFilter={from:{row:2,column:1},to:{row:2,column:headers.length}};if(rows.length&&moneyColumns.length){const total=sheet.addRow(["Grand total"]);for(const i of moneyColumns)if(!(type==="payroll"||type==="pending")||i!==13){const col=sheet.getColumn(i+1).letter;total.getCell(i+1).value={formula:"SUM("+col+"3:"+col+(rows.length+2)+")",result:rows.reduce((s,r)=>s+Number(r[i]||0),0)}}total.font={bold:true};}return respond(await book.xlsx.writeBuffer(),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",filename+".xlsx")}
 if(format==="pdf"){
  const doc=new PDFDocument({size:"A4",layout:"landscape",margin:24});
  const bytes=await pdfBytes(doc,d=>{
    const groups=headers.length>12?[headers.map((_,i)=>i).slice(0,13),[2,3,...headers.map((_,i)=>i).slice(13)]]:[headers.map((_,i)=>i)];
    for(let g=0;g<groups.length;g++){
     if(g)d.addPage();
     const indices=groups[g],w=(d.page.width-48)/indices.length;
     function head(){d.fillColor("#173052").fontSize(17).text(settings.company);d.fontSize(11).text(titleFor[type]+" | "+month+" | "+new Date().toISOString().slice(0,10)).moveDown(.5);const y=d.y;d.rect(24,y,w*indices.length,30).fill("#173052");indices.forEach((i,j)=>d.fontSize(8).fillColor("white").text(headers[i],26+j*w,y+4,{width:w-4,height:27}));d.y=y+32}
     head();for(let j=0;j<rows.length;j++){if(d.y+27>d.page.height-24){d.addPage();head()}const y=d.y;if(j%2===0)d.rect(24,y,w*indices.length,25).fill("#eef3fa");indices.forEach((i,k)=>d.fontSize(8).fillColor("#222").text(String(rows[j][i]??""),26+k*w,y+3,{width:w-4,height:23,ellipsis:true}));d.y=y+26}
    }
  });
  return respond(bytes,"application/pdf",filename+".pdf")
 }
 throw Error("Unsupported export format");
 }catch(e){return new Response(e.code==="HRMS_PRIVATE"||e.code==="P1012"||e.name?.startsWith("Prisma")?databaseProblem(e):"Unable to export this report.",{status:400})}
}
