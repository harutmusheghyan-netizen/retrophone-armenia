import {test} from "node:test";
import assert from "node:assert/strict";
import {authorizeRequest} from "./http-authorization.mjs";
const roles=["manager","catalog","translation","news","images","quality_security"];
const auth=h=>roles.find(r=>h==="Bearer fixture-"+r)??null;
test("missing headers denied",()=>assert.equal(authorizeRequest({},auth).status,401));
test("invalid token denied",()=>assert.equal(authorizeRequest({headers:{authorization:"invalid"}},auth).status,401));
test("unknown role denied",()=>assert.equal(authorizeRequest({},()=>"unknown").status,401));
for(const role of roles){
 const req={headers:{authorization:"Bearer fixture-"+role}};
 test(role+" retains identity",()=>assert.deepEqual(authorizeRequest(req,auth),{status:200,role}));
 test(role+" manager boundary",()=>assert.equal(authorizeRequest(req,auth,{managerOnly:true}).status,role==="manager"?200:403));
}
