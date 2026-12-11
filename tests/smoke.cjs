const {test,expect}=require('@playwright/test');
test('editor modules, history, projects and export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#tabs button')).toHaveCount(10);
 for(const b of await page.locator('#tabs button').all()){await b.click();await expect(page.locator('#cards button').first()).toBeVisible()}
 const count=()=>page.locator('#stage g[data-id]').count();
 const before=await count();
 await page.locator('#add').click();expect(await count()).toBe(before+1);
 await page.locator('#undo').click();expect(await count()).toBe(before);
 await page.locator('#redo').click();expect(await count()).toBe(before+1);
 page.once('dialog',d=>d.accept('Smoke master'));await page.locator('#master').click();
 await page.locator('#instance').click();expect(await count()).toBe(before+2);
 await page.locator('#detach').click();
 page.once('dialog',d=>d.accept('Smoke project'));await page.locator('#newProject').click();
 await expect(page.locator('#projects option')).toHaveCount(2);
 await page.reload();await expect(page.locator('#projects option')).toHaveCount(2);
 const download=page.waitForEvent('download');await page.locator('#savePackage').click();expect((await download).suggestedFilename()).toMatch(/\.lostune\.json$/);
 expect(errors).toEqual([]);
});

test('package roundtrip and invalid import',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#tabs button')).toHaveCount(10);
 const count=await page.locator('#stage g[data-id]').count();
 expect(count).toBeGreaterThan(0);
 const pending=page.waitForEvent('download');
 await page.locator('#savePackage').click();
 const download=await pending;
 const path=await download.path();
 const fs=require('node:fs');
 const original=JSON.parse(fs.readFileSync(path,'utf8'));
 await page.locator('#add').click();
 await page.locator('#file').setInputFiles({name:'roundtrip.lostune.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count);
 await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({schemaVersion:'0.1.0',objects:[{id:'broken'}]}))});
 await expect(page.locator('#status')).toContainText('Invalid');
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count);
});

test('recover newer active project from IndexedDB',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem('lostune-project-index'))).toBe(true);
 const expected=await page.evaluate(async()=>{
  const index=JSON.parse(localStorage.getItem('lostune-project-index'));
  const p=index.projectList.find(x=>x.id===index.activeProject);
  p.document.objects.push({...p.document.objects[0],id:crypto.randomUUID(),name:'Recovered object'});
  p.updated=Date.now()+60000;
  const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('LostuneDesignLab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
  await new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(p);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
  db.close();return p.document.objects.length;
 });
 await page.reload();
 await expect(page.locator('#stage g[data-id]')).toHaveCount(expected);
});

test('deleted project is not restored from stale backup',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem('lostune-project-index'))).toBe(true);
 page.once('dialog',d=>d.accept('Delete me'));
 await page.locator('#newProject').click();
 const stale=await page.evaluate(()=>{const i=JSON.parse(localStorage.getItem('lostune-project-index'));return i.projectList.find(p=>p.id===i.activeProject)});
 page.once('dialog',d=>d.accept());
 await page.locator('#deleteProject').click();
 await expect(page.locator('#projects option')).toHaveCount(1);
 await page.evaluate(async p=>{
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('LostuneDesignLab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 await new Promise((resolve,reject)=>{const tx=db.transaction('projects','readwrite');tx.objectStore('projects').put(p);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
 },stale);
 await page.reload();
 await expect.poll(()=>page.evaluate(async()=>{const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('LostuneDesignLab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});db.close();return document.querySelectorAll('#projects option').length})).toBe(1);
 await expect(page.locator('#projects option')).toHaveCount(1);
});

test('project documents remain independent and deletion survives loss of local storage',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect.poll(()=>page.evaluate(()=>!!localStorage.getItem('lostune-project-index'))).toBe(true);
 const first=await page.locator('#projects').inputValue();
 const count=await page.locator('#stage g[data-id]').count();
 await page.locator('#add').click();
 page.once('dialog',d=>d.accept('Independent'));
 await page.locator('#newProject').click();
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count);
 const second=await page.locator('#projects').inputValue();
 await page.locator('#projects').selectOption(first);
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count+1);
 await page.locator('#projects').selectOption(second);
 page.once('dialog',d=>d.accept());
 await page.locator('#deleteProject').click();
 await page.evaluate(async()=>{
 const db=await new Promise((resolve,reject)=>{const r=indexedDB.open('LostuneDesignLab',1);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
 await new Promise((resolve,reject)=>{const tx=db.transaction('projects','readonly');tx.objectStore('projects').getAll();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
 localStorage.clear();
 });
 await page.reload();
 await expect(page.locator('#projects option[value="'+first+'"]')).toHaveCount(1);
 await expect(page.locator('#projects option[value="'+second+'"]')).toHaveCount(0);
});

test('SVG and PNG exports contain valid artwork',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#stage g[data-id]').first()).toBeVisible();
 const fs=require('node:fs');
 let pending=page.waitForEvent('download');
 await page.locator('#svgExport').click();
 let download=await pending;
 const svg=fs.readFileSync(await download.path(),'utf8');
 expect(svg).toContain('data-id');
 expect(svg).not.toContain('data-selection');
 expect(await page.evaluate(s=>{const d=new DOMParser().parseFromString(s,'image/svg+xml');return d.documentElement.localName==='svg'&&!d.querySelector('parsererror')},svg)).toBe(true);
 pending=page.waitForEvent('download');
 await page.locator('#pngExport').click();
 download=await pending;
 const png=fs.readFileSync(await download.path());
 expect(png.subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
 expect(png.readUInt32BE(16)).toBe(1920);
 expect(png.readUInt32BE(20)).toBe(1080);
});

test('quota failure reports successful IndexedDB fallback',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='lostune-project-index')throw new DOMException('Quota exceeded','QuotaExceededError');return original.call(this,key,value)}});
 const count=await page.locator('#stage g[data-id]').count();
 await page.locator('#add').click();
 await expect(page.locator('#status')).toHaveText('Saved to IndexedDB only');
 await page.reload();
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count+1);
});

 test('simultaneous storage failures report unsaved changes',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new DOMException('Quota exceeded','QuotaExceededError')};IDBObjectStore.prototype.put=function(){this.transaction.abort();throw new DOMException('Write failed','QuotaExceededError')}});
 const count=await page.locator('#stage g[data-id]').count();
 await page.locator('#add').click();
 await expect(page.locator('#status')).toHaveText('Project not saved — export a copy');
 await expect(page.locator('#stage g[data-id]')).toHaveCount(count+1);
 const pending=page.waitForEvent('download');await page.locator('#savePackage').click();
 expect((await pending).suggestedFilename()).toMatch(/\.lostune\.json$/);
 });

test('every module can apply a library preset and undo it',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const tabs=page.locator('#tabs button');
 for(let i=0;i<await tabs.count();i++){
  await tabs.nth(i).click();
  const before=await page.locator('#stage g[data-id]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-id')));
  const accept=d=>d.accept();page.on('dialog',accept);
  try{await page.locator('#cards button').first().click()}finally{page.off('dialog',accept)}
  await expect(page.locator('#stage g[data-id]').first()).toBeVisible();
  await page.locator('#stop').click();
  await page.locator('#undo').click();
  expect(await page.locator('#stage g[data-id]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('data-id')))).toEqual(before);
 }
 expect(errors).toEqual([]);
});
test('SVG export preserves static artwork geometry and appearance attributes',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('#stop').click();
 const expected=await page.locator('#stage').evaluate(s=>{const c=s.cloneNode(true);c.querySelectorAll('[data-selection]').forEach(n=>n.remove());return Array.from(c.querySelectorAll(':scope > g[data-id]'),n=>new XMLSerializer().serializeToString(n))});
 const pending=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await pending).path(),'utf8');
 const actual=await page.evaluate(s=>Array.from(new DOMParser().parseFromString(s,'image/svg+xml').documentElement.querySelectorAll(':scope > g[data-id]'),n=>new XMLSerializer().serializeToString(n)),svg);
 expect(actual).toEqual(expected);
});

test('font export embeds usable resources for Spanish and English',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await page.locator('#tabs button').filter({hasText:'Typography'}).click();
 page.once('dialog',d=>d.accept());
 await page.locator('#cards button').first().click();
 const prop=page.locator('#props label').filter({hasText:/^text$/}).locator('input');
 const sample='¡AV Ñandú! Café Ü';
 await prop.fill(sample);await prop.press('Tab');
 expect(await page.evaluate(async sample=>{const faces=await document.fonts.load('400 48px "Rammetto One"',sample);return faces.length>0&&faces.every(f=>f.status==='loaded')},sample)).toBe(true);
 await page.evaluate(()=>document.fonts.ready);
 const pending=page.waitForEvent('download',{timeout:20000});
 await page.locator('#svgExport').click();
 const source=require('node:fs').readFileSync(await (await pending).path(),'utf8');
 expect(source).toContain('@font-face');
 expect(source).toMatch(/url\(["']?data:/);
 expect(source).not.toMatch(/url\(["']?https?:/);
 const check=await page.evaluate(async source=>{
  const doc=new DOMParser().parseFromString(source,'image/svg+xml'),style=doc.querySelector('style');
  const artwork=[...doc.querySelectorAll('g[data-id]')].at(-1).lastElementChild;
  const glyphs=[...artwork.children].map(n=>n.lastElementChild.textContent).join('');
  const css=style.textContent;
  const urls=[...css.matchAll(/url\(["']?(data:[^"')]+)["']?\)/g)].map(m=>m[1]);
  const valid=urls.length>0&&(await Promise.all(urls.map(async u=>{
   const bytes=new Uint8Array(await (await fetch(u)).arrayBuffer());
   const magic=String.fromCharCode(...bytes.slice(0,4));
   const known=['wOFF','wOF2','OTTO'].includes(magic)||(bytes[0]===0&&bytes[1]===1&&bytes[2]===0&&bytes[3]===0);
   if(!known)return false;
   const face=new FontFace('EmbeddedFontVerification',bytes.buffer);await face.load();return face.status==='loaded';
  }))).every(Boolean);
  return {valid,glyphs};
 },source);
 expect(check.valid).toBe(true);
 expect(check.glyphs).toContain(sample);
});
test('font export reports network failure rather than silently substituting',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await page.evaluate(()=>document.fonts.ready);
 await page.route('https://fonts.googleapis.com/**',route=>route.abort());
 await page.locator('#svgExport').click();
 await expect(page.locator('#status')).toContainText('SVG export failed');
});
test('emblem gradients are isolated and deterministic across renders',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await page.evaluate(()=>document.fonts.ready);
 await page.locator('#tabs button').filter({hasText:'Emblem'}).click();
 page.once('dialog',d=>d.accept());
 await page.locator('#cards button').first().click();
 const ids=()=>page.locator('#stage linearGradient').evaluateAll(nodes=>nodes.map(n=>n.id));
 const before=await ids();expect(before.length).toBeGreaterThan(0);
 await page.locator('#stop').click();expect(await ids()).toEqual(before);
 const all=await page.locator('svg [id]').evaluateAll(nodes=>nodes.map(n=>n.id));
 expect(new Set(all).size).toBe(all.length);
 const refs=await page.locator('#stage').evaluate(s=>[...s.querySelectorAll('[fill],[stroke],[clip-path]')].flatMap(n=>['fill','stroke','clip-path'].map(k=>n.getAttribute(k)||'')).filter(v=>v.startsWith('url(#')).every(v=>[...s.querySelectorAll('[id]')].some(n=>n.id===v.slice(5,-1))));
 expect(refs).toBe(true);
});

test('component labels fit the available width and avoid track overlap',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await page.locator('#tabs button').filter({hasText:'Interface'}).click();
 const stage=page.locator('#stage');
 await stage.locator('g[data-id]').last().click();
 const prop=name=>page.locator('#props label').filter({hasText:new RegExp('^'+name)}).locator('input,select');
 await prop('component').selectOption('Gauge');
 await prop('text').fill('A very long descriptive gauge label');
 await prop('text').press('Tab');
 await page.evaluate(()=>document.fonts.ready);
 const result=await stage.locator('g[data-id]').last().evaluate(g=>{
 const label=g.querySelector('text'),b=label.getBBox(),w=Number(g.querySelector('rect[width]').getAttribute('width'));return {y:Number(label.getAttribute('y')),size:Number(label.getAttribute('font-size')),width:b.width,surface:w};
 });
 expect(result.y).toBeLessThan(0);
 expect(result.size).toBeGreaterThan(0);
 expect(result.width).toBeLessThanOrEqual(result.surface);
 await prop('component').selectOption('Tabs');
 for(const [i,name] of ['General','Audio','Video'].entries()){await prop('Tab '+(i+1)).fill(name);await prop('Tab '+(i+1)).press('Tab')}
 await expect(stage.locator('g[data-id]').last().locator('text')).toHaveCount(3);
});

test('linked masters propagate changes, preserve overrides and detach independently',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const layers=page.locator('#layers button');
 const setText=async value=>{const input=page.locator('#props label').filter({hasText:/^text$/}).locator('input');await input.fill(value);await input.press('Tab')};
 const read=()=>page.evaluate(()=>{const i=JSON.parse(localStorage.getItem('lostune-project-index'));return i.projectList.find(p=>p.id===i.activeProject).document});
 const rendered=id=>page.locator('#stage g[data-id="'+id+'"] text').last();
 const original=(await read()).objects.at(-1).id;
 page.once('dialog',d=>d.accept('Linked button'));await page.locator('#master').click();
 await page.locator('#instance').click();const a=(await read()).objects.at(-1).id;
 await setText('LOCAL');
 await page.locator('#instance').click();const b=(await read()).objects.at(-1).id;
 await layers.nth(2).click();await setText('MASTER');
 await page.getByRole('button',{name:'Update master from selection',exact:true}).click();
 await expect(rendered(original)).toHaveText('MASTER');await expect(rendered(a)).toHaveText('LOCAL');await expect(rendered(b)).toHaveText('MASTER');
 await layers.nth(1).click();await page.locator('#resetOverrides').click();await expect(rendered(a)).toHaveText('MASTER');
 await page.locator('#detach').click();expect((await read()).objects.find(o=>o.id===a).masterId).toBeUndefined();
 await layers.nth(2).click();await setText('UPDATED');await page.getByRole('button',{name:'Update master from selection',exact:true}).click();
 await expect(rendered(a)).toHaveText('MASTER');await expect(rendered(b)).toHaveText('UPDATED');
 await page.reload();await expect(rendered(a)).toHaveText('MASTER');await expect(rendered(b)).toHaveText('UPDATED');
});
test('click selection does not consume undo and drag is a single reversible edit',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const count=await page.locator('#stage g[data-id]').count();
 await page.locator('#add').click();
 const last=page.locator('#stage g[data-id]').last();
 await last.scrollIntoViewIfNeeded();
 const box=await last.boundingBox();
 const x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.click(x,y);
 await page.locator('#undo').click();await expect(page.locator('#stage g[data-id]')).toHaveCount(count);
 await page.locator('#redo').click();await expect(last).toBeVisible();
 const before=await last.getAttribute('transform');
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+35,y+20,{steps:5});await page.mouse.up();
 const moved=await last.getAttribute('transform');expect(moved).not.toBe(before);
 await page.locator('#undo').click();await expect(last).toHaveAttribute('transform',before);
 await page.locator('#redo').click();await expect(last).toHaveAttribute('transform',moved);
});
test('malformed rendering properties are rejected without replacing artwork',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const original=await page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 const ids=await page.locator('#stage g[data-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id));
 original.objects[0].outerColor='#bad';
 await page.locator('#file').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(original))});
 await expect(page.locator('#status')).toContainText('Invalid');
 expect(await page.locator('#stage g[data-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))).toEqual(ids);
});

test('canvas zoom and pan are independent from artwork, history and SVG export',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const stage=page.locator('#stage'),read=()=>stage.getAttribute('viewBox');
 const initial=await read();
 const artwork=()=>stage.locator('g[data-id]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('transform')));
 const original=await artwork();
 await page.locator('#zoomIn').click();await expect(page.locator('#zoomValue')).toHaveText('125%');
 expect(await read()).not.toBe(initial);
 await page.locator('#panMode').click();
 const box=await stage.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 const zoomed=await read();
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+30,y+20,{steps:3});await page.mouse.up();
 expect(await read()).not.toBe(zoomed);expect(await artwork()).toEqual(original);
 await page.locator('#panMode').click();
 const pending=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await pending).path(),'utf8');
 expect(svg).toContain('viewBox="0 0 960 540"');expect(svg).not.toContain('data-selection');
 await page.locator('#fitView').click();await expect(stage).toHaveAttribute('viewBox',initial);
 await page.locator('#undo').click();expect(await artwork()).toEqual(original);
});
test('keyboard editing supports nudge, duplicate, undo and does not intercept text fields',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const stage=page.locator('#stage'),items=stage.locator('g[data-id]'),last=items.last(),n=await items.count();
 await stage.focus();const original=await last.getAttribute('transform');
 await page.keyboard.press('ArrowRight');const moved=await last.getAttribute('transform');expect(moved).not.toBe(original);
 await page.keyboard.press('Control+z');await expect(last).toHaveAttribute('transform',original);
 await page.keyboard.press('Control+Shift+z');await expect(last).toHaveAttribute('transform',moved);
 await page.keyboard.press('Control+d');await expect(items).toHaveCount(n+1);
 await page.keyboard.press('Delete');await expect(items).toHaveCount(n);
 const input=page.locator('#props label').filter({hasText:/^text$/}).locator('input');
 await input.fill('Hello');await input.press('End');await input.press('Backspace');await expect(input).toHaveValue('Hell');
 await expect(items).toHaveCount(n);
});

test('multi-selection moves, duplicates, deletes and undoes as single operations',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const layers=page.locator('#layers button'),stage=page.locator('#stage');
 const items=stage.locator('g[data-id]'),n=await items.count();
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')).objects);
 const original=await read(),a=original.at(-1).id,b=original.at(-2).id;
 await layers.nth(0).click();await layers.nth(1).click({modifiers:['Shift']});
 await expect(page.locator('#selectionInfo')).toHaveText('2 objects selected');
 await expect(stage.locator('[data-selection]')).toHaveCount(2);
 await expect(page.locator('#master')).toBeDisabled();
 await page.keyboard.press('Shift+ArrowRight');
 const moved=await read();
 for(const id of [a,b])expect(moved.find(o=>o.id===id).x).toBe(original.find(o=>o.id===id).x+10);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
 await page.locator('#redo').click();expect(await read()).toEqual(moved);
 await page.locator('#duplicate').click();await expect(items).toHaveCount(n+2);
 await expect(page.locator('#selectionInfo')).toHaveText('2 objects selected');
 const copies=(await read()).slice(-2);expect(copies.map(o=>o.x)).toEqual(moved.slice(-2).map(o=>o.x+20));
 await page.locator('#del').click();await expect(items).toHaveCount(n);
 await page.locator('#undo').click();await expect(items).toHaveCount(n+2);
});
test('collective anchor alignment and ordering preserve object identity',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const layers=page.locator('#layers button'),read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')).objects);
 const original=await read(),ids=original.slice(-3).map(o=>o.id);
 await layers.nth(0).click();await layers.nth(1).click({modifiers:['Shift']});await layers.nth(2).click({modifiers:['Shift']});
 await expect(page.locator('#selectionInfo')).toHaveText('3 objects selected');
 await page.locator('#alignY').click();
 let changed=await read(),ys=changed.filter(o=>ids.includes(o.id)).map(o=>o.y);expect(new Set(ys).size).toBe(1);
 await page.locator('#distributeX').click();
 changed=await read();const xs=changed.filter(o=>ids.includes(o.id)).map(o=>o.x).sort((a,b)=>a-b);
 expect(xs[1]-xs[0]).toBeCloseTo(xs[2]-xs[1],6);
 await page.locator('#down').click();expect((await read()).map(o=>o.id)).toEqual([...ids,original[0].id]);
 await page.locator('#undo').click();expect((await read()).map(o=>o.id)).toEqual(original.map(o=>o.id));
 await page.keyboard.press('Escape');await expect(page.locator('#selectionInfo')).toHaveText('No selection');
});
test('canvas shift-click and collective drag are reversible and selection is not exported',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const stage=page.locator('#stage'),layers=page.locator('#layers button');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')).objects);
 const original=await read(),a=original.at(-1).id,b=original[1].id;
 await layers.first().click();
 const pt=await stage.evaluate((s)=>{const p=s.createSVGPoint();p.x=250;p.y=280;const q=p.matrixTransform(s.getScreenCTM());return {x:q.x,y:q.y}});
 await page.keyboard.down('Shift');await page.mouse.click(pt.x,pt.y);await page.keyboard.up('Shift');
 await expect(page.locator('#selectionInfo')).toHaveText('2 objects selected');
 await page.mouse.move(pt.x,pt.y);await page.mouse.down();await page.mouse.move(pt.x+15,pt.y+10,{steps:3});await page.mouse.up();
 const moved=await read(),dx=moved.find(o=>o.id===a).x-original.find(o=>o.id===a).x;
 expect(dx).not.toBe(0);expect(moved.find(o=>o.id===b).x-original.find(o=>o.id===b).x).toBeCloseTo(dx,6);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
 const pending=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await pending).path(),'utf8');expect(svg).not.toContain('data-selection');
});

test('transform handles scale and rotate artwork with reversible history',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const stage=page.locator('#stage'),read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')).objects);
 const original=await read(),id=original.at(-1).id;
 const corner=stage.locator('[data-transform-handle="scale"][data-corner="se"]');
 await expect(corner).toBeVisible();
 const box=await corner.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+18,y+12,{steps:4});await page.mouse.up();
 const scaled=await read();expect(scaled.find(o=>o.id===id).scale).toBeGreaterThan(original.at(-1).scale);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
 await page.locator('#redo').click();expect(await read()).toEqual(scaled);
 const rot=await stage.locator('[data-transform-handle="rotate"]').boundingBox();
 const rx=rot.x+rot.width/2,ry=rot.y+rot.height/2;
 await page.mouse.move(rx,ry);await page.mouse.down();await page.mouse.move(rx+22,ry+12,{steps:4});await page.mouse.up();
 expect((await read()).at(-1).rotation).not.toBe(scaled.at(-1).rotation);
 await page.locator('#undo').click();expect(await read()).toEqual(scaled);
 const pending=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await pending).path(),'utf8');
 expect(svg).not.toContain('data-editor-overlay');expect(svg).not.toContain('data-transform-handle');
});
test('grid snapping moves selection by one common delta and exports no guides',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const stage=page.locator('#stage'),layers=page.locator('#layers button');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')).objects);
 const original=await read();
 await layers.nth(1).click();await layers.nth(0).click({modifiers:['Shift']});
 await page.locator('#snapGrid').check();
 const p=await stage.evaluate(s=>{const p=s.createSVGPoint();p.x=620;p.y=360;const q=p.matrixTransform(s.getScreenCTM());return {x:q.x,y:q.y}});
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+17,p.y+12,{steps:3});
 await expect(stage.locator('[data-editor-overlay] line[stroke="#EF59A5"]')).toHaveCount(2);
 await page.mouse.up();
 const after=await read(),a=after.at(-1),b=after.at(-2);
 expect(a.x%10).toBeCloseTo(0,6);expect(a.y%10).toBeCloseTo(0,6);
 expect(a.x-original.at(-1).x).toBeCloseTo(b.x-original.at(-2).x,6);
 expect(a.y-original.at(-1).y).toBeCloseTo(b.y-original.at(-2).y,6);
 await expect(stage.locator('[data-editor-overlay] line[stroke="#EF59A5"]')).toHaveCount(0);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
});
test('linked instance handle transformations preserve master properties and cancel cleanly',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 page.once('dialog',d=>d.accept('Transform master'));await page.locator('#master').click();await page.locator('#instance').click();
 const original=await read(),stage=page.locator('#stage'),corner=stage.locator('[data-transform-handle="scale"][data-corner="se"]');
 const box=await corner.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+12,y+10,{steps:3});await page.keyboard.press('Escape');await page.mouse.up();
 expect(await read()).toEqual(original);
 const again=await corner.boundingBox(),ax=again.x+again.width/2,ay=again.y+again.height/2;
 await page.mouse.move(ax,ay);await page.mouse.down();await page.mouse.move(ax+12,ay+10,{steps:3});await page.mouse.up();
 const next=await read();expect(next.masters).toEqual(original.masters);
 expect(next.objects.at(-1).overrides.scale).toBeGreaterThan(1);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
});

test('groups persist, nest, move collectively and ungroup without changing geometry',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),layers=page.locator('#layers button');
 const original=await read();
 await layers.nth(0).click();await layers.nth(1).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Inner'));await page.locator('#group').click();
 const inner=await read(),gid=inner.groups[0].id;
 expect(inner.objects.map(({groupId,...o})=>o)).toEqual(original.objects);
 await layers.nth(2).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Outer'));await page.locator('#group').click();
 const outer=await read();expect(outer.groups.length).toBe(2);expect(outer.groups.find(g=>g.id===gid).parentId).toBe(outer.groups[1].id);
 await page.reload();await expect(page.locator('#groupTree button')).toHaveCount(2);
 await page.locator('#groupTree button').filter({hasText:'Outer'}).click();
 await expect(page.locator('#selectionInfo')).toHaveText('3 objects selected');
 await page.keyboard.press('Shift+ArrowRight');const moved=await read();expect(moved.objects.slice(1).map(o=>o.x)).toEqual(outer.objects.slice(1).map(o=>o.x+10));
 await page.locator('#undo').click();expect(await read()).toEqual(outer);
 await page.locator('#ungroup').click();expect(await read()).toEqual(inner);
 await page.locator('#undo').click();expect(await read()).toEqual(outer);
});
test('duplicated groups have independent IDs and deleting a group prunes metadata',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),layers=page.locator('#layers button');
 await layers.first().click();await layers.nth(1).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Pair'));await page.locator('#group').click();const original=await read();
 await page.locator('#duplicate').click();const copy=await read();expect(copy.groups.length).toBe(2);expect(copy.objects.length).toBe(original.objects.length+2);
 expect(copy.objects.at(-1).groupId).toBe(copy.groups[1].id);
 expect(copy.groups[0].id).not.toBe(copy.groups[1].id);
 await page.locator('#del').click();expect(await read()).toEqual(original);
 await page.locator('#undo').click();expect(await read()).toEqual(copy);
});
test('group selection from canvas and individual layer editing preserve group membership',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const layers=page.locator('#layers button'),stage=page.locator('#stage'),read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 await layers.first().click();await layers.nth(2).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Pair'));await page.locator('#group').click();
 await page.keyboard.press('Escape');
 const p=await stage.evaluate(s=>{const q=new DOMPoint(620,360).matrixTransform(s.getScreenCTM());return {x:q.x,y:q.y}});
 await page.mouse.click(p.x,p.y);await expect(page.locator('#selectionInfo')).toHaveText('2 objects selected');
 await layers.first().click();await expect(stage.locator('[data-selection]')).toHaveCount(1);
 const before=await read();
 const input=page.locator('#props label').filter({hasText:/^text$/}).locator('input');await input.fill('GROUP MEMBER');await input.press('Tab');
 const after=await read();expect(after.objects.at(-1).groupId).toBe(before.objects.at(-1).groupId);expect(after.objects.at(-1).text).toBe('GROUP MEMBER');
});

test('workspace panels resize, collapse and restore without changing artwork or history',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 const original=await read(),library=page.locator('#library'),split=page.locator('#split-library');
 const before=(await library.boundingBox()).width,box=await split.boundingBox();
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.mouse.move(box.x+box.width/2+40,box.y+box.height/2,{steps:4});await page.mouse.up();
 expect((await library.boundingBox()).width).toBeCloseTo(before+40,0);
 await split.focus();await page.keyboard.press('ArrowRight');
 expect((await library.boundingBox()).width).toBeCloseTo(before+56,0);
 await page.locator('#toggle-library').click();await expect(library).toBeHidden();
 await page.reload();await expect(library).toBeHidden();
 await page.locator('#toggle-library').click();expect((await library.boundingBox()).width).toBeCloseTo(before+56,0);
 await page.locator('#resetWorkspace').click();expect((await library.boundingBox()).width).toBeCloseTo(before,0);
 expect(await read()).toEqual(original);await page.locator('#undo').click();expect(await read()).toEqual(original);
 await page.setViewportSize({width:390,height:844});await expect(split).toBeHidden();await expect(page.locator('#stage')).toBeVisible();
});
test('layer search is nondestructive and visibility and renaming are reversible',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),layers=page.locator('#layers button'),original=await read(),id=original.objects.at(-1).id;
 await page.locator('#layerSearch').fill('button');await expect(layers).toHaveCount(1);
 expect(await read()).toEqual(original);await expect(page.locator('#selectionInfo')).toContainText('button');
 await page.locator('#clearLayerSearch').click();await expect(layers).toHaveCount(original.objects.length);
 await page.locator('#layerVisibility').click();await expect(page.locator('#stage g[data-id="'+id+'"]')).toHaveCount(0);
 await expect(page.locator('#layerVisibility')).toHaveText('Show selection');
 await page.locator('#undo').click();expect(await read()).toEqual(original);
 page.once('dialog',d=>d.accept('Main action'));await page.locator('#layerRename').click();
 expect((await read()).objects.at(-1).name).toBe('Main action');
 await page.locator('#undo').click();expect(await read()).toEqual(original);
});
test('visibility changes on linked layers remain local overrides',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 page.once('dialog',d=>d.accept('Visible master'));await page.locator('#master').click();await page.locator('#instance').click();
 const before=await read();await page.locator('#layerVisibility').click();const after=await read();
 expect(after.masters).toEqual(before.masters);expect(after.objects.at(-1).overrides.visible).toBe(false);
 await expect(page.locator('#stage g[data-id="'+before.objects.at(-2).id+'"]')).toBeVisible();
 await page.locator('#undo').click();expect(await read()).toEqual(before);
});

test('artboards isolate edits, layers, motion and active SVG exports',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),stage=page.locator('#stage'),original=await read();
 page.once('dialog',d=>d.accept('Second scene'));await page.locator('#addArtboard').click();
 await expect(stage.locator('g[data-id]')).toHaveCount(0);
 const second=await page.locator('#artboards').inputValue();
 await page.locator('#add').click();await expect(stage.locator('g[data-id]')).toHaveCount(1);
 const obj=(await read()).objects.at(-1);expect(obj.artboardId).toBe(second);
 await page.locator('#duration').fill('2.5');await page.locator('#duration').press('Tab');
 await expect(page.locator('#artboards option')).toHaveCount(2);
 const download=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await download).path(),'utf8');
 expect(svg).toContain(obj.id);expect(svg).not.toContain(original.objects[0].id);
 await page.locator('#artboards').selectOption('default');
 await expect(stage.locator('g[data-id]')).toHaveCount(original.objects.length);
 await expect(page.locator('#duration')).toHaveValue('1.5');
 await page.locator('#artboards').selectOption(second);await expect(page.locator('#duration')).toHaveValue('2.5');
 await page.reload();await expect(page.locator('#artboards option')).toHaveCount(2);
 await page.locator('#artboards').selectOption(second);await expect(stage.locator('g[data-id]')).toHaveCount(1);
});
test('duplicate and delete artboards preserve groups and are undoable',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),layers=page.locator('#layers button');
 await layers.first().click();await layers.nth(1).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Pair'));await page.locator('#group').click();
 const original=await read();
 page.once('dialog',d=>d.accept('Alternate'));await page.locator('#duplicateArtboard').click();
 const copied=await read(),board=await page.locator('#artboards').inputValue();
 expect(copied.objects.length).toBe(original.objects.length*2);expect(copied.groups.length).toBe(2);
 expect(copied.objects.filter(o=>o.artboardId===board).map(o=>o.x)).toEqual(original.objects.map(o=>o.x));
 await expect(page.locator('#groupTree button')).toHaveCount(1);
 page.once('dialog',d=>d.accept());await page.locator('#deleteArtboard').click();await expect(page.locator('#artboards option')).toHaveCount(1);
 await page.locator('#undo').click();expect(await read()).toEqual(copied);
 await page.locator('#undo').click();expect(await read()).toEqual(original);
});
test('templates and shared master instances do not replace other artboards',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core')));
 page.once('dialog',d=>d.accept('Shared button'));await page.locator('#master').click();
 const original=await read(),master=original.masters[0].id;
 page.once('dialog',d=>d.accept('Template board'));await page.locator('#addArtboard').click();
 const board=await page.locator('#artboards').inputValue();
 await page.locator('#tabs button').filter({hasText:'Geometry'}).click();await page.locator('#cards button').first().click();
 let next=await read();expect(next.objects.filter(o=>!o.artboardId)).toEqual(original.objects);
 await page.locator('#masters').selectOption(master);await page.locator('#instance').click();
 next=await read();expect(next.objects.at(-1).masterId).toBe(master);expect(next.objects.at(-1).artboardId).toBe(board);
 expect(next.masters).toEqual(original.masters);
 await page.locator('#artboards').selectOption('default');await expect(page.locator('#stage g[data-id]')).toHaveCount(original.objects.length);
});

test('saved editable assets persist and insert independent copies into other boards',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),layers=page.locator('#layers button');
 await layers.first().click();await layers.nth(1).click({modifiers:['Shift']});
 page.once('dialog',d=>d.accept('Pair'));await page.locator('#group').click();
 const original=await read();
 page.once('dialog',d=>d.accept('Reusable pair'));await page.locator('#captureAsset').click();
 const saved=await read(),asset=saved.assets[0];expect(saved.objects).toEqual(original.objects);expect(asset.objects.length).toBe(2);expect(asset.groups.length).toBe(1);
 await page.reload();await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const preview=page.locator('#assetPreview');
 await expect(preview).toBeHidden();
 await page.locator('#assets').selectOption(asset.id);
 await expect(preview).toBeVisible();
 await expect(preview.locator(':scope > g')).toHaveCount(2);
 const bounds=await preview.evaluate(s=>{const b=s.getBBox(),v=s.viewBox.baseVal;return {width:b.width,height:b.height,viewWidth:v.width,viewHeight:v.height}});
 expect(bounds.width).toBeGreaterThan(0);expect(bounds.height).toBeGreaterThan(0);
 expect(bounds.viewWidth).toBeGreaterThan(bounds.width);expect(bounds.viewHeight).toBeGreaterThan(bounds.height);
 await page.locator('#assets').selectOption('');await expect(preview).toBeHidden();
 await page.locator('#assets').selectOption(asset.id);await expect(preview).toBeVisible();
 page.once('dialog',d=>d.accept('New board'));await page.locator('#addArtboard').click();
 const board=await page.locator('#artboards').inputValue();await page.locator('#assets').selectOption(asset.id);await page.locator('#insertAsset').click();
 const next=await read(),copies=next.objects.filter(o=>o.artboardId===board);
 expect(copies.length).toBe(2);expect(copies[0].groupId).toBe(copies[1].groupId);expect(copies[0].groupId).not.toBe(original.groups[0].id);
 expect(next.objects.slice(0,original.objects.length)).toEqual(original.objects);
 await page.locator('#undo').click();await expect(page.locator('#stage g[data-id]')).toHaveCount(0);
 await page.locator('#redo').click();await expect(page.locator('#stage g[data-id]')).toHaveCount(2);
 page.once('dialog',d=>d.accept());await page.locator('#deleteAsset').click();expect((await read()).assets).toEqual([]);await expect(page.locator('#stage g[data-id]')).toHaveCount(2);await expect(preview).toBeHidden();
});
test('template insertion adds editable artwork without replacing existing layers',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),original=await read();
 await page.locator('#tabs button').filter({hasText:'Typography'}).click();
 await page.locator('#templateAction').selectOption('append');await page.locator('#cards button').first().click();
 const next=await read();expect(next.objects.slice(0,original.objects.length)).toEqual(original.objects);
 expect(next.objects.length).toBe(original.objects.length+1);expect(next.objects.at(-1).type).toBe('text');
 await page.locator('#undo').click();expect(await read()).toEqual(original);
});
test('locked layers block local transforms, deletion and template replacement but remain exportable',async({page})=>{
 await page.goto(process.env.DESIGN_LAB_URL || 'http://localhost:4173');
 await expect(page.locator('#status')).toHaveText('Saved locally and backed up');
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('lostune-design-core'))),stage=page.locator('#stage'),original=await read();
 const id=original.objects.at(-1).id;
 await page.locator('#layerLock').click();const locked=await read();expect(locked.objects.at(-1).locked).toBe(true);
 await expect(page.locator('#del')).toBeDisabled();await expect(stage.locator('[data-transform-handle]')).toHaveCount(0);
 await expect(page.locator('#props')).toContainText('Selection locked');
 await stage.focus();await page.keyboard.press('ArrowRight');await page.keyboard.press('Delete');expect(await read()).toEqual(locked);
 const p=await stage.evaluate(s=>{const q=new DOMPoint(620,360).matrixTransform(s.getScreenCTM());return {x:q.x,y:q.y}});
 await page.mouse.move(p.x,p.y);await page.mouse.down();await page.mouse.move(p.x+20,p.y+15,{steps:3});await page.mouse.up();expect(await read()).toEqual(locked);
 await page.locator('#cards button').first().click();await expect(page.locator('#status')).toContainText('Unlock layers');expect(await read()).toEqual(locked);
 const pending=page.waitForEvent('download');await page.locator('#svgExport').click();
 const svg=require('node:fs').readFileSync(await (await pending).path(),'utf8');expect(svg).toContain(id);expect(svg).not.toContain('data-locked');
 await page.reload();await expect(page.locator('#layerLock')).toHaveText('Unlock selection');await page.locator('#layerLock').click();expect(await read()).toEqual(original);
});
