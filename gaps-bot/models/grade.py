"""
Modeles de donnees pour les notes GAPS.

Structure hierarchique :
    CourseGrades (un cours)
        -> GradeGroup (un groupe de notes, ex: "Controle continu")
                -> Grade (une note individuelle)
"""

from dataclasses import dataclass, field
from datetime import date
from typing import Optional


@dataclass(frozen=True)
class Grade:
    description: str
    date: date
    grade: str
    class_mean: str
    weight: float

    def has_value(self) -> bool:
        if not self.grade or self.grade.strip() in ("-", ""):
            return False
        try:
            float(self.grade.replace(",", "."))
            return True
        except ValueError:
            return False

    def numeric_value(self) -> Optional[float]:
        if not self.has_value():
            return None
        return float(self.grade.replace(",", "."))

    def to_dict(self) -> dict:
        return {
            "description": self.description,
            "date": self.date.isoformat(),
            "grade": self.grade,
            "class_mean": self.class_mean,
            "weight": self.weight,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "Grade":
        return cls(
            description=data["description"],
            date=date.fromisoformat(data["date"]) if isinstance(data["date"], str) else data["date"],
            grade=data["grade"],
            class_mean=data["class_mean"],
            weight=float(data["weight"]),
        )


@dataclass(frozen=True)
class GradeGroup:
    name: str
    mean: str
    weight: int
    grades: tuple[Grade, ...] = field(default_factory=tuple)

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "mean": self.mean,
            "weight": self.weight,
            "grades": [g.to_dict() for g in self.grades],
        }

    @classmethod
    def from_dict(cls, data: dict) -> "GradeGroup":
        return cls(
            name=data["name"],
            mean=data["mean"],
            weight=int(data["weight"]),
            grades=tuple(Grade.from_dict(g) for g in data.get("grades", [])),
        )


@dataclass(frozen=True)
class CourseGrades:
    name: str
    global_mean: str
    has_exam: bool
    groups: tuple[GradeGroup, ...] = field(default_factory=tuple)

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "global_mean": self.global_mean,
            "has_exam": self.has_exam,
            "groups": [g.to_dict() for g in self.groups],
        }

    @classmethod
    def from_dict(cls, data: dict) -> "CourseGrades":
        return cls(
            name=data["name"],
            global_mean=data["global_mean"],
            has_exam=data["has_exam"],
            groups=tuple(GradeGroup.from_dict(g) for g in data.get("groups", [])),
        )

    def all_grades(self) -> list[tuple[str, Grade]]:
        result = []
        for group in self.groups:
            for grade in group.grades:
                result.append((group.name, grade))
        return result
