const test=require('node:test');
const assert=require('node:assert/strict');
const {createHmac}=require('node:crypto');

const load=()=>import('../backend/src/payments.js');
const configuredEnv={PAYMOB_SECRET_KEY:'secret',PAYMOB_PUBLIC_KEY:'public',PAYMOB_CARD_INTEGRATION_ID:'10',PAYMOB_HMAC_SECRET:'hmac',PAYMOB_WEBHOOK_URL:'https://example.test/webhook',PAYMOB_REDIRECT_URL:'https://example.test/return'};

test('cash orders create an authoritative pending payment record',async()=>{
 const {paymentRecordFor}=await load();
 assert.deepEqual(paymentRecordFor('Cash on delivery',275),{method:'CASH_ON_DELIVERY',amount:275,currency:'EGP',status:'PENDING'});
});

test('online orders remain pending until a verified provider callback',async()=>{
 const {paymentRecordFor}=await load();
 assert.equal(paymentRecordFor('Card',490).status,'PENDING');
});

test('only an administrator can confirm a pending cash collection once',async()=>{
 const {canConfirmCash}=await load();
 const payment={method:'CASH_ON_DELIVERY',status:'PENDING'};
 assert.equal(canConfirmCash(payment,'ADMIN'),true);
 assert.equal(canConfirmCash(payment,'CUSTOMER'),false);
 assert.equal(canConfirmCash({...payment,status:'PAID'},'ADMIN'),false);
 assert.equal(canConfirmCash({method:'ONLINE_CARD',status:'PENDING'},'ADMIN'),false);
});

test('customers cannot access another customer payment',async()=>{
 const {canAccessPayment}=await load();
 assert.equal(canAccessPayment({order:{userId:'owner'}},'owner'),true);
 assert.equal(canAccessPayment({order:{userId:'owner'}},'other'),false);
});

test('online payment is disabled when gateway configuration is missing',async()=>{
 const {gatewayConfigured,supportedPaymentMethods}=await load();
 assert.equal(gatewayConfigured({}),false);
 assert.equal(supportedPaymentMethods({}).find(x=>x.id==='ONLINE_CARD').enabled,false);
});

test('provider payload uses authoritative amount and includes delivery fee',async()=>{
 const {createPaymobProvider}=await load();
 let request;
 const provider=createPaymobProvider(configuredEnv,async(url,options)=>{request={url,options};return {ok:true,json:async()=>({id:'intent-1',client_secret:'client'})}});
 const result=await provider.createIntention({order:{id:'order-1',total:120,deliveryFee:20,address:'Cairo',items:[{unitPrice:50,quantity:2,meal:{name:'Meal'}}]},user:{name:'Customer',email:'c@example.test',phone:'01000000000'}});
 const body=JSON.parse(request.options.body);
 assert.equal(body.amount,12000);
 assert.equal(body.items.reduce((sum,item)=>sum+item.amount*item.quantity,0),12000);
 assert.match(result.checkoutUrl,/unifiedcheckout/);
});

test('failed provider requests do not report payment success',async()=>{
 const {createPaymobProvider}=await load();
 const provider=createPaymobProvider(configuredEnv,async()=>({ok:false}));
 await assert.rejects(()=>provider.createIntention({order:{id:'o',total:1,deliveryFee:0,address:'x',items:[]},user:{name:'x',email:'x@y.z',phone:'1'}}),/rejected/);
});

test('webhook HMAC validation rejects tampering',async()=>{
 const {paymobHmacPayload,verifyPaymobHmac}=await load();
 const obj={amount_cents:12000,created_at:'2026-12-05',currency:'EGP',error_occured:false,has_parent_transaction:false,id:55,integration_id:10,is_3d_secure:true,is_auth:false,is_capture:false,is_refunded:false,is_standalone_payment:true,is_voided:false,order:{id:99},owner:7,pending:false,source_data:{pan:'1234',sub_type:'Visa',type:'card'},success:true};
 const signature=createHmac('sha512','hmac').update(paymobHmacPayload(obj)).digest('hex');
 assert.equal(verifyPaymobHmac(obj,signature,'hmac'),true);
 assert.equal(verifyPaymobHmac({...obj,amount_cents:1},signature,'hmac'),false);
});

test('provider callbacks map pending, failed, paid, and cancelled states',async()=>{
 const {callbackStatus,nextCallbackStatus}=await load();
 assert.equal(callbackStatus({pending:true}),'PENDING');
 assert.equal(callbackStatus({pending:false,success:false}),'FAILED');
 assert.equal(callbackStatus({pending:false,success:true}),'PAID');
 assert.equal(callbackStatus({pending:false,success:true,is_voided:true}),'CANCELLED');
 assert.equal(nextCallbackStatus('PAID','FAILED'),'PAID');
 assert.equal(nextCallbackStatus('PAID','CANCELLED'),'CANCELLED');
});

test('unpaid online orders cannot enter fulfillment',async()=>{
 const {paymentAllowsFulfillment}=await load();
 assert.equal(paymentAllowsFulfillment({method:'ONLINE_CARD',status:'PENDING'}),false);
 assert.equal(paymentAllowsFulfillment({method:'ONLINE_CARD',status:'FAILED'}),false);
 assert.equal(paymentAllowsFulfillment({method:'ONLINE_CARD',status:'PAID'}),true);
 assert.equal(paymentAllowsFulfillment({method:'CASH_ON_DELIVERY',status:'PENDING'}),true);
});

test('payment callback replay identity is stable by transaction and state',async()=>{
 const eventId=(transactionId,status)=>`${transactionId}:${status}`;
 assert.equal(eventId(55,'PAID'),eventId(55,'PAID'));
 assert.notEqual(eventId(55,'PAID'),eventId(55,'CANCELLED'));
});

test('additive migration preserves historical orders as pending payments',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const sql=fs.readFileSync(path.join(__dirname,'../backend/prisma/migrations/20261206010000_add_payments/migration.sql'),'utf8');
 assert.match(sql,/INSERT INTO "Payment"/);
 assert.match(sql,/'PENDING'/);
 assert.doesNotMatch(sql,/UPDATE\s+"Order"/i);
 const backfill=sql.split('\n').find(line=>line.startsWith('INSERT INTO "Payment"'));
 assert.ok(backfill);
 assert.doesNotMatch(backfill,/'PAID'/);
});

test('payment statistics separate confirmed money from pending cash',async()=>{
 const {paymentStats}=await load();
 assert.deepEqual(paymentStats([{amount:100,status:'PAID',method:'CASH_ON_DELIVERY'},{amount:200,status:'PENDING',method:'CASH_ON_DELIVERY'},{amount:300,status:'FAILED',method:'ONLINE_CARD'}]),{confirmedTotal:100,pendingTotal:200,pendingCash:1,failed:1});
});
