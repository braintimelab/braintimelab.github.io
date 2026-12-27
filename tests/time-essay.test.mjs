import test from 'node:test';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const name='assets/downloads/EpistemeTime_Myung2017_2.pdf';
for(const lang of ['','ja/','zh-tw/','vi/','ta/','hi/','id/','ko/']){
 test((lang||'en/')+' essay opens the local PDF',()=>{
  const html=readFileSync(new URL('../'+lang+'index.html',import.meta.url),'utf8');
  const links=[...html.matchAll(/href="([^"]*EpistemeTime[^"]*)"/g)];
  assert.equal(links.length,1);
  assert.equal(new URL(links[0][1],'https://braintime.science/'+lang).href,'https://braintime.science/'+name);
  assert.equal(readFileSync(new URL('../'+name,import.meta.url)).subarray(0,5).toString(),'%PDF-');
 });
}
