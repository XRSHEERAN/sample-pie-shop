/**
 *
 *  Online store PWA sample.
 *  Copyright 2017 Google Inc. All rights reserved.
 *
 *  Licensed under the Apache License, Version 2.0 (the "License");
 *  you may not use this file except in compliance with the License.
 *  You may obtain a copy of the License at
 *
 *      https://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License
 *
 */

const crypto = require('crypto');
const metaCapi = require('../meta-capi');

function contentIds(cart) {
  if (!cart || !cart.items) return '';
  return Object.values(cart.items).map((item) => item.id).join(',');
}

const payment = {
  get: (req, res) => {
    res.render('payment', {
      cart: req.session.cart,
      metaContentIds: contentIds(req.session.cart),
      layout: req.query.fragment ? 'fragment' : 'layout',
      scripts: ['/js/meta_main.js'],
      title: 'PWA Shop: Payment',
    });
  },
  pay: (req, res) => {
    const cart = req.session.cart;
    if (cart && cart.totalQty) {
      const purchase = {
        event_id: 'purchase-' + crypto.randomBytes(16).toString('hex'),
        content_ids: contentIds(cart),
        value: cart.totalPrice,
        num_items: cart.totalQty,
      };
      req.session.metaPurchase = purchase;
      // Server Purchase is authoritative; the confirmation page fires
      // the browser copy with the same event_id for deduplication.
      metaCapi.sendEvent({
        event_name: 'Purchase',
        event_id: purchase.event_id,
        event_source_url: req.protocol + '://' + req.get('host') +
            '/confirmation',
        user_data: metaCapi.userDataFromRequest(req, {
          fn: req.body['billing-given-name'],
          ln: req.body['billing-family-name'],
          ct: req.body['billing-locality'],
          st: req.body['billing-state'],
          zp: req.body['billing-postal-code'],
          country: req.body['billing-country'],
        }),
        custom_data: {
          content_ids: purchase.content_ids.split(',').filter(Boolean),
          value: Number(purchase.value),
          currency: 'USD',
          num_items: purchase.num_items,
        },
      });
    }
    req.session.cart = null;
    res.redirect('/confirmation');
  },
  confirm: (req, res) => {
    const metaPurchase = req.session.metaPurchase;
    req.session.metaPurchase = null;
    res.render('confirmation', {
      cart: req.session.cart,
      metaPurchase: metaPurchase,
      layout: req.query.fragment ? 'fragment' : 'layout',
      scripts: ['/js/meta_main.js'],
    });
  },
};

export default payment;
