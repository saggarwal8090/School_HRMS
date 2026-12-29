import {PrismaClient} from "@prisma/client";
const globalForPrisma=globalThis as unknown as {prisma?: PrismaClient};
export const db=globalForPrisma.prisma??new PrismaClient();
if(process.env.NODE_ENV!=="production") globalForPrisma.prisma=db;

export function checkDatabase(){
 if(!process.env.DATABASE_URL) throw Object.assign(new Error("Missing DATABASE_URL"),{code:"P1012"});
}
