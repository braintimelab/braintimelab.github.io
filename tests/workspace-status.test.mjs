import {test} from 'node:test';
import assert from 'node:assert/strict';
import {observe,nextState} from '../assets/workspace-status.mjs';
test('three service failures and two good responses, interruptions reset evidence',()=>{
  let state={state:'initial',count:0};
  for(const [signal,expected] of [['unavailable','checking'],['unavailable','checking'],['access','access'],['unavailable','checking'],['unknown','unknown'],['unavailable','checking'],['unavailable','checking'],['unavailable','waiting'],['ready','recovering'],['unavailable','waiting'],['ready','recovering'],['ready','ready']]){
    state=nextState(state,signal);assert.equal(state.state,expected);
  }
});
test('fixed signed-out check, no automatic access fallback on denials or malformed status',async()=>{
  let calls=0;
  for(const [code,state] of [[401,'access'],[403,'access'],[429,'unknown'],[200,'unknown'],[503,'unavailable'],[502,'unavailable']]){
    assert.equal(await observe(async(url,opts)=>{
      calls++;assert.equal(url,'https://workspace.braintime.science/workspace/status');
      assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');assert.equal(opts.redirect,'error');
      return Response.json({},{status:code});
    },true),state);assert.equal(calls,1);calls=0;
  }
  assert.equal(await observe(()=>{calls++},false),'offline');assert.equal(calls,0);
  assert.equal(await observe(async()=>{throw Error()},true),'unknown');
});
