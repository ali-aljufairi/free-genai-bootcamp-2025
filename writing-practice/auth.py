"""Clerk session verification. Keep in sync across the two service images."""

import os
import threading
import time
from urllib.parse import urlsplit

import requests
from fastapi import Header, HTTPException
from jose import jwk, jwt
from jose.backends.base import Key
from jose.exceptions import JOSEError

_JWKS_PATH = "/.well-known/jwks.json"
_CACHE_TTL = 3600
_REFRESH_INTERVAL = 300
_cache_lock = threading.Lock()
_cached_url = ""
_cached_at = 0.0
_cached_keys: dict[str, Key] = {}


def _validate_url(url: str, *, allow_http: bool = False) -> None:
    parsed = urlsplit(url)
    if (
        parsed.scheme not in (("https", "http") if allow_http else ("https",))
        or not parsed.hostname
        or parsed.username is not None
        or parsed.port == 0
        or parsed.query
        or parsed.fragment
        or "\\" in url
        or any(c.isspace() for c in url)
    ):
        raise ValueError("Invalid service URL")


def _clerk_endpoints() -> tuple[str, str]:
    issuer = os.getenv("CLERK_ISSUER", "").strip().removesuffix("/")
    url = os.getenv("CLERK_JWKS_URL", "").strip()
    if not issuer:
        if not url.endswith(_JWKS_PATH):
            raise ValueError("Missing Clerk issuer")
        issuer = url.removesuffix(_JWKS_PATH)
    url = url or issuer + _JWKS_PATH
    _validate_url(issuer)
    _validate_url(url)
    return issuer, url


def _signing_key(url: str, kid: str) -> Key | None:
    """Refresh on rotation, bounding requests triggered by unknown key IDs."""
    global _cached_url, _cached_at, _cached_keys
    with _cache_lock:
        age = time.monotonic() - _cached_at
        if (
            _cached_url == url
            and age < _CACHE_TTL
            and (kid in _cached_keys or age < _REFRESH_INTERVAL)
        ):
            return _cached_keys.get(kid)

        try:
            response = requests.get(url, timeout=5, allow_redirects=False)
            if response.status_code != 200:
                raise ValueError("Unable to fetch JWKS")
            jwks = response.json()
            if not isinstance(jwks, dict) or not isinstance(jwks.get("keys"), list):
                raise TypeError("Malformed JWKS")
            keys = {
                key["kid"]: jwk.construct(key, algorithm="RS256")
                for key in jwks["keys"]
                if isinstance(key, dict)
                and isinstance(key.get("kid"), str)
                and key.get("kty") == "RSA"
                and key.get("alg", "RS256") == "RS256"
                and key.get("use", "sig") == "sig"
            }
            if not keys:
                raise ValueError("No signing keys")
        except (requests.RequestException, JOSEError, TypeError, ValueError) as exc:
            raise HTTPException(503, "Authentication unavailable") from exc

        _cached_url = url
        _cached_at = time.monotonic()
        _cached_keys = keys
        return keys.get(kid)


def verify_bearer(authorization: str | None = Header(default=None)) -> dict:
    if not isinstance(authorization, str) or not authorization.lower().startswith(
        "bearer "
    ):
        raise HTTPException(401, "Missing bearer token")
    token = authorization[7:].strip()
    try:
        issuer, url = _clerk_endpoints()
    except ValueError as exc:
        raise HTTPException(503, "Authentication unavailable") from exc

    try:
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        if header.get("alg") != "RS256" or not isinstance(kid, str) or not kid.strip():
            raise ValueError("Invalid signing header")
        key = _signing_key(url, kid)
        if key is None:
            raise ValueError("Unknown signing key")

        audience = os.getenv("CLERK_AUDIENCE", "").strip() or None
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            issuer=issuer,
            audience=audience,
            options={
                "require_iss": True,
                "require_sub": True,
                "require_exp": True,
                "verify_aud": bool(audience),
                "require_aud": bool(audience),
            },
        )
        parties = {
            party.strip()
            for party in os.getenv("CLERK_AUTHORIZED_PARTIES", "").split(",")
            if party.strip()
        }
        if (
            not claims["sub"].strip()
            or claims.get("sts") == "pending"
            or claims["exp"] <= time.time()
            or (parties and claims.get("azp") not in parties)
        ):
            raise ValueError("Invalid session")
        return claims
    except (JOSEError, ValueError, TypeError, OverflowError) as exc:
        raise HTTPException(401, "Invalid or expired token") from exc


def get_user_id_from_claims(claims: dict, token: str) -> int | None:
    """Resolve the verified subject through Go, which owns learner IDs."""
    if not claims.get("sub") or not token:
        return None
    backend = os.getenv("GO_BACKEND_URL", "http://localhost:8080").rstrip("/")
    try:
        _validate_url(backend, allow_http=True)
        response = requests.get(
            f"{backend}/api/langportal/users/me",
            headers={"Authorization": f"Bearer {token}"},
            timeout=5,
            allow_redirects=False,
        )
        if response.status_code != 200:
            return None
        data = response.json()
        if not isinstance(data, dict):
            return None
        user = data.get("user", data)
        if (
            not isinstance(user, dict)
            or user.get("clerk_id", claims["sub"]) != claims["sub"]
        ):
            return None
        user_id = user.get("id", user.get("user_id"))
        if isinstance(user_id, str) and user_id.isdecimal():
            user_id = int(user_id)
        return user_id if type(user_id) is int and user_id > 0 else None
    except (requests.RequestException, ValueError):
        return None
