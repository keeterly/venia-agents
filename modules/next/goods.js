/* VENIA OS next design: Goods (screen key 'gd'), Build 763.
   Goods itself (its records, its screen and every write) is modules/goods/
   goods.js, which runs in both designs. This file only registers the screen
   with the frame: the large title, Products and Batches as the segmented
   control, "+ Product" as the one action and Goods settings in "…". Its
   look is goods.css beside it. Nothing here writes STATE or keeps storage.
   While Goods is off for a workspace the screen does not exist, so none of
   this is ever painted. */
(function(){
  'use strict';
  if (!window.VN || window.__vnGoods) return;
  window.__vnGoods = true;
  const VN = window.VN;
  VN.module('gd', {
    title: () => { const s = document.getElementById('cp-screen-gd'); const n = s && s.querySelector('.ag-nav-item.active'); const t = n && n.dataset.tab;
      return t === 'settings' ? 'Goods settings' : 'Goods'; },
    views: [
      { label: 'Products', nav: 'products' },
      { label: 'Batches', nav: 'batches' }
    ],
    more: [ { label: 'Goods settings', nav: 'settings' } ],
    primary: '.gd-add'
  });
})();
