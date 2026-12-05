import unittest
from mcp_image_agent_client import probe,make_transport
def fake(scope="project_policy",writes=False,version="2025-03-26",error=False):
    def send(body,v=None):
        m=body["method"]
        if m=="notifications/initialized":return None
        result={"initialize":{"protocolVersion":version},"tools/list":{"tools":[{"name":scope}]},"tools/call":{"isError":error,"structuredContent":{"mode":"read-only","productionWrites":writes}}}[m]
        return {"jsonrpc":"2.0","id":body["id"],"result":result}
    return send
class MCPClientTests(unittest.TestCase):
    def test_role_probe(self):
        self.assertEqual(probe(fake())["status"],"connected")
    def test_wrong_scope(self):
        with self.assertRaises(RuntimeError):probe(fake(scope="manager_overview"))
    def test_writes_rejected(self):
        with self.assertRaises(RuntimeError):probe(fake(writes=True))
    def test_unknown_version(self):
        with self.assertRaises(RuntimeError):probe(fake(version="unknown"))
    def test_tool_error(self):
        with self.assertRaises(RuntimeError):probe(fake(error=True))
    def test_bad_token(self):
        with self.assertRaises(ValueError):make_transport("")
    def test_header_injection(self):
        with self.assertRaises(ValueError):make_transport("A"*43,"bad\r\nheader")
if __name__=="__main__":unittest.main()
