from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
class Assets(SimpleHTTPRequestHandler):
    def do_GET(self):
        if self.path == '/models-ready':
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.end_headers()
            self.wfile.write(b'{"ready":true}')
        else: super().do_GET()
os.chdir('web')
ThreadingHTTPServer(('127.0.0.1',8911),Assets).serve_forever()
