"""Short-lived session storage shared by Vercel workers."""
import json
import os
from pathlib import Path

_schema_ready = False


def ssl_root_cert():
    try:
        import certifi
        return certifi.where()
    except ImportError:
        return 'system'


def connect():
    import psycopg
    return psycopg.connect(os.environ['DATABASE_URL'], connect_timeout=5,
                           sslmode='verify-full', sslrootcert=ssl_root_cert(),
                           prepare_threshold=None)


def ensure_schema(db):
    global _schema_ready
    if _schema_ready:
        return
    sql = Path(__file__).with_name('schema.sql').read_text(encoding='utf-8')
    for statement in (part.strip() for part in sql.split(';')):
        if statement:
            db.execute(statement)
    _schema_ready = True


def reserve():
    # One private deployment, one shared budget of 15 calls per minute.
    with connect() as db:
        ensure_schema(db)
        db.execute("DELETE FROM court_requests WHERE minute < now() - interval '1 hour'")
        db.execute("DELETE FROM court_sessions WHERE expires_at <= now()")
        return db.execute("""
            INSERT INTO court_requests VALUES (date_trunc('minute', now()), 1)
            ON CONFLICT (minute) DO UPDATE SET total = court_requests.total + 1
            WHERE court_requests.total < 15 RETURNING total
        """).fetchone() is not None


def insert(sid, entry):
    with connect() as db:
        db.execute("""
            INSERT INTO court_sessions (id, expires_at, game, snapshot)
            VALUES (%s, %s, %s, %s::jsonb)
        """, (sid, entry['until'], entry['game'], json.dumps(entry['data'])))


def read(sid):
    with connect() as db:
        row = db.execute("""
            SELECT expires_at, game, snapshot, report FROM court_sessions
            WHERE id = %s AND expires_at > now()
        """, (sid,)).fetchone()
        if row:
            return dict(until=row[0], game=row[1], data=row[2], report=row[3])


def save_report(sid, report):
    with connect() as db:
        if not db.execute("""
            UPDATE court_sessions SET report = %s
            WHERE id = %s AND expires_at > now() RETURNING id
        """, (report, sid)).fetchone():
            raise ValueError('Session expired')


def read_matchup_cache(cache_key):
    with connect() as db:
        ensure_schema(db)
        row = db.execute("""
            SELECT expires_at, payload FROM court_matchup_cache
            WHERE cache_key = %s AND expires_at > now()
        """, (cache_key,)).fetchone()
        if row:
            return dict(expires_at=row[0], payload=row[1])


def save_matchup_cache(cache_key, expires_at, payload):
    with connect() as db:
        ensure_schema(db)
        db.execute("DELETE FROM court_matchup_cache WHERE expires_at <= now()")
        db.execute("""
            INSERT INTO court_matchup_cache (cache_key, expires_at, payload, cached_at)
            VALUES (%s, %s, %s::jsonb, now())
            ON CONFLICT (cache_key) DO UPDATE
            SET expires_at = EXCLUDED.expires_at,
                payload = EXCLUDED.payload,
                cached_at = now()
        """, (cache_key, expires_at, json.dumps(payload)))
