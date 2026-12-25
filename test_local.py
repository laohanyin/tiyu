"""Run locally with python -m unittest test_local."""
import asyncio
import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import httpx
import server

class Mock(BaseHTTPRequestHandler):
    def do_POST(self):
        req=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        if self.path!='/v1/chat/completions' or self.headers.get('Authorization')!='Bearer sample-key' or req['model'] not in ('fixture','check','disagree'):
            self.send_error(400)
            return
        q=dict(stem='偶数是？',options=['3','4','5','7'],answer='B',page=2,quote='4是偶数')
        text=json.dumps([q,dict(q,page=1),dict(q,quote='伪造的来源'),dict(q,answer='Z')])
        if req['model']!='fixture':
            text=json.dumps([dict(id=0,answer='B' if req['model']=='check' else 'A')])
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(dict(choices=[dict(message=dict(content=text))])).encode())

class TestLocal(unittest.IsolatedAsyncioTestCase):
    async def test_flow(self):
        with tempfile.TemporaryDirectory() as folder:
            old=server.DATA
            try:
                server.DATA=Path(folder)
                import sqlite3
                with server.db() as c:
                    from contextlib import closing
                    with closing(sqlite3.connect(old/'tiyu.db')) as source:
                        for stmt, in source.execute("SELECT sql FROM sqlite_master WHERE sql IS NOT NULL"):
                            c.execute(stmt)
                async with httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app),base_url="http://127.0.0.1") as client:
                    self.assertEqual((await client.get('/api/library')).status_code,403)
                    client.headers['X-Tiyu']='local'
                    self.assertEqual((await client.get('/api/library',headers={'Origin':'https://example.org'})).status_code,403)
                    r=await client.post('/api/prepare',json=dict(mode='local',pages={2:'1. 选择偶数\nA. 2\nB. 4\nC. 5\n答案：AB'}))
                    qs=r.json()['questions']
                    self.assertEqual(qs[0]['answer'],'AB')
                    r=await client.post('/api/banks',data={'bank':json.dumps(dict(name='test',questions=qs))})
                    self.assertEqual(r.json()['id'],1)
                    for choice,ok in [('C',False),('BA',True)]:
                        self.assertEqual((await client.post('/api/answer/1',json={'choice':choice})).json()['correct'],ok)
                    await client.post('/api/star/1')
                    obj=(await client.get('/api/library')).json()
                    self.assertEqual(obj['banks'][0]['rate'],50)
                    self.assertEqual(obj['questions'][0]['star'],1)
                    self.assertEqual(obj['questions'][0]['last'],1)
                    from unittest.mock import patch
                    for host in ('localhost', '127.0.0.1', '[::1]'):
                        url = f'http://{host}:11434/v1'
                        cfg = dict(url=url, model='local-demo')
                        response = httpx.Response(200, request=httpx.Request('POST', url),
                            json={'model':'demo-v2','choices':[{'message':{'content':'**术语**'}}]})
                        with patch.object(httpx.AsyncClient, 'post', return_value=response) as call:
                            reply = await server.ai_chat(server.ChatPayload(q=1, message='解释专业名词', config=cfg))
                            self.assertEqual(call.call_args.args[0], url+'/chat/completions')
                            self.assertEqual(call.call_args.kwargs['headers'], {})
                            self.assertEqual(reply['messages'][-1]['model'], 'demo-v2')
                    self.assertEqual(server.library()['chats']['1'][-1]['model'], 'demo-v2')

            finally:
                server.DATA=old

    async def test_model(self):
        with HTTPServer(('127.0.0.1',0),Mock) as httpd:
            thread=threading.Thread(target=httpd.serve_forever,daemon=True)
            thread.start()
            try:
                cfg=server.Model(url=f'http://127.0.0.1:{httpd.server_port}/v1',model='fixture',key='sample-key')
                self.assertTrue((await server.probe(cfg))['ok'])
                for mode in ('generate','extract'):
                    result=await server.prepare(server.Task(pages={2:'4 是偶数'},mode=mode,config=cfg))
                    self.assertEqual(result['rejected'],3)
                    self.assertEqual(len(result['questions']),1)
                for name,expected in [('check',1),('disagree',0)]:
                    result=await server.prepare(server.Task(pages={2:'4 是偶数'},mode='generate',config=cfg,
                        verifier=name,balanced=True,detail=False,request='测试'))
                    self.assertEqual(len(result['questions']),expected)
            finally:
                await asyncio.to_thread(httpd.shutdown)
                thread.join()

