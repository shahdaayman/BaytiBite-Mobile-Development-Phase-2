const test=require('node:test');
const assert=require('node:assert/strict');
const {AppError,mapError}=require('../.test-build/utils/errors.js');

const cases=[
  ['CONFIGURATION','Service unavailable'],
  ['NETWORK','Connection problem'],
  ['TIMEOUT','Request timed out'],
  ['INVALID_CREDENTIALS','Unable to log in'],
  ['DUPLICATE_REGISTRATION','Account already exists'],
  ['EMAIL_UNVERIFIED','Email verification needed'],
  ['OTP_INVALID','Code not accepted'],
  ['OTP_RATE_LIMIT','Please wait'],
  ['EMAIL_DELIVERY','Email could not be sent'],
  ['SESSION_EXPIRED','Session expired'],
  ['VALIDATION','Check your details'],
  ['SERVER','Something went wrong'],
  ['LOCATION_PERMISSION','Location permission needed'],
  ['GPS_UNAVAILABLE','Location unavailable'],
  ['GEOCODING','Address lookup unavailable'],
];

test('maps known technical error codes to friendly copy',()=>{
  for(const [code,title] of cases){
    const result=mapError(new AppError(code,'technical detail'));
    assert.equal(result.title,title);
    assert.ok(result.message.length>10);
    assert.doesNotMatch(result.message,/technical detail|EXPO_PUBLIC|API_URL/);
  }
});

test('maps unknown thrown values to safe fallback copy',()=>{
  assert.deepEqual(mapError(new Error('database password leaked')),{
    title:'Something went wrong',
    message:'Please try again. If the problem continues, come back later.',
  });
  assert.deepEqual(mapError('raw failure'),mapError(null));
});
