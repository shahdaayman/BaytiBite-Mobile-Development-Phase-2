const test=require('node:test');
const assert=require('node:assert/strict');
const {createSingleFlightInitializer,initializeSession}=require('../.test-build/utils/sessionInitialization.js');

test('valid restored session loads protected application data',async()=>{let loads=0;assert.equal(await initializeSession(async()=>true,async()=>{loads++}),true);assert.equal(loads,1)});
test('invalid or absent restored session does not load protected data',async()=>{let loads=0;assert.equal(await initializeSession(async()=>false,async()=>{loads++}),false);assert.equal(loads,0)});
test('session initialization and auth navigation are single-flight',async()=>{let calls=0;const initialize=createSingleFlightInitializer(async()=>{calls++;await Promise.resolve()});const first=initialize();const second=initialize();assert.equal(first,second);await Promise.all([first,second]);assert.equal(calls,1)});
