import test from "node:test";
import assert from "node:assert/strict";
import {databaseProblem} from "../lib/database-problem.mjs";
test("Prisma initialization errors identify unreachable hosts without exposing secrets",()=>{
  assert.match(databaseProblem({message:"\nCan't reach database server at secret"}),/P1001/);
  assert.doesNotMatch(databaseProblem({message:"secret"}),/secret/);
});
test("schema errors, configuration and password failures are distinguished",()=>{
  for(const code of ["P1000","P1012","P2021","P2022","P1010"]){
    assert.ok(databaseProblem({errorCode:code}).includes(code));
  }
});
