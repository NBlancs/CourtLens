"""Local development bridge. Keep paid provider credentials on the computer."""
import json
import os
import secrets
from datetime import datetime, timezone, timedelta
from http.server import BaseHTTPRequestHandler, HTTPServer
import app

sessions = {}
pairing = secrets.token_urlsafe(9)
PUBLIC_ACTIONS = ('teams', 'roster', 'player', 'schedule', 'matchup', 'results')


def team_ids():
    from nba_api.stats.static import teams
    return {t['abbreviation']: t['id'] for t in teams.get_teams()}


def handle(action, body, now, sessions=sessions):
    for sid, entry in list(sessions.items()):
        if now >= entry['until']:
            del sessions[sid]
    if action == 'teams':
        season = body.get('season') or app.current_season(now)
        return dict(season=season, teams=app.league_teams(season))
    if action == 'roster':
        season = body.get('season') or app.current_season(now)
        return dict(season=season, players=app.team_roster_stats(body['team_id'], season))
    if action == 'player':
        season = body.get('season') or app.current_season(now)
        return app.player_detail(body['player_id'], season)
    if action == 'schedule':
        return app.league_schedule()
    if action == 'results':
        return app.recent_results(
            dates=body.get('dates'),
            now=now,
            include_players=bool(body.get('includePlayers')),
        )
    if action == 'matchup':
        season = body.get('season') or app.current_season(now)
        if body.get('refresh'):
            return app.matchup_preview(body['home_id'], body['away_id'], season, body.get('tip'), now, refresh=True)
        return app.matchup_preview(body['home_id'], body['away_id'], season, body.get('tip'), now)
    if action == 'chat':
        return app.chat(body.get('message', ''), history=body.get('history'),
                        context=body.get('context'), search=bool(body.get('search')), now=now)
    if action == 'parlay':
        return app.suggest_parlay(body.get('games') or [], bans=body.get('bans') or [],
                                  now=now, refresh=bool(body.get('refresh')))
    if action == 'stats':
        home, away, season, tip = (body[k] for k in ('home','away','season','tip'))
        start = app.validate(home, away, season, tip, now)
        ids = team_ids()
        data = app.stats([ids[home], ids[away]], season)
        sid = secrets.token_urlsafe(18)
        sessions[sid] = dict(until=min(start,now+timedelta(minutes=15)),
                             game=f'{away} at {home} {tip} {season}', data=data)
        return dict(id=sid, data=data)
    entry = sessions.get(body.get('id'))
    if not entry:
        raise ValueError('Reload stats')
    if action == 'report':
        entry.pop('report', None)
        report = app.research(entry['game'])
        entry['report'] = report
        return dict(report=report)
    if action == 'forecast':
        mode = body.get('mode')
        if mode == 'stats':
            news = 'Stats only. Availability unknown.'
        elif mode == 'reviewed' and entry.get('report'):
            news = entry['report']
        else:
            raise ValueError('Review evidence first')
        return dict(mode=mode, result=app.predict(entry['game'],entry['data'],news).replace(chr(7),'•'))
    raise ValueError('Unknown action')


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, payload):
        self.send_response(status)
        self.send_header('Content-Type','application/json')
        self.send_header('Cache-Control','no-store')
        origin = self.headers.get('Origin')
        if origin in ('http://localhost:8081','http://127.0.0.1:8081'):
            self.send_header('Access-Control-Allow-Origin',origin)
            self.send_header('Access-Control-Allow-Headers','Content-Type,Authorization')
            self.send_header('Access-Control-Allow-Methods','POST')
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

    def do_OPTIONS(self):
        self.reply(200, {})

    def do_POST(self):
        action = self.path[1:]
        require_auth = os.getenv('REQUIRE_ACCESS_TOKEN', '').strip().lower() in ('1', 'true', 'yes')
        if require_auth and action not in PUBLIC_ACTIONS and not secrets.compare_digest(
                self.headers.get('Authorization','').encode(), ('Bearer '+pairing).encode()):
            return self.reply(401, dict(error='Check pairing code'))
        try:
            size = int(self.headers.get('Content-Length',0))
            if not 0 < size <= 32768:
                raise ValueError()
            body = json.loads(self.rfile.read(size))
            if require_auth and action == 'matchup' and body.get('tip') and not secrets.compare_digest(
                    self.headers.get('Authorization','').encode(), ('Bearer '+pairing).encode()):
                return self.reply(401, dict(error='Check pairing code'))
            result = handle(action,body,datetime.now(timezone.utc))
            now = datetime.now(timezone.utc)
            if action in ('stats','report','forecast'):
                if now >= sessions[result.get('id',body.get('id'))]['until']:
                    raise ValueError()
            result['received'] = now.isoformat()
        except ImportError:
            return self.reply(503,dict(error='Install backend requirements first'))
        except (ValueError, KeyError, TypeError, AttributeError):
            return self.reply(400,dict(error='Check matchup, tip, session and provider settings. No verified result.'))
        except Exception:
            return self.reply(502,dict(error='Provider unavailable. Retry later.'))
        self.reply(200,result)


if __name__ == '__main__':
    server = HTTPServer(('127.0.0.1',8765),Handler)
    print('CourtLens on localhost:8765 • Pairing code', pairing, flush=True)
    server.serve_forever()
