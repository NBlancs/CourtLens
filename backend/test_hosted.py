import os
import subprocess
import sys
import tomllib
import types
import unittest
from pathlib import Path
from unittest.mock import patch, MagicMock
from datetime import datetime, timezone, timedelta
from fastapi.testclient import TestClient
import main
import app
import store
import json


class Hosted(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        self.key = 'k'*42
        self.headers = {'Authorization':'Bearer '+self.key}
        env = patch.dict(os.environ, COURTLENS_ACCESS_TOKEN=self.key, DATABASE_URL='postgresql://test',
                         DEEPSEEK_API_KEY='fake')
        env.start()
        self.addCleanup(env.stop)

    def test_auth(self):
        self.assertEqual(self.client.get('/').status_code, 200)
        self.assertEqual(self.client.get('/').json(), {'service': 'CourtLens', 'status': 'online'})
        self.assertEqual(self.client.get('/health').status_code, 200)
        self.assertEqual(
            main.parse_origins('http://localhost:8081, https://courtlens.vercel.app'),
            ['http://localhost:8081', 'https://courtlens.vercel.app'],
        )
        self.assertEqual(main.parse_origins(''), [])
        with patch.dict(os.environ, REQUIRE_ACCESS_TOKEN='true'):
            self.assertEqual(self.client.post('/stats', json={}).status_code, 401)
            with patch.dict(os.environ, COURTLENS_ACCESS_TOKEN=''):
                self.assertEqual(self.client.post('/stats', json={}, headers=self.headers).status_code, 503)

    def test_store_connect_uses_certifi_and_verify_full(self):
        fake_psycopg = types.SimpleNamespace(connect=MagicMock(return_value='conn'))
        fake_certifi = types.SimpleNamespace(where=lambda: '/etc/ssl/certifi.pem')
        with patch.dict(sys.modules, {'psycopg': fake_psycopg, 'certifi': fake_certifi}):
            conn = store.connect()
        self.assertEqual(conn, 'conn')
        fake_psycopg.connect.assert_called_once_with(
            'postgresql://test',
            connect_timeout=5,
            sslmode='verify-full',
            sslrootcert='/etc/ssl/certifi.pem',
            prepare_threshold=None,
        )

    def test_store_ensure_schema_runs_once_per_worker(self):
        db = MagicMock()
        with patch.object(store, '_schema_ready', False):
            store.ensure_schema(db)
            executed = [call.args[0] for call in db.execute.call_args_list]
            self.assertTrue(any('CREATE TABLE IF NOT EXISTS court_sessions' in sql for sql in executed))
            self.assertTrue(any('CREATE TABLE IF NOT EXISTS court_requests' in sql for sql in executed))
            self.assertTrue(any('CREATE TABLE IF NOT EXISTS court_matchup_cache' in sql for sql in executed))
            first_count = db.execute.call_count
            store.ensure_schema(db)
            self.assertEqual(db.execute.call_count, first_count)

    def test_fail_closed(self):
        with patch.dict(os.environ, DATABASE_URL=''):
            self.assertEqual(self.client.post('/stats',json={},headers=self.headers).status_code,503)
        with patch.dict(os.environ, ENABLE_RATE_LIMIT='true'), patch('main.reserve',return_value=False):
            self.assertEqual(self.client.post('/report',json={'id':'s'},headers=self.headers).status_code,429)

    @patch('main.reserve',return_value=True)
    @patch('main.store')
    def test_sessions(self, store, reserve):
        end = datetime.now(timezone.utc)+timedelta(minutes=5)
        record = dict(until=end, data=[], game='BOS at NYK')
        store.read.return_value = record.copy()
        def post(route, **args):
            return self.client.post('/'+route,headers=self.headers,json=dict(id='s',**args))
        with patch('app.research',return_value='official evidence'):
            r = post('report')
            self.assertEqual(r.status_code,200,r.text)
            store.save_report.assert_called_once()
        store.read.return_value = dict(record,report='official evidence')
        with patch('app.predict',return_value='result') as predict:
            self.assertEqual(post('forecast',mode='reviewed',review='wrong').status_code,400)
            r = post('forecast',mode='reviewed',review=r.json()['review'])
            self.assertEqual(r.status_code,200,r.text)
            self.assertEqual(predict.call_args.args[-1],'official evidence')
        store.read.return_value = None
        self.assertEqual(post('report').status_code,400)

    @patch('urllib.request.urlopen')
    def test_native_search(self, send):
        send.return_value.__enter__.return_value.read.return_value=json.dumps(
            dict(stop_reason='end_turn',content=[dict(type='text',text='No sources')]))
        with self.assertRaises(ValueError):
            app.research('BOS at NYK')
        req = send.call_args.args[0]
        self.assertEqual(req.full_url, 'https://api.deepseek.com/anthropic/v1/messages')
        payload=json.loads(req.data)
        self.assertEqual(payload['tools'][0],{'type':'deepseek_web_search','name':'deepseek_web_search'})
        self.assertEqual(payload['model'],'deepseek-flash')
        self.assertEqual(payload['thinking']['type'],'disabled')
        with patch.dict(os.environ,DEEPSEEK_MODEL='deepseek-custom'):
            app.ask('test', search=True)
        override_payload = json.loads(send.call_args.args[0].data)
        self.assertEqual(override_payload['model'], 'deepseek-custom')
        with patch.dict(os.environ,DEEPSEEK_API_KEY=''):
            with self.assertRaises(RuntimeError):
                app.ask('test')
        self.assertEqual(send.call_count, 2)

    def test_league_teams_and_validation(self):
        static = [{'id': 1, 'abbreviation': 'BOS', 'full_name': 'Boston Celtics'},
                  {'id': 2, 'abbreviation': 'NYK', 'full_name': 'New York Knicks'}]
        raw = [
            {'TEAM_ID': 2, 'TEAM_NAME': 'New York Knicks', 'GP': 10, 'W': 6, 'L': 4, 'W_PCT': 0.6, 'PTS': 114.2, 'REB': 43.1, 'AST': 26.0, 'PLUS_MINUS': 3.4},
            {'TEAM_ID': 1, 'TEAM_NAME': 'Boston Celtics', 'GP': 10, 'W': 8, 'L': 2, 'W_PCT': 0.8, 'PTS': 118.5, 'REB': 45.0, 'AST': 27.1, 'PLUS_MINUS': 8.2},
        ]
        with patch('nba_api.stats.static.teams.get_teams', return_value=static), \
             patch('nba_api.stats.endpoints.leaguedashteamstats.LeagueDashTeamStats') as ep:
            ep.return_value.get_normalized_dict.return_value = {'LeagueDashTeamStats': raw}
            res = app.league_teams('2025-26')
        self.assertEqual([t['TEAM_ABBREVIATION'] for t in res], ['BOS', 'NYK'])
        self.assertEqual(res[0]['W_PCT'], 0.8)
        with self.assertRaises(ValueError):
            app.league_teams('2025-27')

    def test_team_roster_stats_and_fallback(self):
        players = [
            {'TEAM_ID': 1, 'PLAYER_ID': 10, 'PLAYER_NAME': 'Bench Guard', 'AGE': 22.0, 'GP': 10, 'W': 8, 'L': 2, 'W_PCT': 0.8, 'MIN': 12.0, 'FGM': 1.5, 'FGA': 3.5, 'FG_PCT': 0.42, 'FG3M': 0.5, 'FG3A': 1.5, 'FG3_PCT': 0.33, 'FTM': 0.5, 'FTA': 0.6, 'FT_PCT': 0.8, 'OREB': 0.3, 'DREB': 1.2, 'REB': 1.5, 'AST': 1.0, 'TOV': 0.6, 'STL': 0.3, 'BLK': 0.1, 'BLKA': 0.2, 'PF': 1.1, 'PFD': 0.5, 'PTS': 4.0, 'PLUS_MINUS': -1.0, 'NBA_FANTASY_PTS': 9.2, 'DD2': 0, 'TD3': 0},
            {'TEAM_ID': 1, 'PLAYER_ID': 20, 'PLAYER_NAME': 'Star Forward', 'AGE': 28.0, 'GP': 10, 'W': 8, 'L': 2, 'W_PCT': 0.8, 'MIN': 35.0, 'FGM': 9.2, 'FGA': 19.2, 'FG_PCT': 0.48, 'FG3M': 3.1, 'FG3A': 8.2, 'FG3_PCT': 0.38, 'FTM': 5.0, 'FTA': 5.9, 'FT_PCT': 0.85, 'OREB': 1.4, 'DREB': 6.8, 'REB': 8.2, 'AST': 4.9, 'TOV': 2.5, 'STL': 1.1, 'BLK': 0.7, 'BLKA': 0.6, 'PF': 2.1, 'PFD': 4.8, 'PTS': 26.5, 'PLUS_MINUS': 7.5, 'NBA_FANTASY_PTS': 48.1, 'DD2': 4, 'TD3': 1},
            {'TEAM_ID': 2, 'PLAYER_ID': 30, 'PLAYER_NAME': 'Other Team', 'GP': 10, 'MIN': 30.0, 'PTS': 20.0, 'REB': 5.0, 'AST': 5.0},
        ]
        roster = [{'PLAYER_ID': 20, 'POSITION': 'F-G', 'NUM': '0', 'HEIGHT': '6-8', 'WEIGHT': '210', 'AGE': 28.0, 'EXP': '8', 'SCHOOL': 'Duke'}]
        with patch('nba_api.stats.endpoints.leaguedashplayerstats.LeagueDashPlayerStats') as ep, \
             patch('nba_api.stats.endpoints.commonteamroster.CommonTeamRoster') as rep:
            ep.return_value.get_normalized_dict.return_value = {'LeagueDashPlayerStats': players}
            rep.return_value.get_normalized_dict.return_value = {'CommonTeamRoster': roster}
            res = app.team_roster_stats(1, '2025-26')
        self.assertEqual([p['PLAYER_ID'] for p in res], [20, 10])
        for k in ('POSITION', 'NUM', 'HEIGHT', 'WEIGHT', 'AGE', 'EXP', 'SCHOOL',
                  'W', 'L', 'W_PCT', 'FGM', 'FGA', 'FG_PCT', 'FG3M', 'FG3A', 'FG3_PCT',
                  'FTM', 'FTA', 'FT_PCT', 'OREB', 'DREB', 'REB', 'AST', 'TOV',
                  'STL', 'BLK', 'BLKA', 'PF', 'PFD', 'PTS', 'PLUS_MINUS',
                  'NBA_FANTASY_PTS', 'DD2', 'TD3'):
            self.assertIn(k, res[0])
        self.assertEqual(res[0]['POSITION'], 'F-G')
        self.assertEqual(res[0]['HEIGHT'], '6-8')
        self.assertEqual(res[0]['DD2'], 4)
        with patch('nba_api.stats.endpoints.leaguedashplayerstats.LeagueDashPlayerStats') as ep, \
             patch('nba_api.stats.endpoints.commonteamroster.CommonTeamRoster', side_effect=RuntimeError('timeout')):
            ep.return_value.get_normalized_dict.return_value = {'LeagueDashPlayerStats': players}
            fallback = app.team_roster_stats(1, '2025-26')
        self.assertEqual(len(fallback), 2)

    def test_player_detail_l7_oldest_first(self):
        logs_latest_first = [
            {'GAME_DATE': f'Apr {12 - i}, 2026', 'MATCHUP': 'BOS vs. NYK', 'WL': 'W', 'MIN': 30 + i,
             'FGM': 8, 'FGA': 16, 'FG_PCT': 0.5, 'FG3M': 3, 'FG3A': 7, 'FG3_PCT': 0.429,
             'FTM': 4, 'FTA': 5, 'FT_PCT': 0.8, 'OREB': 1, 'DREB': 5, 'REB': 6,
             'AST': 5, 'STL': 1, 'BLK': 1, 'TOV': 2, 'PF': 2, 'PTS': 20 + i, 'PLUS_MINUS': 4}
            for i in range(12)
        ]
        with patch('nba_api.stats.endpoints.playergamelog.PlayerGameLog') as ep:
            ep.return_value.get_normalized_dict.return_value = {'PlayerGameLog': logs_latest_first}
            detail = app.player_detail(20, '2025-26')
        self.assertEqual(len(detail['games']), 7)
        self.assertEqual(detail['games'][0]['GAME_DATE'], 'Apr 6, 2026')
        self.assertEqual(detail['games'][-1]['GAME_DATE'], 'Apr 12, 2026')
        self.assertEqual(len(detail['recent_games']), 10)
        self.assertEqual(detail['recent_games'][0]['GAME_DATE'], 'Apr 12, 2026')
        self.assertEqual(detail['recent_games'][-1]['GAME_DATE'], 'Apr 3, 2026')
        self.assertEqual(detail['season_games'], 12)
        for k in ('FGM', 'FGA', 'FG_PCT', 'FG3M', 'FG3A', 'FG3_PCT', 'FTM', 'FTA', 'FT_PCT',
                  'OREB', 'DREB', 'REB', 'AST', 'STL', 'BLK', 'TOV', 'PF', 'PTS', 'PLUS_MINUS', 'MIN'):
            self.assertIn(k, detail['games'][0])
            self.assertIn(k, detail['recent_games'][0])
            self.assertIn(k, detail['l7_avg'])
        self.assertAlmostEqual(detail['l7_avg']['PTS'], sum(20 + i for i in range(7)) / 7, places=1)
        self.assertAlmostEqual(detail['l7_avg']['FG_PCT'], 0.5, places=3)

    @patch('urllib.request.urlopen')
    def test_chat_and_citations(self, send):
        send.return_value.__enter__.return_value.read.return_value = json.dumps({
            'stop_reason': 'end_turn',
            'content': [
                {'type': 'web_search_tool_result', 'content': [{'url': 'https://www.nba.com/news/injury'}]},
                {'type': 'text', 'text': 'Check official lineups.', 'citations': [{'url': 'https://www.nba.com/news/injury'}]},
            ],
        })
        now = datetime(2026, 12, 28, 16, 0, tzinfo=timezone.utc)
        res = app.chat(
            'Any Celtics injuries?',
            history=[
                {'role': 'user', 'content': 'Hi'},
                {'role': 'user', 'content': 'Follow up before reply'},
                {'role': 'assistant', 'content': 'Hello'},
            ],
            context={'player': 'Jayson Tatum'},
            search=True,
            now=now,
        )
        req = send.call_args.args[0]
        self.assertEqual(req.full_url, 'https://api.deepseek.com/anthropic/v1/messages')
        payload = json.loads(req.data)
        self.assertIn('system', payload)
        self.assertIn('2026-12-28 16:00 UTC', payload['system'])
        self.assertIn('December 28, 2026', payload['system'])
        self.assertIn('2026-27', payload['system'])
        self.assertIn('24 to 72 hours', payload['system'])
        self.assertEqual(payload['tools'][0]['type'], 'deepseek_web_search')
        self.assertEqual([m['role'] for m in payload['messages']], ['user', 'assistant', 'user'])
        self.assertEqual(res['reply'], 'Check official lineups.')
        self.assertEqual(res['citations'], ['https://www.nba.com/news/injury'])
        self.assertTrue(res['searched'])
        self.assertEqual(res['season'], '2026-27')
        self.assertIn('December 28, 2026', res['nbaDate'])
        self.assertTrue(res['asOf'].startswith('2026-12-28T16:00:00'))

        app.chat('Status?', search=False, now=now)
        off_payload = json.loads(send.call_args.args[0].data)
        self.assertIn('Web search is OFF', off_payload['system'])
        self.assertIn('December 28, 2026', off_payload['system'])
        with self.assertRaises(ValueError):
            app.chat('   ')

    @patch('main.reserve', return_value=True)
    def test_hosted_stateless_routes(self, reserve):
        with patch('app.league_teams', return_value=[{'TEAM_ID': 1, 'TEAM_ABBREVIATION': 'BOS'}]):
            r = self.client.post('/teams', json={'season': '2026-27'})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers.get('cache-control'), 'no-store')
            self.assertIn('received', r.json())
        with patch('app.team_roster_stats', return_value=[{'PLAYER_ID': 20}]):
            r = self.client.post('/roster', json={'team_id': 1})
            self.assertEqual(r.status_code, 200)
        with patch('app.player_detail', return_value={'games': [], 'l7_avg': {}}):
            r = self.client.post('/player', json={'player_id': 20})
            self.assertEqual(r.status_code, 200)
        with patch('app.league_schedule', return_value={'date': '2026-12-21', 'season': '2026-27', 'games': []}):
            r = self.client.post('/schedule', json={})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()['season'], '2026-27')
        with patch('app.matchup_preview', return_value={'season': '2026-27', 'home': {}, 'away': {}, 'prediction': {'predictedWinner': {'tricode': 'BOS'}}}) as mp:
            r = self.client.post('/matchup', json={'home_id': 1, 'away_id': 2})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()['prediction']['predictedWinner']['tricode'], 'BOS')
            r2 = self.client.post('/matchup', json={'home_id': 1, 'away_id': 2, 'tip': '2026-12-22T00:00:00Z', 'refresh': True})
            self.assertEqual(r2.status_code, 200)
            self.assertEqual(mp.call_args.kwargs.get('refresh'), True)
        with patch('app.recent_results', return_value={'results': [{'gameId': '0022600500', 'winnerTricode': 'BOS'}], 'asOf': '2026-12-29T00:00:00+00:00'}) as rr:
            r = self.client.post('/results', json={'dates': ['2026-12-28']})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.headers.get('cache-control'), 'no-store')
            self.assertEqual(r.json()['results'][0]['winnerTricode'], 'BOS')
            self.assertEqual(rr.call_args.kwargs['dates'], ['2026-12-28'])
            self.assertEqual(self.client.post('/results', json={'dates': ['bad-date']}).status_code, 400)
            self.assertEqual(self.client.post('/results', json={'dates': [f'2026-12-{i:02d}' for i in range(1, 16)]}).status_code, 400)
            self.assertEqual(self.client.post('/results', json={'extra': 1}).status_code, 400)
        with patch('app.chat', return_value={'reply': 'Answer', 'citations': [], 'model': 'deepseek-flash', 'searched': False}):
            r = self.client.post('/chat', json={'message': 'Compare BOS and NYK', 'history': [{'role': 'user', 'content': 'Hi'}], 'context': {'note': 'x' * 5000}, 'search': False})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()['reply'], 'Answer')
        with patch('app.suggest_parlay', return_value={'summary': '2-leg lean', 'legs': [], 'citations': [], 'cached': False}):
            r = self.client.post('/parlay', json={'games': [{'away': 'CLE', 'home': 'BOS', 'tip': '2026-12-29T01:00:00Z'}], 'bans': ['Player X'], 'refresh': False})
            self.assertEqual(r.status_code, 200)
            self.assertEqual(r.json()['summary'], '2-leg lean')
        self.assertEqual(self.client.post('/parlay', json={'games': 'bad'}).status_code, 400)
        with patch.dict(os.environ, REQUIRE_ACCESS_TOKEN='true'):
            self.assertEqual(self.client.post('/chat', json={'message': 'Hi'}).status_code, 401)
            self.assertEqual(self.client.post('/stats', json={}).status_code, 401)
        self.assertEqual(self.client.post('/chat', json={'message': 'x' * 4001}).status_code, 400)
        with patch('main.reserve', return_value=False), \
             patch('app.league_teams', return_value=[]):
            self.assertEqual(self.client.post('/teams', json={'season': '2026-27'}).status_code, 200)
        with patch.dict(os.environ, ENABLE_RATE_LIMIT='true'), patch('main.reserve', return_value=False):
            self.assertEqual(self.client.post('/teams', json={'season': '2026-27'}).status_code, 429)
        with patch('main.reserve', side_effect=OSError('port 5432 blocked')), \
             patch('app.league_schedule', return_value={'date': '2026-12-21', 'season': '2026-27', 'games': []}):
            self.assertEqual(self.client.post('/schedule', json={}).status_code, 200)

    def test_current_season_and_league_schedule(self):
        self.assertEqual(app.current_season(datetime(2026, 12, 21, tzinfo=timezone.utc)), '2026-27')
        self.assertEqual(app.current_season(datetime(2026, 4, 10, tzinfo=timezone.utc)), '2025-26')
        now = datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc)
        sched_rows = [
            {
                'gameId': '0022600410',
                'gameDate': '12/21/2026 00:00:00',
                'gameStatusText': '7:30 pm ET',
                'gameDateTimeUTC': '2026-12-22T00:30:00Z',
                'arenaName': 'TD Garden',
                'awayTeam_teamId': 1610612752,
                'awayTeam_teamTricode': 'NYK',
                'awayTeam_teamName': 'Knicks',
                'awayTeam_wins': 18,
                'awayTeam_losses': 10,
                'awayTeam_score': 0,
                'homeTeam_teamId': 1610612738,
                'homeTeam_teamTricode': 'BOS',
                'homeTeam_teamName': 'Celtics',
                'homeTeam_wins': 21,
                'homeTeam_losses': 7,
                'homeTeam_score': 0,
            },
            {
                'gameId': '0022600100',
                'gameDate': '11/10/2026 00:00:00',
                'gameStatusText': 'Final',
                'gameDateTimeUTC': '2026-11-11T00:30:00Z',
                'arenaName': 'Old Arena',
                'awayTeam_teamId': 1,
                'awayTeam_teamTricode': 'ATL',
                'awayTeam_teamName': 'Hawks',
                'awayTeam_wins': 5,
                'awayTeam_losses': 5,
                'awayTeam_score': 100,
                'homeTeam_teamId': 2,
                'homeTeam_teamTricode': 'MIA',
                'homeTeam_teamName': 'Heat',
                'homeTeam_wins': 6,
                'homeTeam_losses': 4,
                'homeTeam_score': 105,
            },
        ]
        with patch('nba_api.stats.endpoints.scheduleleaguev2.ScheduleLeagueV2') as sl, \
             patch('nba_api.live.nba.endpoints.scoreboard.ScoreBoard') as sb:
            sl.return_value.get_normalized_dict.return_value = {'SeasonGames': sched_rows}
            sb.return_value.get_dict.return_value = {'scoreboard': {'gameDate': '2026-12-21', 'games': []}}
            sched = app.league_schedule(now=now)
        self.assertEqual(len(sched['games']), 1)
        self.assertEqual(sched['games'][0]['away']['tricode'], 'NYK')
        self.assertEqual(sched['games'][0]['home']['tricode'], 'BOS')
        self.assertEqual(sched['games'][0]['date'], '2026-12-21')
        self.assertEqual(sched['games'][0]['arena'], 'TD Garden')
        self.assertTrue(sched['games'][0]['isUpcoming'])

        sb_payload = {
            'scoreboard': {
                'gameDate': '2026-12-21',
                'games': [
                    {
                        'gameId': '0022600410',
                        'gameStatusText': '7:30 pm ET',
                        'gameTimeUTC': '2026-12-22T00:30:00Z',
                        'awayTeam': {'teamId': 1610612752, 'teamTricode': 'NYK', 'teamName': 'Knicks', 'wins': 18, 'losses': 10, 'score': 0},
                        'homeTeam': {'teamId': 1610612738, 'teamTricode': 'BOS', 'teamName': 'Celtics', 'wins': 21, 'losses': 7, 'score': 0},
                    }
                ],
            }
        }
        with patch('nba_api.stats.endpoints.scheduleleaguev2.ScheduleLeagueV2', side_effect=RuntimeError('timeout')), \
             patch('nba_api.live.nba.endpoints.scoreboard.ScoreBoard') as sb:
            sb.return_value.get_dict.return_value = sb_payload
            fallback = app.league_schedule(now=now)
        self.assertEqual(len(fallback['games']), 1)
        self.assertEqual(fallback['games'][0]['home']['tricode'], 'BOS')

    def test_matchup_prediction_and_preview(self):
        home_t = {'TEAM_ID': 1, 'TEAM_NAME': 'Boston Celtics', 'TEAM_ABBREVIATION': 'BOS', 'GP': 28, 'W': 22, 'L': 6, 'W_PCT': 0.786, 'PTS': 120.5, 'REB': 45.5, 'AST': 27.0, 'TOV': 11.5, 'FG_PCT': 0.485, 'FG3_PCT': 0.382, 'PLUS_MINUS': 9.4}
        away_t = {'TEAM_ID': 2, 'TEAM_NAME': 'Charlotte Hornets', 'TEAM_ABBREVIATION': 'CHA', 'GP': 28, 'W': 9, 'L': 19, 'W_PCT': 0.321, 'PTS': 108.2, 'REB': 42.0, 'AST': 23.0, 'TOV': 15.0, 'FG_PCT': 0.442, 'FG3_PCT': 0.340, 'PLUS_MINUS': -5.8}
        home_p = [{'PLAYER_ID': 101, 'PLAYER_NAME': 'Jaylen Brown', 'TEAM_ID': 1, 'GP': 27, 'MIN': 35.0, 'PTS': 28.5, 'REB': 6.0, 'AST': 5.0}]
        away_p = [{'PLAYER_ID': 201, 'PLAYER_NAME': 'LaMelo Ball', 'TEAM_ID': 2, 'GP': 25, 'MIN': 33.0, 'PTS': 24.0, 'REB': 5.0, 'AST': 7.5}]
        pred = app.compute_matchup_prediction(home_t, away_t, home_p, away_p)
        self.assertEqual(pred['predictedWinner']['tricode'], 'BOS')
        self.assertGreater(pred['homeEdgePct'], 60)
        self.assertEqual(pred['homeEdgePct'] + pred['awayEdgePct'], 100)
        self.assertEqual(len(pred['criteria']), 5)
        self.assertIn('methodology', pred)

        static = [{'id': 1, 'abbreviation': 'BOS'}, {'id': 2, 'abbreviation': 'CHA'}]
        raw_teams = [home_t, away_t]
        raw_players = home_p + away_p
        with patch('nba_api.stats.static.teams.get_teams', return_value=static), \
             patch('nba_api.stats.endpoints.leaguedashteamstats.LeagueDashTeamStats') as te, \
             patch('nba_api.stats.endpoints.leaguedashplayerstats.LeagueDashPlayerStats') as pe, \
             patch('nba_api.stats.endpoints.commonteamroster.CommonTeamRoster', side_effect=RuntimeError('skip')):
            te.return_value.get_normalized_dict.return_value = {'LeagueDashTeamStats': raw_teams}
            pe.return_value.get_normalized_dict.return_value = {'LeagueDashPlayerStats': raw_players}
            preview = app.matchup_preview(1, 2, '2026-27')
        self.assertEqual(preview['home']['team']['TEAM_ABBREVIATION'], 'BOS')
        self.assertEqual(preview['away']['players'][0]['PLAYER_NAME'], 'LaMelo Ball')
        self.assertEqual(preview['prediction']['predictedWinner']['tricode'], 'BOS')
        with self.assertRaises(ValueError):
            app.matchup_preview(1, 1, '2026-27')

    def test_pyproject_matches_requirements_and_guards_dotenv(self):
        backend_dir = Path(__file__).resolve().parent
        with (backend_dir / 'pyproject.toml').open('rb') as f:
            data = tomllib.load(f)
        self.assertEqual(data['tool']['vercel']['entrypoint'], 'main:app')
        self.assertEqual(data['project']['name'], 'courtlens-backend')
        self.assertEqual(data['project']['version'], '1.1.0')
        self.assertEqual(data['project']['requires-python'], '>=3.12')
        reqs = [
            line.strip()
            for line in (backend_dir / 'requirements.txt').read_text(encoding='utf-8').splitlines()
            if line.strip() and not line.strip().startswith('#')
        ]
        deps = data['project']['dependencies']
        for req in reqs:
            self.assertIn(req, deps)

        proc = subprocess.run(
            [
                sys.executable,
                '-c',
                "import sys; sys.modules['dotenv'] = None; import app, main; assert main.app is not None",
            ],
            cwd=backend_dir,
            env={**os.environ, 'VERCEL': '1'},
            capture_output=True,
            text=True,
        )
        self.assertEqual(proc.returncode, 0, proc.stderr or proc.stdout)

    def test_espn_fallback_normalization(self):
        import espn

        for raw_abbr, expected_nba in (
            ('GS', 'GSW'),
            ('NO', 'NOP'),
            ('NY', 'NYK'),
            ('SA', 'SAS'),
            ('UTAH', 'UTA'),
            ('WSH', 'WAS'),
            ('BOS', 'BOS'),
        ):
            self.assertEqual(espn.nba_abbr(raw_abbr), expected_nba)
            self.assertEqual(espn.espn_slug(expected_nba), raw_abbr.lower())

        self.assertAlmostEqual(espn.pct(45.73), 0.457, places=3)
        self.assertAlmostEqual(espn.pct(84.0), 0.84, places=3)
        self.assertAlmostEqual(espn.pct(0.485), 0.485, places=3)
        self.assertEqual(espn.pct(None), 0.0)

        standings_payload = {
            'children': [{
                'standings': {
                    'entries': [
                        {
                            'team': {'id': '2', 'abbreviation': 'BOS', 'displayName': 'Boston Celtics'},
                            'stats': [
                                {'name': 'wins', 'value': 21.0},
                                {'name': 'losses', 'value': 7.0},
                                {'name': 'winPercent', 'value': 0.75},
                                {'name': 'avgPointsFor', 'value': 118.5},
                                {'name': 'differential', 'value': 8.2},
                            ],
                        },
                        {
                            'team': {'id': '18', 'abbreviation': 'NY', 'displayName': 'New York Knicks'},
                            'stats': [
                                {'name': 'wins', 'value': 18.0},
                                {'name': 'losses', 'value': 10.0},
                                {'name': 'winPercent', 'value': 0.643},
                                {'name': 'avgPointsFor', 'value': 115.0},
                                {'name': 'differential', 'value': 4.1},
                            ],
                        },
                    ]
                }
            }]
        }
        team_stat_payload = {
            'results': {
                'stats': {
                    'categories': [
                        {'name': 'general', 'stats': [{'name': 'gamesPlayed', 'value': 28.0}, {'name': 'avgRebounds', 'value': 45.2}]},
                        {'name': 'offensive', 'stats': [
                            {'name': 'avgPoints', 'value': 118.5},
                            {'name': 'avgAssists', 'value': 27.1},
                            {'name': 'avgTurnovers', 'value': 11.8},
                            {'name': 'fieldGoalPct', 'value': 48.5},
                            {'name': 'threePointFieldGoalPct', 'value': 38.2},
                        ]},
                    ]
                }
            }
        }
        roster_stat_payload = {
            'results': [{
                'leaders': [
                    {
                        'athlete': {'id': '4065648', 'displayName': 'Jayson Tatum'},
                        'statistics': [
                            {'name': 'general', 'stats': [
                                {'name': 'gamesPlayed', 'value': 25.0},
                                {'name': 'avgMinutes', 'value': 35.0},
                                {'name': 'avgRebounds', 'value': 7.1},
                                {'name': 'avgFouls', 'value': 1.7},
                            ]},
                            {'name': 'offensive', 'stats': [
                                {'name': 'avgPoints', 'value': 27.4},
                                {'name': 'avgAssists', 'value': 7.0},
                                {'name': 'avgTurnovers', 'value': 3.5},
                                {'name': 'avgOffensiveRebounds', 'value': 1.0},
                                {'name': 'avgFieldGoalsMade', 'value': 8.8},
                                {'name': 'avgFieldGoalsAttempted', 'value': 20.3},
                                {'name': 'fieldGoalPct', 'value': 43.4},
                                {'name': 'avgThreePointFieldGoalsMade', 'value': 3.1},
                                {'name': 'avgThreePointFieldGoalsAttempted', 'value': 8.7},
                                {'name': 'threePointFieldGoalPct', 'value': 35.8},
                                {'name': 'avgFreeThrowsMade', 'value': 6.7},
                                {'name': 'avgFreeThrowsAttempted', 'value': 8.0},
                                {'name': 'freeThrowPct', 'value': 84.0},
                            ]},
                            {'name': 'defensive', 'stats': [
                                {'name': 'avgDefensiveRebounds', 'value': 6.1},
                                {'name': 'avgSteals', 'value': 1.0},
                                {'name': 'avgBlocks', 'value': 0.6},
                            ]},
                        ],
                    },
                    {
                        'athlete': {'id': '4433188', 'displayName': 'Bench Guard'},
                        'statistics': [{'name': 'general', 'stats': [{'name': 'gamesPlayed', 'value': 0.0}]}],
                    },
                ]
            }]
        }
        roster_bio_payload = {
            'athletes': [{
                'id': '4065648',
                'jersey': '0',
                'displayHeight': '6\' 8"',
                'displayWeight': '210 lbs',
                'age': 28,
                'position': {'abbreviation': 'F'},
                'experience': {'years': 9},
                'college': {'name': 'Duke'},
            }]
        }
        gamelog_events = []
        event_meta = {}
        for i in range(9):
            eid = str(401910100 + i)
            day = 10 + i
            gamelog_events.append({
                'eventId': eid,
                'stats': ['34', '8-16', '50.0', '3-7', '42.9', '4-5', '80.0', '6', '5', '1', '1', '2', '2', str(20 + i)],
            })
            event_meta[eid] = {
                'id': eid,
                'atVs': 'vs',
                'gameDate': f'2026-12-{day:02d}T01:00:00.000+00:00',
                'gameResult': 'W',
                'team': {'abbreviation': 'BOS'},
                'opponent': {'abbreviation': 'NY'},
            }
        gamelog_payload = {
            'labels': ['MIN', 'FG', 'FG%', '3PT', '3P%', 'FT', 'FT%', 'REB', 'AST', 'BLK', 'STL', 'PF', 'TO', 'PTS'],
            'events': event_meta,
            'seasonTypes': [
                {'displayName': '2026-27 Preseason', 'categories': [{'events': [{'eventId': '999', 'stats': ['12'] * 14}]}]},
                {'displayName': '2026-27 Regular Season', 'categories': [{'events': gamelog_events}]},
            ],
        }
        scoreboard_payload = {
            'events': [{
                'id': '401910159',
                'date': '2026-12-22T00:00:00Z',
                'status': {'type': {'shortDetail': '7:00 PM EST', 'completed': False}},
                'competitions': [{
                    'venue': {'fullName': 'TD Garden'},
                    'competitors': [
                        {'homeAway': 'home', 'team': {'abbreviation': 'BOS', 'nickname': 'Celtics'}, 'score': '0', 'records': [{'summary': '21-7'}]},
                        {'homeAway': 'away', 'team': {'abbreviation': 'NY', 'nickname': 'Knicks'}, 'score': '0', 'records': [{'summary': '18-10'}]},
                    ],
                }],
            }]
        }

        def fake_get(url, timeout=10):
            if 'standings' in url:
                return standings_payload
            if '/athletes/statistics' in url:
                return roster_stat_payload
            if '/statistics' in url:
                return team_stat_payload
            if '/roster' in url:
                return roster_bio_payload
            if '/gamelog' in url:
                return gamelog_payload
            if 'scoreboard' in url:
                return scoreboard_payload
            raise AssertionError(f'Unexpected URL: {url}')

        with patch.object(espn, '_get_json', side_effect=fake_get):
            teams = espn.league_teams('2026-27')
            self.assertEqual(len(teams), 30)
            bos = next(t for t in teams if t['TEAM_ABBREVIATION'] == 'BOS')
            nyk = next(t for t in teams if t['TEAM_ABBREVIATION'] == 'NYK')
            self.assertEqual(bos['TEAM_ID'], 1610612738)
            self.assertEqual(nyk['TEAM_ID'], 1610612752)
            self.assertEqual(bos['W'], 21)
            self.assertAlmostEqual(bos['FG_PCT'], 0.485, places=3)

            roster = espn.team_roster_stats(1610612738, '2026-27')
            self.assertEqual(len(roster), 1)
            self.assertEqual(roster[0]['PLAYER_ID'], 4065648)
            self.assertEqual(roster[0]['POSITION'], 'F')
            self.assertAlmostEqual(roster[0]['FT_PCT'], 0.84, places=3)
            for k in app.PLAYER_STAT_FIELDS.split():
                self.assertIn(k, roster[0])

            detail = espn.player_detail(4065648, '2026-27')
            self.assertEqual(detail['season_games'], 9)
            self.assertEqual(len(detail['recent_games']), 9)
            self.assertEqual(len(detail['games']), 7)
            self.assertEqual(detail['games'][0]['GAME_DATE'], 'Dec 12, 2026')
            self.assertEqual(detail['games'][-1]['GAME_DATE'], 'Dec 18, 2026')
            self.assertEqual(detail['recent_games'][0]['GAME_DATE'], 'Dec 18, 2026')
            self.assertEqual(detail['recent_games'][0]['MATCHUP'], 'BOS vs. NYK')
            self.assertAlmostEqual(detail['l7_avg']['FG_PCT'], 0.5, places=3)

            now = datetime(2026, 12, 21, 10, 0, tzinfo=timezone.utc)
            sched = espn.league_schedule(now=now, season='2026-27')
            self.assertEqual(len(sched['games']), 1)
            self.assertEqual(sched['games'][0]['home']['teamId'], 1610612738)
            self.assertEqual(sched['games'][0]['away']['tricode'], 'NYK')
            self.assertEqual(sched['games'][0]['date'], '2026-12-21')
            self.assertEqual(sched['games'][0]['arena'], 'TD Garden')

            ht, at, hp, ap = espn.matchup_data(1610612738, 1610612752, '2026-27')
            self.assertEqual(ht['TEAM_ABBREVIATION'], 'BOS')
            self.assertEqual(at['TEAM_ABBREVIATION'], 'NYK')
            self.assertEqual(len(hp), 1)
            self.assertEqual(len(ap), 1)

    def test_app_uses_espn_on_vercel_and_on_nba_api_error(self):
        fake_teams = [{'TEAM_ID': 1610612738, 'TEAM_NAME': 'Boston Celtics', 'TEAM_ABBREVIATION': 'BOS', 'GP': 28, 'W': 21, 'L': 7, 'W_PCT': 0.75, 'PTS': 118.5, 'REB': 45.2, 'AST': 27.1, 'TOV': 11.8, 'FG_PCT': 0.485, 'FG3_PCT': 0.382, 'PLUS_MINUS': 8.2}]
        fake_roster = [{'PLAYER_ID': 4065648, 'PLAYER_NAME': 'Jayson Tatum', 'TEAM_ID': 1610612738, 'GP': 25, 'MIN': 35.0, 'PTS': 27.4, 'REB': 7.1, 'AST': 7.0}]
        fake_detail = {'player_id': 4065648, 'season': '2026-27', 'season_games': 25, 'games': [], 'recent_games': [], 'l7_avg': {}}
        fake_sched = {'date': '2026-12-21', 'season': '2026-27', 'games': [{'gameId': '401910159'}]}
        ny_team = {'TEAM_ID': 1610612752, 'TEAM_NAME': 'New York Knicks', 'TEAM_ABBREVIATION': 'NYK', 'GP': 28, 'W': 18, 'L': 10, 'W_PCT': 0.643, 'PTS': 115.0, 'REB': 43.0, 'AST': 25.0, 'TOV': 13.0, 'FG_PCT': 0.47, 'FG3_PCT': 0.365, 'PLUS_MINUS': 4.1}

        with patch.dict(os.environ, VERCEL='1', FORCE_NBA_STATS=''), \
             patch('nba_api.stats.endpoints.leaguedashteamstats.LeagueDashTeamStats', side_effect=AssertionError('must not hit stats.nba.com')), \
             patch('espn.league_teams', return_value=fake_teams) as lt, \
             patch('espn.team_roster_stats', return_value=fake_roster) as tr, \
             patch('espn.player_detail', return_value=fake_detail) as pd_fn, \
             patch('espn.league_schedule', return_value=fake_sched) as ls, \
             patch('espn.matchup_data', return_value=(fake_teams[0], ny_team, fake_roster, fake_roster)) as md:
            self.assertEqual(app.league_teams('2026-27'), fake_teams)
            self.assertEqual(app.team_roster_stats(1610612738, '2026-27'), fake_roster)
            self.assertEqual(app.player_detail(4065648, '2026-27'), fake_detail)
            self.assertEqual(app.league_schedule(), fake_sched)
            prev = app.matchup_preview(1610612738, 1610612752, '2026-27')
            self.assertEqual(prev['prediction']['predictedWinner']['tricode'], 'BOS')
            lt.assert_called_once()
            tr.assert_called_once()
            pd_fn.assert_called_once()
            ls.assert_called_once()
            md.assert_called_once()

        with patch.dict(os.environ, VERCEL=''), \
             patch('nba_api.stats.endpoints.leaguedashteamstats.LeagueDashTeamStats', side_effect=TimeoutError('tarpit')), \
             patch('espn.league_teams', return_value=fake_teams) as lt_fb:
            self.assertEqual(app.league_teams('2026-27'), fake_teams)
            lt_fb.assert_called_once_with('2026-27')

    def test_chat_long_history_and_no_default_rate_limit(self):
        long_history = [
            {'role': 'user' if i % 2 == 0 else 'assistant', 'content': ('Long analysis ' * 400).strip()}
            for i in range(12)
        ]
        with patch('main.reserve', side_effect=AssertionError('single-user chat must not call rate limiter')) as _, \
             patch('app.chat', return_value={'reply': '## Verdict\n**BOS** leads', 'citations': [], 'model': 'deepseek-flash', 'searched': False}) as chat_fn:
            r = self.client.post('/chat', json={
                'message': 'Follow up question ' * 100,
                'history': long_history,
                'context': {'note': 'x' * 16000},
                'search': True,
            })
            self.assertEqual(r.status_code, 200, r.text)
            chat_fn.assert_called_once()
        self.assertEqual(self.client.post('/chat', json={'message': '   '}).status_code, 400)
        self.assertEqual(self.client.post('/chat', json={'message': 'y' * 4001}).status_code, 400)

    @patch('urllib.request.urlopen')
    def test_parlay_suggestion_enforces_bans_distinct_games_and_caches(self, send):
        app._PARLAY_CACHE.clear()
        payload_doc = {
            'summary': 'Fresh 2-leg lean across distinct games.',
            'legs': [
                {'player': 'Banned Star', 'team': 'CLE', 'opponent': 'BOS', 'market': 'PTS', 'side': 'Over', 'line': 22.5, 'confidence': 'Strong Lean', 'reason': 'High usage', 'availability': 'Available'},
                {'player': 'Injured Wing', 'team': 'PHX', 'opponent': 'GSW', 'market': 'REB', 'side': 'Over', 'line': 6.5, 'confidence': 'Moderate Lean', 'reason': 'Minutes up', 'availability': 'Out'},
                {'player': 'Jayson Tatum', 'team': 'BOS', 'opponent': 'CLE', 'market': 'PTS', 'side': 'Over', 'line': 26.5, 'confidence': 'Strong Lean', 'reason': 'Strong recent volume', 'availability': 'Available'},
                {'player': 'Same Game Guard', 'team': 'CLE', 'opponent': 'BOS', 'market': 'AST', 'side': 'Over', 'line': 6.5, 'confidence': 'Moderate Lean', 'reason': 'Duplicate game', 'availability': 'Available'},
                {'player': 'Stephen Curry', 'team': 'GSW', 'opponent': 'PHX', 'market': 'AST', 'side': 'Over', 'line': 5.5, 'confidence': 'Moderate Lean', 'reason': 'Lead creator tonight', 'availability': 'Probable'},
            ],
        }
        send.return_value.__enter__.return_value.read.return_value = json.dumps({
            'stop_reason': 'end_turn',
            'content': [
                {'type': 'web_search_tool_result', 'content': [{'url': 'https://www.nba.com/news/tonight'}]},
                {'type': 'text', 'text': '```json\n' + json.dumps(payload_doc) + '\n```', 'citations': [{'url': 'https://www.nba.com/news/tonight'}]},
            ],
        })
        now = datetime(2026, 12, 28, 16, 0, tzinfo=timezone.utc)
        games = [
            {
                'gameId': '1',
                'away': 'CLE',
                'home': 'BOS',
                'tip': '2026-12-29T01:00:00Z',
                'quarterWinners': {'Q1': 'BOS', 'Q2': 'CLE', 'Q3': 'BOS', 'Q4': 'BOS'},
            },
            {'gameId': '2', 'away': 'GSW', 'home': 'PHX', 'tip': '2026-12-29T02:00:00Z'},
        ]
        first = app.suggest_parlay(games, bans=['Banned Star'], now=now)
        req_body = json.loads(send.call_args.args[0].data)
        self.assertEqual(req_body['tools'][0]['type'], 'deepseek_web_search')
        self.assertIn('December 28, 2026', req_body['system'])
        self.assertIn('2026-27', req_body['system'])
        prompt_doc = json.loads(req_body['messages'][0]['content'])
        self.assertEqual(
            prompt_doc['games'][0]['quarterWinners'],
            {'Q1': 'BOS', 'Q2': 'CLE', 'Q3': 'BOS', 'Q4': 'BOS'},
        )
        self.assertEqual([leg['player'] for leg in first['legs']], ['Jayson Tatum', 'Stephen Curry'])
        self.assertFalse(first['cached'])
        self.assertEqual(first['citations'], ['https://www.nba.com/news/tonight'])
        self.assertEqual(first['season'], '2026-27')
        self.assertIn('December 28, 2026', first['nbaDate'])

        second = app.suggest_parlay(games, bans=['Banned Star'], now=now)
        self.assertEqual(send.call_count, 1)
        self.assertTrue(second['cached'])

        more_games = games + [{'gameId': '3', 'away': 'MIN', 'home': 'DEN', 'tip': '2026-12-29T03:30:00Z'}]
        third = app.suggest_parlay(more_games, bans=['Banned Star'], now=now)
        self.assertEqual(send.call_count, 2)
        self.assertFalse(third['cached'])

        fourth = app.suggest_parlay(games, bans=['Banned Star'], now=now, refresh=True)
        self.assertEqual(send.call_count, 3)
        self.assertFalse(fourth['cached'])

    def test_recent_results_returns_completed_games_without_deepseek(self):
        import espn

        fake_sb_dec28 = {
            'events': [
                {
                    'id': '401810001',
                    'date': '2026-12-29T01:00Z',
                    'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                    'competitions': [{
                        'competitors': [
                            {'homeAway': 'away', 'team': {'abbreviation': 'BOS'}, 'score': '114'},
                            {'homeAway': 'home', 'team': {'abbreviation': 'LAL'}, 'score': '108'},
                        ]
                    }],
                },
                {
                    'id': '401810002',
                    'date': '2026-12-29T03:00Z',
                    'status': {'type': {'completed': False, 'shortDetail': 'Q3 4:12'}},
                    'competitions': [{
                        'competitors': [
                            {'homeAway': 'away', 'team': {'abbreviation': 'DEN'}, 'score': '82'},
                            {'homeAway': 'home', 'team': {'abbreviation': 'PHX'}, 'score': '79'},
                        ]
                    }],
                },
                {
                    'id': '401810003',
                    'date': '2026-12-29T02:00Z',
                    'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                    'competitions': [{
                        'competitors': [
                            {'homeAway': 'away', 'team': {'abbreviation': 'NYK'}, 'score': '100'},
                            {'homeAway': 'home', 'team': {'abbreviation': 'MIA'}, 'score': '100'},
                        ]
                    }],
                },
            ]
        }
        now = datetime(2026, 12, 29, 7, 0, tzinfo=timezone.utc)
        with patch('espn._get_json', return_value=fake_sb_dec28), \
             patch('app.ask') as mock_ask:
            res = app.recent_results(dates=['2026-12-28'], now=now)
        mock_ask.assert_not_called()
        self.assertEqual(len(res['results']), 1)
        item = res['results'][0]
        self.assertEqual(item['gameId'], '401810001')
        self.assertEqual(item['date'], '2026-12-28')
        self.assertEqual(item['away'], {'tricode': 'BOS', 'score': 114})
        self.assertEqual(item['home'], {'tricode': 'LAL', 'score': 108})
        self.assertEqual(item['winnerTricode'], 'BOS')
        self.assertTrue(res['asOf'].startswith('2026-12-29T07:00:00'))

        # Verify espn.completed_games deduplicates and respects normalized abbreviations
        fake_ny = {
            'events': [{
                'id': '401810004',
                'date': '2026-12-28T00:30Z',
                'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                'competitions': [{
                    'competitors': [
                        {'homeAway': 'away', 'team': {'abbreviation': 'NY'}, 'score': '99'},
                        {'homeAway': 'home', 'team': {'abbreviation': 'GS'}, 'score': '104'},
                    ]
                }],
            }]
        }
        with patch('espn._get_json', return_value=fake_ny):
            out = espn.completed_games(dates=['2026-12-27', '2026-12-27'], now=now)
        self.assertEqual(len(out), 1)
        self.assertEqual(out[0]['away']['tricode'], 'NYK')
        self.assertEqual(out[0]['home']['tricode'], 'GSW')
        self.assertEqual(out[0]['winnerTricode'], 'GSW')

    def test_recent_results_handles_utc_shifted_dates_like_mia_at_dal(self):
        import espn

        queried_urls = []
        dec29_payload = {
            'events': [{
                'id': '401910214',
                'date': '2026-12-30T01:00Z',
                'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                'competitions': [{
                    'competitors': [
                        {'homeAway': 'away', 'team': {'abbreviation': 'MIA'}, 'score': '99'},
                        {'homeAway': 'home', 'team': {'abbreviation': 'DAL'}, 'score': '115'},
                    ]
                }],
            }]
        }

        def fake_get(url, timeout=10):
            queried_urls.append(url)
            if 'dates=20261229' in url:
                return dec29_payload
            return {'events': []}

        now = datetime(2026, 12, 30, 4, 0, tzinfo=timezone.utc)
        with patch('espn._get_json', side_effect=fake_get):
            res = app.recent_results(dates=['2026-12-30'], now=now)

        self.assertTrue(any('dates=20261230' in u for u in queried_urls))
        self.assertTrue(any('dates=20261229' in u for u in queried_urls))
        self.assertEqual(len(res['results']), 1)
        item = res['results'][0]
        self.assertEqual(item['gameId'], '401910214')
        self.assertEqual(item['date'], '2026-12-29')
        self.assertEqual(item['away'], {'tricode': 'MIA', 'score': 99})
        self.assertEqual(item['home'], {'tricode': 'DAL', 'score': 115})
        self.assertEqual(item['winnerTricode'], 'DAL')

        # Deduplicate when both Dec 29 and Dec 30 are requested
        queried_urls.clear()
        with patch('espn._get_json', side_effect=fake_get):
            deduped = espn.completed_games(dates=['2026-12-29', '2026-12-30'], now=now)
        self.assertEqual(len(deduped), 1)
        self.assertEqual(deduped[0]['gameId'], '401910214')
        self.assertEqual(len(queried_urls), len(set(queried_urls)))

    def test_recent_results_with_include_players_returns_box_scores(self):
        import espn

        fake_sb = {
            'events': [{
                'id': '401910219',
                'date': '2026-12-30T01:00Z',
                'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                'competitions': [{
                    'competitors': [
                        {'homeAway': 'away', 'team': {'abbreviation': 'NY'}, 'score': '105'},
                        {'homeAway': 'home', 'team': {'abbreviation': 'GS'}, 'score': '112'},
                    ]
                }],
            }]
        }
        fake_summary = {
            'boxscore': {
                'players': [
                    {
                        'team': {'abbreviation': 'NY'},
                        'statistics': [{
                            'names': ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST'],
                            'athletes': [
                                {
                                    'athlete': {'displayName': 'Jalen Brunson'},
                                    'didNotPlay': False,
                                    'stats': ['33', '28', '10-20', '3-7', '5-5', '4', '7'],
                                },
                                {
                                    'athlete': {'displayName': 'Mitchell Robinson'},
                                    'didNotPlay': True,
                                    'stats': [],
                                },
                            ],
                        }],
                    },
                    {
                        'team': {'abbreviation': 'GS'},
                        'statistics': [{
                            'names': ['MIN', 'PTS', 'FG', '3PT', 'FT', 'REB', 'AST'],
                            'athletes': [
                                {
                                    'athlete': {'displayName': 'Stephen Curry'},
                                    'didNotPlay': False,
                                    'stats': ['28:45', '31', '11-19', '6-11', '3-3', '5', '6'],
                                },
                            ],
                        }],
                    },
                ]
            }
        }

        def fake_get(url, timeout=10):
            if 'summary?event=401910219' in url:
                return fake_summary
            if 'scoreboard?dates=20261229' in url:
                return fake_sb
            return {'events': []}

        # 1. Direct game_box_score parsing
        with patch('espn._get_json', side_effect=fake_get):
            players = espn.game_box_score('401910219')
        self.assertEqual(len(players), 3)
        by_name = {p['name']: p for p in players}
        self.assertEqual(by_name['Jalen Brunson']['team'], 'NYK')
        self.assertEqual(by_name['Jalen Brunson']['PTS'], 28)
        self.assertEqual(by_name['Jalen Brunson']['REB'], 4)
        self.assertEqual(by_name['Jalen Brunson']['AST'], 7)
        self.assertEqual(by_name['Jalen Brunson']['MIN'], 33.0)
        self.assertFalse(by_name['Jalen Brunson']['didNotPlay'])
        self.assertTrue(by_name['Mitchell Robinson']['didNotPlay'])
        self.assertEqual(by_name['Mitchell Robinson']['MIN'], 0.0)
        self.assertEqual(by_name['Stephen Curry']['team'], 'GSW')
        self.assertEqual(by_name['Stephen Curry']['PTS'], 31)
        self.assertAlmostEqual(by_name['Stephen Curry']['MIN'], 28.75, places=2)
        self.assertFalse(by_name['Stephen Curry']['didNotPlay'])

        # 2. POST /results with includePlayers: true
        with patch('espn._get_json', side_effect=fake_get):
            r = self.client.post('/results', json={'dates': ['2026-12-29'], 'includePlayers': True})
        self.assertEqual(r.status_code, 200, r.text)
        data = r.json()
        self.assertEqual(len(data['results']), 1)
        self.assertEqual(len(data['results'][0]['players']), 3)

        # 3. POST /results rejects non-boolean includePlayers
        r_bad = self.client.post('/results', json={'dates': ['2026-12-29'], 'includePlayers': 'yes'})
        self.assertEqual(r_bad.status_code, 400)

        # 4. Backward-compatible default without includePlayers omits players
        with patch('espn._get_json', side_effect=fake_get):
            r_default = self.client.post('/results', json={'dates': ['2026-12-29']})
        self.assertEqual(r_default.status_code, 200, r_default.text)
        self.assertNotIn('players', r_default.json()['results'][0])

    def test_espn_team_quarter_splits_extracts_l7_linescores(self):
        import espn
        espn._QUARTER_CACHE.clear()
        now = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
        call_count = 0

        def fake_get(url, timeout=10):
            nonlocal call_count
            call_count += 1
            if 'dates=20261231' in url:
                return {
                    'events': [
                        {
                            'id': '5001',
                            'date': '2027-01-01T01:00Z',
                            'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                            'competitions': [{
                                'competitors': [
                                    {
                                        'homeAway': 'away',
                                        'team': {'abbreviation': 'NY'},
                                        'linescores': [
                                            {'value': 30.0},
                                            {'value': 25.0},
                                            {'value': 28.0},
                                            {'value': 22.0},
                                            {'value': 11.0},  # OT must be ignored
                                        ],
                                    },
                                    {
                                        'homeAway': 'home',
                                        'team': {'abbreviation': 'GS'},
                                        'linescores': [
                                            {'value': 24.0},
                                            {'value': 25.0},
                                            {'value': 30.0},
                                            {'value': 26.0},
                                            {'value': 14.0},  # OT must be ignored
                                        ],
                                    },
                                ]
                            }],
                        },
                        {
                            'id': '5002',
                            'date': '2027-01-01T02:00Z',
                            'status': {'type': {'completed': False, 'shortDetail': 'Q2 5:00'}},
                            'competitions': [{
                                'competitors': [
                                    {'homeAway': 'away', 'team': {'abbreviation': 'NY'}, 'linescores': [{'value': 40.0}] * 4},
                                    {'homeAway': 'home', 'team': {'abbreviation': 'GS'}, 'linescores': [{'value': 10.0}] * 4},
                                ]
                            }],
                        },
                    ]
                }
            if 'dates=20261230' in url:
                # Duplicate event id 5001 must be deduplicated
                return {
                    'events': [{
                        'id': '5001',
                        'date': '2027-01-01T01:00Z',
                        'status': {'type': {'completed': True, 'shortDetail': 'Final'}},
                        'competitions': [{
                            'competitors': [
                                {'homeAway': 'away', 'team': {'abbreviation': 'NY'}, 'linescores': [{'value': 30.0}, {'value': 25.0}, {'value': 28.0}, {'value': 22.0}]},
                                {'homeAway': 'home', 'team': {'abbreviation': 'GS'}, 'linescores': [{'value': 24.0}, {'value': 25.0}, {'value': 30.0}, {'value': 26.0}]},
                            ]
                        }],
                    }]
                }
            return {'events': []}

        with patch('espn._get_json', side_effect=fake_get):
            splits = espn.team_quarter_splits(now=now, days_back=4)
        self.assertIn('NYK', splits)
        self.assertIn('GSW', splits)
        self.assertNotIn('NY', splits)
        self.assertNotIn('GS', splits)
        nyk = splits['NYK']
        self.assertEqual(set(nyk.keys()), {'Q1', 'Q2', 'Q3', 'Q4'})
        self.assertEqual(nyk['Q1'], dict(ptsFor=30.0, ptsAgainst=24.0, diff=6.0, wins=1, losses=0, ties=0, games=1, winRate=1.0))
        self.assertEqual(nyk['Q2'], dict(ptsFor=25.0, ptsAgainst=25.0, diff=0.0, wins=0, losses=0, ties=1, games=1, winRate=0.5))
        self.assertEqual(nyk['Q3'], dict(ptsFor=28.0, ptsAgainst=30.0, diff=-2.0, wins=0, losses=1, ties=0, games=1, winRate=0.0))
        self.assertEqual(nyk['Q4'], dict(ptsFor=22.0, ptsAgainst=26.0, diff=-4.0, wins=0, losses=1, ties=0, games=1, winRate=0.0))
        self.assertEqual(splits['GSW']['Q1']['diff'], -6.0)
        self.assertEqual(splits['GSW']['Q4']['wins'], 1)

        first_calls = call_count
        with patch('espn._get_json', side_effect=fake_get):
            cached = espn.team_quarter_splits(now=now, days_back=4)
        self.assertEqual(call_count, first_calls)
        self.assertEqual(cached['NYK']['Q1']['diff'], 6.0)

    def test_matchup_prediction_includes_quarter_winners_and_blends_splits(self):
        app._MATCHUP_CACHE.clear()
        home_t = {
            'TEAM_ID': 1, 'TEAM_NAME': 'Boston Celtics', 'TEAM_ABBREVIATION': 'BOS',
            'GP': 28, 'W': 16, 'L': 12, 'W_PCT': 0.571, 'PTS': 114.0,
            'REB': 43.0, 'AST': 25.0, 'TOV': 13.0, 'FG_PCT': 0.465, 'FG3_PCT': 0.365, 'PLUS_MINUS': 1.5,
        }
        away_t = {
            'TEAM_ID': 2, 'TEAM_NAME': 'Miami Heat', 'TEAM_ABBREVIATION': 'MIA',
            'GP': 28, 'W': 15, 'L': 13, 'W_PCT': 0.536, 'PTS': 113.0,
            'REB': 43.5, 'AST': 25.5, 'TOV': 13.0, 'FG_PCT': 0.462, 'FG3_PCT': 0.362, 'PLUS_MINUS': 1.0,
        }
        # Home has stronger starters (#1-5); Away has much stronger bench (#6-10)
        home_p = [{'PLAYER_ID': i, 'PLAYER_NAME': f'H{i}', 'TEAM_ID': 1, 'PTS': p} for i, p in enumerate([26, 22, 18, 14, 12, 5, 4, 4, 3, 2], 1)]
        away_p = [{'PLAYER_ID': 20 + i, 'PLAYER_NAME': f'A{i}', 'TEAM_ID': 2, 'PTS': p} for i, p in enumerate([21, 18, 15, 11, 10, 13, 12, 11, 10, 9], 1)]

        pred = app.compute_matchup_prediction(home_t, away_t, home_p, away_p)
        quarters = pred['quarters']
        self.assertEqual(len(quarters), 4)
        for idx, q in enumerate(quarters, 1):
            self.assertEqual(q['quarter'], idx)
            self.assertEqual(q['label'], f'Q{idx}')
            self.assertIn(q['predictedWinner']['side'], ('home', 'away'))
            self.assertIn(q['predictedWinner']['tricode'], ('BOS', 'MIA'))
            self.assertGreaterEqual(q['homeEdgePct'], 20)
            self.assertLessEqual(q['homeEdgePct'], 80)
            self.assertEqual(q['homeEdgePct'] + q['awayEdgePct'], 100)
            self.assertIn(q['confidence'], ('Strong Lean', 'Moderate Lean', 'Toss-Up'))
            self.assertTrue(q['basis'])
        # Bench advantage should push Q2 meaningfully more toward away than Q1
        self.assertLess(quarters[1]['homeEdgePct'], quarters[0]['homeEdgePct'])

        # Blend real L7 quarter splits where MIA dominates Q1 while BOS dominates Q3/Q4
        home_split_t = {
            **home_t,
            'QUARTER_SPLITS': {
                'Q1': dict(ptsFor=25.0, ptsAgainst=29.0, diff=-4.0, wins=2, losses=5, ties=0, games=7, winRate=0.286),
                'Q2': dict(ptsFor=28.0, ptsAgainst=28.0, diff=0.0, wins=3, losses=3, ties=1, games=7, winRate=0.5),
                'Q3': dict(ptsFor=32.0, ptsAgainst=25.0, diff=7.0, wins=6, losses=1, ties=0, games=7, winRate=0.857),
                'Q4': dict(ptsFor=30.0, ptsAgainst=24.0, diff=6.0, wins=6, losses=1, ties=0, games=7, winRate=0.857),
            },
        }
        away_split_t = {
            **away_t,
            'QUARTER_SPLITS': {
                'Q1': dict(ptsFor=33.0, ptsAgainst=25.0, diff=8.0, wins=6, losses=1, ties=0, games=7, winRate=0.857),
                'Q2': dict(ptsFor=28.0, ptsAgainst=28.0, diff=0.0, wins=3, losses=3, ties=1, games=7, winRate=0.5),
                'Q3': dict(ptsFor=25.0, ptsAgainst=31.0, diff=-6.0, wins=1, losses=6, ties=0, games=7, winRate=0.143),
                'Q4': dict(ptsFor=24.0, ptsAgainst=29.0, diff=-5.0, wins=1, losses=6, ties=0, games=7, winRate=0.143),
            },
        }
        blended = app.compute_matchup_prediction(home_split_t, away_split_t, home_p, away_p)
        bq = blended['quarters']
        self.assertEqual(bq[0]['predictedWinner']['tricode'], 'MIA')
        self.assertIn('L7 Q1', bq[0]['basis'])
        self.assertEqual(bq[2]['predictedWinner']['tricode'], 'BOS')
        self.assertEqual(bq[3]['predictedWinner']['tricode'], 'BOS')

        # Legacy cached entry without prediction.quarters must be treated as cache miss
        now = datetime(2027, 1, 1, 12, 0, tzinfo=timezone.utc)
        tip = '2027-01-02T00:00:00Z'
        ckey = app.matchup_cache_key('2026-27', 1, 2, tip)
        app._MATCHUP_CACHE[ckey] = dict(
            expires_at=now + timedelta(hours=2),
            payload=dict(
                availability=None,
                season='2026-27',
                home=dict(team=home_t, players=home_p),
                away=dict(team=away_t, players=away_p),
                prediction=dict(predictedWinner=dict(tricode='BOS')),
                cached=False,
            ),
        )
        with patch('app._prefer_espn', return_value=True), \
             patch('app.espn.matchup_data', return_value=(home_split_t, away_split_t, home_p, away_p)) as md, \
             patch('app.availability_prediction', side_effect=lambda h, a, hp, ap, t, n: (app.compute_matchup_prediction(h, a, hp, ap), None)):
            refreshed = app.matchup_preview(1, 2, '2026-27', tip=tip, now=now)
        md.assert_called_once()
        self.assertFalse(refreshed['cached'])
        self.assertEqual(len(refreshed['prediction']['quarters']), 4)

