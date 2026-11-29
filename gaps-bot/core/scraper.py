"""Scraper GAPS"""

import re
import json
import logging
import os
from datetime import date, datetime
from typing import Optional

import requests
from bs4 import BeautifulSoup

from models import Grade, GradeGroup, CourseGrades

logger = logging.getLogger(__name__)

class GapsError(Exception):
    pass
class AuthenticationError(GapsError):
    pass
class SessionExpiredError(AuthenticationError):
    pass
class ParsingError(GapsError):
    pass

class GapsScraper:
    USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

    def __init__(self, base_url: str, timeout: int = 45, student_id: Optional[int] = None, session_file: Optional[str] = None):
        self.base_url = base_url.rstrip("/")
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers["User-Agent"] = self.USER_AGENT
        self._token: Optional[str] = None
        self._student_id: Optional[int] = student_id
        self.session_file = session_file
        self._load_session()

    @property
    def is_authenticated(self) -> bool:
        return self._token is not None

    def login(self, username: str, password: str) -> str:
        url = f"{self.base_url}/consultation/index.php"
        try:
            response = self.session.post(
                url,
                data={"login": username, "password": password, "submit": "Enter"},
                timeout=self.timeout,
                allow_redirects=False,
            )
        except requests.RequestException as e:
            raise AuthenticationError(f"Erreur reseau: {e}")

        logger.info(f"Login response: status={response.status_code}, location={response.headers.get('Location', 'none')}")

        token = None
        for cookie in response.cookies:
            if cookie.name == "GAPSSESSID":
                token = cookie.value
                break
        if not token:
            token = self.session.cookies.get("GAPSSESSID")
        if not token:
            raise AuthenticationError("Pas de token recu")

        # Verify authentication by checking if we can access the student page
        try:
            verify_url = f"{self.base_url}/consultation/etudiant/"
            verify_resp = self.session.get(verify_url, timeout=self.timeout, allow_redirects=False)
            if verify_resp.status_code in (301, 302, 303):
                redirect = verify_resp.headers.get("Location", "")
                if "index.php" in redirect or "login" in redirect.lower():
                    raise AuthenticationError(f"Login echoue (redirection vers login): {redirect}")
            elif verify_resp.status_code == 200:
                if "login" in verify_resp.text[:500].lower() and "password" in verify_resp.text[:500].lower():
                    raise AuthenticationError("Login echoue (page de login retournee)")
            logger.info(f"Verification session: status={verify_resp.status_code}, ok")
        except requests.RequestException as e:
            logger.warning(f"Impossible de verifier la session: {e}")

        self._token = token
        self._save_session()
        logger.info("Authentification reussie")
        return token

    # Persistance de session : le meme cookie jar est reutilise entre les
    # redemarrages du conteneur au lieu d'ouvrir une session neuve a chaque fois.

    def _load_session(self) -> None:
        if not self.session_file or not os.path.exists(self.session_file):
            return
        try:
            with open(self.session_file, "r", encoding="utf-8") as f:
                for c in json.load(f):
                    self.session.cookies.set(c["name"], c["value"], domain=c["domain"], path=c["path"])
            self._token = self.session.cookies.get("GAPSSESSID")
            logger.info("Session persistee rechargee depuis le disque")
        except (OSError, ValueError, KeyError, requests.cookies.CookieConflictError) as e:
            logger.warning(f"Session persistee illisible, ignoree: {e}")
            self._reset_session()

    def _save_session(self) -> None:
        if not self.session_file:
            return
        cookies = [{"name": c.name, "value": c.value, "domain": c.domain, "path": c.path} for c in self.session.cookies]
        tmp = f"{self.session_file}.tmp"
        try:
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(cookies, f)
            os.replace(tmp, self.session_file)
        except OSError as e:
            logger.warning(f"Impossible de persister la session: {e}")

    def _reset_session(self) -> None:
        # Vide les cookies mais garde le meme objet Session (meme User-Agent)
        self.session.cookies.clear()
        self._token = None

    def _verify_session(self) -> bool:
        try:
            resp = self.session.get(f"{self.base_url}/consultation/etudiant/", timeout=self.timeout, allow_redirects=False)
        except requests.RequestException as e:
            logger.warning(f"Verification de session impossible: {e}")
            return False
        if resp.status_code != 200:
            return False
        head = resp.text[:500].lower()
        return not ("login" in head and "password" in head)

    def resume_session(self) -> bool:
        if not self._token:
            return False
        if self._verify_session():
            logger.info("Session persistee valide -- reutilisee sans nouveau login")
            return True
        logger.info("Session persistee expiree -- nouveau login necessaire")
        self._reset_session()
        return False

    def get_student_id(self) -> int:
        if not self.is_authenticated:
            raise GapsError("Non authentifie.")
        if self._student_id is not None:
            return self._student_id
        url = f"{self.base_url}/consultation/etudiant/"
        try:
            response = self.session.get(url, timeout=self.timeout)
            response.raise_for_status()
        except requests.RequestException as e:
            raise GapsError(f"Erreur ID etudiant: {e}")
        patterns = [
            r'const\s+DEFAULT_STUDENT_ID\s*=\s*(\d+)',
            r'let\s+DEFAULT_STUDENT_ID\s*=\s*(\d+)',
            r'var\s+DEFAULT_STUDENT_ID\s*=\s*(\d+)',
            r'DEFAULT_STUDENT_ID\s*=\s*(\d+)',
            r'STUDENT_ID\s*=\s*(\d+)',
            r'studentId\s*[:=]\s*(\d+)',
            r'data-student-id\s*=\s*"(\d+)"',
        ]
        for pattern in patterns:
            match = re.search(pattern, response.text, re.IGNORECASE)
            if match:
                self._student_id = int(match.group(1))
                logger.debug(f"ID etudiant: {self._student_id}")
                return self._student_id
        raise ParsingError("ID etudiant non trouve")

    def fetch_grades(self, year: int) -> list[CourseGrades]:
        if not self.is_authenticated:
            raise GapsError("Non authentifie.")
        student_id = self.get_student_id()
        base_url = f"{self.base_url}/consultation/controlescontinus/consultation.php"

        # Charger la page pour initialiser la session GAPS
        try:
            self.session.get(base_url, params={"year": str(year)}, timeout=self.timeout)
        except requests.RequestException:
            pass

        # SAJAX: getStudentCCs attend exactement 2 arguments [student_id, year]
        try:
            response = self.session.post(
                base_url,
                data={
                    "rs": "getStudentCCs",
                    "rsargs": f'["{student_id}","{year}"]',
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
                timeout=self.timeout,
            )
            response.raise_for_status()
        except requests.RequestException as e:
            raise GapsError(f"Erreur recuperation notes: {e}")
        self._save_session()

        raw_text = response.text
        logger.info(f"SAJAX: {len(raw_text)} chars pour {year}")
        # GAPS renvoie ce texte quand la session est morte : on purge et on le
        # signale au lieu de conclure silencieusement "aucune note"
        if "session a expir" in raw_text.lower():
            self._reset_session()
            raise SessionExpiredError("Session GAPS expiree")
        if len(raw_text) < 200:
            logger.warning(f"SAJAX reponse courte: {repr(raw_text[:200])}")

        html = self._parse_sajax_response(raw_text)
        if not html or len(html.strip()) < 10:
            logger.info(f"Pas de donnees pour {year}")
            return []
        return self._parse_grades_html(html)

    def _parse_sajax_response(self, text: str) -> str:
        if text.startswith("-:"):
            raise GapsError(f"GAPS erreur: {text[2:]}")
        if text.startswith("+:"):
            text = text[2:]
        if text.startswith('"'):
            try:
                text = json.loads(text)
            except json.JSONDecodeError:
                pass
        separators = ["@\u00a3\u00a3@", "@\u00a3@"]
        for sep in separators:
            if sep in text:
                parts = text.split(sep)
                if len(parts) >= 2:
                    text = parts[1]
                    break
        if "<table" in text.lower():
            idx = text.lower().index("<table")
            if idx > 50:
                match = re.search(r'@.{1,5}@(.*)$', text, re.DOTALL)
                if match:
                    text = match.group(1)
        return text

    def _parse_grades_html(self, html: str) -> list[CourseGrades]:
        try:
            soup = BeautifulSoup(html, "lxml")
        except Exception:
            soup = BeautifulSoup(html, "html.parser")

        courses: list[CourseGrades] = []
        current_course: Optional[dict] = None
        current_group: Optional[dict] = None

        table = soup.find("table", class_="displayArray")
        if not table:
            table = soup.find("table")
            if not table:
                logger.warning("Aucune table trouvee")
                return []

        for row in table.find_all("tr"):
            bigheader = row.find("td", class_="bigheader")
            if bigheader:
                if current_course is not None:
                    if current_group is not None:
                        current_course["groups"].append(self._build_grade_group(current_group))
                    courses.append(self._build_course_grades(current_course))
                current_course = self._parse_course_header(bigheader.get_text())
                current_group = None
                continue

            rowspan_cell = row.find("td", attrs={"rowspan": True})
            if rowspan_cell:
                if current_group is not None and current_course is not None:
                    current_course["groups"].append(self._build_grade_group(current_group))
                current_group = self._parse_group_header(rowspan_cell)
                tds = row.find_all("td")
                grade_tds = [td for td in tds if not td.get("rowspan")]
                if len(grade_tds) == 5:
                    grade = self._parse_grade_row(grade_tds)
                    if grade:
                        current_group["grades"].append(grade)
                continue

            tds = row.find_all("td")
            if len(tds) == 5 and current_group is not None:
                grade = self._parse_grade_row(tds)
                if grade:
                    current_group["grades"].append(grade)

        if current_course is not None:
            if current_group is not None:
                current_course["groups"].append(self._build_grade_group(current_group))
            courses.append(self._build_course_grades(current_course))

        logger.info(f"Parse {len(courses)} cours")
        return courses

    def _parse_course_header(self, text: str) -> dict:
        pattern = r'^(.+?)\s*-\s*moyenne\s*(hors examen)?\s*:?\s*([\d.]+|-)$'
        match = re.search(pattern, text.strip(), re.IGNORECASE)
        if match:
            return {"name": match.group(1).strip(), "has_exam": match.group(2) is not None, "global_mean": match.group(3), "groups": []}
        parts = text.strip().split(' - ', 1)
        if parts[0].strip():
            return {"name": parts[0].strip(), "has_exam": "hors examen" in text.lower(), "global_mean": "-", "groups": []}
        return {"name": "UNKNOWN", "has_exam": False, "global_mean": "-", "groups": []}

    def _parse_group_header(self, cell) -> dict:
        text = cell.get_text(separator="\n")
        lines = [l.strip() for l in text.split("\n") if l.strip()]
        name = lines[0] if lines else "Unknown"
        mean = "-"
        weight = 0
        for line in lines:
            m = re.search(r'moyenne\s*:\s*([\d.]+|-)', line, re.IGNORECASE)
            if m:
                mean = m.group(1)
            w = re.search(r'poids\s*:\s*(\d+)', line, re.IGNORECASE)
            if w:
                weight = int(w.group(1))
        return {"name": name, "mean": mean, "weight": weight, "grades": []}

    def _parse_grade_row(self, tds: list) -> Optional[Grade]:
        try:
            date_text = tds[0].get_text().strip()
            description = self._parse_description(tds[1])
            class_mean = tds[2].get_text().strip()
            weight = self._parse_weight(tds[3].get_text())
            grade_value = tds[4].get_text().strip()
            grade_date = datetime.strptime(date_text, "%d.%m.%Y").date()
            return Grade(description=description, date=grade_date, grade=grade_value, class_mean=class_mean, weight=weight)
        except (ValueError, IndexError) as e:
            logger.debug(f"Erreur parsing note: {e}")
            return None

    def _parse_description(self, cell) -> str:
        onclick_div = cell.find("div", attrs={"onclick": True})
        if onclick_div:
            all_divs = onclick_div.find_all("div")
            if all_divs:
                return all_divs[-1].get_text().strip()
        return cell.get_text().strip()

    def _parse_weight(self, text: str) -> float:
        match = re.search(r'\(([\d.]+)%\)', text)
        if match:
            return float(match.group(1))
        return 0.0

    def _build_grade_group(self, data: dict) -> GradeGroup:
        return GradeGroup(name=data["name"], mean=data["mean"], weight=data["weight"], grades=tuple(data["grades"]))

    def _build_course_grades(self, data: dict) -> CourseGrades:
        return CourseGrades(name=data["name"], global_mean=data["global_mean"], has_exam=data["has_exam"], groups=tuple(data["groups"]))
