"""Gmail sign-in: loading, refreshing and saving the login (token.json).

Access is read-only (gmail.readonly). The token can read the whole mailbox,
so it's written readable by its owner only.
"""

import os
from pathlib import Path

from google.auth.exceptions import RefreshError
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow

SCOPES = ["https://www.googleapis.com/auth/gmail.readonly"]


class SignInError(Exception):
    """Gmail can't be used until someone signs in. The message says what to do."""


def load_credentials(credentials_file: Path, token_file: Path, interactive: bool) -> Credentials:
    """The saved login, refreshed if needed.

    If there's no usable login: with interactive, open a browser to sign in;
    without it (scheduled runs), raise SignInError.
    """
    creds = None
    if token_file.exists():
        creds = Credentials.from_authorized_user_file(str(token_file), SCOPES)
    if creds and creds.valid:
        return creds
    if creds and creds.expired and creds.refresh_token:
        try:
            creds.refresh(Request())
        except RefreshError:
            creds = None
    if not creds or not creds.valid:
        if not interactive:
            raise SignInError(
                "ERROR: Gmail sign-in has expired or been revoked. Run 'tracker auth' once to "
                r"sign in again (on the PC: '.venv\Scripts\tracker auth')."
            )
        return sign_in(credentials_file, token_file)
    _save(token_file, creds)
    return creds


def sign_in(credentials_file: Path, token_file: Path, open_browser: bool = True, port: int = 0) -> Credentials:
    """Sign in to Gmail and save the login.

    Without a browser (on a server), the sign-in URL is printed instead: open
    it on a PC whose port `port` is tunneled to the server's
    (ssh -L PORT:localhost:PORT), because Google redirects to localhost:PORT.
    """
    if not credentials_file.exists():
        raise SignInError(
            f"Missing {credentials_file}. Create an OAuth client ID (type: Desktop app) in "
            "Google Cloud Console with the Gmail API enabled, download the JSON, and save it "
            f"as {credentials_file}."
        )
    flow = InstalledAppFlow.from_client_secrets_file(str(credentials_file), SCOPES)
    # prompt=consent makes Google issue a new refresh token even if it issued one before.
    creds = flow.run_local_server(port=port, open_browser=open_browser, prompt="consent")
    _save(token_file, creds)
    return creds


def _save(token_file: Path, creds: Credentials) -> None:
    fd = os.open(token_file, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(creds.to_json())
