import test from "node:test";
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {authorized,issueSession,verifyPin} from "../lib/session.mjs";
test("Admin gate fails closed and rejects forged or expired sessions",()=>{
 process.env.HRMS_ADMIN_PIN="012345678901";
 process.env.HRMS_SESSION_KEY=randomBytes(32).toString("hex");
 const req=value=>({cookies:{get:()=>({value})}});
 assert.equal(verifyPin("1234"),false);
 assert.equal(verifyPin(process.env.HRMS_ADMIN_PIN),true);
 const token=issueSession();
 assert.equal(authorized(req(token)),true);
 assert.equal(authorized(req("")),false);
 assert.equal(authorized(req(token.slice(0,-1)+(token.endsWith("a")?"b":"a"))),false);
 const original=Date.now;
 try {Date.now=()=>original()+9*3600000;assert.equal(authorized(req(token)),false)}finally{Date.now=original}
 delete process.env.HRMS_SESSION_KEY;
 assert.equal(authorized(req(token)),false);
});
