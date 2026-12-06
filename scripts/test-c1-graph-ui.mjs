import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
// Real local server, existing Chrome; no production, remote traffic or screenshots.
const base='http://127.0.0.1:4321';
const browser=await chromium.launch({channel:'chrome',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{localStorage.setItem('konstellation.locale.v1','fr');localStorage.setItem('konstellation.c1.kristal.v1','agriculture');});
 await page.goto(base+'/');
 await page.locator('.results-body[aria-busy="false"] .constellation-canvas').waitFor({timeout:120000});
 assert.equal(await page.locator('.filters-panel').count(),0);
 await page.getByTestId('c1-toggle-filters').click();await page.locator('.filters-panel').waitFor();
 await page.getByTestId('c1-toggle-filters').click();assert.equal(await page.locator('.filters-panel').count(),0);
 await page.getByTestId('astrolabe-search').fill('irrigation');
 const hit=page.locator('.astrolabe-cap[data-entity-id="KQ11453"]');await hit.waitFor();
 const api=page.waitForResponse(r=>r.url().endsWith('/api/constellation')&&r.request().method()==='POST'&&r.request().postDataJSON()?.focus?.id==='KQ11453'&&r.ok(),{timeout:120000});
 await hit.click(); const response=await api; const graph=await response.json();
 assert(graph.satellites.length>0);assert.match(graph.center.label,/irrigation/i);
 await page.locator('.constellation-view[aria-busy="false"] .constellation-center').filter({hasText:/irrigation/i}).waitFor({timeout:30000});
 assert.equal(await page.locator('.inspector').count(),0);
 await page.getByTestId('c1-graph-detail').click();await page.locator('.inspector').waitFor();
 const first=page.locator('.constellation-node[role="button"]').first();
 await first.waitFor();await first.click();
 await page.locator('.constellation-view[aria-busy="false"]').waitFor({timeout:30000});
 assert.equal(await page.locator('.inspector').count(),0);
 assert.equal(await page.locator('.constellation-breadcrumb button').count(),3);
 assert.deepEqual(errors,[]);console.log('OK: graphe initial, filtres repliables, Astrolabe -> graphe irrigation, satellites, fiche a la demande');
}finally{await browser.close();}
