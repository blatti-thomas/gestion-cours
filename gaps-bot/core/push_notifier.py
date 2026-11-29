"""
Push Notifier — Envoie des notifications push via l'API gestion-cours.

Quand le gaps-bot detecte de nouvelles notes, ce module appelle
POST http://gestion-cours:3000/api/push/send
pour envoyer une notification push sur l'iPhone via la PWA.
"""

import logging
from typing import Optional

import requests

from models import Change, ChangeType

logger = logging.getLogger(__name__)


class PushNotifier:
    """Envoie des push notifications via l'API de gestion-cours."""

    def __init__(self, api_url: str, timeout: int = 10):
        self.api_url = api_url
        self.timeout = timeout
        logger.info(f"Push notifier configure: {api_url}")

    def notify_change(self, change: Change) -> bool:
        """
        Envoie une notification push pour un changement de note.

        Returns:
            True si envoye avec succes
        """
        # Construire le message selon le type de changement
        if change.type == ChangeType.NEW:
            title = f"Nouvelle note — {change.course}"
            body = f"{change.description}: {change.new_grade}"
            if change.new_mean and change.new_mean != "-":
                body += f" (moy. classe: {change.new_mean})"
            tag = f"grade-new-{change.grade_key()}"
        elif change.type == ChangeType.UPDATED:
            title = f"Note modifiee — {change.course}"
            body = f"{change.description}: {change.old_grade} → {change.new_grade}"
            tag = f"grade-upd-{change.grade_key()}"
        else:  # REMOVED
            title = f"Note supprimee — {change.course}"
            body = f"{change.description} a ete retiree"
            tag = f"grade-del-{change.grade_key()}"

        payload = {
            "title": title,
            "body": body,
            "tag": tag,
            "type": "grade",
            "url": "/grades",
        }

        try:
            response = requests.post(
                self.api_url,
                json=payload,
                timeout=self.timeout,
            )

            if response.status_code == 200:
                result = response.json()
                logger.info(
                    f"Push notification envoyee: {result.get('sent', 0)} succes, "
                    f"{result.get('failed', 0)} echecs"
                )
                return result.get("sent", 0) > 0
            else:
                logger.error(
                    f"Erreur push API {response.status_code}: {response.text[:200]}"
                )
                return False

        except requests.ConnectionError:
            logger.warning(
                "Push notification: impossible de joindre gestion-cours "
                f"({self.api_url}). Le container est-il demarre?"
            )
            return False
        except requests.RequestException as e:
            logger.error(f"Erreur push notification: {e}")
            return False

    def notify_changes(self, changes: list[Change]) -> int:
        """
        Envoie des notifications pour plusieurs changements.

        Returns:
            Nombre de notifications envoyees avec succes
        """
        sent = 0
        for change in changes:
            if change.is_significant():
                if self.notify_change(change):
                    sent += 1
        logger.info(f"Push notifications: {sent}/{len(changes)} envoyees")
        return sent

    def test(self) -> bool:
        """Envoie une notification de test."""
        payload = {
            "title": "GAPS Bot",
            "body": "Les notifications de notes fonctionnent !",
            "tag": "gaps-test",
            "type": "grade",
            "url": "/grades",
        }
        try:
            response = requests.post(
                self.api_url,
                json=payload,
                timeout=self.timeout,
            )
            return response.status_code == 200
        except requests.RequestException as e:
            logger.error(f"Erreur test push: {e}")
            return False
