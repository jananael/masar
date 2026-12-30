"""Slows down password guessing: a few failed logins per email, then a wait.

The counts live in memory. That is enough for one server process; with several, they
would have to move to the database or Redis.
"""

from collections import defaultdict
from threading import Lock
from time import monotonic

MAX_FAILURES = 10
WINDOW_SECONDS = 15 * 60

_attempts: defaultdict[str, list[float]] = defaultdict(list)
_lock = Lock()


def allow_attempt(email: str) -> bool:
    """Count this attempt, unless the email has already used up its attempts.

    It is counted before the password is checked, so parallel requests cannot slip through.
    """
    cutoff = monotonic() - WINDOW_SECONDS
    with _lock:
        for key in [k for k, times in _attempts.items() if times[-1] < cutoff]:
            del _attempts[key]
        recent = [t for t in _attempts.get(email, []) if t >= cutoff]
        if len(recent) >= MAX_FAILURES:
            return False
        _attempts[email] = [*recent, monotonic()]
        return True


def clear(email: str) -> None:
    """Forget the failures after a correct password."""
    with _lock:
        _attempts.pop(email, None)
