"""Evaluate completed, timestamped forecasts in a held-out period."""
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


if __name__ == '__main__':
    with open(sys.argv[1], encoding='utf8') as source:
        print(json.dumps(evaluate(json.load(source)), indent=2))
