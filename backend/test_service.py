import unittest
from unittest.mock import patch
from datetime import datetime, timezone, timedelta
import service as s

class Mobile(unittest.TestCase):
    def setUp(self):
        self.now=datetime(2026,12,21,tzinfo=timezone.utc)
        self.data=dict(home='BOS',away='NYK',season='2026-27',tip='2026-12-22T00:00Z')
        s.sessions.clear()

    @patch('service.team_ids',return_value={'BOS':1,'NYK':2})
    @patch('app.stats',return_value=[{},{}])
    def test_flow(self,stats,teams):
        r=s.handle('stats',self.data,self.now)
        stats.assert_called_once_with([1,2],'2026-27')
        body=dict(id=r['id'],mode='reviewed')
        with self.assertRaises(ValueError): s.handle('forecast',body,self.now)
        with patch('app.research',return_value='official'):
            self.assertEqual(s.handle('report',body,self.now)['report'],'official')
        with patch('app.predict',return_value='Home 55%') as predict:
            s.handle('forecast',body,self.now)
            self.assertEqual(predict.call_args.args[-1],'official')
            s.handle('forecast',dict(body,mode='stats'),self.now)
            self.assertNotIn('official',predict.call_args.args[-1])
        with self.assertRaises(ValueError): s.handle('forecast',body,self.now+timedelta(minutes=20))
        with self.assertRaises(ValueError): s.handle('stats',dict(self.data,home='NYK'),self.now)

    def test_validation(self):
        from validation import evaluate
        row=dict(game='1',mode='stats',captured='2026-12-21T00:00Z',tip=self.data['tip'],final='2026-12-22T04:00Z',home_win=1,p=1)
        self.assertEqual(evaluate([row])['stats']['brier'],0)
        self.assertEqual(evaluate([dict(row,p=.5)])['stats']['brier'],.25)
        for rows in [[row,row],[dict(row,captured=row['tip'])],[dict(row,final=row['tip'])]]:
            with self.assertRaises(ValueError): evaluate(rows)

    def test_stateless_service_handlers_and_prop_validation(self):
        with patch('app.league_teams', return_value=[{'TEAM_ID': 1}]):
            self.assertEqual(s.handle('teams', {'season': '2026-27'}, self.now)['teams'], [{'TEAM_ID': 1}])
        with patch('app.team_roster_stats', return_value=[{'PLAYER_ID': 7}]):
            self.assertEqual(s.handle('roster', {'team_id': 1, 'season': '2026-27'}, self.now)['players'], [{'PLAYER_ID': 7}])
        with patch('app.player_detail', return_value={'games': [{'PTS': 25}], 'l7_avg': {'PTS': 25}}):
            self.assertEqual(s.handle('player', {'player_id': 7, 'season': '2026-27'}, self.now)['l7_avg']['PTS'], 25)
        with patch('app.league_schedule', return_value={'date': '2026-12-21', 'season': '2026-27', 'games': []}):
            self.assertEqual(s.handle('schedule', {}, self.now)['season'], '2026-27')
        with patch('app.matchup_preview', return_value={'season': '2026-27', 'home': {}, 'away': {}, 'prediction': {}}):
            self.assertEqual(s.handle('matchup', {'home_id': 1, 'away_id': 2}, self.now)['season'], '2026-27')
        self.assertIn('schedule', s.PUBLIC_ACTIONS)
        self.assertIn('matchup', s.PUBLIC_ACTIONS)
        self.assertIn('teams', s.PUBLIC_ACTIONS)
        with patch('app.chat', return_value={'reply': 'OK', 'citations': [], 'model': 'deepseek-flash', 'searched': False}):
            self.assertEqual(s.handle('chat', {'message': 'Hello'}, self.now)['reply'], 'OK')

        from validation import evaluate_props
        prop_rows = [
            dict(id='p1', market='PTS', side='Over', line=20.5, odds=1.80, actual=24,
                 captured='2026-12-21T00:00Z', tip='2026-12-22T00:00Z', final='2026-12-22T03:00Z'),
            dict(id='p2', market='PTS', side='At least', line=20, odds=1.50, actual=19,
                 captured='2026-12-21T00:00Z', tip='2026-12-22T00:00Z', final='2026-12-22T03:00Z'),
            dict(id='p3', market='REB', side='Over', line=10, odds=1.90, actual=10,
                 captured='2026-12-21T00:00Z', tip='2026-12-22T00:00Z', final='2026-12-22T03:00Z'),
        ]
        summary = evaluate_props(prop_rows)
        self.assertEqual(summary['PTS']['n'], 2)
        self.assertEqual(summary['PTS']['hits'], 1)
        self.assertAlmostEqual(summary['PTS']['hit_rate'], 0.5)
        self.assertEqual(summary['REB']['pushes'], 1)
        with self.assertRaises(ValueError):
            evaluate_props([prop_rows[0], prop_rows[0]])
        with self.assertRaises(ValueError):
            evaluate_props([dict(prop_rows[0], captured='2026-12-22T00:00Z')])
