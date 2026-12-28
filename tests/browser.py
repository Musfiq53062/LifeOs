"""Exercise the static release with a simulated transport. No network or personal data."""
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

root = Path('public')
member = dict(user_id='test', is_admin=True, email='owner@example.invalid',
              verified=True, status='approved', requested_at='2026-01-01')
rows, files, errors, backend_calls = {}, {}, [], []
headers = {h['key']: h['value'] for h in json.load(open('vercel.json'))['headers'][0]['headers']}
backend = headers['Content-Security-Policy'].split("connect-src 'self' ")[1].split(';')[0]

def save(item):
    key = item['id']
    if item.get('action') == 'delete':
        del rows[key]
        return 0
    previous = rows.get(key, {}).get('revision')
    assert previous == item.get('revision')
    revision = (previous or 0) + 1
    rows[key] = dict(id=key, revision=revision, record_type=item['type'], fields=item['fields'],
                     title=item['title'], notes=item.get('notes', ''), updated_at=datetime.now(timezone.utc).isoformat(),
                     links=item.get('links', []), completions=item.get('completions', []))
    if item.get('attachment'):
        item['attachment']['version'] = len(files.get(key, [])) + 1
        files.setdefault(key, []).insert(0, item['attachment'])
    if key in files:
        rows[key]['filename'] = files[key][0]['name']
    return revision

def transport(route):
    req = route.request
    url = urlparse(req.url)
    path, query = url.path, parse_qs(url.query)
    if url.hostname == 'localhost':
        asset = root / (path.lstrip('/') or 'index.html')
        if asset.is_file() and asset.resolve().is_relative_to(root.resolve()):
            return route.fulfill(path=str(asset), headers=headers)
        return route.fulfill(status=404)
    assert req.url.startswith(backend + '/')
    backend_calls.append((req.method,path))
    cors = {'Access-Control-Allow-Origin':'http://localhost',
            'Access-Control-Allow-Headers':'apikey, authorization, content-type, prefer',
            'Access-Control-Allow-Methods':'GET,POST,PATCH,PUT,OPTIONS'}
    body = req.post_data_json or {}
    try:
        name = path.split('/')[-1]
        if req.method == 'OPTIONS' or name in ['signup','logout','recover','resend']:
            out = {}
        elif name == 'user':
            out = dict(id=member['user_id'],email=member['email'],email_confirmed_at=member['requested_at'])
        elif name == 'token':
            out = dict(access_token='test',refresh_token='test',user={'email':member['email'],'id':'test'},expires_in=3600)
        elif name in ['access_requests','users']:
            out = [member]
        elif name == 'import_owner_records':
            out = 0
        elif name == 'workspace_feed':
            out = list(rows.values())
        elif name == 'save_workspace_record':
            out = save(body['payload'])
        elif name == 'save_workspace_batch':
            for item in body['items']:
                save(item)
            out = len(body['items'])
        elif name == 'document_versions':
            out = files[query['document_id'][0][3:]]
            if 'version_no' in query:
                out = [x for x in out if x['version']==int(query['version_no'][0][3:])]
            if 'data:content' not in query['select'][0]:
                out = [{k:v for k,v in x.items() if k!='data'} for x in out]
            out = out[int(query.get('offset',[0])[0]):][:int(query.get('limit',[100])[0])]
        else:
            raise AssertionError(path)
        route.fulfill(json=out,headers=cors)
    except Exception as exc:
        errors.append(str(exc))
        route.fulfill(status=400,json={'message':'test error'},headers=cors)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--disable-dev-shm-usage','--disable-gpu'])
    page = browser.new_page(viewport={'width':1380,'height':860})
    page.set_default_timeout(8000)
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:155]) if m.type=='error' else None)
    page.on('dialog',lambda d:d.accept())
    page.route('**/*',transport)
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def fill(name,value):
        page.locator('dialog[open] [name="'+name+'"]').first.fill(value)
    def nav(name):
        if not page.locator('#rail').is_visible():
            click('Menu')
        page.locator('nav').get_by_role('button',name=name,exact=True).click()
    def layout(name):
        dims=page.evaluate('[innerWidth,document.documentElement.scrollWidth]')
        if dims[0]<dims[1]:
            errors.append([name,dims])
    def closed():
        page.locator('dialog[open]').wait_for(state='hidden')
    def shot(name):
        if os.getenv('QA_SHOTS'):
            page.screenshot(path=os.environ['QA_SHOTS']+'/'+name+'.png',full_page=True)
    def see(text):
        page.get_by_text(text,exact=False).first.wait_for()
    try:
        page.goto('http://localhost/')
        see('Public view · Read only')
        assert page.locator('#canvas').count()==0
        assert not backend_calls
        assert page.get_by_role('button',name='Create account').count()==0
        for width in [1380,375,320]:
            page.set_viewport_size({'width':width,'height':810})
            layout('public landing')
        shot('visitor')
        click('Admin sign in')
        see('Administrator access only')
        shot('auth')
        page.fill('[name=email]',member['email'])
        page.fill('[name=password]','example-only-test')
        click('Open workspace')
        page.locator('#canvas').wait_for()
        print('Read-only visitor, no backend requests, admin sign-in',flush=True)
        page.set_viewport_size({'width':1380,'height':860})
        click('＋ Add task')
        fill('title','Review work')
        click('Save')
        closed()
        nav('Tasks')
        click('Bulk edit')
        page.locator('input[name=selectAll]').check()
        page.select_option('[name=setting]','In progress')
        click('Apply changes')
        closed()
        page.locator('#canvas .item').get_by_text('In progress',exact=False).wait_for()
        click('Complete')
        page.get_by_role('button',name='Reopen').wait_for()
        page.reload()
        page.get_by_role('button',name='Reopen').wait_for()
        print('Task, bulk edit, complete and reload',flush=True)
        nav('Overview')
        shot('dark')
        click('Write a note')
        fill('title','Test note')
        fill('notes','**private** body')
        page.locator('dialog[open] [role=status]').filter(has_text='Saved').wait_for()
        click('Close')
        nav('Documents')
        page.locator('#canvas button').first.click()
        page.locator('[name=upload]').set_input_files({'name':'example.txt','mimeType':'text/plain','buffer':b'private version'})
        click('Save')
        closed()
        click('example.txt')
        page.locator('summary').first.click()
        see('private version')
        click('Close')
        closed()
        print('Note autosave, upload and version preview',flush=True)
        nav('Settings')
        click('Edit preferences')
        fill('title','Demo workspace')
        page.select_option('[name=theme]','Light')
        click('Save')
        closed()
        page.locator('html.light').wait_for(state='attached')
        with page.expect_download() as download:
            click('Export JSON')
        backup=json.loads(Path(download.value.path()).read_text())
        assert any(r['type']=='Document' and r['versions'][0]['data'] for r in backup['records'])
        click('Restore backup')
        page.locator('[name=file]').set_input_files({'name':'example.json','mimeType':'application/json','buffer':json.dumps(backup).encode()})
        see('0 to restore')
        click('Cancel')
        nav('Overview')
        shot('light')
        print('Light theme, export and restore preview',flush=True)
        nav('Users')
        see('1 accounts')
        click('Close')
        def save_record(label,title,extra=None):
            click(label)
            fill('title',title)
            for key,value in (extra or {}).items():
                fill(key,value)
            click('Save')
            closed()
        nav('Projects')
        save_record('+ New project','Field notes')
        save_record('+ Milestone','Review first draft')
        nav('Calendar')
        save_record('+ New event','Planning meeting')
        with page.expect_download() as cal:
            click('Export calendar')
        assert 'Planning meeting' in Path(cal.value.path()).read_text()
        nav('Academics')
        save_record('+ Add course','Course A',dict(credits='3',points='3.9'))
        see('3.90')
        save_record('Set targets','Scholarship check',dict(cgpa='3.8',credits='3'))
        see('Both targets met')
        nav('Research')
        save_record('+ Add paper','First paper',dict(year='2025'))
        with page.expect_download() as bib:
            click('Export references')
        assert 'First paper' in Path(bib.value.path()).read_text()
        nav('Career')
        click('Build a CV')
        page.locator('dialog[open] [name=source]').first.check()
        click('Generate draft')
        click('Save CV version')
        closed()
        see('Research intern CV')
        print('Projects, calendar export, scholarship checks, citations, CV generation',flush=True)
        nav('Finance')
        save_record('+ Account','Wallet')
        save_record('+ Account','Savings')
        save_record('+ Income','Deposit',dict(amount='100',category='Income'))
        save_record('+ Expense','Cost',dict(amount='12.96',category='Books'))
        click('Transfer')
        fill('title','Transfer balance')
        fill('amount','15')
        page.locator('[name=destination]').select_option(index=1)
        click('Save')
        closed()
        see('BDT 87.04')
        nav('Notifications')
        click('Reminder settings')
        fill('start','21:00')
        fill('end','07:00')
        click('Save preferences')
        closed()
        nav('Overview')
        click('Ask LifeOS')
        click('Plan today')
        click('Summarize selected records')
        see('Local summary')
        click('Close')
        print('Finance, quiet hours, private planning',flush=True)
        nav('Focus')
        see('Research, career and study in one place')
        see('Ready tasks')
        see('Research pipeline')
        see('Field notes')
        nav('Settings')
        click('Import private profile')
        profile={'format':'lifeos-profile-1','records':[
            {'id':'3ec662a5-bb30-4ef8-92fa-c15e375ae164','type':'Project','title':'Field notes','status':'Active','category':'Research'},
            {'id':'f479d9c1-cc9c-49d3-98f2-d5ec2d0689bd','type':'Task','title':'Private profile task','status':'To do','priority':'High','projectId':'3ec662a5-bb30-4ef8-92fa-c15e375ae164'}
        ]}
        page.locator('[name=file]').set_input_files({'name':'profile.json','mimeType':'application/json','buffer':json.dumps(profile).encode()})
        see('1 new records · 1 existing matches')
        click('Import new records')
        page.locator('#canvas').wait_for()
        nav('Focus')
        see('Private profile task')
        assert sum(r['title']=='Field notes' for r in rows.values())==1
        print('Profile import preview, preserved existing record and focus hub',flush=True)
        for width in [1380,375,320]:
            page.set_viewport_size({'width':width,'height':820})
            for section in 'Focus Tasks Calendar Projects Academics Research Career Finance Notes Documents Analytics Notifications Settings Overview'.split():
                nav(section)
                layout(section)
            if width==375:
                shot('mobile')
        print('42 page layouts',flush=True)
        click('Sign out')
        see('Public view · Read only')
        page.goto('http://localhost/?callback=1#type=signup&access_token=sample&refresh_token=sample&expires_in=3600')
        see('Email verified')
        assert '#' not in page.url
        click('Continue to LifeOS')
        page.locator('#canvas').wait_for()
        click('Sign out')
        see('Public view · Read only')
        page.goto('http://localhost/?callback=2#type=magiclink&access_token=sample&refresh_token=sample&expires_in=3600')
        see('Email verified')
        click('Set a password')
        see('Choose a new password')
        fill_auth=page.locator('form')
        fill_auth.locator('[name=next]').fill('example-only-test')
        fill_auth.locator('[name=repeat]').fill('example-only-test')
        click('Update password')
        see('Password updated')
        click('Sign in')
        see('Administrator access only')
        member.update(status='approved',is_admin=False)
        backend_calls.clear()
        page.fill('[name=email]',member['email'])
        page.fill('[name=password]','example-only-test')
        click('Open workspace')
        see('This account does not have administrator access')
        assert page.locator('#canvas').count()==0
        assert not any(path.endswith(('workspace_feed','import_owner_records','document_versions','save_workspace_record','save_workspace_batch')) for _,path in backend_calls)
        assert page.get_by_role('button',name='Users').count()==0
        print('Verified links, recovery and approved non-admin denied before private data fetch',flush=True)
        assert not errors,errors
        print('Logout passed')
    except Exception:
        print(page.locator('body').inner_text()[-440:],errors,flush=True)
        shot('failed')
        raise
    finally:
        browser.close()
