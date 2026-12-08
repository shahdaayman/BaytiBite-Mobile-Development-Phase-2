const test=require('node:test');
const assert=require('node:assert/strict');

test('CORS permits configured origins exactly and permits non-browser requests',async()=>{
  const {corsDecision}=await import('../backend/src/security.js');
  const env={NODE_ENV:'production',CORS_ALLOWED_ORIGINS:'https://app.example.com'};
  assert.equal(corsDecision(undefined,env),true);
  assert.equal(corsDecision('https://app.example.com/',env),true);
  assert.equal(corsDecision('https://evil.example.com',env),false);
  assert.equal(corsDecision('https://app.example.com.evil.test',env),false);
});

test('production configuration fails closed and accepts a complete secure setup',async()=>{
  const {validateProductionEnv}=await import('../backend/src/security.js');
  assert.equal(validateProductionEnv({NODE_ENV:'production'}).ok,false);
  const env={NODE_ENV:'production',JWT_SECRET:'j'.repeat(32),OTP_HMAC_SECRET:'o'.repeat(32),DATABASE_URL:'postgresql://u:p@db/x?sslmode=require',CORS_ALLOWED_ORIGINS:'https://app.example.com',REDIS_URL:'rediss://cache.example.com',TRUST_PROXY_HOPS:'1',SMTP_SECURE:'true',SMTP_PORT:'465',PUBLIC_API_URL:'https://api.example.com',PAYMOB_ENABLED:'false'};
  assert.deepEqual(validateProductionEnv(env),{ok:true,errors:[]});
});

test('JWT validation is pinned and revoked or stale sessions are rejected',async()=>{
  const {jwtVerificationOptions,sessionAccepts}=await import('../backend/src/security.js');
  assert.deepEqual(jwtVerificationOptions({JWT_ISSUER:'issuer',JWT_AUDIENCE:'audience'}),{algorithms:['HS256'],issuer:'issuer',audience:'audience'});
  const future=new Date(Date.now()+60000),payload={sub:'u1',ver:2};
  const active={userId:'u1',expiresAt:future,revokedAt:null,user:{sessionVersion:2}};
  assert.equal(sessionAccepts(active,payload),true);
  assert.equal(sessionAccepts({...active,revokedAt:new Date()},payload),false);
  assert.equal(sessionAccepts(active,{...payload,ver:1}),false);
});

test('sensitive logs, rate keys, and admin provisioning policy are safe',async()=>{
  const {accountRateKey,provisioningDecision,sanitizeLogValue}=await import('../backend/src/security.js');
  assert.equal(accountRateKey(' USER@example.com '),accountRateKey('user@example.com'));
  assert.notEqual(accountRateKey('one@example.com'),accountRateKey('two@example.com'));
  assert.deepEqual(sanitizeLogValue({password:'secret',nested:{authorization:'Bearer abc',safe:'ok'}}),{nested:{safe:'ok'}});
  assert.equal(provisioningDecision({id:'existing'}),'reject-existing');
  assert.equal(provisioningDecision(null),'create');
});

test('payment initiation policy blocks concurrent and ambiguous retries',async()=>{
  const {createPaymobProvider,initiationCanStart}=await import('../backend/src/payments.js');
  const base={providerReference:null,status:'PENDING'};
  assert.equal(initiationCanStart({...base,initiationState:'IDLE'}),true);
  assert.equal(initiationCanStart({...base,initiationState:'RESERVED'}),false);
  assert.equal(initiationCanStart({...base,initiationState:'AMBIGUOUS'}),false);
  const env={PAYMOB_SECRET_KEY:'secret',PAYMOB_PUBLIC_KEY:'public',PAYMOB_CARD_INTEGRATION_ID:'1',PAYMOB_HMAC_SECRET:'hmac',PAYMOB_WEBHOOK_URL:'https://api.example/webhook',PAYMOB_REDIRECT_URL:'https://app.example/return'};
  const provider=createPaymobProvider(env,async()=>{throw new Error('timeout')});
  await assert.rejects(()=>provider.createIntention({order:{id:'o1',total:10,address:'Cairo',deliveryFee:0,items:[]},user:{name:'User',email:'u@example.com',phone:'+201000000000'}}),error=>error.status===503&&error.ambiguous===true);
});

test('Helmet emits browser hardening headers without forcing HSTS in development',async()=>{
  const express=(await import('../backend/node_modules/express/index.js')).default;
  const helmet=(await import('../backend/node_modules/helmet/index.mjs')).default;
  const {helmetOptions}=await import('../backend/src/security.js');
  const app=express();app.use(helmet(helmetOptions({NODE_ENV:'development'})));app.get('/',(req,res)=>res.send('ok'));
  const server=await new Promise(resolve=>{const value=app.listen(0,'127.0.0.1',()=>resolve(value))});
  try{const response=await fetch(`http://127.0.0.1:${server.address().port}/`);assert.equal(response.headers.get('x-content-type-options'),'nosniff');assert.equal(response.headers.get('x-frame-options'),'SAMEORIGIN');assert.equal(response.headers.has('strict-transport-security'),false)}finally{await new Promise(resolve=>server.close(resolve))}
});

test('account and authenticated limiters return friendly 429 responses',async()=>{
  const express=(await import('../backend/node_modules/express/index.js')).default;
  const {createRateLimitInfrastructure}=await import('../backend/src/rateLimits.js');
  const rate=await createRateLimitInfrastructure({NODE_ENV:'test'}),app=express();app.use(express.json());
  app.post('/login',rate.limiter({windowMs:60000,limit:1,prefix:'test-login',keyGenerator:rate.accountKey}),(req,res)=>res.json({ok:true}));
  app.post('/password',(req,res,next)=>{req.userId='u1';next()},rate.limiter({windowMs:60000,limit:1,prefix:'test-password',keyGenerator:req=>req.userId}),(req,res)=>res.json({ok:true}));
  const server=await new Promise(resolve=>{const value=app.listen(0,'127.0.0.1',()=>resolve(value))}),base=`http://127.0.0.1:${server.address().port}`;
  try{assert.equal((await fetch(`${base}/login`,{method:'POST',headers:{'content-type':'application/json'},body:'{"email":"User@example.com"}'})).status,200);const loginLimited=await fetch(`${base}/login`,{method:'POST',headers:{'content-type':'application/json'},body:'{"email":" user@example.com "}'});assert.equal(loginLimited.status,429);assert.equal(typeof (await loginLimited.json()).retryAfter,'number');assert.equal((await fetch(`${base}/password`,{method:'POST'})).status,200);assert.equal((await fetch(`${base}/password`,{method:'POST'})).status,429)}finally{await rate.close();await new Promise(resolve=>server.close(resolve))}
});
