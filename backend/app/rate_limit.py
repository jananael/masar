"""Limits how often something may happen: password guesses, reset emails.

The counts live in memory. That is enough for one server process; with several, they
would have to move to the database or Redis.
"""

from threading import Lock
from time import monotonic

MINUTE = 60
HOUR = 60 * MINUTE
DAY = 24 * HOUR


class RateLimit:
    def __init__(self, maximum: int, seconds: int) -> None:
        self.maximum = maximum
        self.seconds = seconds
        self._attempts: dict[str, list[float]] = {}
        self._lock = Lock()

    def allow(self, key: str) -> bool:
        """Count this attempt, unless the key has already used up its attempts.

        Call it before doing the work, so parallel requests cannot slip through.
        """
        cutoff = monotonic() - self.seconds
        with self._lock:
            for old in [k for k, times in self._attempts.items() if times[-1] < cutoff]:
                del self._attempts[old]
            recent = [t for t in self._attempts.get(key, []) if t >= cutoff]
            if len(recent) >= self.maximum:
                return False
            self._attempts[key] = [*recent, monotonic()]
            return True

    def clear(self, key: str | None = None) -> None:
        """Forget the attempts of one key, or of all of them."""
        with self._lock:
            if key is None:
                self._attempts.clear()
            else:
                self._attempts.pop(key, None)


# Failed logins per email.
logins = RateLimit(10, 15 * MINUTE)
# Reset emails per address, so nobody's inbox can be flooded.
reset_emails = RateLimit(3, HOUR)
# Reset emails in total, to stay well inside the email service's free daily quota.
all_reset_emails = RateLimit(100, DAY)
