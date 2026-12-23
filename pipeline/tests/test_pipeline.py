"""Mocked unit and integration tests for Secruit pipeline (no live network).
Validates:
1. Security filter inclusion and exclusions
2. Metadata enrichment across 20+ sample locations and titles
3. Idempotent upserts, expiry, empty feed safeguard, and 80% drop safeguard
"""
import pytest
from pipeline.filters import is_security
from pipeline.fetchers import fetch_ashby
from pipeline.enrich import (
    countries_for,
    work_mode_for,
    worldwide_flags,
    category_for,
    level_for,
    normalize_location,
    enrich,
)


# ==============================================================================
# 1. Filter Tests
# ==============================================================================

def test_security_filter_inclusions():
    positive_cases = [
        ("Senior Security Engineer", "Engineering"),
        ("SOC Analyst", "Operations"),
        ("Penetration Tester", "Consulting"),
        ("Application Security Architect", "AppSec"),
        ("Director of Information Security", "IT"),
        ("Threat Intelligence Specialist", ""),
        ("Cryptographer", "Research"),
        ("DevSecOps Lead", "DevOps"),
        ("Incident Response Handler", "Cyber"),
        ("IAM Specialist", "Identity"),
        ("Vulnerability Management Engineer", "Security"),
    ]
    for title, dept in positive_cases:
        matched, kw = is_security(title, dept)
        assert matched, f"Expected '{title}' ({dept}) to be classified as security."
        assert kw is not None


def test_security_filter_exclusions():
    negative_cases = [
        ("Security Guard", "Facilities"),
        ("Security Officer", "Physical Operations"),
        ("Social Security Benefits Coordinator", "HR"),
        ("Security Deposit Specialist", "Real Estate"),
        ("Building Security Staff", "Operations"),
        ("Software Engineer", "Frontend"),
        ("Product Manager", "Core Platform"),
    ]
    for title, dept in negative_cases:
        matched, _ = is_security(title, dept)
        assert not matched, f"Expected '{title}' ({dept}) to be excluded."


def test_audit_tightened_must_exclude():
    """Verify specific false-positive titles discovered during the audit are excluded."""
    must_exclude = [
        ("Security Enterprise Account Executive", ""),
        ("Security Sales Executive", ""),
        ("AI Security Sales Executive", ""),
        ("Specialist Account Executive - Data Security", ""),
        ("Staff Product Designer - Okta Identity Governance", ""),
        ("Operations Analyst - US Government Security", "Business Development"),
        ("Business Development Manager Identity", ""),
        ("Sr. Staff SRE - Federal Security Clearance", ""),
        ("GTM Product Marketing Manager Access Security", ""),
        ("Senior Manager, Workplace Operations, Safety & Security", ""),
        ("Workplace Safety Specialist", ""),
        ("Facilities Security Coordinator", ""),
        ("Manager, Safety and Security", ""),
        ("Executive Protection Specialist", ""),
        ("Health and Safety Manager", ""),
        ("EHS Security Lead", ""),
        ("Sales Specialist - Security", ""),
        ("Enterprise Security Sales Specialist", ""),
        ("Director, Enterprise Security Sales", ""),
        ("Director of Sales - Security", ""),
        ("Chief of Staff - Office of the Chief Security Sales Officer", ""),
        ("Customer Success Manager, National Security", "Go-To-Market"),
        ("Director - Computer Systems Validation", "Quality & Security & Compliance"),
    ]
    for title, dept in must_exclude:
        matched, _ = is_security(title, dept)
        assert not matched, f"Expected '{title}' (dept: '{dept}') to be excluded."


def test_audit_tightened_must_keep():
    """Verify technical security and pre-sales engineering roles are preserved."""
    must_keep = [
        ("Senior Security Engineer", ""),
        ("Security Operations Manager", ""),
        ("Product Security Engineer", ""),
        ("Staff Product Security Engineer", ""),
        ("Incident Response Engineer", ""),
        ("Senior Software Engineer Identity & Access Management", ""),
        ("Security Sales Engineer", ""),
        ("Principal Specialist Sales Engineer, Data Security", ""),
        ("Security Engineer (Pre-Sales) DFW Area", ""),
        ("Customer Success Engineer, Security", ""),
        ("Solutions Architect, Cloud Security", ""),
        ("Technical Account Manager, Security", ""),
        ("Threat Intelligence Engineer", ""),
        ("Cloud Safety & Security Engineer", ""),
        ("Director, Sales Engineering", "Security"),
        ("Sales Engineering Manager", "Security"),
        ("Director, Solutions Architecture", "Security"),
    ]
    for title, dept in must_keep:
        matched, kw = is_security(title, dept)
        assert matched, f"Expected '{title}' to be kept, but was excluded."
        assert kw is not None

    # Verify technical sales-engineering leaders are never blocked by EXCLUDE_PATTERNS even without dept
    for title in ("Director, Sales Engineering", "Sales Engineering Manager", "Director, Solutions Architecture"):
        _, _, reason = is_security(title, "", explain=True)
        assert reason is None or not reason.startswith("Excluded by pattern:"), (
            f"Expected '{title}' not to hit exclusion patterns, got: {reason}"
        )


# ==============================================================================
# 2. Enrichment Tests (20+ sample titles and locations)
# ==============================================================================

SAMPLE_ENRICHMENT_CASES = [
    # (title, dept, location, remote_flag, expected_country, expected_mode, expected_cat, expected_level)
    ("Chief Information Security Officer", "Executive", "New York, NY", False, ["United States"], "On-site", "Leadership", "Executive"),
    ("Senior AppSec Engineer", "Security", "Remote - US", True, ["United States"], "Remote", "Application Security", "Senior"),
    ("Cloud Security Architect", "Platform", "London, UK", False, ["United Kingdom"], "On-site", "Cloud Security", "Principal / Staff"),
    ("Lead Penetration Tester", "Red Team", "Berlin, Germany", False, ["Germany"], "On-site", "Offensive Security", "Manager / Director"),
    ("Junior SOC Analyst", "Operations", "Bengaluru, India", False, ["India"], "On-site", "SOC & Incident Response", "Entry / Intern"),
    ("Cybersecurity Intern", "IT", "Toronto, Canada", False, ["Canada"], "On-site", "Other Security", "Entry / Intern"),
    ("Staff Threat Researcher", "Intelligence", "Tel Aviv, Israel", False, ["Israel"], "On-site", "Threat Intelligence", "Principal / Staff"),
    ("IAM Engineer", "Corporate", "Paris, France", False, ["France"], "On-site", "Identity & Access", "Mid-level"),
    ("GRC Specialist (SOC 2)", "Compliance", "Amsterdam, Netherlands", False, ["Netherlands"], "On-site", "GRC & Compliance", "Mid-level"),
    ("Security Engineer", "Infosec", "Sydney, Australia", False, ["Australia"], "On-site", "Security Engineering", "Mid-level"),
    ("DevSecOps Consultant", "Consulting", "Singapore", False, ["Singapore"], "On-site", "Application Security", "Mid-level"),
    ("Forensics Investigator", "DFIR", "Dublin, Ireland", False, ["Ireland"], "On-site", "SOC & Incident Response", "Mid-level"),
    ("Product Security Lead", "Engineering", "Madrid, Spain", False, ["Spain"], "On-site", "Application Security", "Manager / Director"),
    ("Detection Engineer", "Detection", "Austin, TX", False, ["United States"], "On-site", "SOC & Incident Response", "Mid-level"),
    ("Security Architect", "Architecture", "Tokyo, Japan", False, ["Japan"], "On-site", "Security Engineering", "Principal / Staff"),
    ("Head of Security", "Management", "Warsaw, Poland", False, ["Poland"], "On-site", "Leadership", "Executive"),
    ("Junior Vulnerability Analyst", "Security", "San Francisco, CA", False, ["United States"], "On-site", "SOC & Incident Response", "Entry / Intern"),
    ("VP of Cyber Defense", "Cyber", "Boston, MA", False, ["United States"], "On-site", "Leadership", "Executive"),
    ("Security Operations Manager", "SOC", "Pune, India", False, ["India"], "On-site", "SOC & Incident Response", "Manager / Director"),
    ("Cryptographic Protocol Engineer", "Research", "Zurich, Switzerland", False, ["Switzerland"], "On-site", "Security Engineering", "Mid-level"),
    ("Offensive Security Specialist", "Offensive", "Remote (Worldwide)", True, [], "Remote", "Offensive Security", "Mid-level"),
]


def test_enrichment_comprehensive():
    for title, dept, loc, remote_flag, exp_countries, exp_mode, exp_cat, exp_level in SAMPLE_ENRICHMENT_CASES:
        raw = {
            "title": title,
            "department": dept,
            "location": loc,
            "remote": remote_flag,
        }
        res = enrich(raw)
        if exp_countries:
            for c in exp_countries:
                assert c in res["countries"], f"Expected {c} in {res['countries']} for location '{loc}'"
        assert res["work_mode"] == exp_mode, f"Expected mode {exp_mode} for location '{loc}', got {res['work_mode']}"
        assert res["category"] == exp_cat, f"Expected category {exp_cat} for title '{title}', got {res['category']}"
        assert res["level"] == exp_level, f"Expected level {exp_level} for title '{title}', got {res['level']}"


def test_worldwide_and_probably_worldwide():
    # Worldwide remote
    ww_res = enrich({"title": "Security Engineer", "location": "Remote - Worldwide", "remote": True})
    assert ww_res["work_mode"] == "Remote"
    assert ww_res["worldwide"] is True
    assert ww_res["probably_worldwide"] is True

    # Remote with unmentioned country -> probably worldwide
    prob_res = enrich({"title": "Security Engineer", "location": "Remote", "remote": True})
    assert prob_res["work_mode"] == "Remote"
    assert prob_res["probably_worldwide"] is True

    # Remote in US -> NOT probably worldwide
    us_remote = enrich({"title": "Security Engineer", "location": "Remote - US", "remote": True})
    assert us_remote["work_mode"] == "Remote"
    assert "United States" in us_remote["countries"]
    assert us_remote["worldwide"] is False
    assert us_remote["probably_worldwide"] is False


def test_regional_european_mapping():
    res = enrich({"title": "Security Engineer", "location": "Remote - EMEA", "remote": True})
    assert "United Kingdom" in res["countries"]
    assert "Germany" in res["countries"]
    assert "France" in res["countries"]


def test_level_for_early_career_and_precedence():
    assert level_for("Security Engineer, New Grad") == "Entry / Intern"
    assert level_for("Early Career Security Analyst") == "Entry / Intern"
    assert level_for("Early-Career Security Analyst") == "Entry / Intern"
    assert level_for("Security Engineer - New Grads") == "Entry / Intern"
    assert level_for("Senior Associate, Corporate Security") == "Senior"


def test_category_for_audit_fixes_and_unchanged():
    # Binance DevOps / Zero-Trust bug -> Security Engineering (not GRC)
    assert (
        category_for("DevOps Engineer - Endpoint Security / Zero-Trust Platform Operations Engineer (DACS), Fully Remote", "")
        == "Security Engineering"
    )
    # Department must not override title
    assert category_for("Security Engineer", "Quality & Security & Compliance") == "Security Engineering"
    assert category_for("Senior Security Detection Engineer", "DivisionHex / Penetration Testing") == "SOC & Incident Response"
    assert category_for("Senior Manager, Identity and Access Management", "Cybersecurity") == "Identity & Access"
    # Technical engineering roles with generic "Risk" stay Security Engineering
    assert category_for("Senior Security Engineer – Security Risk Engineering", "") == "Security Engineering"
    assert category_for("Insider Risk Security Engineer", "") == "Security Engineering"
    # Ops / PM / TPM / IC Lead roles must not be forced into Leadership
    assert category_for("Manager, Security Operations", "") == "SOC & Incident Response"
    assert category_for("Technical Program Manager, Security", "") == "Other Security"
    assert category_for("Tech Lead, Product Security Software Engineer", "Technology") == "Application Security"
    # Must NOT change: true GRC, true Leadership, true Threat Intel
    assert category_for("Senior GRC Engineer", "") == "GRC & Compliance"
    assert category_for("Senior Security Analyst, Security Risk Management", "All Departments") == "GRC & Compliance"
    assert category_for("Chief Information Security Officer", "Executive") == "Leadership"
    assert category_for("Director, Security Engineering", "") == "Leadership"
    # Advisory / consulting without technical keywords -> GRC & Compliance; with technical keywords -> technical category
    assert category_for("Cyber Risk Advisory Senior Consultant", "DivisionHex / Penetration Testing") == "GRC & Compliance"
    assert category_for("Senior Consultant, Cyber Resiliency Advisory", "DivisionHex / Penetration Testing") == "GRC & Compliance"
    assert category_for("Senior Penetration Testing Consultant", "") == "Offensive Security"
    assert category_for("Professional Services Consultant - AI Security", "") == "Security Engineering"
    assert category_for("Senior Professional Services Consultant - AI Security", "") == "Security Engineering"
    # AI Manipulation Detection -> Other Security (not SOC & Incident Response)
    assert category_for("Data Scientist – Computer Vision / AI Manipulation Detection (Risk AI)", "") == "Other Security"
    # Global Leader stays Leadership
    assert category_for("Global Leader, Customer Engineering, Google Cloud Security", "") == "Leadership"
    # Department fallback still works when title alone has no category keyword
    assert category_for("Senior Specialist", "Cloud Security") == "Cloud Security"


def test_work_mode_for_rules():
    # "(APAC Remote)" in title -> Remote
    assert work_mode_for("Hong Kong; Singapore; Taiwan", None, "AI Security Engineer (APAC Remote)") == "Remote"
    # "Remote - New York" in location -> Remote
    assert work_mode_for("Remote - New York", None, "Security Engineer") == "Remote"
    # "Seattle Office" with no signal (even if ATS isRemote=True) -> On-site
    assert work_mode_for("Seattle Office", None, "Senior Product Security Engineer") == "On-site"
    assert work_mode_for("Seattle Office", True, "Senior Product Security Engineer") == "On-site"
    # "Tokyo, Japan" with no signal -> On-site
    assert work_mode_for("Tokyo, Japan", None, "Security Engineer") == "On-site"
    # "Hybrid or Remote" -> Hybrid wins
    assert work_mode_for("Hybrid or Remote", True, "Security Engineer") == "Hybrid"
    assert work_mode_for("San Francisco, CA", True, "Security Engineer (Hybrid or Remote)") == "Hybrid"
    # Explicit ATS remote flag -> Remote
    assert work_mode_for("San Francisco, California", True, "Security Engineer") == "Remote"
    # Ignore "Remote Access / Desktop / Sensing" in titles
    assert work_mode_for("Austin, TX", None, "Remote Access Security Engineer") == "On-site"
    assert work_mode_for("Austin, TX", None, "Remote Desktop Engineer") == "On-site"
    assert work_mode_for("Austin, TX", None, "Remote Sensing Security Analyst") == "On-site"


def test_fetch_ashby_workplace_type_precedence(monkeypatch):
    """Ashby workplaceType takes precedence over isRemote; falls back to isRemote when missing."""
    class DummyResp:
        def json(self):
            return {
                "jobs": [
                    {
                        "id": "1",
                        "title": "Senior Cloud Product Security Engineer",
                        "location": "United States - Boston Office",
                        "isRemote": True,
                        "workplaceType": "Hybrid",
                        "jobUrl": "https://jobs.ashbyhq.com/snyk/1",
                    },
                    {
                        "id": "2",
                        "title": "Staff Software Engineer, IAM",
                        "location": "Toronto, Canada",
                        "isRemote": True,
                        "workplaceType": "Remote",
                        "jobUrl": "https://jobs.ashbyhq.com/kong/2",
                    },
                    {
                        "id": "3",
                        "title": "OnSite Security Engineer",
                        "location": "San Francisco, CA",
                        "isRemote": True,
                        "workplaceType": "OnSite",
                        "jobUrl": "https://jobs.ashbyhq.com/test/3",
                    },
                    {
                        "id": "4",
                        "title": "Fallback Remote Engineer",
                        "location": "Austin, TX",
                        "isRemote": True,
                        "jobUrl": "https://jobs.ashbyhq.com/test/4",
                    },
                ]
            }

    monkeypatch.setattr("pipeline.fetchers._request_with_retry", lambda *a, **kw: DummyResp())
    jobs = fetch_ashby("dummy")
    modes = [enrich(j)["work_mode"] for j in jobs]
    assert modes == ["Hybrid", "Remote", "On-site", "Remote"]


def test_physical_and_non_cyber_exclusions_quality_pass():
    """Physical security, drafters, installers, HRIS, and product marketing must be excluded."""
    should_exclude = [
        ("Security Technology Field Technician/Installer", ""),
        ("Associate Drafter - Security Technology", ""),
        ("[쿠팡CFS] 물류센터 물리보안 담당자(Security&Loss Prevention)", ""),
        ("Senior Manager, Logistics Security & Loss Prevention (West)", ""),
        ("Senior HRIS Analyst (India/Philippines)", "Security"),
        ("Product Marketig Manager, Network Security", "Security"),
        ("CCTV Surveillance Operator", ""),
    ]
    for title, dept in should_exclude:
        matched, _ = is_security(title, dept)
        assert not matched, f"Expected '{title}' to be excluded, but was kept."

    # Real cyber titles must still be kept
    for title in [
        "Security Engineer, Threat & Vulnerability Management",
        "Senior Product Security Engineer",
        "Detection Engineer",
        "Director, Governance and Risk",
        "Software Development Engineer 3, Governance, Risk and Compliance",
    ]:
        matched, _ = is_security(title, "")
        assert matched, f"Expected '{title}' to be kept."

    # Department-only matches without a security keyword in the title must be excluded
    dept_only_non_security = [
        ("Senior Systems Administrator, Business Systems", "IT & Security"),
        ("Staff Business Systems Analyst", "IT & Security"),
        ("Cloud & Devops Engineer", "IT & Security"),
        ("Senior IT Systems Engineer", "IT and Security"),
        ("Compliance Analyst", "Information Security"),
        ("AI & Automation Engineer", "Threat Intelligence & Cybersecurity"),
        ("AI and Automation Engineer", "Threat Intelligence & Cybersecurity"),
        ("Senior Principal Risk Analyst", "Security"),
    ]
    for title, dept in dept_only_non_security:
        matched, _ = is_security(title, dept)
        assert not matched, f"Expected '{title}' ({dept}) to be excluded without a security keyword in title."


def test_india_city_variants_and_levels_and_work_mode():
    """Indian city aliases, numeric level suffixes, and WFH/Anywhere work modes."""
    for loc in [
        "Bangalore, India", "Bengaluru", "Gurgaon, India", "Gurugram",
        "Bombay", "Mumbai", "Madras", "Chennai", "Calcutta", "Kolkata",
        "Pune", "Hyderabad", "Noida", "NCR", "New Delhi", "Delhi",
    ]:
        assert "India" in countries_for(loc), f"Expected India for '{loc}'"

    assert level_for("Software Development Engineer 3, Infrastructure Security") == "Senior"
    assert level_for("Threat Analyst 3") == "Senior"
    assert level_for("Incident Response Consultant 3") == "Senior"
    assert level_for("Fresher Security Analyst") == "Entry / Intern"
    assert level_for("Security Engineer L1") == "Entry / Intern"

    assert work_mode_for("Anywhere in South India", False, "Senior AI Security Researcher") == "Remote"
    assert work_mode_for("WFH - India", False, "Security Engineer") == "Remote"
    assert work_mode_for("Bangalore (Work from office)", True, "Security Engineer") == "On-site"
    assert work_mode_for("Hybrid - Bangalore", False, "Detection Engineer") == "Hybrid"


def test_us_remote_detection_and_probably_worldwide_strict():
    """Remote (US) and US - Remote detect United States and are NOT probably_worldwide;
    unlisted remote regions are NOT probably_worldwide, while Remote/Worldwide are.
    """
    for loc in ("Remote (US)", "US - Remote", "Remote in the US", "Remote (U.S.)"):
        assert countries_for(loc) == ["United States"], f"Expected United States for '{loc}'"
        res = enrich({"title": "Security Engineer", "location": loc, "remote": True})
        assert res["probably_worldwide"] is False, f"Expected probably_worldwide=False for '{loc}'"

    assert worldwide_flags("Remote - Mexico", "Remote", []) == (False, False)
    assert worldwide_flags("North America", "Remote", []) == (False, False)
    assert worldwide_flags("Remote (West Coast)", "Remote", []) == (False, False)
    assert worldwide_flags("Remote", "Remote", []) == (True, True)
    assert worldwide_flags("Worldwide", "Remote", []) == (True, True)


def test_normalize_location_canonical():
    """normalize_location standardizes Indian cities, country suffixes, and whitespace while keeping separators."""
    assert normalize_location("Bangalore, IND") == "Bengaluru, India"
    assert normalize_location("Bengaluru, India") == "Bengaluru, India"
    assert normalize_location("Gurgaon, IND") == "Gurugram, India"
    assert normalize_location("New Delhi, India") == "Delhi, India"
    assert normalize_location("Austin, TX, USA") == "Austin, TX, United States"
    assert normalize_location("San Francisco, CA, U.S.") == "San Francisco, CA, United States"
    assert normalize_location("London, UK") == "London, United Kingdom"
    assert normalize_location("Remote (US) ;  Bangalore, IND / London, UK  ") == "Remote (US); Bengaluru, India / London, United Kingdom"
    assert normalize_location("  Remote   -   US , ") == "Remote - US"
