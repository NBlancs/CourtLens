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
