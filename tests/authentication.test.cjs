const test=require('node:test');
const assert=require('node:assert/strict');

const user={id:'user-1',name:'Customer',email:'customer@example.com',phone:'01012345678',passwordHash:'never expose this',emailVerified:true};

test('signup response requests verification and contains no authenticated session',async()=>{
  const {registrationResponse}=await import('../backend/src/authResponses.js');
  const response=registrationResponse();
  assert.deepEqual(response,{verificationRequired:true});
  assert.equal('token' in response,false);
});

test('only login response contains a valid JWT session',async()=>{
  const {loginResponse}=await import('../backend/src/authResponses.js');
  const response=loginResponse(user,'a-secure-test-secret-that-is-long-enough');
  assert.equal(typeof response.token,'string');
  assert.ok(response.token.split('.').length===3);
  assert.equal(response.user.id,user.id);
});
