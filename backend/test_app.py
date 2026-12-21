import unittest as u
from unittest.mock import patch,MagicMock
from tempfile import TemporaryDirectory
import app as a, launcher as l
from release import encode, Ed25519PrivateKey
from cryptography.exceptions import InvalidSignature
import json

class Updates(u.TestCase):
    def setUp(self):
        self.key=Ed25519PrivateKey.generate()
        self.data=b'BUILD = 12\n'
    def verify(self,current=2,data=None,key=None):
        bundle=dict(source=encode(data or self.data),signature=encode(self.key.sign(self.data)))
        return l.verify(bundle,(key or self.key).public_key(),current)
    def test_upgrade(self): self.assertEqual(self.verify(),self.data)
    def test_no_replay(self):
        for n in [12,13]:
            with self.assertRaises(ValueError): self.verify(n)
    def test_changed_bytes(self):
        with self.assertRaises(InvalidSignature): self.verify(data=b'BUILD = 14')
    def test_wrong_key(self):
        with self.assertRaises(InvalidSignature): self.verify(key=Ed25519PrivateKey.generate())
    def test_bad_source(self):
        self.data+=b'if'
        with self.assertRaises(SyntaxError): self.verify()
    def test_insecure_url(self):
        with patch.dict(l.os.environ,COURT_FEED='http://example.org'):
            with self.assertRaises(ValueError): l.check()
    def test_restore(self):
        with TemporaryDirectory() as d,patch.object(l,'APP',l.Path(d)/'app.py'),patch.object(l,'OLD',l.Path(d)/'old'):
            l.APP.write_bytes(b'BUILD = 1')
            l.install(self.verify())
            self.assertEqual(l.APP.read_bytes(),self.data)
            l.rollback()
            self.assertEqual(l.APP.read_bytes(),b'BUILD = 1')

class Stats(u.TestCase):
    def setUp(self):
        self.now=a.datetime.fromisoformat('2026-12-21T00:00Z')
        self.args=['A','B','2026-27','2026-12-21T19:00-05:00',self.now]
        self.teams=[dict(TEAM_ID=i,TEAM_NAME=str(i),GP=4,W=3,L=1,PTS=111,REB=45,AST=22,PLUS_MINUS=2) for i in [1,2]]
        self.players=[dict(TEAM_ID=i,PLAYER_ID=m,PLAYER_NAME='Same',GP=3,MIN=m,PTS=8,REB=1,AST=4) for i,m in [(1,9),(2,22),(1,30)]]
    def test_offset(self): self.assertEqual(a.validate(*self.args)-self.now,a.timedelta(hours=24))
    def test_inputs(self):
        for index,value in [(1,'A'),(2,'2026-28'),(3,'2026-12-20T23:00Z'),(3,'2026-12-22'),(3,'2026-12-24T12:00Z')]:
            args=self.args.copy()
            args[index]=value
            with self.assertRaises(ValueError): a.validate(*args)
    def test_order_and_identity(self):
        result=a.snapshot(self.teams,self.players,[2,1])
        self.assertEqual([[p['PLAYER_ID'] for p in x['players']] for x in result],[[22],[30,9]])
        self.assertEqual(result[0]['team']['PTS'],111)
    def test_no_players(self):
        with self.assertRaises(ValueError): a.snapshot(self.teams,[],[1,2])
    def test_no_team(self):
        with self.assertRaises(ValueError): a.snapshot(self.teams,self.players,[1,3])
    def test_no_games(self):
        self.teams[0]['GP']=0
        with self.assertRaises(ValueError): a.snapshot(self.teams,self.players,[1,2])

def blocks(text): return [dict(type='text',text=text)]
class Search(u.TestCase):
    def setUp(self):
        self.url='https://official.nba.com/example'
        self.data=[dict(type='web_search_tool_result',content=[dict(url=self.url)]),
                   dict(type='text',text='Player A out',citations=[dict(url=self.url)])]
    def test_cited(self): self.assertIn(self.url,a.evidence(self.data))
    def test_no_search(self):
        with self.assertRaises(ValueError): a.evidence(self.data[1:])
    def test_fabricated(self):
        self.data[1]['citations'][0]['url']+='fake'
        with self.assertRaises(ValueError): a.evidence(self.data)
    def test_spoof(self):
        for b in [self.data[0]['content'],self.data[1]['citations']]:
            b[0]['url']='https://nba.com.example.org'
        with self.assertRaises(ValueError): a.evidence(self.data)
    def test_wire(self):
        with patch.dict(a.os.environ,DEEPSEEK_API_KEY='dummy'),patch('urllib.request.urlopen') as send:
            response=send.return_value.__enter__.return_value
            response.read.return_value=json.dumps(dict(stop_reason='end_turn',content=self.data))
            self.assertIn(self.url,a.research('A at B'))
            payload=json.loads(send.call_args.args[0].data)
            self.assertEqual(payload['tools'][0]['type'],'deepseek_web_search')
            response.read.return_value='{"stop_reason":"max_tokens"}'
            with self.assertRaises(ValueError): a.ask('test')

class Forecast(u.TestCase):
    def test_pair(self):
        for p in range(1,100):
            line=a.forecast(blocks(json.dumps(dict(home_pct=p,reason='Form'))))
            self.assertIn(f'Home {p}%   •   Away {100-p}%',line)
            self.assertIn('Even' if p==50 else 'Home favored' if p>50 else 'Away favored',line)
    def test_bounds(self):
        for p in [-1,0,100,105,True,'50',55.5]:
            with self.assertRaises(ValueError): a.forecast(blocks(json.dumps(dict(home_pct=p,reason='Form'))))
    def test_invalid(self):
        for text in ['junk','{"home_pct":52,"reason":"99%"}','{"home_pct":52,"reason":""}']:
            with self.assertRaises(ValueError): a.forecast(blocks(text))
    def test_context(self):
        with patch.object(a,'ask',return_value=blocks('{"home_pct":47,"reason":"Rest"}')) as send:
            a.predict('A at B',{'PTS':112},'Jones out')
            for word in ['A at B','112','Jones out']: self.assertIn(word,send.call_args.args[0])
