import {test} from "node:test";
import assert from "node:assert/strict";
import {authorize} from "./authorization.mjs";
const authenticate = h => ({"Bearer test-manager":"manager","Bearer test-translation":"translation"})[h] ?? null;
test("missing credential denied",()=>assert.equal(authorize({authenticate}).status,401));
test("invalid credential denied",()=>assert.equal(authorize({authenticate,header:"Bearer invalid"}).status,401));
test("translation cannot access manager endpoint",()=>assert.equal(authorize({authenticate,header:"Bearer test-translation",managerOnly:true}).status,403));
test("manager explicitly authenticated",()=>assert.deepEqual(authorize({authenticate,header:"Bearer test-manager",managerOnly:true}),{ok:true,role:"manager"}));
test("translation retains own role",()=>assert.deepEqual(authorize({authenticate,header:"Bearer test-translation"}),{ok:true,role:"translation"}));

test("unknown role denied",()=>assert.equal(authorize({authenticate:()=>"unknown"}).status,401));
for (const role of ["catalog","translation","news","images","quality_security"]) test(role+" denied manager access",()=>assert.equal(authorize({authenticate:()=>role,managerOnly:true}).status,403));
