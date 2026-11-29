"""Reglages modifiables a chaud et historique des notifications, persistes dans /data."""

import json
import logging
import os
from typing import Any

logger = logging.getLogger(__name__)

# 15 min - 2 h : l'interface ne doit jamais permettre une cadence insistante
INTERVAL_MIN, INTERVAL_MAX = 900, 7200


def write_json_atomic(path: str, data: Any) -> None:
    tmp = f"{path}.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False)
    os.replace(tmp, path)


def _snowflake(value: Any, field: str, optional: bool) -> str:
    value = "" if value is None else str(value).strip()
    if not value and optional:
        return ""
    if not (value.isdigit() and 17 <= len(value) <= 20):
        raise ValueError(f"{field} : identifiant Discord invalide")
    return value


def _bool(value: Any, field: str) -> bool:
    if not isinstance(value, bool):
        raise ValueError(f"{field} : vrai ou faux attendu")
    return value


def _int(value: Any, field: str, low: int, high: int) -> int:
    if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
        raise ValueError(f"{field} : entier entre {low} et {high} attendu")
    return value


VALIDATORS = {
    "channel_id": lambda v: _snowflake(v, "channel_id", optional=False),
    "role_id": lambda v: _snowflake(v, "role_id", optional=True),
    "dm_user_id": lambda v: _snowflake(v, "dm_user_id", optional=True),
    "post_channel": lambda v: _bool(v, "post_channel"),
    "send_dm": lambda v: _bool(v, "send_dm"),
    "paused": lambda v: _bool(v, "paused"),
    "interval_seconds": lambda v: _int(v, "interval_seconds", INTERVAL_MIN, INTERVAL_MAX),
    "quiet_start": lambda v: _int(v, "quiet_start", 0, 23),
    "quiet_end": lambda v: _int(v, "quiet_end", 0, 23),
}


def validate(data: Any) -> dict:
    if not isinstance(data, dict):
        raise ValueError("objet JSON attendu")
    unknown = sorted(set(data) - set(VALIDATORS))
    if unknown:
        raise ValueError("champ(s) inconnu(s) : " + ", ".join(unknown))
    return {k: VALIDATORS[k](v) for k, v in data.items()}


class RuntimeSettings:
    """Reglages non secrets du bot, modifiables depuis l'application.

    Le fichier prime sur config.yaml / .env. Les secrets (token Discord,
    identifiants GAPS) n'y figurent jamais.
    """

    def __init__(self, path: str, defaults: dict):
        self.path = path
        self.values = dict(defaults)
        try:
            with open(path, encoding="utf-8") as f:
                self.values.update(validate(json.load(f)))
        except FileNotFoundError:
            pass
        except (OSError, ValueError) as e:
            logger.warning(f"Reglages illisibles ({path}), valeurs par defaut conservees: {e}")

    def update(self, data: Any) -> dict:
        clean = validate(data)
        self.values.update(clean)
        write_json_atomic(self.path, self.values)
        return self.values


class History:
    """Dernieres notifications Discord : type, cours, canaux -- jamais la note."""

    def __init__(self, path: str, limit: int = 50):
        self.path = path
        self.limit = limit
        try:
            with open(path, encoding="utf-8") as f:
                self.items = list(json.load(f))[:limit]
        except (OSError, ValueError):
            self.items = []

    def add(self, entry: dict) -> None:
        self.items.insert(0, entry)
        del self.items[self.limit:]
        try:
            write_json_atomic(self.path, self.items)
        except OSError as e:
            # L'historique ne doit jamais bloquer une notification
            logger.warning(f"Historique non enregistre: {e}")
