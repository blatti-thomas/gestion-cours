"""API de controle interne du bot.

Ecoute sur le reseau Docker prive, jamais publiee sur l'hote. Le conteneur
partage aussi media-network avec d'autres services : chaque appel doit donc
presenter le jeton partage GAPS_BOT_CONTROL_TOKEN.
"""

import hmac
import logging

from aiohttp import web

logger = logging.getLogger(__name__)


class ControlAPI:
    def __init__(self, app, token: str, port: int = 8081):
        self.app = app
        self.token = token
        self.port = port
        self._runner = None

    @web.middleware
    async def _guard(self, request, handler):
        given = request.headers.get("X-Control-Token", "")
        if not hmac.compare_digest(given.encode(), self.token.encode()):
            return web.json_response({"error": "jeton de controle invalide"}, status=401)
        try:
            return await handler(request)
        except ValueError as e:
            return web.json_response({"error": str(e)}, status=400)

    def build(self) -> web.Application:
        api = web.Application(middlewares=[self._guard])
        api.add_routes([
            web.get("/status", self.status),
            web.get("/settings", self.get_settings),
            web.put("/settings", self.put_settings),
            web.get("/discord/meta", self.discord_meta),
            web.post("/check", self.check),
            web.post("/test", self.test),
            web.post("/message", self.message),
            web.post("/pause", self.pause),
            web.post("/resume", self.resume),
            web.get("/history", self.history),
        ])
        return api

    async def start(self) -> None:
        self._runner = web.AppRunner(self.build(), access_log=None)
        await self._runner.setup()
        await web.TCPSite(self._runner, "0.0.0.0", self.port).start()
        logger.info(f"API de controle interne active sur le port {self.port} (jeton requis)")

    async def status(self, request):
        return web.json_response(self.app.status())

    async def get_settings(self, request):
        return web.json_response(self.app.settings.values)

    async def put_settings(self, request):
        return web.json_response(self.app.apply_settings(await request.json()))

    async def discord_meta(self, request):
        return web.json_response(self.app.discord_meta())

    async def check(self, request):
        if not self.app.request_check():
            return web.json_response({"error": "une verification a deja ete demandee il y a moins d'une minute"}, status=429)
        return web.json_response({"ok": True})

    async def test(self, request):
        target = (await request.json()).get("target")
        if target not in ("channel", "dm"):
            raise ValueError("cible inconnue : channel ou dm attendu")
        ok = await self.app.send_test(target)
        return web.json_response({"ok": ok}, status=200 if ok else 502)

    async def message(self, request):
        result = await self.app.send_custom_message(await request.json())
        if result is None:
            return web.json_response({"error": "attends quelques secondes entre deux messages"}, status=429)
        return web.json_response(result, status=200 if all(result.values()) else 502)

    async def pause(self, request):
        return web.json_response(self.app.apply_settings({"paused": True}))

    async def resume(self, request):
        return web.json_response(self.app.apply_settings({"paused": False}))

    async def history(self, request):
        return web.json_response(self.app.history.items)
