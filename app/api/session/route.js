import {NextResponse} from "next/server.js";
import {configured,authorized,verifyPin,issueSession,cookieName,cookieOptions,duration} from "../../../lib/session.mjs";
export const dynamic="force-dynamic";
const attempts=new Map();
function reply(body,status=200){
 return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}})
}
export function GET(req){return reply({authenticated:authorized(req)})}
export async function POST(req){
 const host=req.headers.get("host"); const origin=req.headers.get("origin");
 if(!host || (origin!=="https://"+host && !(origin==="http://"+host && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host))))return reply({error:"Invalid origin."},403)
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"JSON required."},415)
 const body=await req.json().catch(()=>null)
 if(body?.logout===true){
  const res=reply({authenticated:false})
  res.cookies.set(cookieName,"",{...cookieOptions,maxAge:0})
  return res
 }
 if(!configured())return reply({error:"Admin PIN configuration is missing."},503)
 const key=req.headers.get("x-vercel-forwarded-for")?.split(",")[0]||"local"
 const now=Date.now()
 for(const [ip,v] of attempts)if(v.until<=now)attempts.delete(ip)
 const v=attempts.get(key)||{count:0,until:now+600000}
 if(v.count>=5)return reply({error:"Too many attempts. Try again in 10 minutes."},429)
 if(!verifyPin(body?.pin)){
  v.count++;attempts.set(key,v)
  return reply({error:"Incorrect PIN. Please try again."},401)
 }
 attempts.delete(key)
 const res=reply({authenticated:true})
 res.cookies.set(cookieName,issueSession(),{...cookieOptions,maxAge:duration})
 return res
}



