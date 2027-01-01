"""Cloud-safe ESPN NBA API fallback when stats.nba.com is throttled or blocked."""
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
try:
    from zoneinfo import ZoneInfo
except ImportError:
    ZoneInfo = None

from nba_api.stats.static import teams as nba_teams

def nba_slate_date(dt_or_iso):
    if not dt_or_iso:
        return ''
    if isinstance(dt_or_iso, datetime):
        dt = dt_or_iso
    else:
        try:
            dt = datetime.fromisoformat(str(dt_or_iso).replace('Z', '+00:00'))
        except ValueError:
            return ''
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    try:
        tz = ZoneInfo('America/New_York') if ZoneInfo is not None else timezone(timedelta(hours=-5))
        return dt.astimezone(tz).date().isoformat()
    except Exception:
        return dt.astimezone(timezone(timedelta(hours=-5))).date().isoformat()


SITE_API = 'https://site.api.espn.com/apis'
WEB_API = 'https://site.web.api.espn.com/apis'
HEADERS = {'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json'}

ESPN_TO_NBA = {
    'GS': 'GSW',
    'NO': 'NOP',
    'NY': 'NYK',
    'SA': 'SAS',
    'UTAH': 'UTA',
    'WSH': 'WAS',
}
NBA_TO_ESPN = {v: k.lower() for k, v in ESPN_TO_NBA.items()}


def nba_abbr(code):
    key = str(code or '').strip().upper()
    return ESPN_TO_NBA.get(key, key)


def espn_slug(code):
    key = str(code or '').strip().upper()
    return NBA_TO_ESPN.get(key, key.lower())


def _static_teams():
    items = nba_teams.get_teams()
    by_abbr = {t['abbreviation']: t for t in items}
    by_id = {t['id']: t for t in items}
    return by_abbr, by_id


def _get_json(url, timeout=10):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def _num(val, default=0.0):
    if val is None or val == '':
        return default
    try:
        return float(val)
    except (TypeError, ValueError):
        return default


def pct(val):
    v = _num(val, None)
    if v is None:
        return 0.0
    return round(v / 100.0 if v > 1.0 else v, 3)


def _pair(text):
    parts = str(text or '').split('-')
    if len(parts) != 2:
        return 0, 0
    try:
        return int(float(parts[0])), int(float(parts[1]))
    except (TypeError, ValueError):
        return 0, 0


def _flatten_stats(categories):
    out = {}
    for cat in categories or ():
        for s in cat.get('stats', ()):
            name = s.get('name')
            if name and s.get('value') is not None:
                out[name] = _num(s.get('value'))
    return out


def _standings_by_abbr():
    data = _get_json(f'{SITE_API}/v2/sports/basketball/nba/standings')
    out = {}
    for conf in data.get('children', ()):
        for entry in conf.get('standings', {}).get('entries', ()):
            team = entry.get('team', {})
            abbr = nba_abbr(team.get('abbreviation'))
            if not abbr:
                continue
            smap = {s.get('name'): s.get('value') for s in entry.get('stats', ()) if s.get('name')}
            w = int(_num(smap.get('wins')))
            l = int(_num(smap.get('losses')))
            out[abbr] = dict(
                W=w,
                L=l,
                GP=w + l,
                W_PCT=round(_num(smap.get('winPercent'), w / (w + l) if w + l else 0.0), 3),
                PTS=round(_num(smap.get('avgPointsFor')), 1),
                PLUS_MINUS=round(_num(smap.get('differential')), 1),
            )
    return out


def _team_stat_summary(slug):
    data = _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/teams/{slug}/statistics')
    cats = data.get('results', {}).get('stats', {}).get('categories', ())
    s = _flatten_stats(cats)
    return dict(
        GP=int(s.get('gamesPlayed', 0)),
        PTS=round(s.get('avgPoints', 0.0), 1),
        REB=round(s.get('avgRebounds', 0.0), 1),
        AST=round(s.get('avgAssists', 0.0), 1),
        TOV=round(s.get('avgTurnovers', 0.0), 1),
        FG_PCT=pct(s.get('fieldGoalPct')),
        FG3_PCT=pct(s.get('threePointFieldGoalPct')),
    )


def _merge_team(team_info, standing, summary):
    gp = summary.get('GP') or standing.get('GP', 0)
    return dict(
        TEAM_ID=team_info['id'],
        TEAM_NAME=team_info['full_name'],
        TEAM_ABBREVIATION=team_info['abbreviation'],
        GP=gp,
        W=standing.get('W', 0),
        L=standing.get('L', 0),
        W_PCT=standing.get('W_PCT', 0.0),
        PTS=round(standing.get('PTS') or summary.get('PTS', 0.0), 1),
        REB=summary.get('REB', 0.0),
        AST=summary.get('AST', 0.0),
        TOV=summary.get('TOV', 0.0),
        FG_PCT=summary.get('FG_PCT', 0.0),
        FG3_PCT=summary.get('FG3_PCT', 0.0),
        PLUS_MINUS=standing.get('PLUS_MINUS', 0.0),
    )


def league_teams(season=None):
    by_abbr, _ = _static_teams()
    standings = _standings_by_abbr()
    summaries = {}

    def load_one(abbr):
        try:
            return abbr, _team_stat_summary(espn_slug(abbr))
        except Exception:
            return abbr, {}

    with ThreadPoolExecutor(max_workers=12) as pool:
        for abbr, summary in pool.map(load_one, list(by_abbr.keys())):
            summaries[abbr] = summary

    out = [
        _merge_team(info, standings.get(abbr, {}), summaries.get(abbr, {}))
        for abbr, info in by_abbr.items()
    ]
    return sorted(out, key=lambda t: (t['TEAM_ABBREVIATION'], t['TEAM_NAME']))


def team_roster_stats(team_id, season=None):
    _, by_id = _static_teams()
    tid = int(team_id)
    team_info = by_id.get(tid)
    if not team_info:
        raise ValueError('Team not found')
    slug = espn_slug(team_info['abbreviation'])

    def load_stats():
        return _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/teams/{slug}/athletes/statistics')

    def load_bio():
        try:
            return _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/teams/{slug}/roster')
        except Exception:
            return {}

    with ThreadPoolExecutor(max_workers=2) as pool:
        f_stats = pool.submit(load_stats)
        f_bio = pool.submit(load_bio)
        raw_stats = f_stats.result()
        raw_bio = f_bio.result()

    bio = {}
    for a in raw_bio.get('athletes', ()):
        aid = str(a.get('id', ''))
        if not aid:
            continue
        exp = a.get('experience')
        exp_val = str(exp.get('years', '')) if isinstance(exp, dict) else str(exp or '')
        col = a.get('college')
        col_val = col.get('name', '') if isinstance(col, dict) else str(col or '')
        pos = a.get('position')
        pos_val = pos.get('abbreviation', '') if isinstance(pos, dict) else str(pos or '')
        bio[aid] = dict(
            POSITION=pos_val or '',
            NUM=str(a.get('jersey', '') or ''),
            HEIGHT=str(a.get('displayHeight', '') or ''),
            WEIGHT=str(a.get('displayWeight', '') or ''),
            AGE=a.get('age'),
            EXP=exp_val,
            SCHOOL=col_val,
        )

    out = []
    results = raw_stats.get('results') or ()
    leaders = results[0].get('leaders', ()) if results else ()
    for item in leaders:
        athlete = item.get('athlete', {})
        aid_str = str(athlete.get('id', ''))
        if not aid_str:
            continue
        s = _flatten_stats(item.get('statistics', ()))
        gp = int(s.get('gamesPlayed', 0))
        if gp <= 0:
            continue
        pts = round(s.get('avgPoints', 0.0), 1)
        reb = round(s.get('avgRebounds', 0.0), 1)
        ast = round(s.get('avgAssists', 0.0), 1)
        stl = round(s.get('avgSteals', 0.0), 1)
        blk = round(s.get('avgBlocks', 0.0), 1)
        tov = round(s.get('avgTurnovers', 0.0), 1)
        fantasy = round(pts + 1.2 * reb + 1.5 * ast + 3.0 * stl + 3.0 * blk - tov, 1)
        meta = bio.get(aid_str, {})
        fgm = round(s.get('avgFieldGoalsMade', 0.0), 1)
        fga = round(s.get('avgFieldGoalsAttempted', 0.0), 1)
        fg3m = round(s.get('avgThreePointFieldGoalsMade', 0.0), 1)
        fg3a = round(s.get('avgThreePointFieldGoalsAttempted', 0.0), 1)
        ftm = round(s.get('avgFreeThrowsMade', 0.0), 1)
        fta = round(s.get('avgFreeThrowsAttempted', 0.0), 1)
        fg_pct = pct(s.get('fieldGoalPct')) or (round(fgm / fga, 3) if fga else 0.0)
        fg3_pct = pct(s.get('threePointFieldGoalPct')) or (round(fg3m / fg3a, 3) if fg3a else 0.0)
        ft_pct = pct(s.get('freeThrowPct')) or (round(ftm / fta, 3) if fta else 0.0)
        row = dict(
            PLAYER_ID=int(aid_str),
            PLAYER_NAME=athlete.get('displayName') or athlete.get('fullName') or '',
            TEAM_ID=tid,
            AGE=meta.get('AGE') if meta.get('AGE') is not None else 0,
            GP=gp,
            W=0,
            L=0,
            W_PCT=0.0,
            MIN=round(s.get('avgMinutes', 0.0), 1),
            FGM=fgm,
            FGA=fga,
            FG_PCT=fg_pct,
            FG3M=fg3m,
            FG3A=fg3a,
            FG3_PCT=fg3_pct,
            FTM=ftm,
            FTA=fta,
            FT_PCT=ft_pct,
            OREB=round(s.get('avgOffensiveRebounds', 0.0), 1),
            DREB=round(s.get('avgDefensiveRebounds', 0.0), 1),
            REB=reb,
            AST=ast,
            TOV=tov,
            STL=stl,
            BLK=blk,
            BLKA=0.0,
            PF=round(s.get('avgFouls', 0.0), 1),
            PFD=0.0,
            PTS=pts,
            PLUS_MINUS=0.0,
            NBA_FANTASY_PTS=fantasy,
            DD2=0,
            TD3=0,
            POSITION=meta.get('POSITION', ''),
            NUM=meta.get('NUM', ''),
            HEIGHT=meta.get('HEIGHT', ''),
            WEIGHT=meta.get('WEIGHT', ''),
            EXP=meta.get('EXP', ''),
            SCHOOL=meta.get('SCHOOL', ''),
        )
        out.append(row)

    if not out:
        raise ValueError('Missing player data')
    return sorted(out, key=lambda p: -p.get('MIN', 0))


def _format_game_date(iso_str):
    if not iso_str:
        return ''
    try:
        dt = datetime.fromisoformat(str(iso_str).replace('Z', '+00:00'))
        return f'{dt.strftime("%b")} {dt.day}, {dt.year}'
    except ValueError:
        return str(iso_str)[:10]


def player_detail(player_id, season=None):
    pid = int(player_id)
    gl = _get_json(f'{WEB_API}/common/v3/sports/basketball/nba/athletes/{pid}/gamelog')
    labels = gl.get('labels', ())
    idx = {label: i for i, label in enumerate(labels)}
    events_meta = gl.get('events', {}) or {}
    stypes = gl.get('seasonTypes', ()) or ()
    non_pre = [s for s in stypes if 'preseason' not in str(s.get('displayName', '')).lower()]
    chosen = non_pre if non_pre else stypes

    seen = set()
    parsed = []
    for st in chosen:
        for cat in st.get('categories', ()):
            for ev in cat.get('events', ()):
                eid = str(ev.get('eventId', ''))
                if not eid or eid in seen:
                    continue
                seen.add(eid)
                vals = ev.get('stats', ())
                meta = events_meta.get(eid, {})
                iso_date = str(meta.get('gameDate', ''))

                def val(label, default='0'):
                    i = idx.get(label)
                    return vals[i] if i is not None and i < len(vals) else default

                fgm, fga = _pair(val('FG', '0-0'))
                fg3m, fg3a = _pair(val('3PT', '0-0'))
                ftm, fta = _pair(val('FT', '0-0'))
                team_code = nba_abbr(meta.get('team', {}).get('abbreviation', ''))
                opp_code = nba_abbr(meta.get('opponent', {}).get('abbreviation', ''))
                at_vs = str(meta.get('atVs', 'vs')).strip().lower()
                sep = 'vs.' if at_vs == 'vs' else '@'
                matchup = f'{team_code} {sep} {opp_code}'.strip()
                parsed.append((
                    iso_date,
                    dict(
                        GAME_DATE=_format_game_date(iso_date),
                        MATCHUP=matchup,
                        WL=str(meta.get('gameResult', '') or ''),
                        MIN=round(_num(val('MIN')), 1),
                        PTS=int(round(_num(val('PTS')))),
                        REB=int(round(_num(val('REB')))),
                        OREB=0,
                        DREB=0,
                        AST=int(round(_num(val('AST')))),
                        STL=int(round(_num(val('STL')))),
                        BLK=int(round(_num(val('BLK')))),
                        TOV=int(round(_num(val('TO')))),
                        PF=int(round(_num(val('PF')))),
                        FGM=fgm,
                        FGA=fga,
                        FG_PCT=pct(val('FG%')) or (round(fgm / fga, 3) if fga else 0.0),
                        FG3M=fg3m,
                        FG3A=fg3a,
                        FG3_PCT=pct(val('3P%')) or (round(fg3m / fg3a, 3) if fg3a else 0.0),
                        FTM=ftm,
                        FTA=fta,
                        FT_PCT=pct(val('FT%')) or (round(ftm / fta, 3) if fta else 0.0),
                        PLUS_MINUS=0,
                    ),
                ))

    parsed.sort(key=lambda pair: pair[0], reverse=True)
    ordered = [row for _, row in parsed]
    recent_games = ordered[:10]
    games = list(reversed(ordered[:7]))
    avg_keys = (
        'MIN', 'PTS', 'REB', 'OREB', 'DREB', 'AST', 'STL', 'BLK', 'TOV', 'PF',
        'FGM', 'FGA', 'FG3M', 'FG3A', 'FTM', 'FTA', 'PLUS_MINUS',
    )
    if games:
        l7_avg = {k: round(sum(float(g.get(k, 0) or 0) for g in games) / len(games), 1) for k in avg_keys}
        for num_k, den_k, pct_k in (('FGM', 'FGA', 'FG_PCT'), ('FG3M', 'FG3A', 'FG3_PCT'), ('FTM', 'FTA', 'FT_PCT')):
            den = sum(float(g.get(den_k, 0) or 0) for g in games)
            num = sum(float(g.get(num_k, 0) or 0) for g in games)
            l7_avg[pct_k] = round(num / den, 3) if den else 0.0
    else:
        l7_avg = {k: 0.0 for k in avg_keys + ('FG_PCT', 'FG3_PCT', 'FT_PCT')}
    return dict(
        player_id=pid,
        season=season or '',
        season_games=len(ordered),
        games=games,
        recent_games=recent_games,
        l7_avg=l7_avg,
    )


def _record_pair(comp):
    summary = ((comp.get('records') or (None,))[0] or {}).get('summary', '')
    parts = str(summary).split('-')
    if len(parts) != 2:
        return 0, 0
    try:
        return int(parts[0]), int(parts[1])
    except ValueError:
        return 0, 0


def league_schedule(now=None, season=None, live_by_id=None):
    now = now or datetime.now(timezone.utc)
    by_abbr, _ = _static_teams()
    day_strs = [(now.date() + timedelta(days=offset)).strftime('%Y%m%d') for offset in (-1, 0, 1, 2)]

    def fetch_day(dstr):
        try:
            return _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/scoreboard?dates={dstr}')
        except Exception:
            return {}

    candidates = []
    seen = set()
    with ThreadPoolExecutor(max_workers=4) as pool:
        for sb in pool.map(fetch_day, day_strs):
            for ev in sb.get('events', ()):
                gid = str(ev.get('id', ''))
                if not gid or gid in seen:
                    continue
                seen.add(gid)
                ts = ev.get('date') or ''
                try:
                    dt = datetime.fromisoformat(str(ts).replace('Z', '+00:00'))
                except ValueError:
                    continue
                if not (now - timedelta(hours=6) <= dt <= now + timedelta(days=4)):
                    continue
                comps = ev.get('competitions') or ()
                if not comps:
                    continue
                comp = comps[0]
                competitors = {c.get('homeAway'): c for c in comp.get('competitors', ())}
                away_c = competitors.get('away') or {}
                home_c = competitors.get('home') or {}
                st_type = (ev.get('status') or {}).get('type') or {}
                status_text = st_type.get('shortDetail') or st_type.get('description') or ''
                completed = bool(st_type.get('completed'))

                def side(c):
                    team = c.get('team') or {}
                    tricode = nba_abbr(team.get('abbreviation'))
                    static = by_abbr.get(tricode, {})
                    w, l = _record_pair(c)
                    return dict(
                        teamId=static.get('id'),
                        tricode=tricode,
                        name=static.get('nickname') or team.get('nickname') or team.get('displayName', ''),
                        wins=w,
                        losses=l,
                        score=int(_num(c.get('score'))),
                    )

                candidates.append((
                    dt,
                    dict(
                        gameId=gid,
                        date=nba_slate_date(dt) or dt.date().isoformat(),
                        status=status_text,
                        tipUtc=ts,
                        arena=(comp.get('venue') or {}).get('fullName') or '',
                        isUpcoming=(not completed) and ('final' not in str(status_text).lower()),
                        away=side(away_c),
                        home=side(home_c),
                    ),
                ))

    candidates.sort(key=lambda pair: pair[0])
    return dict(
        date=now.date().isoformat(),
        season=season or '',
        games=[g for _, g in candidates[:30]],
    )


_QUARTER_CACHE = {}


def team_quarter_splits(now=None, days_back=16):
    now = now or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)
    days = max(1, min(int(days_back or 16), 21))
    cache_key = f'{now.date().isoformat()}:{days}'
    cached = _QUARTER_CACHE.get(cache_key)
    if cached and cached['expires_at'] > now:
        return json.loads(json.dumps(cached['data']))

    day_strs = [(now.date() - timedelta(days=offset)).strftime('%Y%m%d') for offset in range(0, days + 1)]

    def fetch_day(dstr):
        try:
            return _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/scoreboard?dates={dstr}')
        except Exception:
            return {}

    events_by_id = {}
    try:
        with ThreadPoolExecutor(max_workers=8) as pool:
            for sb in pool.map(fetch_day, day_strs):
                for ev in sb.get('events') or ():
                    gid = str(ev.get('id') or '')
                    if not gid or gid in events_by_id:
                        continue
                    comps = ev.get('competitions') or ()
                    if not comps:
                        continue
                    st_type = (ev.get('status') or {}).get('type') or {}
                    status_text = st_type.get('shortDetail') or st_type.get('description') or ''
                    completed = bool(st_type.get('completed')) or ('final' in str(status_text).lower())
                    if not completed:
                        continue
                    comp = comps[0]
                    competitors = comp.get('competitors') or ()
                    if len(competitors) != 2:
                        continue
                    c0_ls = competitors[0].get('linescores') or ()
                    c1_ls = competitors[1].get('linescores') or ()
                    if len(c0_ls) < 4 or len(c1_ls) < 4:
                        continue
                    events_by_id[gid] = (str(ev.get('date') or ''), competitors[0], competitors[1])
    except Exception:
        return {}

    ordered = sorted(events_by_id.values(), key=lambda tup: tup[0], reverse=True)
    buckets = {}

    for _, c0, c1 in ordered:
        t0 = nba_abbr((c0.get('team') or {}).get('abbreviation'))
        t1 = nba_abbr((c1.get('team') or {}).get('abbreviation'))
        if not t0 or not t1:
            continue
        ls0 = c0.get('linescores') or ()
        ls1 = c1.get('linescores') or ()
        scores0 = [_num(ls0[i].get('value', ls0[i].get('displayValue')), None) for i in range(4)]
        scores1 = [_num(ls1[i].get('value', ls1[i].get('displayValue')), None) for i in range(4)]
        if any(v is None for v in scores0) or any(v is None for v in scores1):
            continue
        for abbr, own, opp in ((t0, scores0, scores1), (t1, scores1, scores0)):
            games = buckets.setdefault(abbr, [])
            if len(games) < 7:
                games.append((own, opp))

    splits = {}
    for abbr, games in buckets.items():
        n = len(games)
        if not n:
            continue
        team_q = {}
        for i in range(4):
            pf = sum(g[0][i] for g in games)
            pa = sum(g[1][i] for g in games)
            wins = sum(1 for g in games if g[0][i] > g[1][i])
            losses = sum(1 for g in games if g[0][i] < g[1][i])
            ties = n - wins - losses
            team_q[f'Q{i + 1}'] = dict(
                ptsFor=round(pf / n, 1),
                ptsAgainst=round(pa / n, 1),
                diff=round((pf - pa) / n, 1),
                wins=wins,
                losses=losses,
                ties=ties,
                games=n,
                winRate=round((wins + 0.5 * ties) / n, 3),
            )
        splits[abbr] = team_q

    _QUARTER_CACHE[cache_key] = dict(
        expires_at=now + timedelta(minutes=30),
        data=json.loads(json.dumps(splits)),
    )
    return splits


def matchup_data(home_id, away_id, season=None):
    _, by_id = _static_teams()
    hid, aid = int(home_id), int(away_id)
    h_info, a_info = by_id.get(hid), by_id.get(aid)
    if not h_info or not a_info:
        raise ValueError('Team not found')
    h_slug = espn_slug(h_info['abbreviation'])
    a_slug = espn_slug(a_info['abbreviation'])

    def _safe_qsplits():
        try:
            return team_quarter_splits()
        except Exception:
            return {}

    with ThreadPoolExecutor(max_workers=6) as pool:
        f_stand = pool.submit(_standings_by_abbr)
        f_h_sum = pool.submit(_team_stat_summary, h_slug)
        f_a_sum = pool.submit(_team_stat_summary, a_slug)
        f_h_ros = pool.submit(team_roster_stats, hid, season)
        f_a_ros = pool.submit(team_roster_stats, aid, season)
        f_qsplits = pool.submit(_safe_qsplits)
        standings = f_stand.result()
        h_sum = f_h_sum.result()
        a_sum = f_a_sum.result()
        home_players = f_h_ros.result()
        away_players = f_a_ros.result()
        qsplits = f_qsplits.result()

    home_team = _merge_team(h_info, standings.get(h_info['abbreviation'], {}), h_sum)
    away_team = _merge_team(a_info, standings.get(a_info['abbreviation'], {}), a_sum)
    if isinstance(qsplits, dict):
        if h_info['abbreviation'] in qsplits:
            home_team['QUARTER_SPLITS'] = qsplits[h_info['abbreviation']]
        if a_info['abbreviation'] in qsplits:
            away_team['QUARTER_SPLITS'] = qsplits[a_info['abbreviation']]
    return home_team, away_team, home_players, away_players


def matchup_snapshot(ids, season=None):
    if len(ids) != 2:
        raise ValueError('Use two team ids')
    ht, at, hp, ap = matchup_data(ids[0], ids[1], season)
    return [
        dict(team=ht, players=hp),
        dict(team=at, players=ap),
    ]


def _parse_minutes(val):
    s = str(val or '').strip()
    if not s or s == '--':
        return 0.0
    if ':' in s:
        parts = s.split(':', 1)
        try:
            return round(float(parts[0]) + float(parts[1]) / 60.0, 2)
        except ValueError:
            return 0.0
    try:
        return round(float(s), 2)
    except ValueError:
        return 0.0


def game_box_score(game_id):
    gid = str(game_id or '').strip()
    if not gid:
        return []
    try:
        payload = _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/summary?event={gid}')
    except Exception:
        return []
    teams_data = (payload.get('boxscore') or {}).get('players') or ()
    out = []
    for team_entry in teams_data:
        if not isinstance(team_entry, dict):
            continue
        team_code = nba_abbr((team_entry.get('team') or {}).get('abbreviation'))
        for stat_block in (team_entry.get('statistics') or ()):
            if not isinstance(stat_block, dict):
                continue
            names = stat_block.get('names') or ()
            idx = {str(n).upper(): i for i, n in enumerate(names)}
            for ath in (stat_block.get('athletes') or ()):
                if not isinstance(ath, dict):
                    continue
                athlete = ath.get('athlete') or {}
                name = str(athlete.get('displayName') or athlete.get('fullName') or '').strip()
                if not name:
                    continue
                vals = ath.get('stats') or ()

                def _stat(label, default='0'):
                    i = idx.get(label)
                    return vals[i] if i is not None and i < len(vals) else default

                mins = _parse_minutes(_stat('MIN', '0')) if vals else 0.0
                dnp = bool(ath.get('didNotPlay')) or mins <= 0.0 or not vals
                out.append(dict(
                    name=name,
                    team=team_code,
                    PTS=int(round(_num(_stat('PTS', '0')))) if vals else 0,
                    REB=int(round(_num(_stat('REB', '0')))) if vals else 0,
                    AST=int(round(_num(_stat('AST', '0')))) if vals else 0,
                    MIN=mins,
                    didNotPlay=dnp,
                ))
    return out


def completed_games(dates=None, now=None, days_back=7, include_players=False):
    now = now or datetime.now(timezone.utc)
    if dates is not None:
        normalized = []
        seen_dates = set()
        for d in dates:
            ds = str(d or '').strip()[:10]
            if len(ds) != 10:
                continue
            try:
                datetime.strptime(ds, '%Y-%m-%d')
            except ValueError:
                continue
            if ds not in seen_dates:
                seen_dates.add(ds)
                normalized.append(ds)
            if len(normalized) >= 14:
                break
        target_dates = list(normalized)
        for ds in normalized:
            prev_ds = (datetime.strptime(ds, '%Y-%m-%d').date() - timedelta(days=1)).isoformat()
            if prev_ds not in seen_dates:
                seen_dates.add(prev_ds)
                target_dates.append(prev_ds)
            if len(target_dates) >= 20:
                break
    else:
        target_dates = [
            (now - timedelta(days=i)).date().isoformat()
            for i in range(max(1, min(int(days_back or 7), 14)))
        ]

    if not target_dates:
        return []

    def fetch_day(ds):
        compact = ds.replace('-', '')
        try:
            payload = _get_json(f'{SITE_API}/site/v2/sports/basketball/nba/scoreboard?dates={compact}')
        except Exception:
            return []
        day_out = []
        for ev in payload.get('events') or ():
            gid = str(ev.get('id') or '')
            comps = ev.get('competitions') or ()
            if not gid or not comps:
                continue
            comp = comps[0]
            st_type = (ev.get('status') or {}).get('type') or {}
            status_text = st_type.get('shortDetail') or st_type.get('description') or ''
            completed = bool(st_type.get('completed')) or ('final' in str(status_text).lower())
            if not completed:
                continue
            competitors = {c.get('homeAway'): c for c in comp.get('competitors', ())}
            away_c = competitors.get('away') or {}
            home_c = competitors.get('home') or {}
            away_code = nba_abbr((away_c.get('team') or {}).get('abbreviation'))
            home_code = nba_abbr((home_c.get('team') or {}).get('abbreviation'))
            away_score = int(_num(away_c.get('score')))
            home_score = int(_num(home_c.get('score')))
            if not away_code or not home_code or away_score == home_score:
                continue
            winner = away_code if away_score > home_score else home_code
            event_date = nba_slate_date(ev.get('date')) or ds
            day_out.append(dict(
                gameId=gid,
                date=event_date,
                tipUtc=ev.get('date') or '',
                status=status_text or 'Final',
                away=dict(tricode=away_code, score=away_score),
                home=dict(tricode=home_code, score=home_score),
                winnerTricode=winner,
            ))
        return day_out

    results = []
    seen_ids = set()
    with ThreadPoolExecutor(max_workers=6) as pool:
        for batch in pool.map(fetch_day, target_dates):
            for item in batch:
                if item['gameId'] not in seen_ids:
                    seen_ids.add(item['gameId'])
                    results.append(item)

    results.sort(key=lambda g: (g.get('date') or '', g.get('tipUtc') or ''), reverse=True)
    if include_players and results:
        subset = results[:24]
        with ThreadPoolExecutor(max_workers=6) as pool:
            box_scores = list(pool.map(lambda g: game_box_score(g['gameId']), subset))
        for item, players in zip(subset, box_scores):
            item['players'] = players
    return results
