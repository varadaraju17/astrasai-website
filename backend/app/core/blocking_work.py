from __future__ import annotations

import asyncio
from threading import BoundedSemaphore
from typing import Callable, TypeVar

T = TypeVar("T")


class WorkerBusyError(RuntimeError):
    """All slots for this blocking operation are occupied."""


async def run_bounded_work(
    work: Callable[[], T], *, slots: BoundedSemaphore, timeout: float
) -> T:
    if not slots.acquire(blocking=False):
        raise WorkerBusyError()

    def run_and_release() -> T:
        try:
            return work()
        finally:
            slots.release()

    task = asyncio.create_task(asyncio.to_thread(run_and_release))
    task.add_done_callback(lambda finished: None if finished.cancelled() else finished.exception())
    # The worker keeps its slot until it exits, even after the caller stops waiting.
    return await asyncio.wait_for(asyncio.shield(task), timeout=timeout)
