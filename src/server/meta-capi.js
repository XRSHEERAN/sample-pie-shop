/**
 * Meta Conversions API sender (server side).
 * Token comes only from the META_CAPI_ACCESS_TOKEN hosting secret.
 * Never commit a token, never log it. Without a token, events are
 * skipped silently so local/dev runs do not fail.
 */
const crypto = require('crypto');
const https = require('https');

const DATASET_ID = process.env.META_DATASET_ID || '4039447606274794';
const API_VERSION = process.env.META_CAPI_API_VERSION || 'v25.0';
const ALLOWED_EVENTS = [
  'ViewContent', 'Search', 'AddToCart',
  'InitiateCheckout', 'AddPaymentInfo', 'Purchase',
];

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

// Normalization follows Meta Parameter Builder rules: lowercase,
// trim, strip punctuation/spaces where the field requires it.
function normalize(field, value) {
  if (value === undefined || value === null) return null;
  let v = String(value).trim().toLowerCase();
  if (!v) return null;
  if (field === 'ph') {
    v = v.replace(/[^0-9]/g, '').replace(/^00/, '');
  } else if (field === 'st' || field === 'country') {
    v = v.replace(/[^a-z]/g, '');
    if (v.length !== 2) return null;
  } else if (field === 'zp') {
    v = v.replace(/[^a-z0-9]/g, '');
  } else if (field === 'ct') {
    v = v.replace(/[^a-z]/g, '');
  } else if (field === 'fn' || field === 'ln') {
    v = v.replace(/[^a-z\u00c0-\u024f]/g, '');
  }
  return v || null;
}

function hashedUserData(fields) {
  const out = {};
  Object.keys(fields || {}).forEach(function(field) {
    const v = normalize(field, fields[field]);
    if (v) out[field] = [sha256(v)];
  });
  return out;
}

function sanitizeCustomData(input) {
  const data = {};
  if (!input || typeof input !== 'object') return data;
  if (Array.isArray(input.content_ids)) {
    data.content_ids = input.content_ids.slice(0, 100)
        .map(function(id) { return String(id).slice(0, 100); });
    data.content_type = 'product';
  }
  if (typeof input.content_name === 'string') {
    data.content_name = input.content_name.slice(0, 200);
  }
  if (typeof input.search_string === 'string') {
    data.search_string = input.search_string.slice(0, 200);
  }
  const value = Number(input.value);
  if (isFinite(value) && value >= 0) {
    data.value = Math.round(value * 100) / 100;
    data.currency = 'USD';
  }
  const numItems = parseInt(input.num_items, 10);
  if (isFinite(numItems) && numItems > 0) data.num_items = numItems;
  return data;
}

function buildPayload(event) {
  const payload = {
    data: [{
      event_name: event.event_name,
      event_time: Math.floor(Date.now() / 1000),
      event_id: event.event_id,
      action_source: 'website',
      event_source_url: event.event_source_url,
      user_data: event.user_data || {},
      custom_data: sanitizeCustomData(event.custom_data),
    }],
    partner_agent: 'sample-pie-shop-meta-capi-1.0.0',
  };
  if (process.env.META_CAPI_TEST_EVENT_CODE) {
    payload.test_event_code = process.env.META_CAPI_TEST_EVENT_CODE;
  }
  return payload;
}

function sendEvent(event) {
  return new Promise(function(resolve) {
    const token = process.env.META_CAPI_ACCESS_TOKEN;
    if (!token || ALLOWED_EVENTS.indexOf(event.event_name) === -1) {
      resolve({skipped: true});
      return;
    }
    const body = JSON.stringify(Object.assign(
        buildPayload(event), {access_token: token}));
    const req = https.request({
      hostname: 'graph.facebook.com',
      path: '/' + API_VERSION + '/' + DATASET_ID + '/events',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
      },
      timeout: 3000,
    }, function(res) {
      let chunks = '';
      res.on('data', function(c) { chunks += c; });
      res.on('end', function() {
        let ok = false;
        try {
          ok = res.statusCode >= 200 && res.statusCode < 300 &&
              JSON.parse(chunks).events_received >= 1;
        } catch (e) { ok = false; }
        if (!ok) {
          console.error('Meta CAPI ' + event.event_name +
              ' not accepted, status ' + res.statusCode);
        }
        resolve({ok: ok, status: res.statusCode});
      });
    });
    req.on('timeout', function() { req.destroy(); resolve({ok: false}); });
    req.on('error', function() { resolve({ok: false}); });
    req.end(body);
  });
}

function userDataFromRequest(req, hashedFields) {
  const userData = hashedUserData(hashedFields);
  const cookies = req.cookies || {};
  if (cookies._fbp) userData.fbp = cookies._fbp;
  if (cookies._fbc) {
    userData.fbc = cookies._fbc;
  } else if (req.query && req.query.fbclid) {
    userData.fbc = 'fb.1.' + Date.now() + '.' + req.query.fbclid;
  }
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      (req.connection && req.connection.remoteAddress);
  if (ip) userData.client_ip_address = ip;
  if (req.headers['user-agent']) {
    userData.client_user_agent = req.headers['user-agent'];
  }
  return userData;
}

module.exports = {
  ALLOWED_EVENTS: ALLOWED_EVENTS,
  buildPayload: buildPayload,
  hashedUserData: hashedUserData,
  normalize: normalize,
  sanitizeCustomData: sanitizeCustomData,
  sendEvent: sendEvent,
  userDataFromRequest: userDataFromRequest,
};
