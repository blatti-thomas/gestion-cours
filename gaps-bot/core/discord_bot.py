"""
Bot Discord avec slash commands.
"""

import asyncio
import logging
from datetime import datetime, timedelta
from typing import Optional, Callable, Awaitable

import discord
from discord import app_commands

from models import Change, ChangeType

logger = logging.getLogger(__name__)

COLORS = {
    ChangeType.NEW: 0x00FF00,
    ChangeType.UPDATED: 0xFFA500,
    ChangeType.REMOVED: 0xFF0000,
}

class GapsDiscordBot(discord.Client):
    def __init__(
        self,
        token: str,
        channel_id: int,
        guild_id: Optional[int] = None,
        role_id: Optional[int] = None,
        check_callback: Optional[Callable[[], Awaitable[int]]] = None,
    ):
        intents = discord.Intents.default()
        intents.guilds = True
        super().__init__(intents=intents)

        self.token = token
        self.channel_id = channel_id
        self.guild_id = guild_id
        self.role_id = role_id
        self.check_callback = check_callback

        self.last_check: Optional[datetime] = None
        self.check_count = 0
        self.notification_count = 0
        self.start_time: Optional[datetime] = None
        self.tracked_grades = 0
        self.tree = app_commands.CommandTree(self)
        self.interval_seconds = 300

    async def setup_hook(self):
        self._register_commands()
        if self.guild_id:
            guild = discord.Object(id=self.guild_id)
            self.tree.copy_global_to(guild=guild)
            await self.tree.sync(guild=guild)
        else:
            await self.tree.sync()

    def _register_commands(self):
        @self.tree.command(name="status", description="Afficher le statut du bot GAPS")
        async def status_command(interaction: discord.Interaction):
            await self._handle_status(interaction)

        @self.tree.command(name="check", description="Forcer une verification immediate des notes")
        async def check_command(interaction: discord.Interaction):
            await self._handle_check(interaction)

        @self.tree.command(name="help", description="Afficher l'aide du bot")
        async def help_command(interaction: discord.Interaction):
            await self._handle_help(interaction)

    async def on_ready(self):
        self.start_time = datetime.now()
        logger.info(f"Bot connecte comme {self.user.name} ({self.user.id})")
        await self.change_presence(
            activity=discord.Activity(
                type=discord.ActivityType.watching,
                name="les notes GAPS"
            )
        )

    async def _handle_status(self, interaction: discord.Interaction):
        uptime = "N/A"
        if self.start_time:
            delta = datetime.now() - self.start_time
            hours, remainder = divmod(int(delta.total_seconds()), 3600)
            minutes, seconds = divmod(remainder, 60)
            uptime = f"{hours}h {minutes}m {seconds}s"

        last_check_str = "Jamais"
        next_check_str = "N/A"
        if self.last_check:
            ago = datetime.now() - self.last_check
            last_check_str = f"Il y a {int(ago.total_seconds())}s"
            next_check = self.last_check + timedelta(seconds=self.interval_seconds)
            remaining = (next_check - datetime.now()).total_seconds()
            next_check_str = f"Dans {int(remaining)}s" if remaining > 0 else "Imminent"

        embed = discord.Embed(title="Statut du Bot GAPS", color=0x7289DA, timestamp=datetime.utcnow())
        embed.add_field(name="Uptime", value=uptime, inline=True)
        embed.add_field(name="Notes suivies", value=str(self.tracked_grades), inline=True)
        embed.add_field(name="Notifications", value=str(self.notification_count), inline=True)
        embed.add_field(name="Derniere verif", value=last_check_str, inline=True)
        embed.add_field(name="Prochaine verif", value=next_check_str, inline=True)
        embed.add_field(name="Verifications", value=str(self.check_count), inline=True)
        embed.set_footer(text="GAPS Bot Docker")

        await interaction.response.send_message(embed=embed, ephemeral=True)

    async def _handle_check(self, interaction: discord.Interaction):
        await interaction.response.defer(ephemeral=True)
        if self.check_callback:
            try:
                count = await self.check_callback()
                message = f"Verification terminee : **{count}** changement(s)" if count > 0 else "Verification terminee : aucun changement"
            except Exception as e:
                message = f"Erreur lors de la verification : {e}"
        else:
            message = "Callback non configure"
        await interaction.followup.send(message, ephemeral=True)

    async def _handle_help(self, interaction: discord.Interaction):
        embed = discord.Embed(title="Aide - GAPS Bot", description="Bot de surveillance des notes GAPS", color=0x00FF00)
        embed.add_field(name="/status", value="Affiche le statut actuel du bot", inline=False)
        embed.add_field(name="/check", value="Force une verification immediate", inline=False)
        embed.add_field(name="/help", value="Affiche cette aide", inline=False)
        embed.set_footer(text="Les reponses sont ephemereres")
        await interaction.response.send_message(embed=embed, ephemeral=True)

    async def send_grade_notification(self, change: Change) -> bool:
        try:
            channel = self.get_channel(self.channel_id)
            if not channel:
                channel = await self.fetch_channel(self.channel_id)
            if not channel:
                return False

            embed = self._build_grade_embed(change)
            content = f"<@&{self.role_id}>" if self.role_id else None
            await channel.send(content=content, embed=embed, allowed_mentions=self._mentions())
            self.notification_count += 1
            return True
        except discord.DiscordException as e:
            logger.error(f"Erreur Discord: {e}")
            return False

    def _mentions(self) -> discord.AllowedMentions:
        # Liste blanche : seul le role configure peut etre mentionne, jamais
        # @everyone/@here (le bot est administrateur du serveur)
        return discord.AllowedMentions(
            everyone=False, users=False,
            roles=[discord.Object(id=self.role_id)] if self.role_id else False,
        )

    async def send_test_message(self) -> bool:
        # Meme salon et meme mention que les vraies notifications
        try:
            channel = self.get_channel(self.channel_id) or await self.fetch_channel(self.channel_id)
            embed = discord.Embed(
                title="Test -- GAPS Bot",
                description="Message de test envoye depuis l'application : les notifications arriveront ici.",
                color=0xF4F4F4,
                timestamp=datetime.utcnow(),
            )
            content = f"<@&{self.role_id}>" if self.role_id else None
            await channel.send(content=content, embed=embed, allowed_mentions=self._mentions())
            return True
        except discord.DiscordException as e:
            logger.error(f"Erreur Discord (test): {e}")
            return False

    async def send_custom_message(self, title: str, body: str, mention_role: bool) -> bool:
        # Message redige depuis l'application : la mention du role est un choix explicite,
        # et la liste blanche neutralise tout @everyone/@here tape dans le texte
        try:
            channel = self.get_channel(self.channel_id) or await self.fetch_channel(self.channel_id)
            embed = discord.Embed(title=title or None, description=body, color=0xF4F4F4, timestamp=datetime.utcnow())
            content = f"<@&{self.role_id}>" if mention_role and self.role_id else None
            await channel.send(content=content, embed=embed, allowed_mentions=self._mentions())
            return True
        except discord.DiscordException as e:
            logger.error(f"Erreur Discord (message): {e}")
            return False

    def _build_grade_embed(self, change: Change) -> discord.Embed:
        color = COLORS.get(change.type, 0x7289DA)

        if change.type == ChangeType.NEW:
            title = f"{change.course} -- Nouvelle note"
        elif change.type == ChangeType.UPDATED:
            title = f"{change.course} -- Moyenne de classe modifiee"
        else:
            title = f"{change.course} -- Note supprimee"

        date_str = change.date.strftime("%d.%m.%Y")
        description = f"**{change.description}** ({date_str})"
        if change.group:
            description += f"\n_{change.group}_"

        embed = discord.Embed(title=title, description=description, color=color, timestamp=datetime.utcnow())

        if change.type == ChangeType.UPDATED:
            if change.old_mean != change.new_mean:
                embed.add_field(name="Moyenne classe", value=f"~~{change.old_mean or '-'}~~ -> **{change.new_mean}**", inline=True)
            else:
                embed.add_field(name="Moyenne classe", value=change.new_mean or "-", inline=True)
        elif change.type == ChangeType.NEW:
            embed.add_field(name="Moyenne classe", value=change.new_mean or "-", inline=True)

        if change.weight > 0:
            embed.add_field(name="Poids", value=f"{change.weight:.1f}%", inline=True)

        embed.set_footer(text="GAPS Bot")
        return embed

    def run_bot(self):
        self.run(self.token)

    async def start_bot(self):
        await self.start(self.token)

    async def close_bot(self):
        await self.close()
