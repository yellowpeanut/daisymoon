/* ==========================================
   in-progress.js — picks image by hour
   ========================================== */

(() => {
  'use strict';

  // Mapping of hour (0–23) → image filename.
  // 21–03 → 00, 04–05 → 04, 19–20 → 19, all other hours use their own image.
  const IMAGES = [
    '00_150639481_p1.png', // 00
    '00_150639481_p1.png', // 01
    '00_150639481_p1.png', // 02
    '00_150639481_p1.png', // 03
    '04_144134062_p1.png', // 04
    '04_144134062_p1.png', // 05
    '06_150639481_p2.png', // 06
    '07_147220561_p1.png', // 07
    '08_139299268_p1.png', // 08
    '09_143042407_p0.png', // 09
    '10_141107157_p0.png', // 10
    '11_141721656_p0.png', // 11
    '12_139299268_p0.png', // 12
    '13_147220561_p2.png', // 13
    '14_144305387_p0.png', // 14
    '15_141961402_p0.png', // 15
    '16_139685122_p0.png', // 16
    '17_141395986_p0.png', // 17
    '18_140355267_p1.png', // 18
    '19_140355267_p0.png', // 19
    '19_140355267_p0.png', // 20
    '00_150639481_p1.png', // 21
    '00_150639481_p1.png', // 22
    '00_150639481_p1.png', // 23
  ];

  const hour = new Date().getHours();
  const filename = IMAGES[hour];
  const src = `../img/md/${filename}`;

  const img = document.getElementById('wipImg');
  const link = document.getElementById('wipLink');

  img.src = src;

  // Filename format: <hour>_<pixivId>_p<page>.png
  // Derive the pixiv artwork link from the ID.
  const match = filename.match(/_(\d+)_/);
  if (match) {
    link.href = `https://www.pixiv.net/artworks/${match[1]}`;
  } else {
    link.href = src;
  }
})();