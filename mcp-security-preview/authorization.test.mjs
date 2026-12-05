import {test} from "node:test";
import assert from "node:assert/strict";
import {authorize} from "./authorization.mjs";
const authenticate = h => ({"Bearer test-manager":"manager","Bearer test-translation":"translation"})[h] ?? null;
test("missing credential denied",()=>assert.equal(authorize({authenticate}).status,401));
test("invalid credential denied",()=>assert.equal(authorize({authenticate,header:"Bearer invalid"}).status,401));
test("translation cannot access manager endpoint",()=>assert.equal(authorize({authenticate,header:"Bearer test-translation",managerOnly:true}).status,403));
test("manager explicitly authenticated",()=>assert.deepEqual(authorize({authenticate,header:"Bearer test-manager",managerOnly:true}),{ok:true,role:"manager"}));
test("translation retains own role",()=>assert.deepEqual(authorize({authenticate,header:"Bearer test-translation"}),{ok:true,role:"translation"}));
