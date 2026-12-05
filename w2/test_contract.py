import json
import re
import threading
import unittest
import uuid
from http.client import HTTPConnection
from tempfile import TemporaryDirectory

from jsonschema import Draft202012Validator
from contract import ROOT, OPS, SCHEMAS, resolve, check
from mock import PREFIX, server, valid


class Contract(unittest.TestCase):
    def test_definitions_and_examples(self):
        check()
        for _, _, op in OPS.values():
            for resp in op['responses'].values():
                media = resolve(resp).get('content', {}).get('application/json', {})
                if not media:
                    continue
                validator = Draft202012Validator(dict(media['schema'], components={'schemas':SCHEMAS}))
                for example in [media.get('example')] + [v['value'] for v in media.get('examples',{}).values()]:
                    if example is not None:
                        validator.validate(example)

    def test_A16(self):
        for kind, target in [('CREATE_INTAKE','ATTACHMENT'),('RETRY_INTAKE','ATTACHMENT'),
                             ('UPLOAD_ATTACHMENT','INTAKE_JOB')]:
            receipt = dict(operationId=str(uuid.uuid4()),kind=kind,state='COMMITTED',nextAction=None,
                           result=dict(resourceType=target,resourceId='x',path='/api/v1/x'))
            self.assertFalse(valid('OperationView',receipt))


class Loopback(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.srv = server(0,tmp.name)
        self.addCleanup(self.srv.server_close)
        thread = threading.Thread(target=self.srv.serve_forever, kwargs={'poll_interval':0.01})
        thread.start()
        self.addCleanup(thread.join)
        self.addCleanup(self.srv.shutdown)
        self.headers = {}

    def http(self, method, path, headers, payload=None):
        conn = HTTPConnection('127.0.0.1',self.srv.server_port,timeout=4)
        try:
            conn.request(method,path,body=payload,headers=headers)
            r = conn.getresponse()
            self.assertEqual(r.getheader('Cache-Control'),'private, no-store')
            raw = r.read()
            return r.status,dict(r.getheaders()),json.loads(raw) if r.getheader('Content-Type')=='application/json' else raw
        finally:
            conn.close()

    def call(self, op, status, ident='', data=None, key=None, code=None):
        method,path,desc = OPS[op]
        headers = self.headers.copy()
        if key:
            headers['Idempotency-Key'] = key
        payload = None
        if isinstance(data, bytes):
            headers['Content-Type'] = 'multipart/form-data; boundary=w2'
            payload = b'--w2\r\nContent-Disposition: form-data; name="file"; filename="page.png"\r\nContent-Type: image/png\r\n\r\n'+data+b'\r\n--w2--\r\n'
        elif data is not None:
            headers['Content-Type'] = 'application/json'
            payload = json.dumps(data)
        actual,h,body = self.http(method,PREFIX+re.sub(r'{\w+}',ident,path),headers,payload)
        self.assertEqual(actual,status,(op,body))
        response = resolve(desc['responses'][str(status)])
        for name,field in response.get('headers',{}).items():
            if field.get('required'):
                self.assertIn(name,h)
        media = response.get('content',{}).get('application/json')
        if media:
            Draft202012Validator(dict(media['schema'],components={'schemas':SCHEMAS})).validate(body)
        if code:
            self.assertEqual(body['error']['code'],code)
        return h,body.get('data') if isinstance(body,dict) else body

    def login(self,user):
        self.headers = {}
        _,s = self.call('loginAndroid',200,data=dict(username=user,password='fixture-only'))
        self.headers = {'Authorization':'Bearer '+s['accessToken'],'X-Expected-User-Id':user}

    def test_A01_A03_A04_A05_A08_A09_A11_A15_A17(self):
        self.login('user-a')
        identity = self.headers.copy()
        self.call('getSession',200)
        pages = [(ROOT/'fixtures'/f'page-{n}.png').read_bytes() for n in (1,2)]
        ids = []
        for page in pages:
            k = str(uuid.uuid4())
            _,a = self.call('uploadAttachment',201,data=page,key=k)
            ids.append(a['attachmentId'])
            self.assertEqual(a['byteSize'],len(page))
            self.assertEqual(self.call('readAttachment',200,ids[-1])[1],page)
            self.assertEqual(self.call('uploadAttachment',200,data=page,key=k)[1],a)
        self.call('uploadAttachment',409,data=pages[0],key=k,code='IDEMPOTENCY_CONFLICT')
        batch = dict(attachmentIds=ids)
        self.call('createIntake',409,data=batch,key=k,code='IDEMPOTENCY_CONFLICT')
        k = str(uuid.uuid4())
        _,created = self.call('createIntake',202,data=batch,key=k)
        job = created['jobId']
        self.assertEqual(created['attachmentIds'],ids)
        self.assertEqual(self.call('getOperation',200,k)[1]['result']['resourceId'],job)
        self.assertEqual(self.call('createIntake',200,data=batch,key=k)[1]['jobId'],job)
        self.call('createIntake',409,data=dict(attachmentIds=ids[::-1]),key=k,code='IDEMPOTENCY_CONFLICT')
        failed = self.call('getIntakeJob',200,job)[1]
        self.assertEqual(failed['executionMode'],'FIXTURE')
        retry = dict(inputVersion=1,expectedStateVersion=failed['stateVersion'])
        rk = str(uuid.uuid4())
        self.call('retryIntakeJob',202,job,retry,rk)
        self.call('retryIntakeJob',200,job,retry,rk)
        self.call('retryIntakeJob',409,job,retry,str(uuid.uuid4()),code='JOB_STATE_CHANGED')
        self.headers['X-Expected-User-Id']='user-b'
        self.call('createIntake',401,data=batch,key=str(uuid.uuid4()),code='SESSION_INVALID')
        self.login('user-b')
        for op,ident in [('getIntakeJob',job),('getOperation',k),('readAttachment',ids[0])]:
            self.call(op,404,ident,code='RESOURCE_NOT_FOUND')
        self.call('createIntake',404,data=batch,key=str(uuid.uuid4()),code='RESOURCE_NOT_FOUND')
        self.assertEqual(self.call('listIntakeJobs',200)[1]['items'],[])
        self.call('logout',204)
        self.call('getSession',401,code='SESSION_INVALID')
        self.headers=identity
        self.assertEqual(self.call('listIntakeJobs',200)[1]['items'][0]['jobId'],job)

    def test_A02_same_account_reads_ready_fixture(self):
        self.srv.outcome='READY'
        self.login('user-a')
        page=(ROOT/'fixtures/page-1.png').read_bytes()
        _,a=self.call('uploadAttachment',201,data=page,key=str(uuid.uuid4()))
        _,b=self.call('createIntake',202,data=dict(attachmentIds=[a['attachmentId']]),key=str(uuid.uuid4()))
        self.headers={'Origin':self.srv.origin}
        h,_=self.call('loginWeb',200,data=dict(username='user-a',password='fixture-only'))
        self.headers={'Cookie':h['Set-Cookie'].split(';')[0],'X-Expected-User-Id':'user-a'}
        self.assertEqual(self.call('listIntakeJobs',200)[1]['items'][0]['jobId'],b['jobId'])
        detail=self.call('getIntakeJob',200,b['jobId'])[1]
        self.assertEqual(detail['result']['mode'],'FIXTURE')
        self.assertEqual(detail['result']['byteSize'],len(page))

    def test_A13_staging(self):
        self.login('user-a')
        self.srv.staging='WAIT'
        key=self.srv.staging_key
        page=(ROOT/'fixtures/page-1.png').read_bytes()
        h,_=self.call('uploadAttachment',202,data=page,key=key)
        self.assertEqual(h['Location'],PREFIX+'/operations/'+key)
        h,v=self.call('getOperation',200,key)
        self.assertGreater(int(h['Retry-After']),0)
        self.assertEqual(v['nextAction'],'WAIT')
        self.srv.staging='RESEND_SAME_FILE'
        h,v=self.call('getOperation',200,key)
        self.assertNotIn('Retry-After',h)
        self.assertEqual(v['nextAction'],'RESEND_SAME_FILE')
        self.call('uploadAttachment',201,data=page,key=key)
        self.assertEqual(self.call('getOperation',200,key)[1]['state'],'COMMITTED')

    def test_health(self):
        self.assertEqual(self.http('GET','/healthz',{})[2], dict(mode='FIXTURE',database='memory',worker=False))

    def test_web_and_legacy_permissions(self):
        login = dict(username='user-a',password='fixture-only')
        self.call('loginWeb',403,data=login,code='ORIGIN_NOT_ALLOWED')
        self.headers['Origin']=self.srv.origin
        h,_=self.call('loginWeb',200,data=login)
        web={'Cookie':h['Set-Cookie'].split(';')[0],'X-Expected-User-Id':'user-a'}
        self.login('user-a')
        for path,methods in json.loads((ROOT/'legacy.json').read_text()).items():
            for method in methods:
                for creds in ({},web,self.headers):
                    actual,_,_=self.http(method,re.sub(r'\[\w+\]','synthetic',path),creds)
                    self.assertEqual(actual,404)
        self.headers.update(web)
        self.call('getSession',401,code='SESSION_INVALID')
        self.headers=web
        self.call('logout',403,code='ORIGIN_NOT_ALLOWED')
        self.headers['Origin']=self.srv.origin
        self.call('logout',204)

    def test_A10_A12_A18_failure_shapes(self):
        self.login('user-a')
        for status,code in [(429,'RATE_LIMITED'),(503,'UPLOAD_CAPACITY_REACHED'),(413,'FILE_TOO_LARGE')]:
            self.srv.fault='uploadAttachment',status,code
            self.call('uploadAttachment',status,code=code)
        self.srv.fault='retryIntakeJob',409,'ATTACHMENT_NOT_READY'
        self.call('retryIntakeJob',409,'fixture',code='ATTACHMENT_NOT_READY')


if __name__ == '__main__':
    unittest.main(verbosity=2)
