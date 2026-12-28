#!/usr/bin/env python3
"""
GAPS Grade Notifier — Point d'entree principal (version Docker).

Integre:
- Scraping GAPS
- Notifications Discord (bot + DM)
- Push notifications via l'API gestion-cours (PWA iPhone)
- Boucle de verification periodique

Usage :
    python main.py                    # Mode normal avec bot Discord
    python main.py --once             # Une seule verification
    python main.py --dry-run          # Verifie sans envoyer de notifications
"""

import argparse
import asyncio
import logging
import os
import signal
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfo

from dotenv import load_dotenv
load_dotenv(dotenv_path=Path(__file__).parent / ".env")

sys.path.insert(0, str(Path(__file__).parent))

from config import load_config, Config
from core.scraper import GapsScraper, GapsError, AuthenticationError, SessionExpiredError
from core.state import StateManager
from core.differ import compute_changes, build_index
from core.discord_bot import GapsDiscordBot
from core.notifier import DiscordNotifier
from core.push_notifier import PushNotifier
from core.control_api import ControlAPI
from core.runtime import INTERVAL_MAX, INTERVAL_MIN, History, RuntimeSettings
from models import Change, ChangeType

shutdown_requested = False


def setup_logging(config: Config) -> None:
    level = getattr(logging, config.logging.level.upper(), logging.INFO)
    handlers = []

    console = logging.StreamHandler()
    console.setLevel(level)

    if config.logging.format == "json":
        formatter = logging.Formatter(
            '{"time": "%(asctime)s", "level": "%(levelname)s", "module": "%(name)s", "message": "%(message)s"}'
        )
    else:
        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] %(name)s: %(message)s",
            datefmt="%Y-%m-%d %H:%M:%S"
        )

    console.setFormatter(formatter)
    handlers.append(console)

    if config.logging.file:
        log_path = Path(config.logging.file)
        if not log_path.is_absolute():
            log_path = config.base_path / log_path
        log_path.parent.mkdir(parents=True, exist_ok=True)
        file_handler = logging.FileHandler(log_path, encoding="utf-8")
        file_handler.setLevel(level)
        file_handler.setFormatter(formatter)
        handlers.append(file_handler)

    logging.basicConfig(level=level, handlers=handlers, force=True)


def signal_handler(sig, frame):
    global shutdown_requested
    if shutdown_requested:
        sys.exit(1)
    print("\nArret demande... Fin des taches en cours.")
    shutdown_requested = True


class GapsNotifierApp:
    def __init__(self, config: Config, dry_run: bool = False):
        self.config = config
        self.dry_run = dry_run
        self.logger = logging.getLogger(__name__)

        self.scraper = GapsScraper(
            config.gaps.url,
            config.gaps.timeout,
            student_id=config.gaps.student_id,
            session_file=str(Path(config.state.file).with_name("session.json")),
        )
        self.state = StateManager(config.state.file, config.state.backup_on_change)

        # Reglages modifiables depuis l'application (priment sur config.yaml / .env)
        data_dir = Path(config.state.file).parent
        self.settings = RuntimeSettings(str(data_dir / "bot-config.json"), {
            "channel_id": config.discord.channel_id or "",
            "role_id": config.discord.role_id or "",
            "dm_user_id": config.discord.dm_user_id or "",
            "post_channel": True,
            "send_dm": True,
            "paused": False,
            "interval_seconds": min(max(config.schedule.interval_seconds, INTERVAL_MIN), INTERVAL_MAX),
            "quiet_start": config.schedule.quiet_start,
            "quiet_end": config.schedule.quiet_end,
        })
        self.history = History(str(data_dir / "history.json"))

        # Discord DM notifier
        self.dm_notifier = None
        if config.discord.bot_token and config.discord.channel_id:
            self.dm_notifier = DiscordNotifier(
                bot_token=config.discord.bot_token,
                channel_id=config.discord.channel_id,
            )

        # Push notifier (notifications iPhone via gestion-cours)
        self.push_notifier = None
        if config.push.enabled and config.push.api_url:
            self.push_notifier = PushNotifier(config.push.api_url)
            self.logger.info(f"Push notifications activees: {config.push.api_url}")

        # Etat
        self.first_run = True
        self.authenticated = False
        self.auth_failures = 0
        self._removal_scope: set[str] = set()
        self.bot = None
        self.started_at = datetime.now().astimezone()
        self.check_count = 0
        self.notification_count = 0
        self.recent_changes: list[Change] = []
        self.last_error: Optional[str] = None
        self.next_check_at: Optional[datetime] = None
        self._last_message = 0.0
        self._check_requested = False
        self._last_forced = 0.0
        self._wake = asyncio.Event()
        self._check_lock = asyncio.Lock()
        self._sync_settings()
        # Discord optionnel : sans token ni salon, le bot verifie GAPS et notifie en push seulement
        self.discord_enabled = bool(config.discord.bot_token and config.discord.channel_id)

    def _sync_settings(self) -> None:
        # Reporte les reglages de l'application dans la config et le bot en cours
        v = self.settings.values
        self.config.discord.channel_id = v["channel_id"]
        self.config.discord.role_id = v["role_id"]
        self.config.discord.dm_user_id = v["dm_user_id"]
        self.config.schedule.interval_seconds = v["interval_seconds"]
        self.config.schedule.quiet_start = v["quiet_start"]
        self.config.schedule.quiet_end = v["quiet_end"]
        if self.bot and v["channel_id"]:
            self.bot.channel_id = int(v["channel_id"])
            self.bot.role_id = int(v["role_id"]) if v["role_id"] else None
            self.bot.interval_seconds = v["interval_seconds"]

    def apply_settings(self, data) -> dict:
        values = self.settings.update(data)
        self._sync_settings()
        self.logger.info("Reglages mis a jour depuis l'application : " + ", ".join(sorted(data)))
        return values

    def request_check(self) -> bool:
        # Verification immediate demandee depuis l'application : au plus une par minute,
        # pour que des clics repetes ne deviennent jamais des logins repetes
        now = time.monotonic()
        if self._last_forced and now - self._last_forced < 60:
            return False
        self._last_forced = now
        self._check_requested = True
        self._wake.set()
        return True

    async def _sleep(self, delay: int) -> None:
        # Attente interruptible : "verifier maintenant" depuis l'application la coupe
        self.next_check_at = datetime.now().astimezone() + timedelta(seconds=delay)
        self.logger.info(f"Prochain check dans {delay}s")
        for _ in range(delay):
            if shutdown_requested or self._wake.is_set():
                break
            await asyncio.sleep(1)
        self._wake.clear()

    def status(self) -> dict:
        bot = self.bot
        last = self.state.last_check
        if last and last.tzinfo is None:
            last = last.replace(tzinfo=timezone.utc)  # horodatages du conteneur, en UTC
        return {
            "discord_enabled": self.discord_enabled,
            "discord_connected": bool(bot and bot.is_ready()),
            "gaps_authenticated": self.authenticated,
            "auth_failures": self.auth_failures,
            "paused": self.settings.values["paused"],
            "last_check": last.isoformat() if last else None,
            "next_check_at": self.next_check_at.isoformat() if self.next_check_at else None,
            "last_error": self.last_error,
            "tracked_grades": len(self.state.grades),
            "check_count": self.check_count,
            "notification_count": bot.notification_count if bot else self.notification_count,
            "started_at": (bot.start_time.astimezone() if bot and bot.start_time else self.started_at).isoformat(),
        }

    def discord_meta(self) -> dict:
        # Salons et roles vus par le bot : l'application n'appelle plus Discord elle-meme
        guild = self.bot.get_guild(self.bot.guild_id) if self.bot and self.bot.guild_id else None
        if not guild:
            return {"channels": [], "roles": []}
        return {
            "channels": [{"id": str(c.id), "name": c.name} for c in guild.text_channels],
            "roles": [
                {"id": str(r.id), "name": r.name, "color": r.color.value}
                for r in reversed(guild.roles) if not r.is_default() and not r.managed
            ],
        }

    async def send_test(self, target: str) -> bool:
        if target == "dm":
            user = self.settings.values["dm_user_id"]
            embed = {
                "title": "Test -- GAPS Bot",
                "description": "Message de test envoye depuis l'application : tes notes arriveront ici.",
                "color": 0xF4F4F4,
            }
            return bool(user and self.dm_notifier and self.dm_notifier.send_dm(user, embed=embed))
        return bool(self.bot and await self.bot.send_test_message())

    async def send_custom_message(self, data) -> Optional[dict]:
        # Message redige depuis l'application. Renvoie None si un message vient d'etre
        # envoye (moins de 5 s) : protection contre le double clic.
        if not isinstance(data, dict):
            raise ValueError("objet JSON attendu")
        targets = data.get("targets")
        if not isinstance(targets, list) or not targets or not set(targets) <= {"channel", "dm"}:
            raise ValueError("cibles attendues : channel et/ou dm")
        mention_role = data.get("mention_role", False)
        if not isinstance(mention_role, bool):
            raise ValueError("mention_role : vrai ou faux attendu")
        title = str(data.get("title") or "").strip()
        body = str(data.get("body") or "").strip()
        if not body:
            raise ValueError("le texte du message est vide")
        if len(title) > 256 or len(body) > 2000:
            raise ValueError("titre limite a 256 caracteres, texte a 2000")

        now = time.monotonic()
        if self._last_message and now - self._last_message < 5:
            return None
        self._last_message = now

        result = {}
        if "channel" in targets:
            result["channel"] = bool(self.bot and await self.bot.send_custom_message(title, body, mention_role))
        if "dm" in targets:
            user = self.settings.values["dm_user_id"]
            embed = {"description": body, "color": 0xF4F4F4}
            if title:
                embed["title"] = title
            result["dm"] = bool(user and self.dm_notifier and self.dm_notifier.send_dm(user, embed=embed))
        # Historique : cible, titre et resultat -- jamais le texte
        self.history.add({
            "at": datetime.now().astimezone().isoformat(timespec="seconds"),
            "type": "MESSAGE",
            "course": "Message personnalise",
            "description": title or "(sans titre)",
            "channel": result.get("channel"),
            "dm": result.get("dm"),
        })
        return result

    def authenticate(self) -> bool:
        """Tente une seule authentification. Retourne True si reussi."""
        # Reutilise la session persistee si elle est encore valide (evite un login)
        if self.scraper.resume_session():
            self.authenticated = True
            self.auth_failures = 0
            return True
        try:
            self.logger.info("Tentative d'authentification...")
            self.scraper.login(self.config.gaps.username, self.config.gaps.password)
            self.logger.info("Authentification reussie")
            self.authenticated = True
            self.auth_failures = 0
            return True
        except AuthenticationError as e:
            self.logger.warning(f"Echec authentification: {e}")
            self.last_error = f"Authentification GAPS refusee : {e}"
            self.authenticated = False
            self.auth_failures += 1
            return False

    def _next_delay(self) -> int:
        # Backoff exponentiel plafonne apres des echecs d'authentification consecutifs,
        # pour ne jamais marteler le formulaire de login (risque de verrouillage du compte)
        base = self.config.schedule.interval_seconds
        if self.auth_failures == 0:
            delay = base
        else:
            delay = min(base * 2 ** min(self.auth_failures - 1, 5), 6 * 3600)
        return self._skip_quiet_hours(delay)

    def _skip_quiet_hours(self, delay: int, now: Optional[datetime] = None) -> int:
        # Pause nocturne : si le prochain passage tombe dans la plage calme,
        # il est reporte a sa fin (heure locale du fuseau configure)
        sch = self.config.schedule
        if sch.quiet_start == sch.quiet_end:
            return delay
        now = now or datetime.now(ZoneInfo(sch.timezone))
        nxt = now + timedelta(seconds=delay)
        if sch.quiet_start > sch.quiet_end:
            quiet = nxt.hour >= sch.quiet_start or nxt.hour < sch.quiet_end
        else:
            quiet = sch.quiet_start <= nxt.hour < sch.quiet_end
        if not quiet:
            return delay
        end = nxt.replace(hour=sch.quiet_end, minute=0, second=0, microsecond=0)
        if end <= nxt:
            end += timedelta(days=1)
        return int(end.timestamp() - now.timestamp())

    def _years_to_check(self) -> list[int]:
        # Annee academique courante + precedente (notes tardives, rattrapages),
        # recalculees a chaque cycle pour suivre la bascule de septembre
        if self.config.gaps.years:
            return self.config.gaps.years
        today = date.today()
        current = today.year if today.month >= 9 else today.year - 1
        return [current - 1, current]

    def _scope_for(self, courses: list, years: list[int]) -> set[str]:
        # Une note absente n'est "supprimee" que si son cours a ete recupere ce cycle
        # ET qu'elle date d'une annee interrogee avec succes : les annees non
        # scrapees (ou en echec) ne sont jamais purgees de l'etat.
        if not years:
            return set()
        names = {c.name for c in courses}
        start = date(min(years), 8, 1).isoformat()
        return {
            k for k, v in self.state.grades.items()
            if v.get("course") in names and v.get("date", "") >= start
        }

    @staticmethod
    def _is_public(change: Change) -> bool:
        # Les autres membres n'ont a savoir qu'une chose : une evaluation est publiee
        # ou sa moyenne de classe a change. Jamais la note personnelle, ni une suppression.
        if change.type == ChangeType.NEW:
            return True
        return change.type == ChangeType.UPDATED and change.old_mean != change.new_mean

    def check_grades(self) -> tuple[list[Change], int, list]:
        all_courses = []
        fetched = []
        self._removal_scope = set()
        for i, year in enumerate(self._years_to_check()):
            if i:
                time.sleep(self.config.schedule.inter_request_seconds)  # pause fixe entre annees
            try:
                self.logger.info(f"Recuperation des notes pour {year}-{year+1}...")
                courses = self.scraper.fetch_grades(year)
                all_courses.extend(courses)
                fetched.append(year)
            except SessionExpiredError:
                raise  # inutile de continuer les autres annees sur une session morte
            except GapsError as e:
                self.logger.error(f"Erreur recuperation notes {year}: {e}")
                continue

        if not all_courses:
            return [], 0, []

        self._removal_scope = self._scope_for(all_courses, fetched)
        new_keys = set(build_index(all_courses))
        old = {k: v for k, v in self.state.grades.items() if k in self._removal_scope or k in new_keys}
        changes = compute_changes(old, all_courses, detect_removals=True)
        significant_changes = [c for c in changes if c.is_significant()]

        total_grades = sum(
            len(g.grades)
            for course in all_courses
            for g in course.groups
        )

        return significant_changes, total_grades, all_courses

    def update_state(self, courses: list) -> None:
        new_index = build_index(courses)
        for key, data in new_index.items():
            self.state.update_grade(key, data)

        current_keys = self.state.all_keys()
        new_keys = set(new_index.keys())
        keys_to_remove = (current_keys - new_keys) & self._removal_scope

        if keys_to_remove:
            self.logger.info(f"Nettoyage etat: suppression de {len(keys_to_remove)} notes obsoletes")
            for key in keys_to_remove:
                self.state.remove_grade(key)

        self.state.save()

    async def check_and_notify(self) -> int:
        # Une seule verification a la fois : boucle, commande /check et application
        async with self._check_lock:
            return await self._check_and_notify()

    async def _check_and_notify(self) -> int:
        if not self.authenticated:
            if not self.authenticate():
                self.logger.error("Impossible de s'authentifier, on reessaiera au prochain cycle")
                return 0

        try:
            changes, total_grades, all_courses = self.check_grades()
        except SessionExpiredError:
            # Une seule re-authentification par cycle, puis une seule relance
            self.logger.info("Session GAPS expiree -- re-authentification")
            self.authenticated = False
            if not self.authenticate():
                return 0
            try:
                changes, total_grades, all_courses = self.check_grades()
            except GapsError as e:
                self.logger.error(f"Erreur GAPS apres re-authentification: {e}")
                self.last_error = f"GAPS : {e}"
                self.authenticated = False
                return 0
        except GapsError as e:
            self.logger.error(f"Erreur GAPS: {e}")
            self.last_error = f"GAPS : {e}"
            self.authenticated = False
            return 0

        self.last_error = None
        self.check_count += 1

        if self.bot:
            self.bot.tracked_grades = total_grades
            self.bot.last_check = datetime.now()
            self.bot.check_count += 1

        self.logger.info(f"Changements detectes: {len(changes)}")

        # Premiere execution : pas de notification
        if self.first_run:
            self.logger.info("Premiere execution -- initialisation de l'etat (pas de notification)")
            if all_courses:
                self.update_state(all_courses)
            else:
                self.state.save()
            self.first_run = False
            return 0

        # Envoyer les notifications
        sent = 0
        if changes and not self.dry_run:
            for change in changes:
                if self.bot:
                    v = self.settings.values
                    dm_ok = channel_ok = None
                    # DM : seul destinataire de la note elle-meme
                    if v["send_dm"] and self.dm_notifier and self.config.discord.dm_user_id:
                        dm_ok = self.dm_notifier.send_change_dm(self.config.discord.dm_user_id, change)
                    # Salon partage : annonce sans note personnelle, seulement si utile aux autres
                    if v["post_channel"] and self._is_public(change):
                        channel_ok = await self.bot.send_grade_notification(change)
                    self.history.add({
                        "at": datetime.now().astimezone().isoformat(timespec="seconds"),
                        "type": change.type.name,
                        "course": change.course,
                        "description": change.description,
                        "channel": channel_ok,
                        "dm": dm_ok,
                    })
                    if dm_ok or channel_ok:
                        sent += 1
                else:
                    self.logger.info(f"[NOTIF] {change.summary()}")
                    self.history.add({
                        "at": datetime.now().astimezone().isoformat(timespec="seconds"),
                        "type": change.type.name,
                        "course": change.course,
                        "description": change.description,
                        "channel": None,
                        "dm": None,
                    })
                    sent += 1

            # Push notifications (iPhone via gestion-cours PWA)
            if self.push_notifier:
                push_sent = self.push_notifier.notify_changes(changes)
                if not self.bot:
                    self.notification_count += push_sent or 0
                self.logger.info(f"Push notifications envoyees: {push_sent}")

            self.logger.info(f"Notifications envoyees: {sent}/{len(changes)}")

            self.recent_changes = changes[:10] + self.recent_changes[:40]
            self.recent_changes = self.recent_changes[:50]

        elif self.dry_run and changes:
            self.logger.info("[DRY-RUN] Changements qui auraient ete notifies:")
            for change in changes:
                self.logger.info(f"  -> {change.summary()}")
            sent = len(changes)

        if all_courses:
            self.update_state(all_courses)
        else:
            # Always update last_check even if no courses returned
            self.state.save()

        return sent

    async def run_with_bot(self) -> None:
        global shutdown_requested

        self.state.load()
        self.first_run = len(self.state.grades) == 0

        if self.discord_enabled:
            self._create_discord_bot()

        self.logger.info("=" * 50)
        self.logger.info("GAPS Grade Notifier demarre (Docker + Push)")
        self.logger.info(f"  URL GAPS: {self.config.gaps.url}")
        self.logger.info(f"  Intervalle: {self.config.schedule.interval_seconds}s")
        self.logger.info(f"  Etat: {len(self.state.grades)} notes en cache")
        self.logger.info(f"  Discord: {'salon ' + self.config.discord.channel_id if self.bot else 'desactive'}")
        self.logger.info(f"  Push: {'active' if self.push_notifier else 'desactive'}")
        self.logger.info("=" * 50)
        await self._run_loop()

    def _create_discord_bot(self) -> None:
        self.bot = GapsDiscordBot(
            token=self.config.discord.bot_token,
            channel_id=int(self.config.discord.channel_id),
            guild_id=int(self.config.discord.guild_id) if self.config.discord.guild_id else None,
            role_id=int(self.config.discord.role_id) if self.config.discord.role_id else None,
            check_callback=self.check_and_notify,
        )
        self.bot.interval_seconds = self.config.schedule.interval_seconds
        self.bot.tracked_grades = len(self.state.grades)

    async def _run_loop(self) -> None:
        global shutdown_requested

        async def periodic_check():
            global shutdown_requested
            # Attente initiale de 10s pour laisser le bot Discord se connecter
            if self.bot:
                await asyncio.sleep(10)

            while not shutdown_requested:
                forced, self._check_requested = self._check_requested, False
                # En pause, seule une verification demandee explicitement a lieu
                if self.settings.values["paused"] and not forced:
                    await self._sleep(self._next_delay())
                    continue

                # Tenter l'authentification si pas encore fait
                if not self.authenticated:
                    if not self.authenticate():
                        self.logger.warning(
                            f"GAPS inaccessible (echecs consecutifs: {self.auth_failures})"
                        )
                        await self._sleep(self._next_delay())
                        continue

                try:
                    await self.check_and_notify()
                except Exception as e:
                    self.last_error = f"Erreur durant la verification : {e}"
                    self.logger.exception(f"Erreur durant la verification: {e}")

                await self._sleep(self._next_delay())

        token = os.environ.get("GAPS_BOT_CONTROL_TOKEN", "")
        if token:
            await ControlAPI(self, token).start()
        else:
            self.logger.warning("GAPS_BOT_CONTROL_TOKEN absent : API de controle desactivee")

        if not self.bot:
            await periodic_check()
            return

        try:
            check_task = asyncio.create_task(periodic_check())
            await self.bot.start(self.bot.token)
            check_task.cancel()
            try:
                await check_task
            except asyncio.CancelledError:
                pass
        except Exception as e:
            self.logger.error(f"Erreur bot Discord: {e}")

    def run_once(self) -> int:
        self.state.load()
        self.first_run = len(self.state.grades) == 0
        self.bot = None

        if not self.authenticate():
            self.logger.error("Impossible de s'authentifier")
            return 0

        try:
            return asyncio.run(self.check_and_notify())
        except Exception as e:
            self.logger.exception(f"Erreur: {e}")
            return 0


def main():
    parser = argparse.ArgumentParser(
        description="GAPS Grade Notifier -- Docker Edition",
    )

    parser.add_argument("--config", "-c", type=Path, default=Path(__file__).parent / "config.yaml")
    parser.add_argument("--once", "-1", action="store_true")
    parser.add_argument("--dry-run", "-n", action="store_true")

    args = parser.parse_args()

    try:
        config = load_config(args.config)
    except Exception as e:
        print(f"Erreur de configuration: {e}", file=sys.stderr)
        sys.exit(1)

    if not config.gaps.username or not config.gaps.password:
        print("Erreur: username et password GAPS requis", file=sys.stderr)
        print("  GAPS_BOT_GAPS_USERNAME=...", file=sys.stderr)
        print("  GAPS_BOT_GAPS_PASSWORD=...", file=sys.stderr)
        sys.exit(1)

    setup_logging(config)

    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    if args.once:
        app = GapsNotifierApp(config, dry_run=args.dry_run)
        app.run_once()
        return

    if not config.discord.bot_token or not config.discord.channel_id:
        logging.info("Discord non configure : notifications push uniquement")

    app = GapsNotifierApp(config, dry_run=args.dry_run)

    try:
        asyncio.run(app.run_with_bot())
    except KeyboardInterrupt:
        logging.info("Interruption clavier")
    except Exception as e:
        logging.exception(f"Erreur fatale: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
