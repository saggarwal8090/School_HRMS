import {createHmac, timingSafeEqual,randomBytes} from "node:crypto";
export const duration=8*60*60;
export const cookieName=process.env.NODE_ENV==="production"?"__Host-hrms":"hrms";
export const cookieOptions={httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"strict",path:"/"};
export function configured(){
 return /^\d{12}$/.test(process.env.HRMS_ADMIN_PIN||"") && /^[a-f0-9]{64}$/.test(process.env.HRMS_SESSION_KEY||"");
}
function sign(data){
 return createHmac("sha256",process.env.HRMS_SESSION_KEY).update(process.env.HRMS_ADMIN_PIN+"."+data).digest("hex")
}
function equal(a,b){
 const left=Buffer.from(a),right=Buffer.from(b);
 return left.length===right.length && timingSafeEqual(left,right)
}
export function verifyPin(pin){
 return configured() && typeof pin==="string" && /^\d{12}$/.test(pin) && equal(process.env.HRMS_ADMIN_PIN,pin)
}
export function issueSession(){
 const body=(Date.now()+duration*1000)+"."+randomBytes(16).toString("hex")
 return body+"."+sign(body)
}
export function authorized(request){
 if(!configured())return false
 const token=request.cookies.get(cookieName)?.value||""
 if(!/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token))return false
 const [expires,nonce,sig]=token.split(".")
 return Number(expires)>Date.now() && equal(sign(expires+"."+nonce),sig)
}
export function denied(){
 return Response.json({error:"Unlock the HRMS with your admin PIN."},{status:401,headers:{"Cache-Control":"private, no-store"}})
}

