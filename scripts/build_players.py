#!/usr/bin/env python3
"""Build Roster Relay's player list from public baseball data.

Career history comes from the SABR Lahman Baseball Database (free, CC BY-SA 3.0).
Seasons played after Lahman's latest release come from the MLB Stats API.

The script keeps only players who are notable (All-Star picks, major awards,
Hall of Fame or a long career), who played for at least two franchises, and
whose teams all exist in the game's logo tray. It writes:

  src/data/players.generated.json   the list, in the game's players.json format
  scripts/output/candidates.csv     the same list as a spreadsheet to review

Run it from the repo root (Python 3.9+, no packages to install):

  python3 scripts/build_players.py

Downloads are cached in scripts/.cache. Pass --refresh to download again.
Exclude or force-include players in scripts/player-overrides.json.
"""

import argparse
import csv
import datetime
import json
import re
import sys
import time
import unicodedata
import urllib.request
from collections import defaultdict
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
CACHE = REPO / "scripts" / ".cache"
OVERRIDES = REPO / "scripts" / "player-overrides.json"
OUT_JSON = REPO / "src" / "data" / "players.generated.json"
OUT_CSV = REPO / "scripts" / "output" / "candidates.csv"

USER_AGENT = "roster-relay-data-builder/1.0"

# The comma-delimited Lahman release is a shared SABR Box folder, linked from
# https://sabr.org/lahman-database/ ("Comma-delimited version"). When SABR
# publishes a new release, update this share id (or pass --lahman-share).
LAHMAN_SHARE = "y1prhc795jk8zvmelfd3jq7tl389y6cd"
LAHMAN_FILES = [
    "People.csv", "Batting.csv", "Pitching.csv", "Appearances.csv", "Teams.csv",
    "AllstarFull.csv", "AwardsPlayers.csv", "HallOfFame.csv",
]

MLB_API = "https://statsapi.mlb.com/api/v1"

# Lahman franchise id -> the game's team name. Old names of the same franchise
# (Devil Rays, Florida Marlins, California Angels) count as the current team.
FRANCHISE_TEAMS = {
    "ANA": "Los Angeles Angels", "ARI": "Arizona Diamondbacks",
    "ATL": "Atlanta Braves", "BAL": "Baltimore Orioles", "BOS": "Boston Red Sox",
    "CHC": "Chicago Cubs", "CHW": "Chicago White Sox", "CIN": "Cincinnati Reds",
    "CLE": "Cleveland Guardians", "COL": "Colorado Rockies",
    "DET": "Detroit Tigers", "FLA": "Miami Marlins", "HOU": "Houston Astros",
    "KCR": "Kansas City Royals", "LAD": "Los Angeles Dodgers",
    "MIL": "Milwaukee Brewers", "MIN": "Minnesota Twins", "NYM": "New York Mets",
    "NYY": "New York Yankees", "OAK": "Oakland Athletics",
    "PHI": "Philadelphia Phillies", "PIT": "Pittsburgh Pirates",
    "SDP": "San Diego Padres", "SFG": "San Francisco Giants",
    "SEA": "Seattle Mariners", "STL": "St. Louis Cardinals",
    "TBD": "Tampa Bay Rays", "TEX": "Texas Rangers", "TOR": "Toronto Blue Jays",
    "WSN": "Washington Nationals",
}
# Lahman team ids that get their own logo instead of their franchise's.
TEAM_OVERRIDES = {"MON": "Montreal Expos"}

# MLB Stats API team id -> the game's team name.
MLB_TEAMS = {
    108: "Los Angeles Angels", 109: "Arizona Diamondbacks", 110: "Baltimore Orioles",
    111: "Boston Red Sox", 112: "Chicago Cubs", 113: "Cincinnati Reds",
    114: "Cleveland Guardians", 115: "Colorado Rockies", 116: "Detroit Tigers",
    117: "Houston Astros", 118: "Kansas City Royals", 119: "Los Angeles Dodgers",
    120: "Washington Nationals", 121: "New York Mets", 133: "Oakland Athletics",
    134: "Pittsburgh Pirates", 135: "San Diego Padres", 136: "Seattle Mariners",
    137: "San Francisco Giants", 138: "St. Louis Cardinals", 139: "Tampa Bay Rays",
    140: "Texas Rangers", 141: "Toronto Blue Jays", 142: "Minnesota Twins",
    143: "Philadelphia Phillies", 144: "Atlanta Braves", 145: "Chicago White Sox",
    146: "Miami Marlins", 147: "New York Yankees", 158: "Milwaukee Brewers",
}

# Fame points per honor. Tune these to change who counts as well known.
AWARD_POINTS = {
    "Most Valuable Player": 10,
    "Cy Young Award": 8,
    "Rookie of the Year": 4,
    "World Series MVP": 3,
    "Reliever of the Year Award": 2,
    "Gold Glove": 1,
    "Silver Slugger": 1,
}
# Any one of these makes a player notable on its own.
HEADLINE_AWARDS = {"Most Valuable Player", "Cy Young Award", "Rookie of the Year"}
ALL_STAR_POINTS = 3
HALL_OF_FAME_POINTS = 15


def parse_args():
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--since", type=int, default=1980,
                   help="earliest debut year to include (default 1980)")
    p.add_argument("--min-teams", type=int, default=2,
                   help="fewest team entries on the board (default 2)")
    p.add_argument("--max-teams", type=int, default=8,
                   help="most team entries on the board (default 8)")
    p.add_argument("--min-all-star", type=int, default=2,
                   help="All-Star selections that make a player notable (default 2)")
    p.add_argument("--min-games", type=int, default=1200,
                   help="career games that make a position player notable (default 1200)")
    p.add_argument("--min-pitching-games", type=int, default=500,
                   help="career pitching appearances that make a pitcher notable (default 500)")
    p.add_argument("--min-starts", type=int, default=250,
                   help="career starts that make a pitcher notable (default 250)")
    p.add_argument("--no-mlb", action="store_true",
                   help="skip the MLB Stats API (use Lahman seasons only)")
    p.add_argument("--lahman-share", default=LAHMAN_SHARE,
                   help="SABR Box share id of the comma-delimited Lahman release")
    p.add_argument("--lahman-dir", type=Path,
                   help="use Lahman CSVs from this folder instead of downloading")
    p.add_argument("--refresh", action="store_true",
                   help="ignore cached downloads")
    return p.parse_args()


# --- downloading -----------------------------------------------------------

def fetch(url):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.read()


def box_file_ids(share):
    """Map file name -> Box file id for every file in a shared Box folder."""
    files, page, pages = {}, 1, 1
    while page <= pages:
        html = fetch(f"https://sabr.box.com/s/{share}?page={page}").decode("utf-8")
        found = re.search(r'"pageCount":(\d+)', html)
        pages = int(found.group(1)) if found else 1
        for match in re.finditer(r'\{"typedID":"(f_\d+)".{0,400}?"name":"([^"]+)"', html):
            files.setdefault(match.group(2), match.group(1))
        page += 1
    return files


def lahman_folder(args):
    if args.lahman_dir:
        return args.lahman_dir
    folder = CACHE / "lahman" / args.lahman_share
    missing = [n for n in LAHMAN_FILES if args.refresh or not (folder / n).exists()]
    if not missing:
        return folder
    print(f"Downloading {len(missing)} Lahman tables from SABR...")
    ids = box_file_ids(args.lahman_share)
    absent = [n for n in missing if n not in ids]
    if absent:
        sys.exit(
            f"Could not find {', '.join(absent)} in the SABR download folder.\n"
            "Download the comma-delimited version from https://sabr.org/lahman-database/\n"
            "and run again with --lahman-dir pointing at the unzipped folder."
        )
    folder.mkdir(parents=True, exist_ok=True)
    for name in missing:
        url = ("https://sabr.box.com/index.php?rm=box_download_shared_file"
               f"&shared_name={args.lahman_share}&file_id={ids[name]}")
        (folder / name).write_bytes(fetch(url))
        print(f"  {name}")
    return folder


def read_table(folder, name):
    with open(folder / name, newline="", encoding="utf-8-sig") as f:
        return list(csv.DictReader(f))


def mlb_json(path, refresh, cache_name):
    target = CACHE / "mlb" / cache_name
    if target.exists() and not refresh:
        return json.loads(target.read_text())
    data = json.loads(fetch(f"{MLB_API}{path}"))
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(data))
    time.sleep(0.1)  # be polite to a free API
    return data


# --- building careers ------------------------------------------------------

def to_int(value):
    try:
        return int(value)
    except (TypeError, ValueError):
        return 0


def normalize(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z]", "", text.lower())


def collapse(teams):
    """Drop repeats in a row: Yankees, Yankees, Mets -> Yankees, Mets."""
    out = []
    for team in teams:
        if not out or out[-1] != team:
            out.append(team)
    return out


def load_lahman(folder):
    people = {r["playerID"]: r for r in read_table(folder, "People.csv")}
    franchise = {(r["yearID"], r["teamID"]): r["franchID"] for r in read_table(folder, "Teams.csv")}

    # (year, stint, team) per player. Batting and Pitching both carry stints;
    # a pitcher may be missing from one of them, so merge the two.
    stints = defaultdict(dict)
    for table in ("Batting.csv", "Pitching.csv"):
        for r in read_table(folder, table):
            key = (to_int(r["yearID"]), r["teamID"])
            stint = to_int(r["stint"])
            current = stints[r["playerID"]].get(key)
            stints[r["playerID"]][key] = stint if current is None else min(current, stint)

    careers, unmapped = {}, defaultdict(set)
    for player_id, seen in stints.items():
        ordered = sorted(seen.items(), key=lambda item: (item[0][0], item[1]))
        teams = []
        for (year, team_id), _ in ordered:
            name = TEAM_OVERRIDES.get(team_id) or FRANCHISE_TEAMS.get(franchise.get((str(year), team_id)))
            if name is None:
                unmapped[player_id].add(team_id)
            teams.append(name)
        careers[player_id] = teams

    games = defaultdict(lambda: {"all": 0, "pitching": 0})
    for r in read_table(folder, "Appearances.csv"):
        games[r["playerID"]]["all"] += to_int(r["G_all"])
        games[r["playerID"]]["pitching"] += to_int(r["G_p"])
    starts = defaultdict(int)
    for r in read_table(folder, "Pitching.csv"):
        starts[r["playerID"]] += to_int(r["GS"])

    all_star = defaultdict(set)
    for r in read_table(folder, "AllstarFull.csv"):
        all_star[r["playerID"]].add(r["yearID"])

    awards = defaultdict(list)
    for r in read_table(folder, "AwardsPlayers.csv"):
        if r["awardID"] in AWARD_POINTS:
            awards[r["playerID"]].append(r["awardID"])

    hall = {r["playerID"] for r in read_table(folder, "HallOfFame.csv")
            if r["inducted"] == "Y" and r["category"] == "Player"}

    last_played = {pid: max(year for (year, _) in seen) for pid, seen in stints.items()}
    last_year = max(last_played.values())
    return {
        "people": people, "careers": careers, "unmapped": unmapped,
        "games": games, "starts": starts, "all_star": all_star,
        "awards": awards, "hall": hall, "last_year": last_year,
        "last_played": last_played,
    }


def is_notable(player_id, data, args):
    games = data["games"][player_id]
    return (
        len(data["all_star"][player_id]) >= args.min_all_star
        or any(a in HEADLINE_AWARDS for a in data["awards"][player_id])
        or player_id in data["hall"]
        or games["all"] - games["pitching"] >= args.min_games
        or games["pitching"] >= args.min_pitching_games
        or data["starts"][player_id] >= args.min_starts
    )


def fame_points(player_id, data):
    points = ALL_STAR_POINTS * len(data["all_star"][player_id])
    points += sum(AWARD_POINTS[a] for a in data["awards"][player_id])
    if player_id in data["hall"]:
        points += HALL_OF_FAME_POINTS
    points += data["games"][player_id]["all"] / 300  # about 1 point per two seasons
    return round(points, 1)


# --- recent seasons from the MLB Stats API ---------------------------------

def birth_key(person):
    y, m, d = (to_int(person.get(k)) for k in ("birthYear", "birthMonth", "birthDay"))
    return f"{y:04d}-{m:02d}-{d:02d}" if y and m and d else None


def recent_seasons(players, data, args):
    """Add teams from seasons newer than Lahman for players still active then.

    Returns {playerID: [team names in order]}, {playerID: MLB full name},
    warnings, and the seasons checked. MLB names keep accents and "Jr.",
    which Lahman drops.
    """
    first = data["last_year"] + 1
    this_year = datetime.date.today().year
    if first > this_year:
        return {}, {}, [], []

    extra, names, unmatched = defaultdict(list), {}, []
    seasons = list(range(first, this_year + 1))
    roster = {}
    for season in seasons:
        listing = mlb_json(f"/sports/1/players?season={season}", args.refresh,
                           f"players-{season}.json")
        for p in listing.get("people", []):
            key = (p.get("birthDate"), normalize(p.get("lastName", "")))
            roster.setdefault(key, (p["id"], p.get("fullName")))

    print(f"Checking {len(players)} active players against MLB {first}-{this_year} rosters...")
    for player_id in players:
        person = data["people"][player_id]
        match = roster.get((birth_key(person), normalize(person["nameLast"])))
        if match is None:
            continue  # did not play after Lahman's last season (or a name mismatch)
        mlb_id, names[player_id] = match
        stats = mlb_json(
            f"/people/{mlb_id}/stats?stats=yearByYear&group=hitting,pitching&sportId=1",
            args.refresh, f"career-{mlb_id}.json")
        by_season = defaultdict(list)
        for block in stats.get("stats", []):
            for split in block.get("splits", []):
                season = to_int(split.get("season"))
                team_id = split.get("team", {}).get("id")
                if season in seasons and team_id is not None:
                    team = MLB_TEAMS.get(team_id)
                    if team is None:
                        unmatched.append(f"{player_id}: unknown MLB team id {team_id}")
                    elif team not in by_season[season]:
                        by_season[season].append(team)
        for season in seasons:
            extra[player_id].extend(by_season[season])
    return extra, names, unmatched, seasons


# --- difficulty ------------------------------------------------------------

def difficulty(fame, team_count, last_season, newest):
    """Higher score = easier. Fame and recent careers help; long journeys hurt."""
    score = fame
    score += max(0, 12 - (newest - last_season)) * 0.5  # recent players are easier
    score -= (team_count - 2) * 2
    return score


def tier(scores):
    ordered = sorted(scores.values())
    if not ordered:
        return {}
    low = ordered[len(ordered) // 3]
    high = ordered[(2 * len(ordered)) // 3]
    return {pid: ("hard" if s < low else "easy" if s >= high else "medium")
            for pid, s in scores.items()}


# --- main ------------------------------------------------------------------

def load_overrides():
    """exclude/include take Lahman ids or names; rename maps Lahman id -> name."""
    if not OVERRIDES.exists():
        return set(), set(), {}
    raw = json.loads(OVERRIDES.read_text())
    return set(raw.get("exclude", [])), set(raw.get("include", [])), raw.get("rename", {})


def main():
    args = parse_args()
    data = load_lahman(lahman_folder(args))
    exclude, include, rename = load_overrides()
    people, careers = data["people"], data["careers"]

    def debut_year(pid):
        return to_int((people.get(pid, {}).get("debut") or "")[:4])

    pool = [pid for pid in careers if pid in people
            and (pid in include or (debut_year(pid) >= args.since and is_notable(pid, data, args)))]

    newest = data["last_year"]
    extra, mlb_names, mlb_problems, mlb_seasons = {}, {}, [], []
    if not args.no_mlb:
        # Only players who were still playing in Lahman's last season can have newer teams.
        # (Lahman leaves finalGame blank for active players, so use the stats tables.)
        active = [pid for pid in pool if data["last_played"][pid] >= data["last_year"]]
        try:
            extra, mlb_names, mlb_problems, mlb_seasons = recent_seasons(active, data, args)
            if mlb_seasons and any(extra.values()):
                newest = max(mlb_seasons)
        except OSError as error:
            print(f"MLB Stats API unavailable ({error}); using Lahman seasons only.")

    players, skipped = [], defaultdict(int)
    for pid in pool:
        lahman_name = f"{people[pid]['nameFirst']} {people[pid]['nameLast']}".strip()
        name = rename.get(pid) or mlb_names.get(pid) or lahman_name
        if exclude & {pid, name, lahman_name}:
            skipped["excluded by overrides"] += 1
            continue
        if data["unmapped"].get(pid):
            skipped["played for a team with no logo in the game"] += 1
            continue
        teams = collapse(careers[pid] + extra.get(pid, []))
        forced = bool(include & {pid, name, lahman_name})
        if not forced and len(teams) < args.min_teams:
            skipped["too few teams"] += 1
            continue
        if not forced and len(teams) > args.max_teams:
            skipped["too many teams"] += 1
            continue
        last_season = newest if extra.get(pid) else data["last_played"][pid]
        players.append({
            "id": pid,
            "name": name,
            "teams": teams,
            "debut": debut_year(pid),
            "lastSeason": last_season,
            "allStar": len(data["all_star"][pid]),
            "awards": sorted(set(data["awards"][pid])),
            "hallOfFame": pid in data["hall"],
            "fame": fame_points(pid, data),
        })

    # The game tells players apart by name, so make repeated names unique.
    counts = defaultdict(int)
    for p in players:
        counts[p["name"]] += 1
    for p in players:
        if counts[p["name"]] > 1:
            p["name"] = f"{p['name']} ({p['debut']})"

    scores = {p["id"]: difficulty(p["fame"], len(p["teams"]), p["lastSeason"], newest)
              for p in players}
    tiers = tier(scores)
    for p in players:
        p["difficulty"] = tiers[p["id"]]
    players.sort(key=lambda p: -scores[p["id"]])

    write_outputs(players, data, mlb_seasons, newest)
    report(players, skipped, mlb_problems, data, mlb_seasons)


def write_outputs(players, data, mlb_seasons, newest):
    output = {
        "generated": datetime.date.today().isoformat(),
        "sources": {
            "lahman": f"SABR Lahman Baseball Database, seasons through {data['last_year']} "
                      "(CC BY-SA 3.0, https://sabr.org/lahman-database/)",
            "mlb": (f"MLB Stats API, seasons {mlb_seasons[0]}-{mlb_seasons[-1]}"
                    if mlb_seasons else "not used"),
        },
        "throughSeason": newest,
        "players": players,
    }
    OUT_JSON.write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    OUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_CSV, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["name", "difficulty", "fame", "team count", "teams", "debut",
                         "last season", "all-star", "awards", "hall of fame", "lahman id"])
        for p in players:
            writer.writerow([p["name"], p["difficulty"], p["fame"], len(p["teams"]),
                             " > ".join(p["teams"]), p["debut"], p["lastSeason"],
                             p["allStar"], "; ".join(p["awards"]),
                             "yes" if p["hallOfFame"] else "", p["id"]])


def report(players, skipped, mlb_problems, data, mlb_seasons):
    print()
    print(f"Lahman seasons through {data['last_year']}"
          + (f", MLB Stats API for {', '.join(map(str, mlb_seasons))}" if mlb_seasons else ""))
    print(f"{len(players)} players qualify")
    for reason, n in sorted(skipped.items(), key=lambda item: -item[1]):
        print(f"  skipped {n}: {reason}")
    by_tier = defaultdict(list)
    for p in players:
        by_tier[p["difficulty"]].append(p)
    for name in ("easy", "medium", "hard"):
        group = by_tier[name]
        print(f"\n{name.upper()} ({len(group)})")
        step = max(1, len(group) // 6)
        for p in group[::step][:6]:
            print(f"  {p['name']}: {' > '.join(p['teams'])}")
    changed = [p for p in players if p["lastSeason"] > data["last_year"]]
    if mlb_seasons:
        print(f"\n{len(changed)} players include seasons from the MLB Stats API")
    for problem in mlb_problems[:10]:
        print(f"  warning: {problem}")
    print(f"\nWrote {OUT_JSON.relative_to(REPO)}")
    print(f"Wrote {OUT_CSV.relative_to(REPO)}")


if __name__ == "__main__":
    main()
