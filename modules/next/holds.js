/* Build 869: HOLD MENUS ON THE REST OF THE LISTS (rule 6, gestures.js).

   Press and hold a row on a phone and its short menu opens, the same as in
   Brainstorm, Today, Production, Sales, Press and Social. These lists have
   no "done" or "later" act of their own, so they take no swipe and nothing
   reorders: only the menu.
   - Product cards: Open, Start production, Add to a goal.
   - Sourcing materials: Open, Log a roll from its tag, Add to a goal.
   - Sourcing suppliers: Open, Ask for a sample or quote.
   - Money, Who owes us: Open the order, Add to a goal.
   Every item is the classic handler the row's own buttons already use.
   Registration only; nothing here runs before <body> exists. */
(function(){
  'use strict';
  const VN = window.VN;
  if (!VN || !VN.gestures || VN.__holds869) return;
  VN.__holds869 = true;
  const fn = name => typeof window[name] === 'function' ? window[name] : null;
  const call = (name, ...a) => { const f = fn(name); if (f) { try { return f.apply(window, a); } catch(e){ console.warn('[VN holds]', name, e); } } };
  const argOf = (el, name) => { const m = String((el && el.getAttribute('onclick')) || '').match(new RegExp(name + "\\('([^']+)'")); return m ? m[1] : ''; };
  const S = () => window.STATE || {};
  const find = (list, id) => (Array.isArray(list) ? list : []).find(x => x && x.id === id) || null;
  const goal = (kind, id, title) => fn('vnBsTrack') ? [{ label: 'Add to a goal', run: () => window.vnBsTrack(kind, id, title || '') }] : [];

  /* Product: the phone product list. */
  VN.gestures.register({
    row: el => el.closest('.mob-style-card[onclick^="openDp("]'),
    ignore: '[onclick*="flagOpen"]',
    id: r => argOf(r, 'openDp'),
    menu: r => {
      const id = argOf(r, 'openDp'), s = find(S().styles, id);
      const items = [{ label: 'Open', run: () => call('openDp', id) }];
      if (s && s.status !== 'archived' && VN.production && VN.production.start) items.push({ label: 'Start production', run: () => VN.production.start({ sid: id, season: String(s.season || '').trim() }) });
      return items.concat(goal('style', id, s && s.name));
    }
  });

  /* Sourcing: materials and suppliers. */
  VN.gestures.register({
    row: el => el.closest('#mat-grid > .mat-card[onclick^="openMatModal("]'),
    id: r => argOf(r, 'openMatModal'),
    menu: r => {
      const id = argOf(r, 'openMatModal'), m = find(S().materials, id);
      const items = [{ label: 'Open', run: () => call('openMatModal', id) }];
      if (fn('vnRollLog')) items.push({ label: 'Log a roll', run: () => call('vnRollLog', {}) });   // Build 997: scan or type it in
      return items.concat(goal('material', id, m && m.name));
    }
  });
  VN.gestures.register({
    row: el => el.closest('#vendor-grid > .vendor-card'),
    ok: r => !!$open(r),
    id: r => argOf($open(r), 'openVendorModal'),
    menu: r => {
      const id = argOf($open(r), 'openVendorModal');
      const items = [{ label: 'Open', run: () => call('openVendorModal', id) }];
      if (fn('srcAskOpen')) items.push({ label: 'Ask for a sample or quote', run: () => call('srcAskOpen') });
      return items;
    }
  });
  function $open(card){ return card && card.querySelector('[onclick^="openVendorModal("]'); }

  /* Money: Who owes us. */
  VN.gestures.register({
    row: el => el.closest('.vn-cmd-row[data-order]'),
    id: r => r.dataset.order,
    menu: r => {
      const id = r.dataset.order, o = find(S().slOrders, id);
      const items = [];
      if (fn('slOpenOrderDetail')) items.push({ label: 'Open the order', run: () => call('slOpenOrderDetail', id) });
      return items.concat(goal('order', id, o && (o.account || o.buyerName || ('#' + id))));
    }
  });
})();
