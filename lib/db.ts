import {PrismaClient} from "@prisma/client";
const globalForPrisma=globalThis as unknown as {prisma?: PrismaClient};
export const db=globalForPrisma.prisma??new PrismaClient();
if(process.env.NODE_ENV!=="production") globalForPrisma.prisma=db;
export function checkPrivate(){
 if(process.env.VERCEL && process.env.PRIVATE_DEPLOYMENT_CONFIRMED!=="true")
  throw new Error("Deployment locked. Enable Vercel protection for all deployments and set PRIVATE_DEPLOYMENT_CONFIRMED=true.");
}
