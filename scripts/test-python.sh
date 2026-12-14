#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
for service in agent writing-practice; do
  cd "$root/$service"
  echo "Checking $service"
  env -i PATH="$PATH" PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$PWD" .venv/bin/python - <<'PY'
import os
import socket
import tempfile
import unittest
from unittest.mock import patch

with tempfile.TemporaryDirectory() as tmp:
    os.chdir(tmp)
    with patch("dotenv.load_dotenv"), patch.object(socket.socket, "connect", side_effect=AssertionError("Offline test")):
        tests = unittest.defaultTestLoader.discover(os.path.join(os.environ["PYTHONPATH"], "tests"))
        result = unittest.TextTestRunner().run(tests)
raise SystemExit(not result.wasSuccessful())
PY
done
