"""Exercise the static release with a simulated transport. No network or personal data."""
import json
import os
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright

root = Path('public')
member = dict(user_id='test', is_admin=True, email='owner@example.invalid',
              verified=True, status='approved', requested_at='2026-01-01')
rows, files, errors, backend_calls = {}, {}, [], []
forced_access_error = {"status":None}
simulate_revision_change = False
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
    if path.endswith('/access_requests') and req.method=='GET' and forced_access_error['status']:
        return route.fulfill(status=forced_access_error['status'],body='Synthetic access response',headers=cors)
    try:
        name = path.split('/')[-1]
        if req.method == 'OPTIONS' or name in ['signup','logout','recover','resend']:
            out = {}
        elif name == 'user':
            out = dict(id=member['user_id'],email=member['email'],email_confirmed_at=member['requested_at'])
        elif name == 'token':
            out = dict(access_token='test',refresh_token='test',user={'email':member['email'],'id':member['user_id']},expires_in=3600)
        elif name in ['access_requests','users']:
            out = [member]
        elif name == 'import_owner_records':
            out = 0
        elif name == 'workspace_feed':
            offset=int(query.get('offset',[0])[0])
            limit=int(query.get('limit',[100])[0])
            out = list(rows.values())[offset:offset+limit]
            if simulate_revision_change and out and query.get('select')==['id,revision']:
                out[0]={**out[0],'revision':out[0]['revision']+1}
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
    page.on('console',lambda m:errors.append(m.text[:155]) if m.type=='error' and not (forced_access_error['status'] and 'Failed to load resource' in m.text) else None)
    def accept_dialog(dialog):
        dialog.accept()
    page.on('dialog',accept_dialog)
    page.route('**/*',transport)
    def click(name):
        page.get_by_role('button',name=name,exact=True).first.click()
    def fill(name,value):
        page.locator('dialog[open] [name="'+name+'"]').first.fill(value)
    def nav(name):
        page.locator('#canvas').wait_for(state='visible')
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
        page.get_by_role('tab',name='Verify',exact=False).click();see('No verified results')
        page.get_by_role('tab',name='Verify',exact=False).press('End');see('No publication claim')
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
        assert page.locator('.week-strip button').count()==7
        page.locator('.day-button').nth(1).click()
        click('＋ Add task')
        tomorrow=page.locator('dialog[open] [name=date]').input_value()
        fill('title','Unsaved task')
        page.remove_listener('dialog',accept_dialog)
        page.once('dialog',lambda d:d.dismiss())
        page.keyboard.press('Escape')
        assert page.locator('dialog[open] [name=title]').input_value()=='Unsaved task'
        page.on('dialog',accept_dialog)
        click('Cancel')
        assert not rows
        page.keyboard.press('n')
        assert page.locator('dialog[open] [name=date]').input_value()==tomorrow
        click('Cancel')
        page.locator('.day-button').first.click()
        click('＋ Add task')
        today=page.locator('dialog[open] [name=date]').input_value()
        assert (datetime.fromisoformat(tomorrow)-datetime.fromisoformat(today))==timedelta(days=1)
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
        click('Export encrypted backup')
        fill('passphrase','synthetic test phrase')
        fill('confirmation','mistyped synthetic phrase')
        click('Create encrypted backup')
        see('The passphrases do not match.')
        fill('confirmation','synthetic test phrase')
        simulate_revision_change=True
        click('Create encrypted backup')
        see('Workspace changed during export')
        assert page.locator('dialog[open] [name=passphrase]').input_value()==''
        simulate_revision_change=False
        fill('passphrase','synthetic test phrase')
        fill('confirmation','synthetic test phrase')
        with page.expect_download() as download:
            click('Create encrypted backup')
        backup_text=Path(download.value.path()).read_text()
        backup=json.loads(backup_text)
        assert backup['format']=='lifeos-encrypted-backup'
        assert 'private version' not in backup_text and 'synthetic test phrase' not in backup_text and 'example.txt' not in backup_text
        # Simulate a missing synthetic document, never a real database deletion.
        doc_key=next(k for k,v in rows.items() if v['record_type']=='Document')
        expected_data=files[doc_key][0]['data']
        rows.pop(doc_key)
        files.pop(doc_key)
        page.reload()
        nav('Settings')
        click('Restore backup')
        page.locator('[name=file]').set_input_files({'name':'example.lifeos.json','mimeType':'application/json','buffer':backup_text.encode()})
        see('Encrypted backup selected')
        fill('passphrase','incorrect synthetic phrase')
        click('Unlock backup')
        see('Unable to unlock backup')
        assert page.get_by_role('button',name='Restore missing records').is_disabled()
        fill('passphrase','synthetic test phrase')
        click('Unlock backup')
        see('1 to restore')
        click('Restore missing records')
        page.locator('#canvas').wait_for()
        nav('Documents')
        see('example.txt')
        assert files[doc_key][0]['data']==expected_data
        nav('Settings')
        click('Restore backup')
        page.locator('[name=file]').set_input_files({'name':'example.lifeos.json','mimeType':'application/json','buffer':backup_text.encode()})
        fill('passphrase','synthetic test phrase')
        click('Unlock backup')
        see('0 to restore')
        assert page.get_by_role('button',name='Restore missing records').is_disabled()
        click('Cancel')
        nav('Overview')
        shot('light')
        print('Encrypted backup, mismatch/wrong-key rejection, additive document restore, repeat-safe preview',flush=True)
        click('＋ Add task')
        fill('title','Daily practice')
        page.select_option('[name=repeat]','Daily')
        click('Save')
        closed()
        click('Complete Daily practice')
        see('2 of 2 tasks complete')
        page.reload()
        see('2 of 2 tasks complete')
        page.locator('.day-button').nth(1).click()
        page.get_by_role('button',name='Complete Daily practice',exact=True).wait_for()
        page.locator('.day-button').first.click()
        click('Account settings')
        see('Email verified')
        see('Signed-in account')
        nav('Analytics')
        see('Workspace records')
        assert page.locator('.inventory .pill').inner_text()==str(len(rows))+' total'
        print('Week plans, recurrence persistence, inventory, account status',flush=True)
        nav('Users')
        see('1 account · Administrator-only private workspace')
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
        nav('Overview')
        see('Suggested next steps')
        click('Plan a task')
        assert page.locator('dialog[open] [name=projectId] option:checked').inner_text()=='Field notes'
        click('Cancel')
        nav('Projects')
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
        # Research records and evidence are stored in the authenticated backend, not demo constants.
        click('Paper Manager')
        paper_card=page.locator('article').filter(has_text='First paper')
        paper_card.get_by_role('button',name='Edit',exact=True).click()
        fill('venue','Example Conference')
        page.locator('dialog[open] [name=status]').select_option('Accepted')
        click('Save');closed()
        paper_card.get_by_role('button',name='Register evidence',exact=True).click()
        page.locator('dialog[open] [name=sourceType]').select_option('Owner confirmation')
        fill('authorship','First author')
        click('Save');closed()
        click('Add paper');fill('title','Unverified accepted paper');fill('venue','Example Conference')
        page.locator('dialog[open] [name=status]').select_option('Accepted');click('Save');closed()
        lookup=page.get_by_label('Search Research',exact=True)
        lookup.fill('first example')
        assert page.locator('[data-study-row]:visible').count()==1
        page.get_by_label('Filter by status').select_option(label='Accepted')
        lookup.fill('absent')
        see('No matches. Try a different search or status.')
        click('Clear filters')
        assert page.locator('[data-study-row]:visible').count()==2
        shot('research')
        click('Dashboard')
        assert page.locator('.research-stats section').filter(has_text='Accepted papers').locator('.research-figure').inner_text()=='01'
        assert page.locator('.research-stats section').filter(has_text='Example Conference').locator('.research-figure').inner_text()=='01'
        see('Owner-confirmed (not independently verified)')
        click('Dataset Registry');click('Add dataset');fill('title','Example published dataset');fill('version','1');fill('license','CC BY 4.0');fill('url','https://example.org/dataset');click('Save');closed()
        lookup.fill('published dataset')
        assert page.locator('[data-study-row]:visible').count()==1
        click('Paper Manager')
        assert lookup.input_value()==''
        click('Dataset Registry')
        assert lookup.input_value()=='published dataset'
        click('Clear filters')
        page.locator('article').filter(has_text='Example published dataset').get_by_role('button',name='Register evidence',exact=True).click()
        fill('doi','10.1234/example');fill('publicationDate','2025-01-01');fill('recordCount','100');fill('variableCount','3')
        click('Save');closed();click('Dashboard')
        assert page.locator('.research-stats section').filter(has_text='Published datasets').locator('.research-figure').inner_text()=='01'
        see('Published 2025-01-01')
        click('Literature Library');click('New literature');fill('title','Reviewed reference')
        page.locator('dialog[open] [name=status]').select_option('Reviewed');fill('researchGap','An untested assumption.');click('Save');closed();see('Reviewed reference')
        click('Research Planner');click('New research task');fill('title','Research question one')
        page.locator('dialog[open] [name=status]').select_option('To do');page.locator('dialog[open] [name=priority]').select_option('High');page.locator('dialog[open] [name=stage]').select_option('Methodology');fill('researchQuestion','Can the method generalize?');fill('hypothesis','A testable difference');click('Save');closed();see('Research question one')
        click('Experiment Tracker');click('Add experiment');fill('title','Example experiment');click('Save');closed()
        experiment_id=next(k for k,v in rows.items() if v['title']=='Example experiment')
        click('New experiment run');fill('title','Planned run');page.locator('dialog[open] [name=status]').select_option('Planned');page.locator('dialog[open] [name=scope]').select_option('Development');fill('seed','42');page.locator(f'dialog[open] input[name=linked][value="{experiment_id}"]').check();click('Save');closed();see('Planned run')
        click('Results Manager');click('New result');fill('title','Recorded test metric');page.locator('dialog[open] [name=status]').select_option('Preliminary');page.locator('dialog[open] [name=scope]').select_option('Development');fill('metric','F1');fill('value','0.8');fill('split','Validation');fill('measuredOn','2025-01-01');page.locator(f'dialog[open] input[name=linked][value="{experiment_id}"]').check();click('Save');closed();see('Recorded test metric')
        click('Manuscript Manager');click('New manuscript');fill('title','Draft manuscript');page.locator('dialog[open] [name=status]').select_option('Draft');fill('latexDraft',r'\section{Methods} Synthetic test.')
        paper_id=next(k for k,v in rows.items() if v['title']=='First paper')
        page.locator(f'dialog[open] input[name=linked][value="{paper_id}"]').check();click('Save');closed();see('Draft manuscript')
        with page.expect_download() as latex:
            click('Download LaTeX draft')
        assert 'Synthetic test' in Path(latex.value.path()).read_text()
        with page.expect_download() as refs:
            click('Download linked BibTeX')
        assert 'First paper' in Path(refs.value.path()).read_text()
        click('Evidence Registry');see('Evidence · First paper');see('Evidence · Example published dataset')
        click('Research Analytics');see('Evidence coverage')
        page.reload();nav('Research');click('Dashboard');see('Confirmed evidence-backed inventory')
        assert page.locator('.research-stats section').filter(has_text='Accepted papers').locator('.research-figure').inner_text()=='01'
        assert page.locator('.research-stats section').filter(has_text='Published datasets').locator('.research-figure').inner_text()=='01'
        print('Research Mission Control: evidence, inventory, plans, runs, results, manuscript exports, reload',flush=True)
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
        nav('Overview')
        click('Search workspace')
        assert page.locator('#matches button').count()>40
        page.locator('#modal input').fill('expense books')
        page.keyboard.press('ArrowDown')
        page.keyboard.press('Enter')
        page.locator('details.located[open]').wait_for()
        assert 'Cost' in page.locator('details.located').inner_text()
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
        click('Completion history');see('Completed · Review work')
        click('Inbox');click('Capture item');fill('title','Captured workflow task');fill('body','A reviewed action');click('Save');closed()
        page.locator('article').filter(has_text='Captured workflow task').get_by_role('button',name='Convert to Task',exact=True).click();click('Save');closed();see('Converted')
        assert sum(r['title']=='Captured workflow task' and r['record_type']=='Task' for r in rows.values())==1
        click('Today');click('Set capacity');fill('minutes','180');click('Save');closed();see('180 min capacity')
        page.locator('article').filter(has_text='Research question one').get_by_role('button',name='Plan linked work',exact=True).click();fill('planned','35');click('Save');closed();see('35 min planned')
        click('Include calendar snapshots');see('No saved timed calendar snapshot covers this date.');click('Exclude calendar snapshots')
        click('Reminder rules');click('New reminder rule');fill('title','Private fixture reminder')
        target=next(k for k,v in rows.items() if v['record_type']=='Task' and v['title']=='Captured workflow task')
        page.locator('dialog[open] [name=link]').select_option(target);click('Save');closed();see('Private fixture reminder')
        with page.expect_download() as reminders:
            click('Export calendar alarms')
        alarm_text=Path(reminders.value.path()).read_text();assert 'BEGIN:VALARM' in alarm_text and 'Captured workflow task' not in alarm_text
        nav('Notifications');see('Scheduled reminder rules');see('Private fixture reminder')
        nav('Academics');click('+ Add transcript');fill('title','Owner-confirmed fixture CGPA');fill('institution','Example University');fill('program','Example degree');fill('asOf','2025-01-01');fill('cgpa','3.8');fill('scale','4')
        page.locator('dialog[open] [name=verification]').select_option('Owner confirmed');fill('confirmedOn','2025-01-01');click('Save');closed();see('Owner-confirmed fixture CGPA');see('3.8 / 4')
        nav('Integrations');see('Integration control center');click('Import .ics snapshot');fill('source','Synthetic calendar');fill('start','2025-01-01');fill('end','2025-01-07')
        ics='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nBEGIN:VEVENT\r\nUID:fixture-event\r\nSUMMARY:Read-only source event\r\nDTSTART:20250102T090000Z\r\nDTEND:20250102T100000Z\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n'
        page.locator('dialog[open] [name=file]').set_input_files({'name':'fixture.ics','mimeType':'text/calendar','buffer':ics.encode()})
        click('Preview calendar');see('Private import preview');see('Read-only source event');click('Save this private snapshot');closed();see('Calendar snapshot · Synthetic calendar')
        assert not any(r['record_type']=='Event' and r['title']=='Read-only source event' for r in rows.values())
        nav('Notes');see('Knowledge vault');
        print('Execution inbox, atomic conversion, task completion history, capacity, calendar alarms, transcript, private integration preview, knowledge vault',flush=True)
        nav('Settings')
        click('Import private profile')
        profile={'format':'lifeos-profile-1','records':[
            {'id':'3ec662a5-bb30-4ef8-92fa-c15e375ae164','type':'Project','title':'Field notes','status':'Active','category':'Research'},
            {'id':'f479d9c1-cc9c-49d3-98f2-d5ec2d0689bd','type':'Task','title':'Private profile task','status':'To do','priority':'High','projectId':'3ec662a5-bb30-4ef8-92fa-c15e375ae164'}
        ]}
        bad_profile={'format':'lifeos-profile-1','records':[{'id':'f479d9c1-cc9c-49d3-98f2-d5ec2d0689bd','type':'Task','title':'Invalid date','date':'2026-02-31'}]}
        page.locator('[name=file]').set_input_files({'name':'invalid.json','mimeType':'application/json','buffer':json.dumps(bad_profile).encode()})
        see('Invalid date')
        assert page.get_by_role('button',name='Import new records').is_disabled()
        page.locator('[name=file]').set_input_files({'name':'profile.json','mimeType':'application/json','buffer':json.dumps(profile).encode()})
        see('1 new records · 1 existing matches')
        click('Import new records')
        page.locator('#canvas').wait_for()
        nav('Focus')
        see('Private profile task')
        assert sum(r['title']=='Field notes' for r in rows.values())==1
        print('Profile import preview, preserved existing record and focus hub',flush=True)
        nav('Analytics')
        assert page.locator('.inventory .pill').inner_text()==str(len(rows))+' total'
        assert sum(int(n) for n in page.locator('.inventory .item b').all_inner_texts())==len(rows)
        see('Confirmed transcript')
        nav('Overview')
        shot('populated')
        page.evaluate("window.dispatchEvent(new Event('offline'))")
        see('Offline · Retry')
        nav('Notes')
        see('Offline · Retry')
        page.evaluate("window.dispatchEvent(new Event('online'))")
        see('Up to date')
        for width in [1380,375,320]:
            page.set_viewport_size({'width':width,'height':820})
            for section in 'Focus Tasks Calendar Projects Academics Research Career Finance Notes Documents Analytics Notifications Settings Integrations Overview'.split():
                nav(section)
                layout(section)
            if width==375:
                shot('mobile')
        print('45 page layouts',flush=True)
        page.set_viewport_size({'width':1380,'height':860})
        page.locator('#sync-state').wait_for(state='visible')
        forced_access_error['status']=503
        page.locator('#sync-state').click()
        see('Sync paused')
        assert page.locator('#canvas').count()==1
        # Explicit denial, unlike a transient service outage, clears private state.
        forced_access_error['status']=403
        page.locator('#sync-state').click()
        see('Public view · Read only')
        assert page.locator('#canvas').count()==0
        forced_access_error['status']=None
        print('Transient error preserves workspace; verified access denial locks private UI',flush=True)
        page.goto('http://localhost/#type=signup&access_token=sample&refresh_token=sample&expires_in=3600')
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
