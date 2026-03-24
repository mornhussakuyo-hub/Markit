from __future__ import annotations

import argparse
import http.server
import socketserver
from pathlib import Path


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Serve Markit Editor locally.")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host, default: 127.0.0.1")
    parser.add_argument("--port", default=8080, type=int, help="Bind port, default: 8080")
    parser.add_argument(
        "--root",
        default="",
        help="Optional root directory. Defaults to dist/ when it exists, otherwise the project root.",
    )
    return parser.parse_args()


def resolve_web_root(root_arg: str) -> Path:
    project_root = Path(__file__).resolve().parent
    if root_arg:
        return Path(root_arg).resolve()

    dist_root = project_root / "dist"
    if dist_root.exists():
        return dist_root
    return project_root


def main() -> None:
    args = parse_args()
    web_root = resolve_web_root(args.root)
    handler = http.server.SimpleHTTPRequestHandler

    class RootedHandler(handler):
        def __init__(self, *handler_args, **handler_kwargs):
            super().__init__(*handler_args, directory=str(web_root), **handler_kwargs)

    with socketserver.TCPServer((args.host, args.port), RootedHandler) as httpd:
        print(f"Serving Markit Editor at http://{args.host}:{args.port}")
        print(f"Root: {web_root}")
        print("Press Ctrl+C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nServer stopped.")


if __name__ == "__main__":
    main()
