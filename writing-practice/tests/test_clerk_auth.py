"""Offline contract tests for the independently packaged FastAPI services."""

import importlib.util
import os
import time
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import requests
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from jose import jwk, jwt

ROOT = Path(__file__).resolve().parents[2]
ISSUER = "https://clerk.example.test"
KEYS = ISSUER + "/.well-known/jwks.json"
ORIGIN = "https://sorami.example.test"


class ClerkContract:
    @classmethod
    def setUpClass(cls):
        cls.private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.foreign = rsa.generate_private_key(public_exponent=65537, key_size=2048)
        cls.key = jwk.construct(cls.private.public_key(), "RS256").to_dict()
        cls.key["kid"] = "current"

    def setUp(self):
        env = patch.dict(os.environ, {"CLERK_ISSUER": ISSUER}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        spec = importlib.util.spec_from_file_location(
            "auth", ROOT / self.service / "auth.py"
        )
        self.auth = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.auth)
        http = patch("requests.get")
        self.get = http.start()
        self.addCleanup(http.stop)
        self.get.return_value = Mock(status_code=200)
        self.get.return_value.json.return_value = {"keys": [self.key]}

    def bearer(self, *, kid="current", key=None, omit=(), **changes):
        claims = {
            "iss": ISSUER,
            "sub": "user_a",
            "exp": int(time.time()) + 120,
            **changes,
        }
        for field in omit:
            del claims[field]
        token = jwt.encode(
            claims, key or self.private, algorithm="RS256", headers={"kid": kid}
        )
        return "Bearer " + token

    def reject(self, bearer, status=401):
        with self.assertRaises(HTTPException) as error:
            self.auth.verify_bearer(bearer)
        self.assertEqual(error.exception.status_code, status)

    def test_session_and_cached_key_rotation(self):
        os.environ["CLERK_ISSUER"] += "/"
        self.assertEqual(self.auth.verify_bearer(self.bearer())["sub"], "user_a")
        self.assertEqual(
            self.auth.verify_bearer(self.bearer(sub="user_b"))["sub"], "user_b"
        )
        self.reject(self.bearer(kid="unknown", iss="https://other.example.test"))
        self.get.assert_called_once_with(KEYS, timeout=5, allow_redirects=False)
        self.auth._cached_at -= 301
        self.get.return_value.json.return_value = {
            "keys": [{**self.key, "kid": "next"}]
        }
        self.auth.verify_bearer(self.bearer(kid="next"))
        self.reject(self.bearer())
        self.assertEqual(self.get.call_count, 2)

    def test_foreign_issuer_or_invalid_session(self):
        for token in (
            self.bearer(iss="https://other.example.test"),
            self.bearer(
                iss="https://other.example.test", kid="foreign", key=self.foreign
            ),
            self.bearer(key=self.foreign),
            self.bearer(exp=int(time.time()) - 1),
            self.bearer(nbf=int(time.time()) + 60),
            self.bearer(sts="pending"),
            self.bearer(sub=" "),
            self.bearer(omit=["iss"]),
            self.bearer(omit=["sub"]),
            self.bearer(omit=["exp"]),
        ):
            self.reject(token)
        self.get.assert_called_once_with(KEYS, timeout=5, allow_redirects=False)

    def test_missing_malformed_and_non_rs256_never_fetch(self):
        symmetric = jwt.encode(
            {"sub": "user_a"}, "symmetric", headers={"kid": "current"}
        )
        for value in (
            None,
            "",
            "Basic abc",
            "Bearer invalid",
            "Bearer " + symmetric,
            self.bearer(kid=""),
        ):
            self.reject(value)
        self.get.assert_not_called()

    def test_azp_and_audience_are_required_when_configured(self):
        os.environ.update(
            CLERK_AUTHORIZED_PARTIES="https://second.example.test, " + ORIGIN,
            CLERK_AUDIENCE="sorami",
        )
        self.reject(self.bearer(aud="sorami"))
        self.reject(self.bearer(azp=ORIGIN + ".other", aud="sorami"))
        self.reject(self.bearer(azp=ORIGIN))
        self.reject(self.bearer(azp=ORIGIN, aud="other"))
        self.auth.verify_bearer(self.bearer(azp=ORIGIN, aud=["sorami"]))

    def test_only_configured_key_source_and_issuer_are_accepted(self):
        del os.environ["CLERK_ISSUER"]
        for url in (
            "",
            "http://clerk.example.test/.well-known/jwks.json",
            "https://keys.example.test/custom",
            "https://user@host/.well-known/jwks.json",
        ):
            os.environ["CLERK_JWKS_URL"] = url
            self.reject(self.bearer(), 503)
        self.get.assert_not_called()
        os.environ["CLERK_JWKS_URL"] = KEYS
        self.auth.verify_bearer(self.bearer())
        self.reject(self.bearer(iss="https://other.example.test"))
        self.get.assert_called_once_with(KEYS, timeout=5, allow_redirects=False)
        os.environ.update(
            CLERK_ISSUER=ISSUER, CLERK_JWKS_URL="https://keys.example.test/custom"
        )
        self.auth.verify_bearer(self.bearer())
        self.get.assert_called_with(
            "https://keys.example.test/custom", timeout=5, allow_redirects=False
        )

    def test_key_fetch_errors_fail_closed(self):
        self.get.return_value.status_code = 302
        self.reject(self.bearer(), 503)
        self.get.return_value.status_code = 200
        self.get.return_value.json.return_value = {
            "keys": [{**self.key, "alg": "HS256"}]
        }
        self.reject(self.bearer(), 503)
        self.get.side_effect = requests.Timeout()
        self.reject(self.bearer(), 503)
        for call in self.get.call_args_list:
            self.assertEqual(call.args, (KEYS,))
            self.assertFalse(call.kwargs["allow_redirects"])

    def test_go_identity_mapping_is_scoped_and_does_not_follow_redirects(self):
        self.get.return_value.json.return_value = {
            "user": {"id": 7, "clerk_id": "user_a"}
        }
        lookup = self.auth.get_user_id_from_claims
        self.assertEqual(lookup({"sub": "user_a"}, "verified"), 7)
        self.assertIsNone(lookup({"sub": "user_b"}, "verified"))
        self.get.return_value.status_code = 307
        self.assertIsNone(lookup({"sub": "user_a"}, "verified"))
        self.get.assert_called_with(
            "http://localhost:8080/api/langportal/users/me",
            headers={"Authorization": "Bearer verified"},
            timeout=5,
            allow_redirects=False,
        )


class TestAgent(ClerkContract, unittest.TestCase):
    service = "agent"


class TestWriting(ClerkContract, unittest.TestCase):
    service = "writing-practice"


if __name__ == "__main__":
    unittest.main()
