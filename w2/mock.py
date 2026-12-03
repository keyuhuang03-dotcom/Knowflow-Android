"""Loopback-only, synthetic fixture server. All resources disappear on restart."""
import argparse
import hashlib
import json
import re
import secrets
import tempfile
import uuid
from datetime import datetime, timedelta, timezone
from email import policy
from email.parser import BytesParser
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import urlsplit, parse_qs

from contract import OPS, ROOT, SCHEMAS, resolve
from jsonschema import Draft202012Validator

PREFIX = '/api/v1'
COOKIE = 'knowflow_v1_session'


def now(delta=0):
    return (datetime.now(timezone.utc) + timedelta(seconds=delta)).isoformat().replace('+00:00', 'Z')


def valid(name, value):
    schema = dict(SCHEMAS[name], components={'schemas': SCHEMAS})
    return Draft202012Validator(schema).is_valid(value)


class Failure(Exception):
    def __init__(self, status, code):
        self.status, self.code = status, code


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, body=None, headers=None):
        binary = isinstance(body, bytes)
        payload = body if binary else b'' if body is None else json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Cache-Control', 'private, no-store')
        if body is not None:
            self.send_header('Content-Type', 'image/png' if binary else 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(payload)

    def body(self):
        length = self.headers.get('Content-Length', '')
        if not length.isdecimal():
            raise Failure(400, 'INVALID_REQUEST')
        if int(length) > 2**20:
            raise Failure(413, 'REQUEST_TOO_LARGE')
        return self.rfile.read(int(length))

    def fields(self, schema):
        if self.headers.get_content_type() != 'application/json':
            raise Failure(415, 'UNSUPPORTED_MEDIA_TYPE')
        value = json.loads(self.body())
        if schema == 'CreateIntakeRequest' and isinstance(value, dict) and isinstance(value.get('attachmentIds'), list) and len(value['attachmentIds']) > 6:
            raise Failure(413, 'BATCH_LIMIT_EXCEEDED')
        if not valid(schema, value):
            raise Failure(400, 'INVALID_REQUEST')
        return value

    def upload(self):
        if self.headers.get_content_type() != 'multipart/form-data':
            raise Failure(415, 'UNSUPPORTED_MEDIA_TYPE')
        msg = BytesParser(policy=policy.default).parsebytes(
            b'Content-Type: ' + self.headers['Content-Type'].encode() + b'\r\n\r\n' + self.body())
        parts = list(msg.iter_parts())
        if len(parts) != 1 or parts[0].get_param('name', header='content-disposition') != 'file':
            raise Failure(400, 'INVALID_REQUEST')
        data = parts[0].get_payload(decode=True)
        if data not in self.server.images:
            raise Failure(422, 'INVALID_IMAGE')
        return data

    def handle_api(self, op, ident):
        srv = self.server
        if srv.fault and srv.fault[0] == op and op.startswith('login'):
            raise Failure(*srv.fault[1:])
        cookie = SimpleCookie()
        cookie.load(self.headers.get('Cookie', ''))
        bearer = self.headers.get('Authorization')
        web = COOKIE in cookie
        origin = self.headers.get('Origin')
        if op in ('loginWeb', 'loginAndroid'):
            if (op == 'loginWeb' and origin != srv.origin) or (op == 'loginAndroid' and (origin or web)):
                raise Failure(403, 'ORIGIN_NOT_ALLOWED')
            fields = self.fields('LoginRequest')
            user = fields['username']
            if user not in srv.accounts or fields['password'] != 'fixture-only':
                raise Failure(401, 'INVALID_CREDENTIALS')
            token = secrets.token_urlsafe(32)
            view = dict(user=dict(id=user, name=user), expiresAt=now(3600))
            srv.sessions[token] = (view, op == 'loginWeb')
            if op == 'loginWeb':
                return self.reply(200, dict(data=view), {'Set-Cookie':f'{COOKIE}={token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=3600'})
            return self.reply(200, dict(data=dict(view, accessToken=token, tokenType='Bearer')))
        token = cookie[COOKIE].value if web else (bearer or '').removeprefix('Bearer ')
        session = srv.sessions.get(token)
        if (web and bearer is not None or not session or session[1] != web or
            (not web and bearer != 'Bearer '+token) or session[0]['expiresAt'] <= now()):
            raise Failure(401, 'SESSION_INVALID')
        view = session[0]
        user = view['user']['id']
        if op != 'getSession' and self.headers.get('X-Expected-User-Id') != user:
            raise Failure(401, 'SESSION_INVALID')
        if web and self.command != 'GET' and origin != srv.origin:
            raise Failure(403, 'ORIGIN_NOT_ALLOWED')
        if srv.fault and srv.fault[0] == op:
            raise Failure(*srv.fault[1:])
        if op == 'getSession':
            return self.reply(200, dict(data=view))
        if op == 'logout':
            del srv.sessions[token]
            return self.reply(204, headers={'Set-Cookie':f'{COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'} if web else {})
        # Faults are selected by the harness operator, never by a public API field.

        files, jobs, receipts = srv.accounts[user]
        if op == 'readAttachment':
            if ident not in files:
                raise Failure(404, 'RESOURCE_NOT_FOUND')
            return self.reply(200, files[ident].read_bytes(), {'X-Content-Type-Options':'nosniff'})
        if op == 'getOperation':
            if ident == srv.staging_key and user == 'user-a' and srv.staging:
                action = srv.staging
                result = dict(operationId=ident,kind='UPLOAD_ATTACHMENT',state='STAGING',nextAction=action,result=None)
                return self.reply(200,dict(data=result),{'Retry-After':'2'} if action=='WAIT' else {})
            if ident not in receipts:
                raise Failure(404, 'RESOURCE_NOT_FOUND')
            return self.reply(200, dict(data=receipts[ident][1]))
        if op == 'listIntakeJobs':
            query = parse_qs(urlsplit(self.path).query, keep_blank_values=True)
            limit = query.get('limit', ['20'])[0]
            if not limit.isdecimal() or not 1 <= int(limit) <= 50:
                raise Failure(400, 'INVALID_REQUEST')
            ordered = sorted(jobs.values(), key=lambda j:(j['createdAt'],j['batchId']), reverse=True)
            if 'cursor' in query:
                ids = [j['batchId'] for j in ordered]
                if query['cursor'][0] not in ids:
                    raise Failure(400, 'INVALID_CURSOR')
                ordered = ordered[ids.index(query['cursor'][0])+1:]
            page = ordered[:int(limit)]
            keys = SCHEMAS['IntakeJobSummary']['properties']
            return self.reply(200, dict(data=dict(items=[{k:j[k] for k in keys} for j in page],
                        nextCursor=page[-1]['batchId'] if len(ordered)>len(page) else None)))
        if op == 'getIntakeJob':
            if ident not in jobs:
                raise Failure(404, 'RESOURCE_NOT_FOUND')
            return self.reply(200, dict(data=jobs[ident]))
        key = self.headers.get('Idempotency-Key','')
        if not valid('OperationId',key):
            raise Failure(400, 'INVALID_IDEMPOTENCY_KEY')
        upload = op == 'uploadAttachment'
        create = op == 'createIntake'
        data = self.upload() if upload else self.fields('CreateIntakeRequest' if create else 'RetryIntakeRequest')
        if key == srv.staging_key and user == 'user-a' and srv.staging and (not upload or data != (ROOT/'fixtures/page-1.png').read_bytes()):
            raise Failure(409,'IDEMPOTENCY_CONFLICT')
        if upload and key == srv.staging_key and user == 'user-a' and srv.staging == 'WAIT':
            result = dict(operationId=key,kind='UPLOAD_ATTACHMENT',state='STAGING',nextAction='WAIT',result=None)
            return self.reply(202,dict(data=result),{'Retry-After':'2','Location':f'{PREFIX}/operations/{key}'})
        if upload and key == srv.staging_key and user == 'user-a' and srv.staging == 'RESEND_SAME_FILE':
            if data != (ROOT/'fixtures/page-1.png').read_bytes():
                raise Failure(409,'IDEMPOTENCY_CONFLICT')
            srv.staging = None
        signature = (op, ident, hashlib.sha256(data).digest() if upload else data)
        replay = key in receipts
        if replay:
            old, receipt = receipts[key]
            if signature != old:
                raise Failure(409, 'IDEMPOTENCY_CONFLICT')
            resource = receipt['result']['resourceId']
        else:
            resource = uuid.uuid4().hex if upload or create else ident
        if upload:
            path = f'{PREFIX}/attachments/{resource}/content'
            if not replay:
                files[resource] = srv.storage / resource
                files[resource].write_bytes(data)
            result = dict(attachmentId=resource,state='READY',contentPath=path,byteSize=len(data),mediaType='image/png')
        else:
            path = f'{PREFIX}/intake-jobs/{resource}'
            if create and not replay:
                if any(i not in files for i in data['attachmentIds']):
                    raise Failure(404, 'RESOURCE_NOT_FOUND')
                stamp = now()
                jobs[resource] = dict(jobId=resource,batchId=uuid.uuid4().hex,executionMode='FIXTURE',
                    inputVersion=1,stateVersion=1,createdAt=stamp,updatedAt=stamp,completedAt=None,
                    attachmentIds=data['attachmentIds'],attempts=0,maxAttempts=3,status='QUEUED',
                    pollAfterMs=2000,canRetry=False,result=None,error=None)
            if resource not in jobs:
                raise Failure(404, 'RESOURCE_NOT_FOUND')
            job = jobs[resource]
            if not create and not replay:
                if job['status']!='FAILED' or job['stateVersion']!=data['expectedStateVersion']:
                    raise Failure(409, 'JOB_STATE_CHANGED')
                job.update(status='QUEUED',stateVersion=job['stateVersion']+1,updatedAt=now(),attempts=0,
                           error=None,pollAfterMs=2000,canRetry=False)
            result = {k:job[k] for k in SCHEMAS['CreateIntakeView']['properties']} if create else job.copy()
        if not replay:
            kind = 'UPLOAD_ATTACHMENT' if upload else 'CREATE_INTAKE' if create else 'RETRY_INTAKE'
            receipts[key] = signature, dict(operationId=key,kind=kind,state='COMMITTED',nextAction=None,
                result=dict(resourceType='ATTACHMENT' if upload else 'INTAKE_JOB',resourceId=resource,path=path))
        self.reply(200 if replay else 201 if upload else 202,dict(data=result),{'Location':path})
        if create and not replay and srv.outcome == 'READY':
            job.update(status='READY',stateVersion=3,attempts=1,completedAt=now(),updatedAt=now(),
                       pollAfterMs=None,result=dict(schemaVersion=1,inputVersion=1,mode='FIXTURE',
                       verifiedPages=len(data['attachmentIds']),byteSize=sum(files[i].stat().st_size for i in data['attachmentIds'])))
        elif create and not replay:
            job.update(status='FAILED',stateVersion=3,attempts=1,error=dict(code='WORKER_INTERRUPTED',
                       message='Synthetic retry fixture'),pollAfterMs=None,canRetry=True,updatedAt=now())

    def dispatch(self):
        path = urlsplit(self.path).path
        if self.command == 'GET' and path == '/w2-check':
            page = (ROOT / 'web-check.html').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Cache-Control', 'private, no-store')
            self.send_header('Content-Length', str(len(page)))
            self.end_headers()
            self.wfile.write(page)
            return
        if self.command == 'GET' and path == '/healthz':
            return self.reply(200,dict(mode='FIXTURE',database='memory',worker=False))
        try:
            for op,(method,pattern,_) in OPS.items():
                match = re.fullmatch(PREFIX+re.sub(r'{\w+}',r'([^/]+)',pattern),path)
                if match and method == self.command:
                    return self.handle_api(op, next(iter(match.groups()), None))
            raise Failure(404,'RESOURCE_NOT_FOUND')
        except (ValueError, UnicodeError):
            self.reply(400,dict(error=dict(code='INVALID_REQUEST',message='Invalid input',requestId=uuid.uuid4().hex)))
        except Failure as exc:
            self.reply(exc.status,dict(error=dict(code=exc.code,message=exc.code,requestId=uuid.uuid4().hex)),
                       {'Retry-After':'2'} if exc.status==429 else {})

    do_GET = do_POST = do_DELETE = do_PUT = do_PATCH = dispatch


def server(port, directory, fault=None):
    srv = HTTPServer(('127.0.0.1',port),Handler)
    srv.origin = f'http://127.0.0.1:{srv.server_port}'
    srv.storage = Path(directory)
    srv.sessions = {}
    srv.accounts = {u:({}, {}, {}) for u in ('user-a','user-b')}
    srv.images = [p.read_bytes() for p in (ROOT/'fixtures').glob('*.png')]
    srv.outcome = "FAILED"
    srv.staging = None
    srv.staging_key = '6f79bc32-33b1-413d-9a6c-e92470995001'
    srv.fault = fault
    return srv


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--port',type=int,default=18765)
    parser.add_argument('--fault',help='operationId:status:code')
    parser.add_argument('--staging', choices=['WAIT','RESEND_SAME_FILE'])
    parser.add_argument('--outcome',choices=['READY','FAILED'],default='FAILED')
    args = parser.parse_args()
    fault = None
    if args.fault:
        op,status,code = args.fault.split(':')
        media = resolve(OPS[op][2]['responses'][status])['content']['application/json']
        if code not in media['schema']['properties']['error']['properties']['code']['enum']:
            parser.error('undeclared error')
        fault = op,int(status),code
    with tempfile.TemporaryDirectory(prefix='knowflow-w2-') as directory, server(args.port,directory,fault) as srv:
        srv.outcome = args.outcome
        srv.staging = args.staging
        print(srv.origin,flush=True)
        srv.serve_forever()
