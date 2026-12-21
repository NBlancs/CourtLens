import unittest
from unittest.mock import patch
from datetime import datetime, timezone
import json
import app

class Availability(unittest.TestCase):
    def setUp(self):
        self.now = datetime(2026,12,21,18,tzinfo=timezone.utc)
        self.tip = '2026-12-21T23:00:00Z'
        self.url = 'https://ak-static.cms.nba.com/referee/injury/Injury-Report.pdf'
        self.home = dict(TEAM_ABBREVIATION='BOS', TEAM_NAME='Boston')
        self.away = dict(TEAM_ABBREVIATION='NYK', TEAM_NAME='New York')
        self.hp = [dict(PLAYER_NAME='Home Star', PTS=31, PLAYER_ID=1)]
        self.ap = [dict(PLAYER_NAME='Away Star', PTS=25, PLAYER_ID=2)]
        self.doc = dict(tip=self.tip, teams=[
            dict(team='BOS', published='2026-12-21T17:00:00Z', source=self.url,
                 players=[dict(name='Home Star', status='Out')]),
            dict(team='NYK', published='2026-12-21T17:00:00Z', source=self.url,
                 players=[dict(name='Away Star', status='Questionable')])])

    def check_report(self):
        blocks = [dict(type='web_search_tool_result',content=[dict(url=self.url)]),
                  dict(type='text',text=json.dumps(self.doc),citations=[dict(url=self.url)])]
        with patch('app.ask',return_value=blocks) as ask:
            result = app.availability_prediction(self.home,self.away,self.hp,self.ap,self.tip,self.now)
            self.assertTrue(ask.call_args.kwargs['search'])
            return result

    def test_out_only_changes_depth(self):
        base = app.compute_matchup_prediction(self.home,self.away,self.hp,self.ap)
        pred, report = self.check_report()
        self.assertLess(pred['homeEdgePct'],base['homeEdgePct'])
        self.assertEqual(pred['homeEdgePct']+pred['awayEdgePct'],100)
        self.assertEqual(self.hp[0]['availability'],'Out')
        self.assertEqual(self.ap[0]['availability'],'Questionable')
        self.assertEqual(report['sources'],[self.url])
        self.assertEqual(report['baselineHomePct'],base['homeEdgePct'])

    def test_missing_stale_conflicting_or_wrong_game_is_not_evidence(self):
        for change in [dict(source='https://fake.nba.com.evil.org/'),dict(team='BOS'),
                       dict(published='2026-12-20T10:00:00Z'),
                       dict(players=[dict(name='Home Star',status='Out')]),
                       dict(players=[dict(name='Away Star',status=s) for s in ('Out','Available')])]:
            orig=self.doc['teams'][1]
            self.doc['teams'][1]={**orig,**change}
            self.assertIsNone(self.check_report()[1])
            self.assertNotIn('availability',self.hp[0])
            self.doc['teams'][1]=orig
        self.doc['tip']='2026-12-22T23:00:00Z'
        self.assertIsNone(self.check_report()[1])
        self.doc['teams'].pop()
        self.doc['tip']=self.tip
        self.assertIsNone(self.check_report()[1])

    def test_unavailable_provider_keeps_baseline(self):
        with patch('app.ask',side_effect=TimeoutError):
            pred, report=app.availability_prediction(self.home,self.away,self.hp,self.ap,self.tip,self.now)
        self.assertIsNone(report)
        self.assertEqual(pred,app.compute_matchup_prediction(self.home,self.away,self.hp,self.ap))

    def test_matchup_route_passes_tip_and_returns_both_rosters(self):
        import service
        with patch('app._prefer_espn',return_value=True), patch('app.espn.matchup_data',
                return_value=(self.home,self.away,self.hp,self.ap)), patch('app.availability_prediction',
                return_value=({},None)) as predict:
            preview = service.handle('matchup',dict(home_id=1,away_id=2,tip=self.tip),self.now)
            self.assertEqual(predict.call_args.args[-2:],(self.tip,self.now))
            self.assertEqual(preview['away']['players'],self.ap)

    def test_malformed_provider_response_preserves_stats(self):
        with patch('app.ask',return_value=[None]):
            _,report=app.availability_prediction(self.home,self.away,self.hp,self.ap,self.tip,self.now)
        self.assertIsNone(report)
