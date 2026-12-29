import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const destinations = [
  ['Dashboard','Dashboard'],['Vitals','Vitals'],['Activity','Activity'],
  ['Trends','Trends'],['History','History'],['AI Assistant','AI Assistant'],
  ['Wellness','Wellness'],['Reports','Health Reports'],['Profile','Profile'],
  ['Settings','Settings'],['Emergency','Emergency'],
];
let auth:{token:string;user:{id:number;email:string}};

test.beforeAll(async({request})=>{
  const signup=await request.post('/api/v1/auth/register',{data:{email:`layout-${crypto.randomUUID()}@example.test`,password:'browser-test-password'}});
  expect(signup.status()).toBe(201);auth=await signup.json();
  const headers={Authorization:`Bearer ${auth.token}`};
  expect((await request.post('/api/v1/profile',{headers,data:{full_name:'Layout Test',height_cm:175,weight_kg:72,dob:'1990-01-01'}})).ok()).toBe(true);
  const device=await(await request.post('/api/v1/devices',{headers,data:{name:'Synthetic layout source'}})).json();
  const session_id=crypto.randomUUID();
  for(let sequence=1;sequence<=3;sequence++) {
    const result=await request.post('/api/v1/ingest/vitals',{headers:{'X-Device-Key':device.credential},data:{
      session_id,sequence,observed_at:new Date(Date.now()-4000+sequence*1000).toISOString(),
      heart_rate:72+sequence,spo2:98,temperature:36.7,ecg_status:'Normal',source:'Synthetic layout fixture',
    }});expect(result.ok()).toBe(true);
  }
});

for (const width of [320,390,768,1440]) test(`all pages share a usable layout and navigation at ${width}px`,async({page},info)=>{
  test.setTimeout(150000);
  const measurements:unknown[]=[];
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width,height:900});
  // Reuse the real fixture session for layout checks. Session rotation is covered
  // in health.spec.ts; extra bootstraps here would exhaust its shared auth limit.
  await page.route('**/api/v1/auth/refresh',route=>route.fulfill({json:auth}),{times:1});
  await page.goto('/');
  for(const [linkName,heading] of destinations) {
    if(width<1024) {
      await page.getByRole('button',{name:'Open navigation',exact:true}).click();
      const drawer=page.getByRole('dialog',{name:'Main navigation',exact:true});
      await expect(drawer).toBeVisible();
      await page.keyboard.press('Tab');expect(await drawer.evaluate(element=>element.contains(document.activeElement))).toBe(true);
      const account=drawer.locator('.sidebar-account:not([open]) summary');
      if(['Profile','Settings'].includes(linkName)&&await account.count())await account.click();
      await drawer.getByRole('link',{name:linkName,exact:true}).click();
      await expect(drawer).toHaveCount(0);
    } else {
      const account=page.locator('.desktop-navigation .sidebar-account:not([open]) summary');
      if(['Profile','Settings'].includes(linkName)&&await account.count())await account.click();
      await page.locator('.desktop-navigation').getByRole('link',{name:linkName,exact:true}).click();
      await expect(page.locator('.desktop-navigation [aria-current=page]')).toHaveCount(1);
    }
    await expect(page.locator('main h1')).toHaveText(heading);
    await expect(page.locator('main h1')).toHaveCount(1);
    await expect(page.getByLabel('Current date',{exact:true})).toHaveCount(0);
    await expect(page.getByLabel('Hardware telemetry status',{exact:true})).toHaveCount(0);
    const actions=page.locator('.workspace-page-actions');
    await expect(actions).toHaveCount(1);
    await expect(actions.getByRole('link',{name:'SOS Emergency'})).toBeVisible();
    await expect(actions.getByRole('button',{name:/^Notifications,/})).toBeVisible();
    await expect(actions.locator('a[href="/profile"]')).toHaveCount(0);
    if(linkName==='Dashboard')await expect(page.getByRole('region',{name:'Device & alerts'})).toBeVisible();
    if(linkName==='Settings')await expect(page.getByRole('heading',{name:'Connection status'})).toBeVisible();
    if(linkName==='Trends') {
      await expect(page.getByRole('img',{name:'Heart rate (bpm)',exact:true})).toBeVisible();
      const oxygen=page.getByRole('button',{name:'Blood oxygen',exact:true});
      await oxygen.click();
      await expect(oxygen).toHaveAttribute('aria-pressed','true');
      await expect(page.getByRole('img',{name:'Blood oxygen (%)',exact:true})).toBeVisible();
    }
    if(linkName==='Emergency')await expect(page.getByRole('link',{name:'Configure SOS',exact:true})).toHaveAttribute('href','/settings#sos-settings');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    const controls=await page.locator('button,a[href],input:not([type=file]),select,textarea,[tabindex="0"]').evaluateAll(elements=>elements.map(element=>{
      const r=element.getBoundingClientRect();return {name:element.getAttribute('aria-label')||element.textContent?.trim(),width:r.width,height:r.height,left:r.left,right:r.right};
    }).filter(item=>item.width>0&&item.height>0&&item.left>=0));
    expect(controls.filter(item=>item.width<44||item.height<44||item.right>width)).toEqual([]);
    measurements.push({page:linkName,viewport:width,minWidth:Math.min(...controls.map(item=>item.width)),minHeight:Math.min(...controls.map(item=>item.height)),offenders:controls.filter(item=>item.width<44||item.height<44||item.right>width)});
    if([320,390,1440].includes(width))await page.screenshot({path:info.outputPath(`${linkName.toLowerCase().replaceAll(' ','-')}-${width}.png`)});
    if(width===1440||width===320) {
      const audit=await new AxeBuilder({page}).include('#main-content').analyze();
      expect(audit.violations.filter(item=>['serious','critical'].includes(item.impact||'')).map(item=>({id:item.id,nodes:item.nodes.map(node=>node.html)}))).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
  await info.attach('control-measurements',{body:JSON.stringify(measurements,null,2),contentType:'application/json'});
});

test('account and emergency controls stay in view on short screens',async({page})=>{
  await page.route('**/api/v1/auth/refresh',route=>route.fulfill({json:auth}),{times:1});
  await page.setViewportSize({width:1366,height:560});
  await page.goto('/trends');
  const desktop=page.locator('.desktop-navigation');
  await expect(desktop.getByRole('link',{name:'Trends',exact:true})).toHaveAttribute('aria-current','page');
  const account=page.getByRole('navigation',{name:'Account and emergency'});
  await expect(account.getByRole('link',{name:'Profile',exact:true})).toHaveCount(0);
  await expect(account.getByRole('link',{name:'Emergency',exact:true})).toBeInViewport({ratio:1});
  await account.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(account.getByRole('link',{name:'Profile',exact:true})).toBeInViewport({ratio:1});
  await expect(account.getByRole('link',{name:'Settings',exact:true})).toBeInViewport({ratio:1});
  await expect(account.getByRole('link',{name:'Emergency',exact:true})).toBeInViewport({ratio:1});
  await page.setViewportSize({width:320,height:560});
  await page.getByRole('button',{name:'Open navigation',exact:true}).click();
  await account.locator('summary').click();
  await expect(account.getByRole('button',{name:'Sign out',exact:true})).toBeInViewport({ratio:1});
  await account.getByRole('link',{name:'Settings',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Main navigation'})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Settings',exact:true})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Hardware test tools',exact:true})).toHaveCount(0);
  await expect(desktop.locator('a[href="/admin"]')).toHaveCount(0);
});

test('notifications fit short windows and restore keyboard focus on Escape',async({page})=>{
  await page.route('**/api/v1/auth/refresh',route=>route.fulfill({json:auth}),{times:1});
  await page.route('**/api/v1/alerts',route=>route.fulfill({json:Array.from({length:6},(_,index)=>({
    id:9000+index,severity:'warning',status:'active',title:`Synthetic notification ${index+1}`,
    detail:'Synthetic layout fixture for scrolling and keyboard navigation.',timestamp:new Date().toISOString(),acknowledged_at:null,
  }))}));
  await page.goto('/');
  for(const [width,height] of [[320,568],[844,390],[1024,600],[1440,900]]) {
    await page.setViewportSize({width,height});
    const bell=page.getByRole('button',{name:/^Notifications,/});await bell.click();
    const panel=page.getByRole('region',{name:'Notifications',exact:true});
    await expect(panel).toBeVisible();
    await expect(panel.getByRole('button',{name:'Acknowledge',exact:true})).toHaveCount(6);
    await expect(bell).toHaveAttribute('aria-controls','notifications-panel');
    const box=(await panel.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x+box.width).toBeLessThanOrEqual(width);expect(box.y+box.height).toBeLessThanOrEqual(height);
    if(width===844) {
      const audit=await new AxeBuilder({page}).include('.app-toolbar').analyze();
      expect(audit.violations.filter(item=>['serious','critical'].includes(item.impact||'')).map(item=>({id:item.id,nodes:item.nodes.map(node=>node.html)}))).toEqual([]);
    }
    await panel.getByRole('button',{name:'Acknowledge',exact:true}).first().focus();
    await page.keyboard.press('Escape');await expect(panel).toHaveCount(0);await expect(bell).toBeFocused();
  }
});

test('local fonts and native dialogs work with OS dark preference and reduced motion',async({page})=>{
  const externalFonts:string[]=[];
  page.on('request',request=>{if(/fonts\.(googleapis|gstatic)\.com/.test(request.url()))externalFonts.push(request.url());});
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});
  await page.route('**/api/v1/auth/refresh',route=>route.fulfill({json:auth}),{times:1});
  await page.goto('/wellness');
  const edit=page.getByRole('button',{name:'Review profile',exact:true});await expect(edit).toBeVisible();
  const fonts=await page.evaluate(async()=>{await document.fonts.ready;return {body:document.fonts.check('400 16px "DM Sans"'),heading:document.fonts.check('600 24px "Manrope"'),background:getComputedStyle(document.body).backgroundColor};});
  expect(fonts).toEqual({body:true,heading:true,background:'rgb(244, 246, 250)'});expect(externalFonts).toEqual([]);
  await edit.click();const dialog=page.getByRole('dialog',{name:'Your weight & energy profile',exact:true});await expect(dialog).toBeVisible();
  expect(await dialog.evaluate(element=>getComputedStyle(element).animationName)).toBe('none');
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);await expect(edit).toBeFocused();
});
