"""Role-isolated MCP probe. Read-only; no generator or production writes."""
import json
import os
import re
import urllib.request
import urllib.error

ENDPOINT = "https://retrophone-mcp.vercel.app/agent-mcp"
VERSIONS = {"2025-03-26", "2025-06-18", "2025-11-25"}
SCOPE = {"project_policy"}
MAX_RESPONSE = 256 * 1024

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

def make_transport(key, bypass=None):
    if not isinstance(key,str) or not re.fullmatch(r"[A-Za-z0-9_-]{43,128}",key):
        raise ValueError("Missing or invalid dedicated images credential")
    if bypass is not None and (not isinstance(bypass,str) or not bypass or any(c in bypass for c in "\r\n")):
        raise ValueError("Invalid outer protection credential")
    opener=urllib.request.build_opener(NoRedirect())
    def send(body,version=None):
        headers={"Authorization":"Bearer "+key,"Content-Type":"application/json","Accept":"application/json, text/event-stream"}
        if bypass:headers["x-vercel-protection-bypass"]=bypass
        if version:headers["MCP-Protocol-Version"]=version
        req=urllib.request.Request(ENDPOINT,data=json.dumps(body).encode(),method="POST",headers=headers)
        try:
            with opener.open(req,timeout=20) as r:
                if r.status in (202,204) and "id" not in body:return None
                if r.status!=200 or r.headers.get_content_type()!="application/json":
                    raise RuntimeError("Unexpected MCP HTTP response")
                raw=r.read(MAX_RESPONSE+1)
        except urllib.error.HTTPError as e:
            raise RuntimeError("MCP HTTP "+str(e.code)) from None
        if len(raw)>MAX_RESPONSE:raise RuntimeError("MCP response too large")
        return json.loads(raw)
    return send

def rpc(send,i,method,params,version=None):
    response=send({"jsonrpc":"2.0","id":i,"method":method,"params":params},version)
    if not isinstance(response,dict) or response.get("jsonrpc")!="2.0" or response.get("id")!=i or "error" in response or not isinstance(response.get("result"),dict):
        raise RuntimeError("MCP request rejected")
    return response["result"]

def probe(send):
    init=rpc(send,1,"initialize",{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"retrophone-image-agent","version":"2.4"}})
    v=init.get("protocolVersion")
    if v not in VERSIONS:raise RuntimeError("Unsupported protocol version")
    if send({"jsonrpc":"2.0","method":"notifications/initialized"},v) is not None:raise RuntimeError("Unexpected notification response")
    listing=rpc(send,2,"tools/list",{},v)
    tools=listing.get("tools")
    if not isinstance(tools,list) or listing.get("nextCursor") or len(tools)!=1 or {t.get("name") for t in tools}!=SCOPE:
        raise RuntimeError("Role scope differs from expected images policy")
    call=rpc(send,3,"tools/call",{"name":"project_policy","arguments":{}},v)
    if call.get("isError") is True:raise RuntimeError("Policy call failed")
    structured=call.get("structuredContent")
    if not isinstance(structured,dict):
        parts=call.get("content",[])
        if len(parts)!=1 or parts[0].get("type")!="text":raise RuntimeError("Unexpected policy result")
        structured=json.loads(parts[0]["text"])
    if structured.get("mode")!="read-only" or structured.get("productionWrites") is not False:
        raise RuntimeError("Read-only policy not confirmed")
    return {"status":"connected","role_scope":"images","protocol":v,"tools":["project_policy"],"production_writes":0}

def main():
    key=os.environ.get("RETRO_MCP_IMAGES_TOKEN","")
    if not key:
        print(json.dumps({"status":"blocked","reason":"Dedicated images credential is not configured","production_writes":0}))
        return 2
    try:
        result=probe(make_transport(key,os.environ.get("RETRO_MCP_VERCEL_BYPASS") or None))
    except (ValueError,RuntimeError,OSError,TypeError,KeyError) as exc:
        # Do not print raw errors or bodies that might contain credentials.
        print(json.dumps({"status":"failed","error_type":type(exc).__name__,"production_writes":0}))
        return 1
    print(json.dumps(result))
    return 0
if __name__=="__main__":raise SystemExit(main())
