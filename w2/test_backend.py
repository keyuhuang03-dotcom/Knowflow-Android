"""Read-only backend acceptance probes. Opt in with a local isolated service."""
import json
import os
import unittest
from http.client import HTTPConnection

PORT = os.environ.get('W2_BACKEND_TEST_PORT')


@unittest.skipUnless(PORT, '待独立真实后端实现并指定 W2_BACKEND_TEST_PORT')
class Backend(unittest.TestCase):
    def request(self, method, path, headers=None):
        conn = HTTPConnection('127.0.0.1',int(PORT),timeout=5)
        try:
            conn.request(method,path,headers=headers or {})
            response = conn.getresponse()
            return response.status,response.read()
        finally:
            conn.close()

    def test_A09_no_session(self):
        status, body = self.request('GET','/api/v1/auth/session')
        self.assertEqual(status,401)
        self.assertEqual(json.loads(body)['error']['code'],'SESSION_INVALID')

    def test_A01_closed_download_and_backup(self):
        for path in ['/uploads/w2-synthetic.png','/api/backup','/_next/image?url=%2Fuploads%2Fw2-synthetic.png&w=64&q=75']:
            with self.subTest(path=path):
                status,_=self.request('GET',path)
                self.assertIn(status,(401,403,404))

    def test_A15_wrong_expected_account(self):
        token=os.environ.get('W2_SYNTHETIC_A_TOKEN')
        if not token:
            self.skipTest('需要独立后端 user-a 的有效测试凭证')
        auth={'Authorization':'Bearer '+token}
        status,body=self.request('GET','/api/v1/auth/session',auth)
        self.assertEqual(status,200)
        self.assertEqual(json.loads(body)['data']['user']['id'],'user-a')
        status,body=self.request('GET','/api/v1/intake-jobs',dict(auth,**{'X-Expected-User-Id':'user-b'}))
        self.assertEqual(status,401)
        self.assertEqual(json.loads(body)['error']['code'],'SESSION_INVALID')


if __name__=='__main__':
    unittest.main(verbosity=2)
