"""One-time reclassification script for stored jobs.
Re-runs tightened security filter and refined category rules.
Disqualified jobs are updated to status='excluded' with exclusion_reason (never deleted).
Bypasses the 80% drop safeguard deliberately.
Supports --dry-run and --apply modes.
"""
import sys
import json
import argparse
from pathlib import Path
from collections import defaultdict, Counter

# Ensure UTF-8 output encoding on Windows consoles
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
if hasattr(sys.stderr, 'reconfigure'):
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')

sys.path.insert(0, str(Path(__file__).parent))

from filters import is_security
from enrich import category_for, level_for, work_mode_for, countries_for, worldwide_flags, normalize_location
from fetchers import fetch_ashby

JOBS_JSON_PATH = Path(__file__).parent / "roster" / "jobs.json"


def reclassify(dry_run: bool = True):
    print("=" * 70)
    print(f"Secruit Job Reclassification (Mode: {'DRY-RUN' if dry_run else 'APPLY'})")
    print("=" * 70)

    # 1. Attempt DB connection
    client = None
    use_supabase = False
    try:
        from db import get_client
        client = get_client()
        client.table("companies").select("id").limit(1).execute()
        use_supabase = True
        print("Connected to Supabase Postgres database.")
    except Exception as e:
        print(f"Note: Supabase unreachable ({e}). Using local roster/jobs.json.")

    jobs_data = []
    if use_supabase:
        try:
            offset = 0
            while True:
                res = client.table("jobs").select("*, companies(name, slug)").range(offset, offset + 999).execute()
                batch = res.data or []
                jobs_data.extend(batch)
                if len(batch) < 1000:
                    break
                offset += 1000
            print(f"Fetched {len(jobs_data)} jobs from Supabase.")
        except Exception as e:
            print(f"Supabase fetch failed: {e}. Falling back to jobs.json.")
            use_supabase = False

    # Build live Ashby workplaceType-derived remote flags so reclassify reflects Ashby workplaceType
    ashby_remote_map = {}
    ashby_slugs = sorted({
        (j.get("companies") or {}).get("slug")
        for j in jobs_data
        if j.get("source") == "ashby" and (j.get("companies") or {}).get("slug")
    })
    for slug in ashby_slugs:
        try:
            board_jobs = fetch_ashby(slug) or []
            for bj in board_jobs:
                ashby_remote_map[(slug, str(bj.get("external_id")))] = bj.get("remote")
        except Exception:
            pass

    if not use_supabase:
        if not JOBS_JSON_PATH.exists():
            print(f"Error: {JOBS_JSON_PATH} not found.")
            sys.exit(1)
        jobs_data = json.loads(JOBS_JSON_PATH.read_text(encoding="utf-8"))
        print(f"Loaded {len(jobs_data)} jobs from {JOBS_JSON_PATH.name}.")

    # Tracking metrics
    company_before = Counter()
    company_after = Counter()
    company_excluded = Counter()
    exclusion_reasons = Counter()
    category_before = Counter()
    category_after = Counter()

    to_exclude = []
    to_update = []
    kept_other_security = []

    for j in jobs_data:
        comp_name = j.get("company") or (j.get("companies") or {}).get("name") or "Unknown"
        title = j.get("title") or ""
        dept = j.get("department") or ""
        current_status = j.get("status") or "active"
        current_cat = j.get("category") or "Other Security"

        # Record before stats (for currently active / stored jobs)
        if current_status == "active":
            company_before[comp_name] += 1
            category_before[current_cat] += 1

        # Check qualification with new tightened filter
        is_sec, kw, reason = is_security(title, dept, explain=True)

        if not is_sec:
            company_excluded[comp_name] += 1
            exclusion_reasons[reason] += 1
            to_exclude.append({
                "job": j,
                "company": comp_name,
                "title": title,
                "department": dept,
                "reason": reason,
            })
        else:
            new_cat = category_for(title, dept)
            new_level = level_for(title)
            raw_loc = j.get("location") or ""
            new_loc = normalize_location(raw_loc)
            comp_slug = (j.get("companies") or {}).get("slug") or j.get("company_slug") or ""
            ext_id = str(j.get("external_id") or "")
            if (comp_slug, ext_id) in ashby_remote_map:
                ats_remote_flag = ashby_remote_map[(comp_slug, ext_id)]
            elif j.get("work_mode") == "Remote" and j.get("source") in ("ashby", "lever"):
                ats_remote_flag = True
            else:
                ats_remote_flag = None
            new_work_mode = work_mode_for(new_loc, ats_remote_flag, title)
            ctry = countries_for(new_loc)
            new_ww, new_prob_ww = worldwide_flags(new_loc, new_work_mode, ctry)
            company_after[comp_name] += 1
            category_after[new_cat] += 1

            if new_cat == "Other Security":
                kept_other_security.append((comp_name, title))

            changed_fields = []
            if new_loc != raw_loc:
                changed_fields.append("location")
            if list(ctry) != list(j.get("countries") or []):
                changed_fields.append("countries")
            if new_prob_ww != bool(j.get("probably_worldwide")):
                changed_fields.append("probably_worldwide")
            if new_ww != bool(j.get("worldwide")):
                changed_fields.append("worldwide")
            if new_work_mode != (j.get("work_mode") or "On-site"):
                changed_fields.append("work_mode")
            if new_cat != (j.get("category") or "Other Security"):
                changed_fields.append("category")
            if new_level != (j.get("level") or "Mid-level"):
                changed_fields.append("level")

            to_update.append({
                "job": j,
                "company": comp_name,
                "title": title,
                "raw_location": raw_loc,
                "location": new_loc,
                "countries": ctry,
                "raw_countries": list(j.get("countries") or []),
                "category": new_cat,
                "level": new_level,
                "work_mode": new_work_mode,
                "worldwide": new_ww,
                "probably_worldwide": new_prob_ww,
                "matched_keyword": kw,
                "changed_fields": changed_fields,
            })

    # Summary calculations
    total_before = sum(company_before.values())
    total_excluded = len(to_exclude)
    total_after = len(to_update)

    print("\n" + "=" * 70)
    print("Table B: Dry-Run Summary (Per-Company Exclusions & Totals)")
    print("=" * 70)
    print(f"{'Company':<32} | {'Before':<8} | {'Excluded':<9} | {'After':<8}")
    print("-" * 65)

    all_companies = sorted(set(list(company_before.keys()) + list(company_excluded.keys())))
    for c in all_companies:
        b = company_before[c]
        ex = company_excluded[c]
        a = company_after[c]
        if ex > 0 or b > 0:
            print(f"{c:<32} | {b:<8} | {ex:<9} | {a:<8}")

    print("-" * 65)
    print(f"{'TOTAL':<32} | {total_before:<8} | {total_excluded:<9} | {total_after:<8}")

    print("\n" + "=" * 70)
    print("Top Exclusion Reasons")
    print("=" * 70)
    for r, cnt in exclusion_reasons.most_common():
        print(f"  {cnt:3d}x | {r}")

    print("\n" + "=" * 70)
    print("Table C: Category Distribution Before vs After")
    print("=" * 70)
    print(f"{'Category':<26} | {'Before':<15} | {'After':<15}")
    print("-" * 65)

    all_cats = [
        "Leadership",
        "GRC & Compliance",
        "Offensive Security",
        "Application Security",
        "Cloud Security",
        "Identity & Access",
        "SOC & Incident Response",
        "Threat Intelligence",
        "Security Engineering",
        "Other Security",
    ]

    for cat in all_cats:
        b_cnt = category_before[cat]
        b_pct = (b_cnt / total_before * 100) if total_before else 0
        a_cnt = category_after[cat]
        a_pct = (a_cnt / total_after * 100) if total_after else 0
        print(f"{cat:<26} | {b_cnt:3d} ({b_pct:5.1f}%)    | {a_cnt:3d} ({a_pct:5.1f}%)")

    other_pct = (category_after['Other Security'] / total_after * 100) if total_after else 0
    print(f"\nOther Security share: {other_pct:.1f}% (target: <10%)")
    print(f"Remaining 'Other Security' roles ({len(kept_other_security)}):")
    for comp, tit in kept_other_security[:10]:
        print(f"  [{comp}] {tit}")
    if len(kept_other_security) > 10:
        print(f"  ... and {len(kept_other_security) - 10} more.")

    changed_items = [item for item in to_update if item["changed_fields"]]
    changed_active = [item for item in changed_items if (item["job"].get("status") or "active") == "active"]
    field_change_counts = Counter()
    active_field_change_counts = Counter()
    for item in changed_items:
        is_active = (item["job"].get("status") or "active") == "active"
        for f in item["changed_fields"]:
            field_change_counts[f] += 1
            if is_active:
                active_field_change_counts[f] += 1

    print("\n" + "=" * 70)
    print("Field Diff Summary (All vs Active)")
    print("=" * 70)
    print(f"Total rows with >=1 field change: {len(changed_items)} (active: {len(changed_active)})")
    for f in ("location", "countries", "probably_worldwide", "worldwide", "work_mode", "category", "level"):
        print(f"  {f:<20}: {field_change_counts[f]:4d} total | {active_field_change_counts[f]:4d} active")

    loc_samples = [i for i in changed_active if "location" in i["changed_fields"]][:10]
    if loc_samples:
        print("\nSample active location changes:")
        for s in loc_samples:
            print(f"  [{s['company']}] {s['raw_location']!r} -> {s['location']!r}")

    ctry_samples = [i for i in changed_active if "countries" in i["changed_fields"]][:10]
    if ctry_samples:
        print("\nSample active countries changes:")
        for s in ctry_samples:
            print(f"  [{s['company']}] ({s['location']!r}) {s['raw_countries']} -> {s['countries']}")

    pww_samples = [i for i in changed_active if "probably_worldwide" in i["changed_fields"]][:10]
    if pww_samples:
        print("\nSample active probably_worldwide changes:")
        for s in pww_samples:
            print(f"  [{s['company']}] {s['location']!r}: {bool(s['job'].get('probably_worldwide'))} -> {s['probably_worldwide']}")

    # 4. If APPLY mode, write changes
    if not dry_run:
        print("\n" + "=" * 70)
        print("Applying changes...")
        print("=" * 70)

        # Update Supabase if available
        if use_supabase and client:
            print(f"Updating Supabase database rows ({len(to_exclude)} excluded, {len(changed_items)} changed)...")
            for item in to_exclude:
                job_id = item["job"]["id"]
                if item["job"].get("status") == "excluded" and item["job"].get("exclusion_reason") == item["reason"]:
                    continue
                client.table("jobs").update({
                    "status": "excluded",
                    "exclusion_reason": item["reason"]
                }).eq("id", job_id).execute()

            for item in changed_items:
                job_id = item["job"]["id"]
                client.table("jobs").update({
                    "location": item["location"],
                    "countries": item["countries"],
                    "category": item["category"],
                    "level": item["level"],
                    "work_mode": item["work_mode"],
                    "worldwide": item["worldwide"],
                    "probably_worldwide": item["probably_worldwide"],
                }).eq("id", job_id).execute()
            print("Supabase update complete.")

        # Always update local jobs.json
        print(f"Updating {JOBS_JSON_PATH}...")
        updated_jobs_json = []
        for item in to_update:
            j = item["job"]
            if not j.get("status") or j.get("status") == "excluded":
                j["status"] = "active"
            j["location"] = item["location"]
            j["countries"] = item["countries"]
            j["work_mode"] = item["work_mode"]
            j["worldwide"] = item["worldwide"]
            j["probably_worldwide"] = item["probably_worldwide"]
            j["category"] = item["category"]
            j["level"] = item["level"]
            j["matched_keyword"] = item["matched_keyword"]
            updated_jobs_json.append(j)

        # Also preserve excluded jobs with status = 'excluded'
        for item in to_exclude:
            j = item["job"]
            j["status"] = "excluded"
            j["exclusion_reason"] = item["reason"]
            updated_jobs_json.append(j)

        JOBS_JSON_PATH.write_text(json.dumps(updated_jobs_json, indent=2), encoding="utf-8")
        print(f"Successfully wrote {len(updated_jobs_json)} jobs ({len(to_update)} active, {len(to_exclude)} excluded) to {JOBS_JSON_PATH.name}.")
    else:
        print("\n[Dry-run complete. Run with --apply to commit changes.]")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Reclassify stored jobs")
    parser.add_argument("--dry-run", action="store_true", default=False, help="Dry run without writing changes")
    parser.add_argument("--apply", action="store_true", default=False, help="Apply changes to DB and jobs.json")
    args = parser.parse_args()

    is_dry_run = not args.apply
    reclassify(dry_run=is_dry_run)

