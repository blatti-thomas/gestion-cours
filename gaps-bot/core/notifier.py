"""
Notification Discord via Webhook ou Bot API.
"""

import logging
from datetime import datetime
from typing import Optional

import requests

from models import Change, ChangeType

logger = logging.getLogger(__name__)

COLORS = {
    ChangeType.NEW: 0x00FF00,
    ChangeType.UPDATED: 0xFFA500,
    ChangeType.REMOVED: 0xFF0000,
}

DISCORD_API_BASE = "https://discord.com/api/v10"
SUPPRESS_NOTIFICATIONS = 1 << 12  # flag Discord : message sans notification push


class DiscordNotifier:
    def __init__(
        self,
        webhook_url: Optional[str] = None,
        bot_token: Optional[str] = None,
        channel_id: Optional[str] = None,
        role_id: Optional[str] = None,
        timeout: int = 30,
    ):
        self.webhook_url = webhook_url
        self.bot_token = bot_token
        self.channel_id = channel_id
        self.role_id = role_id
        self.timeout = timeout

        if bot_token and channel_id:
            self.mode = "bot"
        elif webhook_url:
            self.mode = "webhook"
        else:
            self.mode = None

    def send_changes(self, changes: list[Change]) -> int:
        if not self.mode:
            return 0
        sent = 0
        for change in changes:
            if self._send_single(change):
                sent += 1
        return sent

    def _send_single(self, change: Change) -> bool:
        payload = self._build_payload(change)
        if self.mode == "bot":
            return self._send_via_bot(payload)
        else:
            return self._send_via_webhook(payload)

    def _send_via_webhook(self, payload: dict) -> bool:
        try:
            response = requests.post(self.webhook_url, json=payload, timeout=self.timeout)
            return response.status_code == 204
        except requests.RequestException as e:
            logger.error(f"Erreur webhook: {e}")
            return False

    def _send_via_bot(self, payload: dict) -> bool:
        url = f"{DISCORD_API_BASE}/channels/{self.channel_id}/messages"
        headers = {
            "Authorization": f"Bot {self.bot_token}",
            "Content-Type": "application/json",
        }
        try:
            response = requests.post(url, json=payload, headers=headers, timeout=self.timeout)
            return response.status_code == 200
        except requests.RequestException as e:
            logger.error(f"Erreur bot API: {e}")
            return False

    def _build_payload(self, change: Change) -> dict:
        embed = self._build_embed(change)
        payload = {"embeds": [embed], "allowed_mentions": {"parse": []}, "flags": SUPPRESS_NOTIFICATIONS}
        return payload

    def _build_embed(self, change: Change) -> dict:
        color = COLORS.get(change.type, 0x7289DA)

        if change.type == ChangeType.NEW:
            title = f"{change.course} -- Nouvelle note"
        elif change.type == ChangeType.UPDATED:
            title = f"{change.course} -- Note modifiee"
        else:
            title = f"{change.course} -- Note supprimee"

        date_str = change.date.strftime("%d.%m.%Y")
        description = f"**{change.description}** ({date_str})"
        if change.group:
            description += f"\n_{change.group}_"

        fields = []
        if change.type == ChangeType.UPDATED:
            if change.old_mean != change.new_mean:
                fields.append({"name": "Moyenne classe", "value": f"~~{change.old_mean or '-'}~~ -> **{change.new_mean}**", "inline": True})
            else:
                fields.append({"name": "Moyenne classe", "value": change.new_mean or "-", "inline": True})
        elif change.type == ChangeType.NEW:
            fields.append({"name": "Moyenne classe", "value": change.new_mean or "-", "inline": True})

        if change.weight > 0:
            fields.append({"name": "Poids", "value": f"{change.weight:.1f}%", "inline": True})

        return {
            "title": title,
            "description": description,
            "color": color,
            "fields": fields,
            "timestamp": datetime.utcnow().isoformat(),
            "footer": {"text": "GAPS Bot"},
        }

    def send_dm(self, user_id: str, message: str = None, embed: dict = None) -> bool:
        if not self.bot_token or not user_id:
            return False
        create_dm_url = f"{DISCORD_API_BASE}/users/@me/channels"
        headers = {
            "Authorization": f"Bot {self.bot_token}",
            "Content-Type": "application/json",
        }
        try:
            response = requests.post(create_dm_url, json={"recipient_id": user_id}, headers=headers, timeout=self.timeout)
            if response.status_code not in (200, 201):
                return False
            dm_channel_id = response.json().get("id")
            if not dm_channel_id:
                return False

            send_url = f"{DISCORD_API_BASE}/channels/{dm_channel_id}/messages"
            payload = {"allowed_mentions": {"parse": []}}
            if message:
                payload["content"] = message
            if embed:
                payload["embeds"] = [embed]
            if not (message or embed):
                return False

            response = requests.post(send_url, json=payload, headers=headers, timeout=self.timeout)
            return response.status_code == 200
        except requests.RequestException as e:
            logger.error(f"Erreur DM: {e}")
            return False

    def send_change_dm(self, user_id: str, change) -> bool:
        embed = self._build_embed(change)
        # Le DM est le seul canal qui porte la note personnelle
        if change.type == ChangeType.UPDATED:
            mine = f"{change.old_grade or '-'} -> **{change.new_grade or '-'}**"
        elif change.type == ChangeType.REMOVED:
            mine = f"~~{change.old_grade or '-'}~~"
        else:
            mine = f"**{change.new_grade or '-'}**"
        embed["fields"].insert(0, {"name": "Ta note", "value": mine, "inline": True})
        return self.send_dm(user_id, embed=embed)
