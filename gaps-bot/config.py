"""
Gestion de la configuration.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import yaml


@dataclass
class GapsConfig:
    url: str
    username: str
    password: str
    years: list[int]
    timeout: int
    student_id: Optional[int] = None


@dataclass
class DiscordConfig:
    webhook_url: str
    bot_token: Optional[str] = None
    channel_id: Optional[str] = None
    guild_id: Optional[str] = None
    role_id: Optional[str] = None
    dm_user_id: Optional[str] = None


@dataclass
class ScheduleConfig:
    interval_seconds: int
    retry_count: int
    retry_delay_seconds: int
    inter_request_seconds: int = 3
    quiet_start: int = 23
    quiet_end: int = 7
    timezone: str = "Europe/Zurich"


@dataclass
class StateConfig:
    file: str
    backup_on_change: bool


@dataclass
class LoggingConfig:
    level: str
    file: str
    format: str


@dataclass
class PushConfig:
    enabled: bool
    api_url: str


@dataclass
class Config:
    gaps: GapsConfig
    discord: DiscordConfig
    schedule: ScheduleConfig
    state: StateConfig
    logging: LoggingConfig
    push: PushConfig
    base_path: Path = None


def _env_override(section: str, key: str, default: str) -> str:
    env_key = f"GAPS_BOT_{section.upper()}_{key.upper()}"
    value = os.environ.get(env_key, default)
    if isinstance(value, str) and value.startswith("${") and value.endswith("}"):
        var_name = value[2:-1]
        value = os.environ.get(var_name, "")
    return value


def _get_all_academic_years() -> list[int]:
    from datetime import date
    today = date.today()
    current_year = today.year if today.month >= 9 else today.year - 1
    return list(range(2020, current_year + 1))


def load_config(config_path: Optional[Path] = None) -> Config:
    if config_path is None:
        config_path = Path(__file__).parent / "config.yaml"

    base_path = config_path.parent

    with open(config_path, "r", encoding="utf-8") as f:
        raw = yaml.safe_load(f)

    gaps_raw = raw.get("gaps", {})
    discord_raw = raw.get("discord", {})
    schedule_raw = raw.get("schedule", {})
    state_raw = raw.get("state", {})
    logging_raw = raw.get("logging", {})
    push_raw = raw.get("push", {})

    years = gaps_raw.get("years", [])
    # Liste vide : main.py calcule les annees recentes a chaque cycle

    student_id_str = _env_override("gaps", "student_id", str(gaps_raw.get("student_id", "")))
    student_id = int(student_id_str) if student_id_str.strip() else None

    gaps = GapsConfig(
        url=_env_override("gaps", "url", gaps_raw.get("url", "https://gaps.heig-vd.ch")),
        username=_env_override("gaps", "username", gaps_raw.get("username", "")),
        password=_env_override("gaps", "password", gaps_raw.get("password", "")),
        years=years,
        timeout=int(_env_override("gaps", "timeout", str(gaps_raw.get("timeout", 45)))),
        student_id=student_id,
    )

    discord = DiscordConfig(
        webhook_url=_env_override("discord", "webhook_url", discord_raw.get("webhook_url", "")),
        bot_token=_env_override("discord", "bot_token", discord_raw.get("bot_token", "")),
        channel_id=_env_override("discord", "channel_id", discord_raw.get("channel_id", "")),
        guild_id=_env_override("discord", "guild_id", discord_raw.get("guild_id", "")),
        role_id=_env_override("discord", "role_id", discord_raw.get("role_id", "")),
        dm_user_id=_env_override("discord", "dm_user_id", discord_raw.get("dm_user_id", "")),
    )

    schedule = ScheduleConfig(
        interval_seconds=int(_env_override("schedule", "interval_seconds", str(schedule_raw.get("interval_seconds", 300)))),
        retry_count=int(_env_override("schedule", "retry_count", str(schedule_raw.get("retry_count", 3)))),
        retry_delay_seconds=int(_env_override("schedule", "retry_delay_seconds", str(schedule_raw.get("retry_delay_seconds", 10)))),
        inter_request_seconds=int(_env_override("schedule", "inter_request_seconds", str(schedule_raw.get("inter_request_seconds", 3)))),
        quiet_start=int(_env_override("schedule", "quiet_start", str(schedule_raw.get("quiet_start", 23)))),
        quiet_end=int(_env_override("schedule", "quiet_end", str(schedule_raw.get("quiet_end", 7)))),
        timezone=_env_override("schedule", "timezone", schedule_raw.get("timezone", "Europe/Zurich")),
    )

    state = StateConfig(
        file=_env_override("state", "file", state_raw.get("file", "/data/state.json")),
        backup_on_change=state_raw.get("backup_on_change", True),
    )

    logging_cfg = LoggingConfig(
        level=_env_override("logging", "level", logging_raw.get("level", "INFO")),
        file=_env_override("logging", "file", logging_raw.get("file", "")),
        format=logging_raw.get("format", "simple"),
    )

    push = PushConfig(
        enabled=push_raw.get("enabled", True),
        api_url=_env_override("push", "api_url", push_raw.get("api_url", "http://gestion-cours:3000/api/push/send")),
    )

    return Config(
        gaps=gaps,
        discord=discord,
        schedule=schedule,
        state=state,
        logging=logging_cfg,
        push=push,
        base_path=base_path,
    )
