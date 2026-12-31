#!/usr/bin/env python3
"""Run the open house version on this laptop: double-click "Start EyeBot Open House.cmd".

Puts the demo back to its beginning, builds the pages if they changed, starts both servers and
opens the browser. Closing the window stops it. It has its own two ports, so it can run beside
any other copy of EyeBot.

Other laptops on the same network open the address it prints, with nothing to install. Only the
pages are open to them: the server behind the pages answers this laptop alone.

The made-up students are held on this laptop too (`tools/demo/database.py`). To keep them in a
Supabase project instead, put its address and secret key in `.env`.
"""
import os
import secrets
import shutil
import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "frontend"
STANDALONE = WEB / ".next" / "standalone"
STAMP = WEB / ".next" / "i-and-i-build"
API_PORT, DATA_PORT, WEB_PORT = 8400, 8401, 3400
API = f"http://127.0.0.1:{API_PORT}"
URL = f"http://127.0.0.1:{WEB_PORT}"

NEEDED = {
    "SUPABASE_URL": "the demo database's address",
    "SUPABASE_SERVICE_ROLE_KEY": "the demo database's secret key",
    "DEMO_PASSWORD": "the password for the demo accounts",
    "JWT_SECRET": "the sign-in secret",
}


def answers(url: str) -> bool:
    try:
        with urllib.request.urlopen(url, timeout=3) as r:
            return r.status == 200
    except OSError:
        return False


def network_address() -> str | None:
    """This laptop's address on the network it is using. Nothing is sent to find it."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))
            return s.getsockname()[0]
        except OSError:
            return None


def data_stays_here() -> bool:
    """True unless .env names a database. Half an answer is a mistake, and gets reported."""
    return not (os.getenv("SUPABASE_URL", "").strip() or os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip())


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()


def npm(*args: str, **env: str) -> None:
    subprocess.run([shutil.which("npm") or "npm", *args], cwd=WEB, env={**os.environ, **env}, check=True)


def build_if_changed() -> None:
    now = git("rev-parse", "HEAD:frontend")
    edited = git("status", "--porcelain", "--", "frontend")
    if not edited and STAMP.is_file() and STAMP.read_text() == now:
        return
    print("Building the pages. This takes a few minutes, and only happens after a change.")
    if not (WEB / "node_modules").is_dir():
        npm("ci", "--ignore-scripts", "--no-audit", "--no-fund")
    npm("run", "build:safe", API_ORIGIN=API)
    for src, dst in ((WEB / ".next/static", STANDALONE / ".next/static"), (WEB / "public", STANDALONE / "public")):
        shutil.rmtree(dst, ignore_errors=True)
        shutil.copytree(src, dst)
    if not edited:
        STAMP.write_text(now)


def main() -> int:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    if answers(f"{URL}/health"):
        print("EyeBot is already running. Opening it.")
        webbrowser.open(URL)
        return 0
    here = data_stays_here()
    if here:
        os.environ.update(SUPABASE_URL=f"http://127.0.0.1:{DATA_PORT}",
                          SUPABASE_SERVICE_ROLE_KEY=f"demo.{secrets.token_hex(24)}.key")
    missing = [f"  {name}: {what}" for name, what in NEEDED.items() if not os.getenv(name, "").strip()]
    if missing:
        print(f"Not ready yet. Fill these in, in {ROOT / '.env'}:", *missing, sep="\n")
        return 1
    if not os.getenv("GEMINI_API_KEY", "").strip():
        print("There is no GEMINI_API_KEY in .env, so the tutor and patients give canned replies.")

    build_if_changed()

    servers: list[subprocess.Popen] = []

    def start(cmd: list[str], ready: str, **where) -> bool:
        servers.append(subprocess.Popen(cmd, **where))
        deadline = time.monotonic() + 60
        while not answers(ready):
            if servers[-1].poll() is not None or time.monotonic() > deadline:
                print("EyeBot did not start. The lines above say why.")
                return False
            time.sleep(0.3)
        return True

    try:
        if here and not start([sys.executable, "-m", "tools.demo.database", str(DATA_PORT)],
                              f"http://127.0.0.1:{DATA_PORT}/", cwd=ROOT):
            return 1
        if subprocess.run([sys.executable, "-m", "tools.demo.setup_i_and_i"], cwd=ROOT).returncode:
            print("The demo students could not be set up, so EyeBot was not started.")
            return 1
        # The pages ask the server behind them, so that one comes first.
        if not start([sys.executable, "-m", "uvicorn", "tools.api.server:app", "--host", "127.0.0.1",
                      "--port", str(API_PORT), "--log-level", "warning"], f"{API}/health", cwd=ROOT,
                     # Warnings only, or the log pushes the address below out of the window.
                     env={**os.environ, "LOGIN_RATE_LIMIT": "60/minute", "OPEN_ALL_STATIONS": "1", "LOG_LEVEL": "WARNING"}):
            return 1
        if not start([shutil.which("node") or "node", "server.js"], f"{URL}/health", cwd=STANDALONE,
                     env={**os.environ, "PORT": str(WEB_PORT), "HOSTNAME": "0.0.0.0", "API_ORIGIN": API}):
            return 1
        os.system("title EyeBot Open House")  # the page server renames the window
        address = network_address()
        print(f"\nEyeBot is running.\n  On this laptop:       {URL}")
        if address:
            print(f"  On the other laptops: http://{address}:{WEB_PORT}  (same Wi-Fi or hotspot)")
        print(f"  The 3-minute guest game is at the same address with /visit on the end:\n                        {URL}/visit")
        print("Leave this window open. Close it to stop.")
        webbrowser.open(URL)
        while all(s.poll() is None for s in servers):
            time.sleep(1)
        print("One of the servers stopped.")
        return 1
    except KeyboardInterrupt:
        return 0
    finally:
        for s in servers:
            s.terminate()


if __name__ == "__main__":
    sys.exit(main())
