"""
Detection des changements de notes.
"""

import logging
from datetime import date
from typing import Optional

from models import Grade, GradeGroup, CourseGrades, Change, ChangeType

logger = logging.getLogger(__name__)


def normalize_value(value) -> str:
    if value is None:
        return ""
    return " ".join(str(value).strip().split())


def make_grade_key(course: str, description: str, grade_date: date) -> str:
    return f"{course}|{description}|{grade_date.isoformat()}"


def has_numeric_value(grade_str: str) -> bool:
    if not grade_str or grade_str.strip() in ("-", "", "N/A"):
        return False
    try:
        float(grade_str.strip().replace(",", "."))
        return True
    except ValueError:
        return False


def build_index(courses: list[CourseGrades]) -> dict[str, dict]:
    index = {}
    for course in courses:
        for group in course.groups:
            for grade in group.grades:
                key = make_grade_key(course.name, grade.description, grade.date)
                index[key] = {
                    "grade": grade.grade,
                    "class_mean": grade.class_mean,
                    "weight": grade.weight,
                    "course": course.name,
                    "group": group.name,
                    "group_mean": group.mean,
                    "group_weight": group.weight,
                    "course_mean": course.global_mean,
                    "has_exam": course.has_exam,
                    "description": grade.description,
                    "date": grade.date.isoformat(),
                }
    return index


def compute_changes(
    old_state: dict[str, dict],
    new_courses: list[CourseGrades],
    detect_removals: bool = True,
) -> list[Change]:
    changes: list[Change] = []
    new_index = build_index(new_courses)

    for key, new_data in new_index.items():
        old_data = old_state.get(key)

        if old_data is None:
            change = Change(
                type=ChangeType.NEW,
                course=new_data["course"],
                group=new_data["group"],
                description=new_data["description"],
                date=date.fromisoformat(new_data["date"]),
                old_grade=None,
                new_grade=new_data["grade"],
                old_mean=None,
                new_mean=new_data["class_mean"],
                weight=new_data["weight"],
            )
            if change.is_significant():
                logger.info(f"Nouvelle note detectee: {key} = {new_data['grade']}")
                changes.append(change)
        else:
            old_grade_norm = normalize_value(old_data.get("grade"))
            new_grade_norm = normalize_value(new_data["grade"])
            old_mean_norm = normalize_value(old_data.get("class_mean"))
            new_mean_norm = normalize_value(new_data["class_mean"])

            grade_changed = old_grade_norm != new_grade_norm
            mean_changed = old_mean_norm != new_mean_norm

            if grade_changed or mean_changed:
                change = Change(
                    type=ChangeType.UPDATED,
                    course=new_data["course"],
                    group=new_data["group"],
                    description=new_data["description"],
                    date=date.fromisoformat(new_data["date"]),
                    old_grade=old_data.get("grade"),
                    new_grade=new_data["grade"],
                    old_mean=old_data.get("class_mean"),
                    new_mean=new_data["class_mean"],
                    weight=new_data["weight"],
                )
                if change.is_significant():
                    logger.info(f"Note modifiee: {key}")
                    changes.append(change)

    if detect_removals:
        old_keys = set(old_state.keys())
        new_keys = set(new_index.keys())
        removed_keys = old_keys - new_keys

        for key in removed_keys:
            old_data = old_state[key]
            change = Change(
                type=ChangeType.REMOVED,
                course=old_data.get("course", key.split("|")[0]),
                group=old_data.get("group", ""),
                description=old_data.get("description", key.split("|")[1] if "|" in key else ""),
                date=date.fromisoformat(old_data["date"]) if "date" in old_data else date.today(),
                old_grade=old_data.get("grade"),
                new_grade=None,
                old_mean=old_data.get("class_mean"),
                new_mean=None,
                weight=old_data.get("weight", 0),
            )
            logger.warning(f"Note supprimee detectee: {key}")
            changes.append(change)

    return changes
