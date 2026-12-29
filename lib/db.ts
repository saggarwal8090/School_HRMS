import {PrismaClient} from "@prisma/client";
const globalForPrisma=globalThis as unknown as {prisma?: PrismaClient};
export const db=globalForPrisma.prisma??new PrismaClient();
if(process.env.NODE_ENV!=="production") globalForPrisma.prisma=db;

// A configuration safeguard only. Vercel Deployment Protection authenticates users.
export function checkPrivate(){
  if(process.env.VERCEL==="1" && process.env.PRIVATE_DEPLOYMENT_CONFIRMED!=="true"){
    throw Object.assign(new Error("Private deployment required"),{code:"HRMS_PRIVATE"});
  }
  if(!process.env.DATABASE_URL) throw Object.assign(new Error("Missing DATABASE_URL"),{code:"P1012"});
}
