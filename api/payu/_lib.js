import crypto from 'node:crypto';

export function getPayuConfig(env = process.env) {
  const key = String(env.PAYU_MERCHANT_KEY || '').trim();
  const salt = String(env.PAYU_MERCHANT_SALT || '').trim();
  const payuEnv = String(env.PAYU_ENV || 'test').trim().toLowerCase();
  const actionUrl = payuEnv === 'prod' || payuEnv === 'production'
    ? 'https://secure.payu.in/_payment'
    : 'https://test.payu.in/_payment';

  return { key, salt, payuEnv, actionUrl };
}

export function generatePayuRequestHash({
  key,
  txnid,
  amount,
  productinfo,
  firstname,
  email,
  udf1 = '',
  udf2 = '',
  udf3 = '',
  udf4 = '',
  udf5 = '',
  salt,
}) {
  // PayU SHA-512 request formula:
  // sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
  const hashSequence = [
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    udf1,
    udf2,
    udf3,
    udf4,
    udf5,
    '',
    '',
    '',
    '',
    '',
    salt,
  ].join('|');

  return crypto.createHash('sha512').update(hashSequence).digest('hex');
}

export function verifyPayuResponseHash(payload, salt) {
  const {
    status = '',
    udf1 = '',
    udf2 = '',
    udf3 = '',
    udf4 = '',
    udf5 = '',
    email = '',
    firstname = '',
    productinfo = '',
    amount = '',
    txnid = '',
    key = '',
    hash = '',
    additionalCharges = '',
  } = payload || {};

  if (!hash || !salt) return false;

  const baseFields = [
    salt,
    status,
    '',
    '',
    '',
    '',
    '',
    udf5,
    udf4,
    udf3,
    udf2,
    udf1,
    email,
    firstname,
    productinfo,
    amount,
    txnid,
    key,
  ];

  const sequence = additionalCharges
    ? [additionalCharges, ...baseFields].join('|')
    : baseFields.join('|');

  const expected = crypto.createHash('sha512').update(sequence).digest('hex');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'utf8');
  const providedBuf = Buffer.from(String(hash).toLowerCase(), 'utf8');

  return expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function buildPayuPaymentPayload(body, origin, env = process.env) {
  const { key, salt, actionUrl } = getPayuConfig(env);
  if (!key || !salt) {
    const err = new Error('PayU merchant credentials are not configured on the server.');
    err.status = 503;
    err.code = 'PAYU_NOT_CONFIGURED';
    throw err;
  }

  const numericAmount = Number(body?.amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 1 || numericAmount > 500000) {
    const err = new Error('Please enter a valid donation amount between ₹1 and ₹5,00,000.');
    err.status = 400;
    err.code = 'INVALID_AMOUNT';
    throw err;
  }

  const amount = numericAmount.toFixed(2);
  const firstname = String(body?.firstname || 'Supporter').trim().slice(0, 60) || 'Supporter';
  const email = String(body?.email || 'supporter@digibouquet.app').trim().slice(0, 100) || 'supporter@digibouquet.app';
  const phone = String(body?.phone || '9999999999').replace(/\D/g, '').slice(0, 10) || '9999999999';
  const note = String(body?.message || '').trim().slice(0, 150);
  const productinfo = 'Digibouquet Founder Donation';
  const txnid = `DBQ${Date.now()}${Math.floor(Math.random() * 1000)}`;
  const callbackUrl = `${origin}/api/payu/callback`;

  const hash = generatePayuRequestHash({
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    udf1: note,
    salt,
  });

  return {
    actionUrl,
    params: {
      key,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      phone,
      udf1: note,
      surl: callbackUrl,
      furl: callbackUrl,
      hash,
    },
  };
}

export function buildCallbackRedirectPath(payload, env = process.env) {
  const { salt } = getPayuConfig(env);
  const isValid = verifyPayuResponseHash(payload, salt);
  const rawStatus = String(payload?.status || '').toLowerCase();

  let status = 'failed';
  if (!isValid) {
    status = 'invalid';
  } else if (rawStatus === 'success') {
    status = 'success';
  }

  const qs = new URLSearchParams();
  qs.set('status', status);
  if (payload?.txnid) qs.set('txnid', String(payload.txnid));
  if (payload?.mihpayid) qs.set('mihpayid', String(payload.mihpayid));
  if (payload?.amount) qs.set('amount', String(payload.amount));
  if (payload?.error_Message) qs.set('msg', String(payload.error_Message));
  else if (payload?.field9) qs.set('msg', String(payload.field9));

  return `/donation-status?${qs.toString()}`;
}
