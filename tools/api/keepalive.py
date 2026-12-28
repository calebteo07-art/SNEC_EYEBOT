"""A reply that takes longer than the proxy is willing to wait in silence.

Next's rewrite proxy hangs up on a request that sends nothing for 30 seconds, and the page
reads that as a failure even though the work goes on and is saved. So a slow route runs its
work as a task and sends a space every KEEPALIVE_S until the result is ready. Leading spaces
are legal JSON, so the page reads the reply as it always did.
"""
import asyncio
import json
import logging

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from fastapi.responses import StreamingResponse

logger = logging.getLogger("eyebot.api")

KEEPALIVE_S = 10.0


async def _json_when_done(work: asyncio.Task):
    while not (await asyncio.wait({work}, timeout=KEEPALIVE_S))[0]:
        yield b" "
    try:
        reply = jsonable_encoder(work.result())
    except HTTPException as exc:
        reply = {"status": exc.status_code, "detail": exc.detail}
    except Exception:
        logger.exception("a kept-alive reply failed")
        reply = {"status": 500, "detail": "Something went wrong. Please try again."}
    yield json.dumps(reply).encode()


def slow_json(work: asyncio.Task) -> StreamingResponse:
    """The task's result as JSON, however long it takes. The 200 has gone out before the work
    is done, so a failure arrives as {"status", "detail"} and the page has to look for it."""
    # no-transform: Next gzips JSON otherwise, and gzip holds the spaces back until the end.
    return StreamingResponse(_json_when_done(work), media_type="application/json", headers={
        "Cache-Control": "no-store, no-transform",
        "X-Accel-Buffering": "no",
    })
