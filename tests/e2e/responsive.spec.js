import {test,expect} from '@playwright/test';
// Exercise the layout with realistic worst-case content; no cloud calls.
for(const width of [320,390,768,1024]) {
 test(`all pages fit at ${width}px, including long answers and comparison titles`,async({page},testInfo)=>{
  await page.setViewportSize({width,height:844});
  const long='A'.repeat(180);
  const record={id:21,title:'One Piece: '+long,url:'https://myanimelist.net/anime/21/One_Piece',text:'Long excerpt '+long};
  await page.route('**/api/chat',route=>route.fulfill({contentType:'application/x-ndjson',body:[{type:'retrieval',question:long,mode:'dense',retrievalMs:149,records:[record]},{type:'delta',text:'A source-grounded answer '+long+' [21].'},{type:'done',sources:[record]}].map(JSON.stringify).join('\n')+'\n'}));
  await page.route('**/api/compare',route=>route.fulfill({json:{results:['dense','bm25','hybrid'].map(mode=>({mode,retrievalMs:100,records:[record]}))}}));
  const noOverflow=async()=>expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.goto('/');await noOverflow();
  const question=page.getByLabel('Ask the anime catalog',{exact:true});
  await question.fill('Which anime follows a pirate?\nPlease cite the original series.');
  expect(await question.evaluate(el=>parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
  await page.getByRole('button',{name:'Ask anime atlas'}).click();
  await expect(page.getByRole('heading',{name:'Sources cited in the answer'})).toBeVisible();await noOverflow();
  await page.getByRole('navigation').getByRole('button',{name:'Compare retrieval'}).click();
  await page.locator('main').getByRole('button',{name:'Compare retrieval',exact:true}).click();
  await expect(page.locator('.compare article')).toHaveCount(3);await noOverflow();
  await page.getByRole('button',{name:'Evaluations',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Evaluation overview'})).toBeVisible();await noOverflow();
  await page.screenshot({path:testInfo.outputPath(`evaluations-${width}.png`),fullPage:true});
 });
}
