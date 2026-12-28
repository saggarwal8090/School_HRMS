import {PrismaClient} from "@prisma/client";
import {readFile} from "node:fs/promises";
const filename=process.argv[2];
if(!filename||process.argv[3]!=="--confirm-empty-database"){
 console.error("Usage: npm run db:restore -- path-to-backup.json --confirm-empty-database");
 process.exit(1);
}
const db=new PrismaClient();
try{
 const p=JSON.parse(await readFile(filename,"utf8"));
 if(p.schemaVersion!==1)throw Error("Unsupported backup version");
 const pairs=[["employees","employee"],["revisions","salaryRevision"],["attendance","attendance"],["daily","dailyAttendance"],["advances","advance"],["payroll","payroll"],["recoveries","recovery"],["payments","payment"],["holidays","holiday"],["audit","audit"]];
 for(const [key] of pairs)if(!Array.isArray(p[key]))throw Error("Invalid backup: "+key);
 const employeeIds=new Set(p.employees.map(e=>e.id)),payrollIds=new Set(p.payroll.map(r=>r.id)),advanceIds=new Set(p.advances.map(a=>a.id));
 for(const key of ["revisions","attendance","daily","advances","payroll"])for(const r of p[key])if(!employeeIds.has(r.employeeId))throw Error("Missing employee relation");
 for(const pmt of p.payments)if(!payrollIds.has(pmt.payrollId)||!Number.isSafeInteger(pmt.amount)||pmt.amount<=0)throw Error("Invalid payment");
 for(const r of p.recoveries)if(!payrollIds.has(r.payrollId)||!advanceIds.has(r.advanceId)||!Number.isSafeInteger(r.amount)||r.amount<=0)throw Error("Invalid recovery");
 for(const a of p.advances)if(p.recoveries.filter(r=>r.advanceId===a.id).reduce((s,r)=>s+r.amount,0)>a.amount)throw Error("Invalid advance recovery balance");
 for(const r of p.payroll){const paid=p.payments.filter(x=>x.payrollId===r.id).reduce((s,x)=>s+x.amount,0);const recovered=p.recoveries.filter(x=>x.payrollId===r.id).reduce((s,x)=>s+x.amount,0);if(r.net<0||paid>r.net||(r.status==="Draft"?recovered!==0:recovered!==r.advanceDeduction))throw Error("Invalid payroll balance")}
 await db.$transaction(async t=>{
  for(const [,model] of pairs)if(await t[model].count())throw Error("Destination is not empty. Restore to a fresh PostgreSQL database only.");
  for(const [key,model] of pairs){const rows=p[key].map(r=>({...r,...(r.createdAt?{createdAt:new Date(r.createdAt)}:{})}));if(rows.length)await t[model].createMany({data:rows})}
  if(p.settings){const {id,...rest}=p.settings;await t.settings.upsert({where:{id:1},create:{...rest,id:1},update:rest})}
 },{isolationLevel:"Serializable",timeout:120000});
 console.log("Backup restored to empty database.");
}catch(e){console.error(e.message);process.exitCode=1}finally{await db.$disconnect()}
