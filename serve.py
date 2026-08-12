"""Local static server with correct JavaScript MIME types."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

class Handler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".json": "application/json",
        ".html": "text/html",
    }


if __name__ == "__main__":
    host, port = "127.0.0.1", 5173
    print(f"Star map: http://{host}:{port}")
    ThreadingHTTPServer((host, port), Handler).serve_forever()
