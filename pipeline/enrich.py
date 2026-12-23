"""Derive country, work mode, worldwide flags, category and level from job title/location.
Deterministic pure functions without network calls.
"""
import re
from typing import List, Dict, Any, Tuple, Optional


COUNTRIES = {
    "United States": [
        "united states", "usa", "u.s.", "u.s", "u.s.a", "us", "us-", "new york", "san francisco", "austin", "seattle", "boston",
        "chicago", "denver", "atlanta", "washington, dc", "washington dc", "los angeles", "san jose",
        "mountain view", "palo alto", "dallas", "houston", "miami", "reston", "mclean", "arlington, va",
        "remote - us", "remote, us", "us remote", "remote us", "remote - usa", "remote, usa",
        "california", "texas", "virginia", "maryland", "florida", "washington", "massachusetts"
    ],
    "Canada": ["canada", "toronto", "vancouver", "montreal", "ottawa", "calgary", "ontario", "british columbia", "quebec"],
    "United Kingdom": ["united kingdom", "uk", "london", "manchester", "edinburgh", "cambridge, uk", "bristol", "england", "belfast", "scotland"],
    "Ireland": ["ireland", "dublin", "cork", "galway"],
    "Germany": ["germany", "berlin", "munich", "hamburg", "frankfurt", "cologne", "stuttgart"],
    "France": ["france", "paris", "lyon", "toulouse"],
    "Netherlands": ["netherlands", "amsterdam", "rotterdam", "utrecht", "the hague"],
    "Spain": ["spain", "madrid", "barcelona", "valencia"],
    "Poland": ["poland", "warsaw", "krakow", "wroclaw", "gdansk"],
    "Israel": ["israel", "tel aviv", "herzliya", "haifa", "jerusalem"],
    "India": [
        "india", "bangalore", "bengaluru", "pune", "hyderabad", "mumbai", "bombay",
        "delhi", "new delhi", "ncr", "gurgaon", "gurugram", "chennai", "madras",
        "noida", "kolkata", "calcutta"
    ],
    "Singapore": ["singapore"],
    "Australia": ["australia", "sydney", "melbourne", "canberra", "brisbane", "perth"],
    "Japan": ["japan", "tokyo", "osaka"],
    "Brazil": ["brazil", "sao paulo", "são paulo", "rio de janeiro"],
    "Luxembourg": ["luxembourg"],
    "Switzerland": ["switzerland", "zurich", "geneva"],
    "Sweden": ["sweden", "stockholm", "gothenburg"],
    "Estonia": ["estonia", "tallinn"],
}

EUROPEAN_COUNTRIES = [
    "United Kingdom", "Ireland", "Germany", "France", "Netherlands",
    "Spain", "Poland", "Luxembourg", "Switzerland", "Sweden", "Estonia"
]

US_STATES_REGEX = re.compile(
    r"\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|MA|MD|ME|MI|MN|MO|MS|MT|"
    r"NC|ND|NE|NH|NJ|NM|NV|NY|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VA|VT|WA|WI|WV|WY|DC)\b"
)

CATEGORIES = [
    # 1. Leadership: CISO, VP, Director, Head of, Security/Team Management (excluding PM/TPM/Project/CS Manager, Tech Lead, and Ops/IAM/Vuln Managers)
    ("Leadership", re.compile(
        r"\b(ciso|chief information security|chief security|head of (security|infosec|trust|cyber)|vp of (security|infosec|cyber)|vice president.*security|director.*security|security.*director|security (?!operations )manager|(?<!program )(?<!product )(?<!project )(?<!customer success )(?<!operations )\bmanager\b(?!,?\s*(?:senior )?security operations)(?!,?\s*vulnerability management)(?!,?\s*identity).*security|(?:team )?\blead\b,?\s*(?:corporate |information |cyber |data )?security(?!\s*(?:software )?engineer)|\bglobal leader\b.*security)\b",
        re.I
    )),
    # 2. Offensive Security: Pentest, Red Team, Exploit, Ethical Hacker, Bug Bounty
    ("Offensive Security", re.compile(
        r"\b(pentest\w*|penetration|red team|offensive|exploit|vulnerability research|bug bounty|ethical hacker)\b",
        re.I
    )),
    # 3. Application Security: Product Security, Application Security, DevSecOps, Secure Code
    ("Application Security", re.compile(
        r"\b(appsec|application security|product security|devsecops|secure code|software security|code security|static analysis|web security)\b",
        re.I
    )),
    # 4. Cloud Security: Cloud, AWS, GCP, Azure, Kubernetes, Container, Infrastructure
    ("Cloud Security", re.compile(
        r"\b(cloud security|kubernetes security|container security|cspm|aws security|azure security|gcp security)\b",
        re.I
    )),
    # 5. Identity & Access: IAM, Access, Identity, PAM, Authentication
    ("Identity & Access", re.compile(
        r"\b(iam|identity|access management|pam|authentication|authorization|directory|entra)\b",
        re.I
    )),
    # 6. Threat Intelligence: Threat, Researcher, Research, Intel
    ("Threat Intelligence", re.compile(
        r"\b(threat intel\w*|threat|security research\w*|vulnerability research\w*|intel|malware|reverse engineer\w*|cti|security scientist)\b",
        re.I
    )),
    # 7. GRC & Compliance: Strong GRC terms (GRC, Compliance, Risk Management, Audit, Governance, Privacy, ISO 27001, SOC 2, FedRAMP, Regulatory)
    # Excludes "zero-trust"/"zero trust" and "trust platform" so technical platform/engineering roles don't misclassify as GRC.
    ("GRC & Compliance", re.compile(
        r"\b(grc|compliance|risk management|audit\w*|governance|privacy|iso 27001|soc 2|fedramp|regulatory|(?<!zero[- ])trust(?!\s+platform))\b",
        re.I
    )),
    # 8. SOC & Incident Response: Security Operations, SecOps, Detection, EDR, Incident, Vulnerability Management, SIRT, Analyst
    ("SOC & Incident Response", re.compile(
        r"\b(security operations|secops|(?<!manipulation )(?<!object )(?<!fraud )detection|edr|incident|vulnerability management|vulnerability|sirt|soc(?! 2\b)|blue team|csirt|dfir|forensic\w*|threat hunt\w*|mdr|security analyst|defensive security|information security analyst|cyber defense)\b",
        re.I
    )),
    # 9. Security Engineering: DevOps, Platform, Infrastructure, Architect, Professional Services, Systems, Software Engineer/Developer - Security
    ("Security Engineering", re.compile(
        r"\b(security engineer\w*|security architect\w*|network security|endpoint|cryptograph\w*|detection engineer\w*|devops|platform|infrastructure|architect|professional services|solutions architect|sales engineer|technical account manager|customer success engineer|software engineer.*security|security.*software engineer|software developer.*security|security.*software developer|engineer.*security|security.*engineer|systems engineer.*security|security automation|security tool\w*|security specialist)\b",
        re.I
    )),
    # 10. GRC & Compliance (advisory/consulting & weak/generic fallback terms that should not override technical engineering roles)
    ("GRC & Compliance", re.compile(
        r"\b(advisory|consultant|advisor|risk(?! ai\b)|policy|assurance)\b",
        re.I
    )),
]

LEVELS = [
    ("Executive", r"\b(ciso|chief|vp|vice president|head of)\b"),
    ("Manager / Director", r"\b(manager|director|lead)\b"),
    ("Principal / Staff", r"\b(principal|staff|distinguished|architect|fellow)\b"),
    ("Senior", r"\b(senior|sr\.?|iii|iv|v|l3|l4|sde[- ]?3|(?:engineer|analyst|researcher|consultant|specialist|scientist)[- ]?3)\b"),
    ("Entry / Intern", r"\b(intern|internship|junior|jr\.?|graduate|associate|entry|apprentice|trainee|fresher|new grads?|early[- ]career|l1|i)\b"),
]


def countries_for(location: str) -> List[str]:
    """Detect matching countries from a raw location string."""
    loc = (location or "").lower()
    found: List[str] = []

    # Check for European regional keywords (Europe, EU, EMEA)
    if re.search(r"\b(emea|europe|eu)\b", loc):
        for c in EUROPEAN_COUNTRIES:
            if c not in found:
                found.append(c)

    # Check individual country dictionaries
    for country, keys in COUNTRIES.items():
        if country in found:
            continue
        for k in keys:
            pat = r"(?<![a-z])" + re.escape(k) + r"(?![a-z])"
            if re.search(pat, loc):
                found.append(country)
                break

    # If nothing matched yet, check for US state abbreviations
    if not found and US_STATES_REGEX.search(location or ""):
        found.append("United States")

    return found


def work_mode_for(location: str, remote_flag: Any, title: str = "") -> str:
    loc = (location or "").lower()
    # Ignore technical security phrases like "Remote Access / Desktop / Sensing" in job titles
    t_clean = re.sub(r"\bremote\s+(?:access|desktop|sensing)\b", "", (title or "").lower())

    # Hybrid wins if "hybrid" appears in location, title, or explicit ATS flag
    if re.search(r"\bhybrid\b", loc) or re.search(r"\bhybrid\b", t_clean) or remote_flag == "hybrid":
        return "Hybrid"

    # Explicit "remote" / WFH / Anywhere text in location or title
    if re.search(r"\b(remote|wfh|work from home)\b", loc) or re.search(r"\b(remote|wfh|work from home)\b", t_clean):
        return "Remote"

    # Explicit office / WFO location without "remote" text must stay On-site even if ATS sets isRemote=True
    if re.search(r"\b(office|wfo|work from office)\b", loc):
        return "On-site"

    # "Anywhere in <Region>" without office keyword indicates Remote
    if re.search(r"\banywhere\b", loc):
        return "Remote"

    # Explicit ATS remote/workplace-type field
    if remote_flag is True:
        return "Remote"

    return "On-site"


def worldwide_flags(location: str, mode: str, countries_found: List[str]) -> Tuple[bool, bool]:
    loc = (location or "").lower()
    is_remote = mode == "Remote"

    # Worldwide: explicitly global, anywhere, worldwide or purely 'remote'
    is_worldwide = is_remote and bool(
        "global" in loc or "worldwide" in loc or "anywhere" in loc or loc.strip() in ("remote", "virtual", "remote / virtual")
    )

    # Probably worldwide: only when explicitly worldwide/global/anywhere/purely remote
    is_probably_worldwide = is_worldwide

    return is_worldwide, is_probably_worldwide


_LOCATION_SEGMENT_RE = re.compile(r"([;|/])")
_CITY_REPLACEMENTS = [
    (re.compile(r"\bbangalore\b", re.I), "Bengaluru"),
    (re.compile(r"\bgurgaon\b", re.I), "Gurugram"),
    (re.compile(r"\bbombay\b", re.I), "Mumbai"),
    (re.compile(r"\bmadras\b", re.I), "Chennai"),
    (re.compile(r"\bcalcutta\b", re.I), "Kolkata"),
    (re.compile(r"\bnew delhi\b", re.I), "Delhi"),
]
_COUNTRY_SUFFIX_REPLACEMENTS = [
    (re.compile(r",\s*IND\b\.?", re.I), ", India"),
    (re.compile(r",\s*U\.S\.A\.?(?=$|\s*[;|/()])", re.I), ", United States"),
    (re.compile(r",\s*USA\b\.?", re.I), ", United States"),
    (re.compile(r",\s*U\.S\.?(?=$|\s*[;|/()])", re.I), ", United States"),
    (re.compile(r",\s*UK\b\.?", re.I), ", United Kingdom"),
]


def normalize_location(location: str) -> str:
    """Normalize raw ATS location strings for clean, consistent display while preserving separators and qualifiers."""
    if not location:
        return ""
    loc = re.sub(r"\s+", " ", location).strip()
    loc = re.sub(r"[\s,;:|/-]+$", "", loc).strip()
    if not loc:
        return ""

    parts = _LOCATION_SEGMENT_RE.split(loc)
    normalized_parts: List[str] = []
    for part in parts:
        if part in (";", "|", "/"):
            sep = " / " if part == "/" else f"{part} "
            normalized_parts.append(sep)
            continue
        seg = part.strip()
        if not seg:
            continue
        for pat, repl in _CITY_REPLACEMENTS:
            seg = pat.sub(repl, seg)
        for pat, repl in _COUNTRY_SUFFIX_REPLACEMENTS:
            seg = pat.sub(repl, seg)
        seg = re.sub(r"\s+", " ", seg).strip()
        normalized_parts.append(seg)

    out = "".join(normalized_parts)
    out = re.sub(r"\s+", " ", out).strip()
    return re.sub(r"[\s,;:|/-]+$", "", out).strip()


def _match_category(text: str) -> Optional[str]:
    if not text:
        return None
    for name, regex in CATEGORIES:
        if regex.search(text):
            return name
    return None


def category_for(title: str, department: str = "") -> str:
    """Assign category from title first; only fall back to department if title has no match."""
    return _match_category(title or "") or _match_category(department or "") or "Other Security"


def level_for(title: str) -> str:
    t = (title or "").lower()
    for name, pat in LEVELS:
        if re.search(pat, t):
            return name
    return "Mid-level"


def enrich(job: Dict[str, Any]) -> Dict[str, Any]:
    """Enrich job dictionary with derived classification fields."""
    raw_loc = job.get("location") or ""
    loc = normalize_location(raw_loc)
    title = job.get("title") or ""
    ctry = countries_for(loc)
    mode = work_mode_for(loc, job.get("remote"), title)
    ww, prob_ww = worldwide_flags(loc, mode, ctry)

    job["location"] = loc
    job["countries"] = ctry
    job["work_mode"] = mode
    job["worldwide"] = ww
    job["probably_worldwide"] = prob_ww
    job["category"] = category_for(job.get("title", ""), job.get("department", ""))
    job["level"] = level_for(job.get("title", ""))
    return job
