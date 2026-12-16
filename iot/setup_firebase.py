"""Verify a dedicated helmet account without reading or writing incident data."""
from getpass import getpass
import json
from pathlib import Path
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent


def sign_in(email, password):
    source = (ROOT / "src/main.cpp").read_text(encoding="utf-8")
    key = re.search(r'^#define FIREBASE_AUTH "([\w-]+)"', source, re.M)
    if not key:
        raise SystemExit("Missing Firebase Web API key in src/main.cpp")
    request = Request(
        "https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + key[1],
        data=json.dumps(dict(email=email, password=password, returnSecureToken=True)).encode(),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urlopen(request, timeout=15) as response:
            return json.load(response)["localId"]
    except HTTPError as error:
        try:
            reason = json.load(error)["error"]["message"].split(" : ")[0]
        except (KeyError, ValueError):
            reason = str(error.code)
        raise SystemExit("Firebase sign-in failed: " + reason + ". No settings changed.") from None
    except (URLError, TimeoutError):
        raise SystemExit("Cannot reach Firebase Authentication. No settings changed.") from None


def literal(value):
    # Byte escapes keep quotes, backslashes and UTF-8 intact in a C++ string.
    return '"' + ''.join('\\%03o' % b for b in value.encode()) + '"'


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Run this in an interactive terminal. Do not pass passwords on the command line.")
    target = ROOT / "include/DeviceAuth.h"
    if target.exists() and input("Replace existing helmet login? [y/N] ").lower() != "y":
        return
    email = input("Dedicated helmet Firebase Auth email: ").strip()
    password = getpass("Helmet account password (hidden): ")
    if not email or not password:
        raise SystemExit("Both fields are required.")
    uid = sign_in(email, password)
    target.write_text("#pragma once\n#define HELMET_EMAIL " + literal(email)
                      + "\n#define HELMET_PASSWORD " + literal(password) + "\n", encoding="ascii")
    print("Verified Firebase Auth UID:", uid)
    print("Check the RTDB rule for this UID at /SafeRide/AccidentAlert before uploading.")
    print("Keep include/DeviceAuth.h and the firmware binary private. No database writes made.")


if __name__ == "__main__":
    main()
