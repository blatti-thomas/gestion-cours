"""
Modele pour representer un changement detecte.
"""

from dataclasses import dataclass
from datetime import date
from enum import Enum
from typing import Optional


class ChangeType(Enum):
    NEW = "new"
    UPDATED = "updated"
    REMOVED = "removed"


@dataclass(frozen=True)
class Change:
    type: ChangeType
    course: str
    group: str
    description: str
    date: date
    old_grade: Optional[str]
    new_grade: Optional[str]
    old_mean: Optional[str]
    new_mean: Optional[str]
    weight: float

    def is_significant(self) -> bool:
        if self.type == ChangeType.REMOVED:
            return True
        if not self.new_grade or self.new_grade.strip() in ("-", ""):
            return False
        try:
            float(self.new_grade.replace(",", "."))
            return True
        except ValueError:
            return False

    def grade_key(self) -> str:
        return f"{self.course}|{self.description}|{self.date.isoformat()}"

    def summary(self) -> str:
        if self.type == ChangeType.NEW:
            return f"Nouvelle note : {self.course} - {self.description} = {self.new_grade}"
        elif self.type == ChangeType.UPDATED:
            return f"Note modifiee : {self.course} - {self.description} : {self.old_grade} -> {self.new_grade}"
        else:
            return f"Note supprimee : {self.course} - {self.description}"
