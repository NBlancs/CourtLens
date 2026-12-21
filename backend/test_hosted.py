import os
import sys
import types
import unittest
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
        self.assertEqual(self.client.post('/stats',json={}).status_code, 401)
        with patch.dict(os.environ, COURTLENS_ACCESS_TOKEN=''):
            self.assertEqual(self.client.post('/stats',json={},headers=self.headers).status_code,503)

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
            first_count = db.execute.call_count
            store.ensure_schema(db)
            self.assertEqual(db.execute.call_count, first_count)

    def test_fail_closed(self):
        with patch.dict(os.environ, DATABASE_URL=''):
            self.assertEqual(self.client.post('/stats',json={},headers=self.headers).status_code,503)
        with patch('main.reserve',return_value=False):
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
