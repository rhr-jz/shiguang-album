import json
import unittest
from unittest.mock import patch
from app import director as d


def selected():
    return {'version':'shiguang.selection.v1','batch':'123456abcdef','frames':[
        {'id':'P01','shape':'horizontal','color':'#fedcba'},
        {'id':'P02','shape':'square','color':'#034545','month':'2025-05'}]}


class LocalDirector(unittest.TestCase):
    @patch('app.director.http.client.HTTPConnection')
    def test_only_loopback_descriptions(self,connection):
        for provider,port in d.PORTS.items():
            conn=connection.return_value
            resp=conn.getresponse.return_value
            resp.status=200
            content={'title':'晨光','order':['P02','P01'],'reason':'冷暖'}
            listing=({'models':[{'name':'offline'},{'name':'x:cloud'},{'name':'bad','remote_host':'test'}]}
                if provider=='ollama' else {'data':[{'id':'offline'}]})
            resp.read.side_effect=[json.dumps(listing),json.dumps({'choices':[{'message':{'content':json.dumps(content)}}]})]
            data=selected()
            output=d.suggest(provider,'offline','spectrum',data)
            self.assertEqual(connection.call_args.args,('127.0.0.1',port))
            self.assertEqual(conn.request.call_args.args[:2],('POST','/v1/chat/completions'))
            sent=json.loads(conn.request.call_args.args[2])
            self.assertEqual(json.loads(sent['messages'][1]['content'].split('\n')[1]), data['frames'])
            self.assertNotIn('123456abcdef',str(sent))
            self.assertEqual(output,dict(content,batch=data['batch'],version='shiguang.plan.v1'))

    @patch('app.director.http.client.HTTPConnection')
    def test_metadata_rejected_before_connection(self,connection):
        for extra in [{'path':'a'},{'name':'a'},{'note':'a'},{'color':'red;'},{'shape':'note'},
                      {'month':'2026-13'},{'ocr':'example'},{'id':'P02'},{'lat':12}]:
            data=selected()
            data['frames'][0].update(extra)
            with self.assertRaises(ValueError):d.suggest('ollama','offline','spectrum',data)
        with self.assertRaises(ValueError):d.models('other')
        self.assertFalse(connection.called)

    @patch('app.director.http.client.HTTPConnection')
    def test_local_list_blocks_cloud_and_redirect(self,connection):
        resp=connection.return_value.getresponse.return_value
        resp.status=200
        resp.read.return_value=json.dumps({'models':[{'name':'test:cloud'},{'name':'other','remote_host':'example'}]})
        with self.assertRaises(ValueError):d.suggest('ollama','test:cloud','spectrum',selected())
        self.assertEqual(connection.call_count,1)
        resp.status=302
        with self.assertRaises(ValueError):d.models('lmstudio')
        self.assertEqual(connection.call_count,2)

    def test_unknown_actions_and_order(self):
        for extra in [{'order':[]},{'order':['P01','P01']},{'order':['P00']},{'script':'ignored'},{'title':'a'*49}]:
            with self.assertRaises(ValueError):
                d.plan(dict({'title':'a','order':['P01'],'reason':'a'},**extra),selected())
