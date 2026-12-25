from pathlib import Path
import tempfile,unittest,json
from unittest.mock import patch
import httpx
import server

class TestSummary(unittest.IsolatedAsyncioTestCase):
 async def test_modes(self):
  with tempfile.TemporaryDirectory() as folder,patch.object(server,'DATA',Path(folder)):
   with server.db() as c:
    c.executescript("""CREATE TABLE question(id INTEGER PRIMARY KEY, bank INTEGER, body TEXT);
    CREATE TABLE attempt(id INTEGER PRIMARY KEY, q INTEGER, choice TEXT, correct INTEGER);
    CREATE TABLE meta(key TEXT PRIMARY KEY,value TEXT);
    INSERT INTO attempt VALUES (1,1,'B',0),(2,1,'A',1),(3,2,'B',0);""")
    for i in range(1,94):
     q=dict(stem='题干'+str(i),page=i,options=['参考选项','其他'],answer='A',explanation='解析'*240,quote='资料')
     c.execute("INSERT INTO question VALUES (?,?,?)",(i,1 if i<93 else 2,json.dumps(q)))
   async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app),base_url='http://127.0.0.1',headers={'X-Tiyu':'local'}) as client:
    async def fake(cfg,messages,**kw):
     self.assertEqual(cfg.model,'fixture')
     self.assertIn('重点对比',messages[1]['content'])
     self.assertNotIn('题干93',messages[1]['content'])
     return '## 复习重点','mock-model'
    with patch.object(server,'chat_messages',side_effect=fake) as mock:
     for mode in ['topics','errors','plan']:
      url='/api/summary/1'
      data=(await client.get(url+'?mode='+mode)).json()
      self.assertEqual(data['count'],2 if mode=='errors' else 92)
      self.assertIsNone(data['saved'])
      mock.reset_mock()
      req=dict(mode=mode,focus='重点对比',config=dict(model='fixture',url='http://localhost:11434/v1'))
      saved=(await client.post(url,json=req)).json()
      self.assertEqual(saved['model'],'mock-model')
      self.assertEqual(mock.await_count,data['calls'])
      self.assertEqual((await client.get(url+'?mode='+mode)).json()['saved'],saved)
     req['mode']='errors'
     self.assertEqual((await client.post('/api/summary/2',json=req)).status_code,422)
     self.assertEqual((await client.get('/api/summary/3?mode=topics')).status_code,404)

 async def test_workspace(self):
  async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app),base_url='http://127.0.0.1',headers={'X-Tiyu':'local'}) as client:
   msg=dict(message='按题型对比',scope='标记题',material='[Q1] 例题',
            history=[dict(role='user',content='分析'),dict(role='assistant',content='上次回答')],
            config=dict(model='fixture',url='http://localhost:11434/v1'))
   with patch.object(server,'chat_messages',return_value=('对比结果','demo')) as mock:
    for intermediate in (False,True):
     res=await client.post('/api/ai/workspace',json=dict(msg,intermediate=intermediate))
     self.assertEqual(res.json(),dict(answer='对比结果',model='demo'))
     cfg,turns=mock.call_args.args
     self.assertEqual(cfg.model,'fixture')
     self.assertEqual(turns[2]['content'],'上次回答')
     self.assertIn('[Q1] 例题',turns[-1]['content'])
     self.assertEqual('分批分析' in turns[0]['content'],intermediate)
    self.assertEqual((await client.post('/api/ai/workspace',json=dict(msg,message=' '))).status_code,422)
    self.assertEqual(mock.await_count,2)
