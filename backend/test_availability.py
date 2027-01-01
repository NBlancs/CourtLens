import unittest
from unittest.mock import patch
from datetime import datetime, timezone
import json
import app

class Availability(unittest.TestCase):
    def setUp(self):
        app._MATCHUP_CACHE.clear()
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

    def test_enriched_availability_fields_and_adjusted_strength(self):
        hp = [
            dict(PLAYER_NAME='Home Star', PTS=31, PLAYER_ID=1, MIN=36),
            dict(PLAYER_NAME='Home Guard', PTS=18, PLAYER_ID=3, MIN=32),
        ]
        ap = [
            dict(PLAYER_NAME='Away Star', PTS=25, PLAYER_ID=2, MIN=35),
            dict(PLAYER_NAME='Away Wing', PTS=14, PLAYER_ID=4, MIN=28),
        ]
        doc = dict(tip=self.tip, teams=[
            dict(
                team='BOS',
                published='2026-12-21T17:00:00Z',
                source=self.url,
                starters=['Home Guard'],
                players=[
                    dict(name='Home Star', status='Out', category='rest', reason='Back-to-back load management', lineupRole='Bench'),
                    dict(name='Home Guard', status='Available', category='injury', reason='Cleared from ankle soreness', lineupRole='Starter', minuteLimit='24 min limit'),
                ],
            ),
            dict(
                team='NYK',
                published='2026-12-21T17:00:00Z',
                source=self.url,
                starters=['Away Star'],
                players=[
                    dict(name='Away Star', status='Questionable', category='late_scratch', reason='Game-time decision', lineupRole='Starter'),
                    dict(name='Away Wing', status='Out', category='suspension', reason='League suspension'),
                ],
            ),
        ])
        blocks = [
            dict(type='web_search_tool_result', content=[dict(url=self.url)]),
            dict(type='text', text=json.dumps(doc), citations=[dict(url=self.url)]),
        ]
        base = app.compute_matchup_prediction(self.home, self.away, hp, ap)
        with patch('app.ask', return_value=blocks):
            pred, report = app.availability_prediction(self.home, self.away, hp, ap, self.tip, self.now)
        self.assertIsNotNone(report)
        self.assertEqual(hp[0]['availabilityCategory'], 'rest')
        self.assertEqual(hp[0]['availabilityReason'], 'Back-to-back load management')
        self.assertEqual(hp[1]['lineupRole'], 'Starter')
        self.assertEqual(hp[1]['minuteLimit'], '24 min limit')
        self.assertEqual(ap[1]['availabilityCategory'], 'suspension')
        self.assertEqual(report['baselineHomePct'], base['homeEdgePct'])
        self.assertEqual(report['baselineAwayPct'], base['awayEdgePct'])
        self.assertEqual(report['adjustedHomePct'], pred['homeEdgePct'])
        self.assertEqual(report['adjustedAwayPct'], pred['awayEdgePct'])
        self.assertGreater(report['baselineTop5Pts']['BOS'], report['adjustedTop5Pts']['BOS'])
        self.assertIn('Home Star', report['excludedOut']['BOS'])
        self.assertIn('Away Wing', report['excludedOut']['NYK'])
        self.assertEqual(report['starters']['BOS'], ['Home Guard'])
        self.assertEqual(report['cached'], False)
        self.assertTrue(any(a['category'] == 'rest' and a['player'] == 'Home Star' for a in report['alerts']))

        # Out player listed in starters must fail closed
        bad_doc = json.loads(json.dumps(doc))
        bad_doc['teams'][0]['starters'].append('Home Star')
        bad_blocks = [
            dict(type='web_search_tool_result', content=[dict(url=self.url)]),
            dict(type='text', text=json.dumps(bad_doc), citations=[dict(url=self.url)]),
        ]
        with patch('app.ask', return_value=bad_blocks):
            _, bad_report = app.availability_prediction(self.home, self.away, [dict(p) for p in hp], [dict(p) for p in ap], self.tip, self.now)
        self.assertIsNone(bad_report)

    def test_matchup_cache_reuses_saved_result_and_only_queries_new_games(self):
        blocks = [
            dict(type='web_search_tool_result', content=[dict(url=self.url)]),
            dict(type='text', text=json.dumps(self.doc), citations=[dict(url=self.url)]),
        ]
        with patch('app._prefer_espn', return_value=True), \
             patch('app.espn.matchup_data', return_value=(self.home, self.away, [dict(self.hp[0])], [dict(self.ap[0])])), \
             patch('app.ask', return_value=blocks) as ask:
            first = app.matchup_preview(1, 2, '2026-27', tip=self.tip, now=self.now)
            second = app.matchup_preview(1, 2, '2026-27', tip=self.tip, now=self.now)
            self.assertEqual(ask.call_count, 1)
            self.assertFalse(first['cached'])
            self.assertTrue(second['cached'])
            self.assertTrue(second['availability']['cached'])
            self.assertEqual(first['prediction'], second['prediction'])

            # New upcoming game triggers a fresh lookup
            app.matchup_preview(1, 3, '2026-27', tip=self.tip, now=self.now)
            self.assertEqual(ask.call_count, 2)

            # Explicit refresh bypasses cache
            refreshed = app.matchup_preview(1, 2, '2026-27', tip=self.tip, now=self.now, refresh=True)
            self.assertEqual(ask.call_count, 3)
            self.assertFalse(refreshed['cached'])

    def test_out_players_adjust_quarter_predictions(self):
        base = app.compute_matchup_prediction(self.home, self.away, self.hp, self.ap)
        pred, report = self.check_report()
        self.assertIsNotNone(report)
        self.assertEqual(len(base['quarters']), 4)
        self.assertEqual(len(pred['quarters']), 4)
        self.assertLess(pred['quarters'][0]['homeEdgePct'], base['quarters'][0]['homeEdgePct'])

