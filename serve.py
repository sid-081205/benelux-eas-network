#!/usr/bin/env python3
"""Tiny static dev server for the Benelux EAS Network site.

Identical to `python3 -m http.server` but sends no-cache headers so the
browser never serves a stale page/script after the files change. Use this
during development to avoid hard-refresh surprises.

    python3 serve.py            # serves on http://localhost:8765
    python3 serve.py 9000       # custom port
"""
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-cache, no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def log_message(self, fmt, *args):  # quieter logs
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    httpd = ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler)
    print(f"Serving Benelux EAS Network (no-cache) on http://localhost:{port}")
    print("Open http://localhost:%d/index.html  ·  Ctrl-C to stop" % port)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped.")
