const express = require('express');
const fs = require('fs');
const path = require('path');

/**
 * Route /api/grades — Lecture du state.json de gaps-bot
 *
 * Le fichier state.json est partagé via un volume Docker :
 *   gaps-bot écrit dans /data/state.json
 *   gestion-cours lit    /data/gaps-bot/state.json
 *
 * Format state.json :
 * {
 *   "version": 1,
 *   "last_check": "2025-...",
 *   "grades": {
 *     "COURS|description|2025-01-15": {
 *       "grade": "5.2",
 *       "class_mean": "4.8",
 *       "weight": 33.33,
 *       "course": "COURS",
 *       "group": "Contrôle continu",
 *       "group_mean": "5.0",
 *       "group_weight": 60,
 *       "course_mean": "4.9",
 *       "has_exam": true,
 *       "description": "TE1",
 *       "date": "2025-01-15",
 *       "first_seen": "...",
 *       "last_modified": "..."
 *     }
 *   }
 * }
 *
 * Réponse API :
 * {
 *   "lastCheck": "...",
 *   "semesters": [
 *     { "academicYear": "2025-2026", "semester": "S1", "label": "2025-2026 S1", "isCurrent": true }
 *   ],
 *   "currentSemester": "2025-2026|S1",
 *   "courses": [
 *     {
 *       "name": "COURS",
 *       "courseMean": "4.9",
 *       "hasExam": true,
 *       "academicYear": "2025-2026",
 *       "semester": "S1",
 *       "semesterKey": "2025-2026|S1",
 *       "groups": [...]
 *     }
 *   ]
 * }
 */
// ─── Semester detection helpers ─────────────────────────────────────────────

/**
 * Determine academic year and semester from a date string (YYYY-MM-DD).
 * Swiss academic semesters:
 *   S1 = September to January  (academic year starts in September)
 *   S2 = February to August
 *
 * Examples:
 *   2025-09-15 → { academicYear: "2025-2026", semester: "S1" }
 *   2026-01-20 → { academicYear: "2025-2026", semester: "S1" }
 *   2026-02-10 → { academicYear: "2025-2026", semester: "S2" }
 *   2025-06-01 → { academicYear: "2024-2025", semester: "S2" }
 */
function detectSemester(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;

  const month = d.getMonth() + 1; // 1-12
  const year = d.getFullYear();

  if (month >= 9) {
    // Sep-Dec → S1 of year/(year+1)
    return { academicYear: `${year}-${year + 1}`, semester: 'S1' };
  } else if (month <= 1) {
    // Jan → S1 of (year-1)/year (still part of fall semester)
    return { academicYear: `${year - 1}-${year}`, semester: 'S1' };
  } else {
    // Feb-Aug → S2 of (year-1)/year
    return { academicYear: `${year - 1}-${year}`, semester: 'S2' };
  }
}

/**
 * Determine the current semester based on today's date.
 */
function getCurrentSemester() {
  return detectSemester(new Date().toISOString().split('T')[0]);
}

module.exports = function (dataDir) {
  const router = express.Router();

  // Chemin vers le state.json de gaps-bot (volume partagé)
  const statePath = path.join(dataDir, 'gaps-bot', 'state.json');

  router.get('/', (req, res) => {
    // Vérifier que le fichier existe
    if (!fs.existsSync(statePath)) {
      return res.json({
        lastCheck: null,
        courses: [],
        status: 'no_data',
        message: 'Aucune donnée GAPS disponible. Le bot n\'a pas encore effectué de vérification.',
      });
    }

    try {
      const raw = fs.readFileSync(statePath, 'utf-8');
      const state = JSON.parse(raw);
      const grades = state.grades || {};
      const lastCheck = state.last_check || null;

      // Restructurer en hiérarchie : course → group → grades
      const courseMap = new Map();

      for (const [key, data] of Object.entries(grades)) {
        const courseName = data.course || key.split('|')[0];
        const groupName = data.group || 'Autre';

        if (!courseMap.has(courseName)) {
          courseMap.set(courseName, {
            name: courseName,
            courseMean: data.course_mean || '-',
            hasExam: data.has_exam || false,
            groups: new Map(),
          });
        }

        const course = courseMap.get(courseName);
        // Mettre à jour la moyenne du cours (la dernière valeur gagne)
        if (data.course_mean && data.course_mean !== '-') {
          course.courseMean = data.course_mean;
        }
        course.hasExam = data.has_exam || course.hasExam;

        if (!course.groups.has(groupName)) {
          course.groups.set(groupName, {
            name: groupName,
            groupMean: data.group_mean || '-',
            groupWeight: data.group_weight || 0,
            grades: [],
          });
        }

        const group = course.groups.get(groupName);
        // Mettre à jour la moyenne du groupe
        if (data.group_mean && data.group_mean !== '-') {
          group.groupMean = data.group_mean;
        }

        group.grades.push({
          description: data.description || key.split('|')[1] || '',
          date: data.date || '',
          grade: data.grade || '-',
          classMean: data.class_mean || '-',
          weight: data.weight || 0,
          firstSeen: data.first_seen || null,
          lastModified: data.last_modified || null,
        });
      }

      // Determine semester for each course based on its grade dates
      for (const [, course] of courseMap) {
        const allDates = Array.from(course.groups.values())
          .flatMap(g => g.grades)
          .map(g => g.date)
          .filter(Boolean);

        // Use the most common semester among the course's grades
        const semesterCounts = {};
        for (const dateStr of allDates) {
          const sem = detectSemester(dateStr);
          if (sem) {
            const key = `${sem.academicYear}|${sem.semester}`;
            semesterCounts[key] = (semesterCounts[key] || 0) + 1;
          }
        }

        // Pick the semester with the most grades
        let bestKey = null;
        let bestCount = 0;
        for (const [key, count] of Object.entries(semesterCounts)) {
          if (count > bestCount) {
            bestKey = key;
            bestCount = count;
          }
        }

        if (bestKey) {
          const [ay, sem] = bestKey.split('|');
          course.academicYear = ay;
          course.semester = sem;
          course.semesterKey = bestKey;
        } else {
          course.academicYear = 'Inconnu';
          course.semester = '';
          course.semesterKey = 'unknown';
        }
      }

      // Convertir les Maps en tableaux et trier
      const courses = Array.from(courseMap.values()).map(course => ({
        name: course.name,
        courseMean: course.courseMean,
        hasExam: course.hasExam,
        academicYear: course.academicYear,
        semester: course.semester,
        semesterKey: course.semesterKey,
        groups: Array.from(course.groups.values()).map(group => ({
          ...group,
          // Trier les notes par date (plus récente en premier)
          grades: group.grades.sort((a, b) => {
            if (!a.date) return 1;
            if (!b.date) return -1;
            return b.date.localeCompare(a.date);
          }),
        })),
      }));

      // Trier les cours par nom
      courses.sort((a, b) => a.name.localeCompare(b.name));

      // Build available semesters list
      const current = getCurrentSemester();
      const currentKey = current ? `${current.academicYear}|${current.semester}` : null;

      const semesterSet = new Set(courses.map(c => c.semesterKey).filter(k => k !== 'unknown'));
      // Le semestre en cours a toujours son onglet, meme avant la premiere note publiee
      const tabs = new Set(semesterSet);
      if (currentKey) tabs.add(currentKey);
      const semesters = Array.from(tabs)
        .sort()
        .reverse() // Most recent first
        .map(key => {
          const [ay, sem] = key.split('|');
          return {
            academicYear: ay,
            semester: sem,
            key,
            label: `${ay} ${sem}`,
            isCurrent: key === currentKey,
          };
        });

      // If current semester has no grades, default to the most recent one WITH grades
      const withGrades = Array.from(semesterSet).sort().reverse();
      const effectiveCurrentSemester = semesterSet.has(currentKey)
        ? currentKey
        : (withGrades[0] || currentKey || null);

      res.json({
        lastCheck,
        semesters,
        currentSemester: effectiveCurrentSemester,
        courses,
        status: 'ok',
        totalGrades: Object.keys(grades).length,
      });
    } catch (err) {
      console.error('Erreur lecture state.json:', err.message);
      res.status(500).json({
        lastCheck: null,
        courses: [],
        status: 'error',
        message: 'Erreur lors de la lecture des données GAPS.',
      });
    }
  });

  return router;
};
