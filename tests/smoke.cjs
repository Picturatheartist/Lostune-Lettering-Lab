const {test,expect}=require('@playwright/test');
test('editor modules, history, projects and export',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://localhost:4173');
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
