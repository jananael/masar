"""Sends email through Brevo's HTTPS API."""

import logging

import httpx2 as httpx

from app.config import RESET_LIFETIME, settings

BREVO_URL = "https://api.brevo.com/v3/smtp/email"

log = logging.getLogger("uvicorn.error")
client = httpx.Client(timeout=15)


def can_send() -> bool:
    return bool(settings.brevo_api_key and settings.email_from)


def send_reset_link(email: str, link: str) -> None:
    if not can_send():
        # Only reached on a developer's own computer: the API refuses resets elsewhere.
        log.warning("Email is not set up. Password reset link: %s", link)
        return
    minutes = int(RESET_LIFETIME.total_seconds() // 60)
    body = {
        "sender": {"name": "Masar", "email": settings.email_from},
        "to": [{"email": email}],
        "subject": "Reset your Masar password",
        "textContent": (
            "Someone asked to reset the password of your Masar account.\n\n"
            f"Choose a new password here:\n{link}\n\n"
            f"The link works once, for {minutes} minutes. "
            "If this was not you, ignore this email. Your password has not changed."
        ),
        "htmlContent": (
            "<p>Someone asked to reset the password of your Masar account.</p>"
            f'<p><a href="{link}">Choose a new password</a></p>'
            f"<p>The link works once, for {minutes} minutes. "
            "If this was not you, ignore this email. Your password has not changed.</p>"
        ),
    }
    try:
        response = client.post(BREVO_URL, json=body, headers={"api-key": settings.brevo_api_key})
        response.raise_for_status()
    except httpx.HTTPError as error:
        # The person was already told to check their inbox, so leave a trace for us.
        # The link and the address are private: keep them out of the log.
        status = getattr(getattr(error, "response", None), "status_code", None)
        log.error("Could not send a password reset email: %s %s", type(error).__name__, status)
