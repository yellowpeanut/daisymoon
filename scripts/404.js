/* ==========================================
   404.js — random artist image
   ========================================== */

(() => {
  'use strict';

  const COUNT = 6; // 0.png … 5.png
  const idx = Math.floor(Math.random() * COUNT);

  const img = document.getElementById('notfoundImg');
  if (img) img.src = `../img/ntmrs/${idx}.png`;
})();