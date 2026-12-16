/**
 * Meta Pixel + Conversions API dual-send helper.
 * One event_id per event: the browser Pixel and the server copy
 * (POST /api/meta-capi) share it so Meta deduplicates the pair.
 * PageView is browser-only (fired from the Pixel block in head.hbs
 * and on SPA route changes via page-init.js).
 */
const COMMERCE_EVENTS = [
  'ViewContent', 'Search', 'AddToCart',
  'InitiateCheckout', 'AddPaymentInfo', 'Purchase',
];

function newEventId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return 'evt-' + Date.now() + '-' + Math.random().toString(16).slice(2);
}

export function trackMetaEvent(eventName, customData, eventId) {
  const id = eventId || newEventId();
  if (typeof window.fbq === 'function') {
    window.fbq('track', eventName, customData || {}, {eventID: id});
  }
  if (COMMERCE_EVENTS.indexOf(eventName) !== -1) {
    const payload = JSON.stringify({
      event_name: eventName,
      event_id: id,
      event_source_url: window.location.href,
      custom_data: customData || {},
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/meta-capi',
          new Blob([payload], {type: 'application/json'}));
    } else {
      fetch('/api/meta-capi', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: payload,
        keepalive: true,
        credentials: 'include',
      }).catch(function() {});
    }
  }
  return id;
}

export function trackPageView() {
  const now = Date.now();
  // The Pixel block in head.hbs already fired for this URL on load;
  // only fire again for SPA route changes to a different URL.
  if (window.__metaPageViewUrl === window.location.href &&
      now - (window.__metaPageViewAt || 0) < 2000) {
    return;
  }
  window.__metaPageViewUrl = window.location.href;
  window.__metaPageViewAt = now;
  if (typeof window.fbq === 'function') window.fbq('track', 'PageView');
}

function customDataFrom(el) {
  const data = {};
  if (el.dataset.contentId) {
    data.content_ids = el.dataset.contentId.split(',').filter(Boolean);
    data.content_type = 'product';
  }
  if (el.dataset.contentName) data.content_name = el.dataset.contentName;
  if (el.dataset.searchString) data.search_string = el.dataset.searchString;
  if (el.dataset.value) {
    data.value = parseFloat(el.dataset.value);
    data.currency = el.dataset.currency || 'USD';
  }
  if (el.dataset.numItems) data.num_items = parseInt(el.dataset.numItems, 10);
  return data;
}

export function initMetaEvents() {
  document.querySelectorAll('[data-meta-event]').forEach(function(el) {
    if (el.dataset.metaSent) return;
    el.dataset.metaSent = '1';
    trackMetaEvent(el.dataset.metaEvent, customDataFrom(el),
        el.dataset.metaEventId || undefined);
  });
  document.querySelectorAll('form[data-meta-form-event]')
      .forEach(function(form) {
        if (form.dataset.metaBound) return;
        form.dataset.metaBound = '1';
        form.addEventListener('submit', function() {
          trackMetaEvent(form.dataset.metaFormEvent, customDataFrom(form));
        });
      });
}
