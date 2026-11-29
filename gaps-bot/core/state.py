"""
Gestion de l'etat persistant.
"""

import json
import shutil
from datetime import datetime
from pathlib import Path
from typing import Optional
import logging

logger = logging.getLogger(__name__)

STATE_VERSION = 1


class StateManager:
    def __init__(self, state_path, backup_on_change: bool = True):
        self.state_path = Path(state_path)
        self.backup_on_change = backup_on_change
        self._state: dict = None

    def load(self) -> dict:
        if not self.state_path.exists():
            logger.info(f"Fichier d'etat inexistant, creation: {self.state_path}")
            self._state = self._empty_state()
            self.state_path.parent.mkdir(parents=True, exist_ok=True)
            self.save()
            return self._state

        try:
            with open(self.state_path, "r", encoding="utf-8") as f:
                self._state = json.load(f)

            file_version = self._state.get("version", 0)
            if file_version < STATE_VERSION:
                logger.info(f"Migration de l'etat v{file_version} -> v{STATE_VERSION}")
                self._state = self._migrate(self._state, file_version)
                self.save()

            logger.debug(f"Etat charge: {len(self._state.get('grades', {}))} notes")
            return self._state

        except json.JSONDecodeError as e:
            logger.error(f"Erreur de parsing JSON: {e}")
            corrupted_path = self.state_path.with_suffix(".corrupted.json")
            shutil.copy(self.state_path, corrupted_path)
            logger.warning(f"Fichier corrompu sauvegarde: {corrupted_path}")
            self._state = self._empty_state()
            return self._state

    def save(self) -> None:
        if self._state is None:
            raise RuntimeError("Aucun etat a sauvegarder. Appeler load() d'abord.")

        if self.backup_on_change and self.state_path.exists():
            self._create_backup()

        self._state["last_check"] = datetime.now().isoformat()

        self.state_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = self.state_path.with_suffix(".tmp")
        with open(tmp_path, "w", encoding="utf-8") as f:
            json.dump(self._state, f, indent=2, ensure_ascii=False)

        tmp_path.replace(self.state_path)
        logger.debug(f"Etat sauvegarde: {self.state_path}")

    def _create_backup(self) -> None:
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup_dir = self.state_path.parent / "backups"
        backup_dir.mkdir(parents=True, exist_ok=True)
        backup_path = backup_dir / f"state.backup_{timestamp}.json"

        existing_backups = sorted(backup_dir.glob("state.backup_*.json"))
        if len(existing_backups) >= 10:
            for old_backup in existing_backups[:-9]:
                old_backup.unlink()

        shutil.copy(self.state_path, backup_path)
        logger.debug(f"Backup cree: {backup_path}")

    def _empty_state(self) -> dict:
        return {
            "version": STATE_VERSION,
            "last_check": None,
            "grades": {},
        }

    def _migrate(self, old_state: dict, from_version: int) -> dict:
        new_state = self._empty_state()
        new_state["grades"] = old_state.get("grades", {})
        new_state["last_check"] = old_state.get("last_check")
        return new_state

    @property
    def grades(self) -> dict:
        if self._state is None:
            self.load()
        return self._state.get("grades", {})

    @property
    def last_check(self) -> Optional[datetime]:
        if self._state is None:
            self.load()
        ts = self._state.get("last_check")
        if ts:
            return datetime.fromisoformat(ts)
        return None

    def get_grade(self, key: str) -> Optional[dict]:
        return self.grades.get(key)

    def update_grade(self, key: str, data: dict) -> None:
        if self._state is None:
            self.load()

        now = datetime.now().isoformat()
        existing = self._state["grades"].get(key)
        if existing is None:
            data["first_seen"] = now
            data["last_modified"] = now
        else:
            data["first_seen"] = existing.get("first_seen", now)
            data["last_modified"] = now

        self._state["grades"][key] = data

    def remove_grade(self, key: str) -> bool:
        if self._state is None:
            self.load()
        if key in self._state["grades"]:
            del self._state["grades"][key]
            return True
        return False

    def grade_exists(self, key: str) -> bool:
        return key in self.grades

    def all_keys(self) -> set[str]:
        return set(self.grades.keys())
