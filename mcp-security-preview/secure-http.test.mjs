import {test} from "node:test";
import assert from "node:assert/strict";
import {EventEmitter} from "node:events";
import {createSecureHandler} from "./secure-http.mjs";
async function run({role=null,managerOnly=true,method="POST",origin,throws=false}={}){
 let calls=[];
 const res=Object.assign(new EventEmitter(),{headers:{},setHeader(k,v){this.headers[k]=v},end(v){this.body=v;this.headersSent=true}});
 const handle=createSecureHandler({managerOnly,authenticate:()=>{if(throws)throw Error("fixture");return role},makeServer:r=>{calls.push(r);return {connect:async()=>{},close:async()=>{}}},Transport:class{async handleRequest(req,res){res.statusCode=200;res.end("{}")}}});
 await handle({method,headers:{host:"example.test",origin},body:{}},res);
 return {status:res.statusCode,calls,headers:res.headers};
}
test("unauthenticated never creates server",async()=>{const r=await run();assert.equal(r.status,401);assert.deepEqual(r.calls,[]);assert.ok(r.headers["WWW-Authenticate"])});
test("unknown role never creates server",async()=>{const r=await run({role:"unknown"});assert.equal(r.status,401);assert.deepEqual(r.calls,[])});
for(const role of ["catalog","translation","news","images","quality_security"]){
 test(role+" denied manager endpoint",async()=>{const r=await run({role});assert.equal(r.status,403);assert.deepEqual(r.calls,[])});
 test(role+" retains identity on agent endpoint",async()=>{const r=await run({role,managerOnly:false});assert.equal(r.status,200);assert.deepEqual(r.calls,[role])});
}
test("manager identity preserved",async()=>{const r=await run({role:"manager"});assert.equal(r.status,200);assert.deepEqual(r.calls,["manager"])});
test("foreign origin rejected",async()=>{const r=await run({role:"manager",origin:"https://other.test"});assert.equal(r.status,403);assert.deepEqual(r.calls,[])});
test("GET rejected",async()=>{const r=await run({role:"manager",method:"GET"});assert.equal(r.status,405);assert.deepEqual(r.calls,[])});
test("authenticator failure fails closed",async()=>{const r=await run({throws:true});assert.equal(r.status,500);assert.deepEqual(r.calls,[])});
