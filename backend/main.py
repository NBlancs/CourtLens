"""Private FastAPI entrypoint for Vercel. No per-process session state."""
import hashlib
import json
import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import service
import store
from store import reserve

if not os.getenv('VERCEL'):
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).with_name('.env'))

PUBLIC_ACTIONS = ('teams', 'roster', 'player', 'schedule', 'matchup', 'results')


def parse_origins(raw):
    return [o.strip().rstrip('/') for o in (raw or '').split(',') if o.strip()]


def require_access_token():
    return os.getenv('REQUIRE_ACCESS_TOKEN', '').strip().lower() in ('1', 'true', 'yes')


def rate_limit_enabled():
    return os.getenv('ENABLE_RATE_LIMIT', '').strip().lower() in ('1', 'true', 'yes')


app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
_origins = parse_origins(os.getenv('WEB_ORIGIN'))
if _origins:
    app.add_middleware(CORSMiddleware, allow_origins=_origins,
                       allow_headers=['Authorization', 'Content-Type'], allow_methods=['GET', 'POST'])


@app.get('/')
@app.get('/health')
def health():
    return {'service': 'CourtLens', 'status': 'online'}


def error(status, message):
    return JSONResponse({'error': message}, status_code=status, headers={'Cache-Control':'no-store'})


def review_id(report):
    return hashlib.sha256(report.encode()).hexdigest()


def valid_body(action, body):
    if not isinstance(body, dict):
        return False
    if action == 'chat':
        msg = body.get('message')
        if not isinstance(msg, str) or not 0 < len(msg.strip()) <= 4000:
            return False
        hist = body.get('history')
        if hist is not None:
            if not isinstance(hist, list) or len(hist) > 20:
                return False
            for item in hist:
                if (not isinstance(item, dict)
                        or item.get('role') not in ('user', 'assistant')
                        or not isinstance(item.get('content'), str)
                        or len(item['content']) > 16000):
                    return False
        if body.get('search') is not None and not isinstance(body.get('search'), bool):
            return False
        if body.get('context') is not None and len(json.dumps(body['context'])) > 24000:
            return False
        return set(body.keys()) <= {'message', 'history', 'context', 'search'}
    if action == 'parlay':
        if not set(body.keys()) <= {'games', 'bans', 'refresh'}:
            return False
        games = body.get('games')
        if not isinstance(games, list) or not 1 <= len(games) <= 8:
            return False
        if not all(isinstance(g, dict) for g in games) or len(json.dumps(games)) > 24000:
            return False
        bans = body.get('bans')
        if bans is not None:
            if not isinstance(bans, list) or len(bans) > 50 or not all(isinstance(b, str) and len(b) <= 80 for b in bans):
                return False
        if body.get('refresh') is not None and not isinstance(body.get('refresh'), bool):
            return False
        return True
    if action == 'results':
        if not set(body.keys()) <= {'dates', 'includePlayers'}:
            return False
        if body.get('includePlayers') is not None and not isinstance(body.get('includePlayers'), bool):
            return False
        dates = body.get('dates')
        if dates is not None:
            if not isinstance(dates, list) or len(dates) > 14:
                return False
            for d in dates:
                if not isinstance(d, str) or len(d) != 10:
                    return False
                try:
                    datetime.strptime(d, '%Y-%m-%d')
                except ValueError:
                    return False
        return True
    if action == 'matchup':
        if len(body) > 5 or not set(body.keys()) <= {'home_id', 'away_id', 'season', 'tip', 'refresh'}:
            return False
        if body.get('refresh') is not None and not isinstance(body.get('refresh'), bool):
            return False
        return all(
            (isinstance(v, str) and len(v) <= 64)
            or (isinstance(v, int) and not isinstance(v, bool))
            for k, v in body.items()
            if k != 'refresh'
        )
    if action in PUBLIC_ACTIONS:
        if len(body) > 3:
            return False
        return all((isinstance(v, str) and len(v) <= 64) or (isinstance(v, int) and not isinstance(v, bool))
                   for v in body.values())
    return len(body) <= 5 and all(isinstance(x, str) and len(x) <= 128 for x in body.values())


@app.post('/{action}')
def execute(action: Literal['stats','report','forecast','teams','roster','player','schedule','matchup','chat','parlay','results'], body: dict,
            authorization: str = Header(default='')):
    is_public = action in PUBLIC_ACTIONS
    if (not is_public or (action == 'matchup' and body.get('tip'))) and require_access_token():
        token = os.getenv('COURTLENS_ACCESS_TOKEN', '').strip()
        if len(token) < 32:
            return error(503, 'Access token is not configured')
        if not secrets.compare_digest(authorization.encode(), ('Bearer '+token).encode()):
            return error(401, 'Check the access token')
    needs_deepseek = action in ('report', 'forecast', 'chat', 'parlay')
    if (not is_public and action not in ('chat', 'parlay') and not os.getenv('DATABASE_URL')) or (needs_deepseek and not os.getenv('DEEPSEEK_API_KEY')):
        return error(503, 'Backend configuration incomplete')
    if not valid_body(action, body):
        return error(400, 'Invalid request fields')
    try:
        stateless = is_public or action in ('chat', 'parlay')
        if rate_limit_enabled() and os.getenv('DATABASE_URL'):
            if stateless:
                try:
                    if not reserve():
                        return error(429, 'Request limit reached. Retry next minute.')
                except Exception:
                    pass
            elif not reserve():
                return error(429, 'Request limit reached. Retry next minute.')
        now = datetime.now(timezone.utc)
        records = {}
        if not stateless and action != 'stats':
            sid = body['id']
            entry = store.read(sid)
            if not entry:
                return error(400, 'Session expired. Reload stats.')
            records[sid] = entry
            if action == 'forecast' and body.get('mode') == 'reviewed':
                if not entry.get('report') or body.get('review') != review_id(entry['report']):
                    return error(400, 'Report changed. Search and review again.')
        result = service.handle(action, body, now, records)
        received = datetime.now(timezone.utc)
        if not stateless:
            if action == 'stats':
                sid = result['id']
            if received >= records[sid]['until']:
                return error(400, 'Session expired. Reload stats.')
            if action == 'stats':
                store.insert(sid, records[sid])
            elif action == 'report':
                store.save_report(sid, result['report'])
                result['review'] = review_id(result['report'])
        result['received'] = received.isoformat()
        return JSONResponse(result, headers={'Cache-Control':'no-store'})
    except (ValueError, KeyError, TypeError, AttributeError):
        return error(400, 'Check request and session. No verified result available.')
    except Exception:
        return error(502, 'Database or provider unavailable. Try again later.')
