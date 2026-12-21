"""Evaluate completed, timestamped forecasts and prop outcomes in a held-out period."""
import json
import sys
from datetime import datetime
from statistics import mean


def evaluate(rows):
    seen, groups = set(), {}
    for r in rows:
        t, tip, final = (datetime.fromisoformat(r[k]) for k in ('captured','tip','final'))
        if not all(d.tzinfo for d in (t,tip,final)) or not t < tip < final:
            raise ValueError('Invalid chronology')
        if not r['game'] or r['game'] in seen:
            raise ValueError('Duplicate or missing game')
        seen.add(r['game'])
        p, y = r['p'], r['home_win']
        if type(p) not in (float,int) or not 0 <= p <= 1 or y not in (0,1) or r['mode'] not in ('reviewed','stats'):
            raise ValueError('Invalid observation')
        groups.setdefault(r['mode'],[]).append((p,y))
    result = {}
    for mode, pairs in groups.items():
        bands = {}
        for p,y in pairs:
            bands.setdefault(min(int(p*10),9)*10,[]).append(y)
        result[mode] = dict(n=len(pairs), brier=mean((p-y)**2 for p,y in pairs),
                            baseline=.25, bands={k:dict(n=len(v),observed=mean(v)) for k,v in bands.items()})
    return result


def evaluate_props(rows):
    seen, groups = set(), {}
    for r in rows:
        t, tip, final = (datetime.fromisoformat(r[k]) for k in ('captured', 'tip', 'final'))
        if not all(d.tzinfo for d in (t, tip, final)) or not t < tip < final:
            raise ValueError('Invalid chronology')
        key = r.get('id') or (r.get('game'), r.get('player'), r.get('market'), r.get('side'), r.get('line'))
        if not r.get('id') and not all(key):
            raise ValueError('Missing prop identifier')
        if key in seen:
            raise ValueError('Duplicate prop observation')
        seen.add(key)
        market, side = r.get('market'), r.get('side')
        line, odds, actual = r.get('line'), r.get('odds'), r.get('actual')
        if (market not in ('PTS', 'REB', 'AST')
                or side not in ('Over', 'Under', 'At least')
                or type(line) not in (int, float) or line <= 0
                or type(odds) not in (int, float) or odds <= 1
                or type(actual) not in (int, float) or actual < 0):
            raise ValueError('Invalid prop observation')
        target = line - 0.5 if side == 'At least' else line
        direction = -1 if side == 'Under' else 1
        delta = direction * (actual - target)
        outcome = 1 if delta > 0 else (-1 if delta < 0 else 0)
        roi = odds - 1 if outcome > 0 else (0.0 if outcome == 0 else -1.0)
        groups.setdefault(market, []).append((outcome, roi))
    result = {}
    for market, entries in groups.items():
        hits = sum(1 for o, _ in entries if o > 0)
        pushes = sum(1 for o, _ in entries if o == 0)
        misses = sum(1 for o, _ in entries if o < 0)
        decided = hits + misses
        result[market] = dict(
            n=len(entries),
            hits=hits,
            pushes=pushes,
            misses=misses,
            hit_rate=hits / decided if decided else 0.0,
            roi=mean(r for _, r in entries),
        )
    return result


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as source:
        print(json.dumps(evaluate(json.load(source)), indent=2))
