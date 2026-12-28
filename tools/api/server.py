#!/usr/bin/env python3
"""FastAPI backend for the EyeBot web frontend.

Bridges the React frontend to the existing tools (gemini_client, onboarding,
log_session, generate_cards). Automatically runs in MOCK MODE when
GEMINI_API_KEY is not set in .env — the full frontend flow works without
an API key.

Topology (PHOTOPIC Phase 0): this server is API-only. The Next.js standalone
server is the public process; it proxies /api/* and /health here via
next.config.ts rewrites. Page-level security headers (CSP etc.) are owned by
Next; this server only ever returns JSON/SSE.

Run (dev):
    uvicorn tools.api.server:app --reload --port 8000
"""

import asyncio
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path

import anyio
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from slowapi.errors import RateLimitExceeded
from slowapi import _rate_limit_exceeded_handler

PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(PROJECT_ROOT))

from tools.shared.gemini_client import MOCK_MODE
from tools.shared.config import assert_production_ready
from tools.shared.logging_config import configure_logging, init_sentry
from tools.api.health import readiness_report
from tools.api.shared import limiter

import logging
import uuid

configure_logging()
_request_log = logging.getLogger("eyebot.request")
_startup_log = logging.getLogger("eyebot.startup")
from tools.api.routers.auth import router as auth_router
from tools.api.routers.cases import router as cases_router
from tools.api.routers.admin import router as admin_router
from tools.api.routers.supervisor import router as supervisor_router
from tools.api.routers.chat import router as chat_router
from tools.api.routers.checkin import router as checkin_router
from tools.api.routers.student import router as student_router
from tools.api.routers.avatar import router as avatar_router
from tools.api.routers.home import router as home_router

# Largest request body we accept (bytes). One oversized request must not be able
# to exhaust the instance. Tune via env; uploads are well under this.
MAX_REQUEST_BYTES = int(os.getenv("MAX_REQUEST_BYTES", "2000000"))


async def _warmup() -> None:
    """Pre-touch the lazy Supabase + Gemini clients and the analytics case index so the
    FIRST request after a cold boot doesn't pay their init on its critical path.

    Render free spins the container down when idle; otherwise the first request
    afterwards constructs the Supabase async client (+ httpx pool), imports
    google-genai inline, and (for the admin console) reads 155 case files. This builds
    them ahead of time. It makes NO live model call (zero quota/cost — client
    construction only) and is fully best-effort: any failure is logged and swallowed so
    a slow/missing dependency can never wedge startup.
    """
    try:
        from tools.shared import db
        await db._get_client()
    except Exception as exc:  # dependency not ready — warm lazily on first use
        _startup_log.info("warmup: supabase client not ready (%s)", exc)

    if not MOCK_MODE:
        try:
            from tools.shared.gemini_client import _ensure_sdk_clients
            await asyncio.to_thread(_ensure_sdk_clients)  # import + build, no generate
        except Exception as exc:
            _startup_log.info("warmup: gemini client not ready (%s)", exc)

    # 155 blocking file reads, so the first /api/admin/cohort-analytics would otherwise
    # pay them. get_case_index does the reading in a worker thread; import inside the
    # function to match the rest of _warmup and keep startup import-light.
    try:
        from tools.supervisor.case_index import get_case_index
        await get_case_index()
    except Exception as exc:  # a bad case file must never wedge startup
        _startup_log.info("warmup: case index not ready (%s)", exc)


def _size_thread_pool(tokens: int) -> None:
    """Let `tokens` blocking calls run at once, in both of the pools they can go to."""
    # asyncio.to_thread, which nearly every call here uses. Its own default is the CPU count
    # plus four, so on a small server a few slow AI calls held up every password check.
    asyncio.get_running_loop().set_default_executor(
        ThreadPoolExecutor(max_workers=tokens, thread_name_prefix="blocking"))
    # Starlette's, for sync routes and background tasks.
    anyio.to_thread.current_default_thread_limiter().total_tokens = tokens


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Fail closed: refuse to start in production on an insecure/incomplete env
    # (forgeable JWT, missing DB, wildcard CORS) instead of running silently.
    assert_production_ready()

    # Error tracking is opt-in: dormant unless SENTRY_DSN is set.
    if init_sentry():
        _startup_log.info("Sentry error tracking active")

    # Bound the worker threadpool that runs blocking calls (Gemini, bcrypt, SMTP)
    # off the event loop, so a load spike queues instead of exhausting the
    # instance while the event loop stays free to serve /health and stream.
    try:
        tokens = int(os.getenv("THREAD_POOL_TOKENS", "64"))
        _size_thread_pool(tokens)
        _startup_log.info("thread-pool tokens set to %d", tokens)
    except Exception as exc:  # never block startup on this
        _startup_log.warning("could not set thread-pool tokens: %s", exc)

    # Warm the lazy Supabase + Gemini clients OFF the critical path so the first
    # real request after a cold boot doesn't pay their init. Fire-and-forget:
    # create_task (not await) keeps readiness instant; _warmup is fail-open. Hold a
    # reference on app.state so the task isn't garbage-collected mid-flight.
    try:
        _app.state.warmup_task = asyncio.create_task(_warmup())
    except Exception as exc:  # never block startup on this
        _startup_log.warning("could not schedule warmup: %s", exc)

    yield


app = FastAPI(title="EyeBot API", lifespan=lifespan)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000")
_allow_all = _raw_origins.strip() == "*"
_ALLOWED_ORIGINS = ["*"] if _allow_all else [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_ALLOWED_ORIGINS,
    allow_credentials=not _allow_all,   # credentials=True is incompatible with allow_origins=["*"]
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "Authorization"],
)


class LimitRequestSize:
    """Reject oversized bodies so a single large request can't blow the instance's
    memory or disk budget: up front from Content-Length, and by counting as the body
    arrives, because a chunked request declares no length. The count can't wait for the
    handler, since FastAPI spools a whole upload to disk before it checks sign-in."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        declared = dict(scope["headers"]).get(b"content-length", b"")
        if declared.isdigit() and int(declared) > MAX_REQUEST_BYTES:
            too_large = JSONResponse({"detail": "Request body too large"}, status_code=413)
            return await too_large(scope, receive, send)

        received = 0

        async def counted_receive():
            nonlocal received
            message = await receive()
            received += len(message.get("body", b""))
            if received > MAX_REQUEST_BYTES:
                # FastAPI re-raises an HTTPException met while reading the body as is.
                raise HTTPException(status_code=413, detail="Request body too large")
            return message

        await self.app(scope, counted_receive, send)


app.add_middleware(LimitRequestSize)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "0"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    return response


@app.middleware("http")
async def request_context(request, call_next):
    """Correlation ID + structured access log. Declared LAST so it is the
    outermost middleware: it tags EVERY response (including early 413 / rate-limit
    rejections) with an X-Request-ID and records one JSON log line per request."""
    request_id = request.headers.get("x-request-id") or uuid.uuid4().hex
    start = time.perf_counter()
    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id
    # Skip routine health pings (the keep-alive's, every 10 min): they'd drown the
    # signal. A failed readiness check is still logged, because that's the database down.
    if not (request.url.path in ("/health", "/health/ready") and response.status_code == 200):
        _request_log.info(
            "request",
            extra={
                "request_id": request_id,
                "method": request.method,
                "path": request.url.path,
                "status": response.status_code,
                "latency_ms": round((time.perf_counter() - start) * 1000, 1),
            },
        )
    return response


app.include_router(auth_router)
app.include_router(cases_router)
app.include_router(admin_router)
app.include_router(supervisor_router)
app.include_router(chat_router)
app.include_router(checkin_router)
app.include_router(student_router)
app.include_router(avatar_router)
app.include_router(home_router)


@app.get("/health")
def health():
    """Liveness: cheap, no I/O. The keep-alive (.github/workflows/keep-alive.yml) uses
    /health/ready instead, so the database sees activity too."""
    return {
        "status": "ok",
        "mock_mode": MOCK_MODE,
        "topology": "api-only (Next.js standalone is the public server)",
        "server_file": str(Path(__file__).resolve()),
        "cwd": str(Path.cwd()),
    }


@app.get("/health/ready")
async def health_ready():
    """Readiness: probes Supabase + Redis. Returns 503 when a dependency is down
    so a load balancer can pull a sick instance out of rotation."""
    report = await readiness_report()
    return JSONResponse(report, status_code=200 if report["ready"] else 503)


@app.get("/api/status")
def status():
    return {"status": "ok", "mock_mode": MOCK_MODE}


if os.getenv("ENVIRONMENT") != "production":

    @app.get("/api/dev/sse-test")
    async def sse_test():
        """Dev-only probe for the Phase-0 migration gate: proves SSE chunks
        traverse the Next rewrite proxy unbuffered (5 chunks, 300 ms apart)."""

        async def gen():
            for i in range(5):
                yield f"data: chunk-{i} t={time.time():.3f}\n\n"
                await asyncio.sleep(0.3)

        return StreamingResponse(
            gen(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache, no-transform",
                "X-Accel-Buffering": "no",
            },
        )
