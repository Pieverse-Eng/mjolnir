from __future__ import annotations

import unittest

from plugin_loader import plugin  # noqa: F401
from pieverse_launchpad.transport import request_json

from fakes import FakeServer


class UserAgentCase(unittest.TestCase):
    def setUp(self):
        self.server = FakeServer(lambda method, path, body: (200, {"ok": True}))
        self.addCleanup(self.server.close)

    def agent(self, index: int) -> str | None:
        headers = {name.lower(): value for name, value in self.server.requests[index]["headers"].items()}
        return headers.get("user-agent")

    def test_get_and_post_send_the_product_agent(self):
        request_json("GET", self.server.url + "/v1/tools", headers={"authorization": "Bearer t"}, timeout=5)
        request_json("POST", self.server.url + "/v1/tool-calls", headers={}, body={"a": 1}, timeout=5)
        self.assertEqual(self.server.requests[1]["body"], {"a": 1})
        self.assertEqual(self.agent(0), "pieverse-launchpad-agent/1.0")
        self.assertEqual(self.agent(1), "pieverse-launchpad-agent/1.0")


if __name__ == "__main__":
    unittest.main()
