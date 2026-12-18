#!/usr/bin/env python3
"""Serve the game locally with caching turned off.

Python's plain `http.server` lets the browser keep old copies of the
JavaScript, so after switching branches or editing a file the page can run
stale code until a hard refresh. This sends Cache-Control: no-store instead.

  python3 scripts/serve.py [port]   (default 8000)
"""

import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    handler = partial(NoCacheHandler, directory=str(ROOT))
    print(f"Roster Relay at http://localhost:{port} (Ctrl+C to stop)")
    ThreadingHTTPServer(("", port), handler).serve_forever()
