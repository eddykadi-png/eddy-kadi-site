/* Renders every page of the site from content.js and i18n.js.
   Each HTML page sets data-page on <main>; this script fills in the
   shared header, footer and photo viewer, then the parts that page has.
   You should not need to edit this file to add photos or text. */
(function () {
  "use strict";

  var SITE = window.SITE || {}, T = window.T || {};
  var FAMILIES = window.FAMILIES || [], BIRDS = window.BIRDS || [], PHOTOS = window.PHOTOS || [];
  var MAMMALS = window.MAMMALS || [], STORIES = window.STORIES || [], ABOUT = window.ABOUT || {};
  var NO_PHOTOS = !!window.NO_PHOTOS; // set by the online preview, where image files are not uploaded

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var mainEl = $("[data-page]");
  var PAGE = mainEl ? mainEl.getAttribute("data-page") : "home";

  // Menu order. To add a page: create the HTML file, add a line here and a "nav.*" text in i18n.js.
  var PAGES = [
    { id: "checklist", href: "checklist.html", t: "nav.checklist" },
    { id: "gallery", href: "gallery.html", t: "nav.gallery" },
    { id: "mammals", href: "mammals.html", t: "nav.mammals" },
    { id: "stories", href: "stories.html", t: "nav.stories" },
    { id: "about", href: "about.html", t: "nav.about" }
  ];

  /* ---------- small storage helpers (never required) ---------- */
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } }

  /* ---------- language ---------- */
  var lang = load("ek-lang") || "";
  if (lang !== "en" && lang !== "fr") lang = /^fr/i.test(navigator.language || "") ? "fr" : "en";

  function t(key, vars) {
    var s = (T[lang] && T[lang][key]) || (T.en && T.en[key]) || key;
    if (vars) Object.keys(vars).forEach(function (k) { s = s.split("{" + k + "}").join(vars[k]); });
    return s;
  }
  // Picks the ".one" or ".other" form of a text; French treats 0 and 1 as singular.
  function plural(key, n) { var one = lang === "fr" ? n <= 1 : n === 1; return t(key + (one ? ".one" : ".other"), { n: n }); }
  function statLabel(k, n) { var one = lang === "fr" ? n <= 1 : n === 1; return t("stat." + k + (one ? ".one" : "")); }
  function L(o) { return o ? (o[lang] || o.en || o.fr || "") : ""; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- lookups ---------- */
  var famById = {}, famOrder = {}, birdById = {}, photosBySpecies = {}, photoById = {}, mammalById = {};
  MAMMALS.forEach(function (m) { mammalById[m.id] = m; });
  FAMILIES.forEach(function (f, i) { famById[f.id] = f; famOrder[f.id] = i; });
  BIRDS.forEach(function (b) { birdById[b.id] = b; });
  PHOTOS.forEach(function (p) { photoById[p.id] = p; (photosBySpecies[p.species] = photosBySpecies[p.species] || []).push(p); });
  // Spot common typos in content.js and explain them in the browser console (F12 → Console).
  PHOTOS.forEach(function (p) {
    if (!birdById[p.species]) console.warn('[content.js] Photo "' + p.id + '": species "' + p.species + '" is not an id in BIRDS. Use one of: ' + BIRDS.map(function (b) { return b.id; }).join(", "));
  });
  STORIES.forEach(function (s) {
    if (s.cover && !s.coverPhoto && !photoById[s.cover] && !mammalById[s.cover]) console.warn('[content.js] Story "' + s.id + '": cover "' + s.cover + '" is not a photo id in PHOTOS or MAMMALS.');
  });
  BIRDS.forEach(function (b) {
    if (!famById[b.family]) console.warn('[content.js] Bird "' + b.id + '": family "' + b.family + '" is not an id in FAMILIES.');
  });
  var byDateDesc = function (a, b) { return (b.date || "").localeCompare(a.date || ""); };
  var photosNewest = PHOTOS.slice().sort(byDateDesc);
  var famOf = function (p) { return (birdById[p.species] || {}).family; };

  function toDate(d) { return d ? new Date(d + "T12:00:00") : null; }
  function fmtDate(d) {
    var x = toDate(d); if (!x || isNaN(x)) return "";
    return new Intl.DateTimeFormat(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric" }).format(x);
  }
  function isNew(d) {
    var x = toDate(d); if (!x) return false;
    return (Date.now() - x.getTime()) / 864e5 <= (SITE.newWithinDays || 90);
  }
  var newTag = function (d) { return isNew(d) ? ' <span class="new-tag">' + esc(t("new")) + "</span>" : ""; };

  /* ---------- photo frame with placeholder plate ---------- */
  function hueFor(item) {
    if (item.species && birdById[item.species]) { var f = famById[birdById[item.species].family]; return f ? f.hue : 150; }
    return 32; // mammals: warm savanna tint
  }
  // opts.eager: load right away (the home-page photo); opts.focus: CSS object-position, e.g. "60% 40%".
  function frame(item, cls, opts) {
    opts = opts || {};
    var name = item.title || "", sci = item.sci || "";
    // A missing file shows its path (useful while editing); an empty section just says "coming soon".
    var plate = '<div class="plate" aria-hidden="true">' +
      '<span class="plate-tag">' + esc(t(item.src ? "photo.missing" : "empty.soon")) + "</span>" +
      '<span class="plate-name">' + esc(name) + "</span>" +
      (sci ? '<span class="plate-sci">' + esc(sci) + "</span>" : "") +
      (item.src ? '<span class="plate-file">' + esc(item.src) + "</span>" : "") + "</div>";
    // SITE.photoVersion: change it after replacing a photo file under the same name, so browsers reload it.
    var url = item.src + (SITE.photoVersion ? "?v=" + encodeURIComponent(SITE.photoVersion) : "");
    var img = (!NO_PHOTOS && item.src) ? '<img src="' + esc(url) + '" alt="' + esc(name + (item.place ? ", " + item.place : "")) + '"' +
      (opts.eager ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"') +
      (opts.focus || opts.zoom ? ' style="' + (opts.focus ? 'object-position:' + esc(opts.focus) + ';' : '') + (opts.zoom > 1 ? 'transform:scale(' + (+opts.zoom) + ');transform-origin:' + esc(opts.focus || '50% 50%') : '') + '"' : "") + ' decoding="async">' : "";
    return '<div class="ph ' + (cls || "") + (img ? "" : " is-missing") + '" style="--h:' + hueFor(item) + '">' + plate + img + "</div>";
  }
  // Show the plate only when there is no usable image: hide it once a photo loads, keep it if the file is missing.
  document.addEventListener("load", function (e) {
    var el = e.target; if (el && el.tagName === "IMG" && el.parentNode && el.parentNode.classList) el.parentNode.classList.add("is-loaded");
  }, true);
  document.addEventListener("error", function (e) {
    var el = e.target; if (el && el.tagName === "IMG" && el.parentNode && el.parentNode.classList) {
      el.parentNode.classList.add("is-missing");
      if (!NO_PHOTOS) console.warn("[content.js] Image not found: " + el.getAttribute("src") + " (check the file name and folder).");
    }
  }, true);
  function sweepImages(root) {
    $$("img", root).forEach(function (img) {
      if (!img.complete) return;
      img.parentNode.classList.add(img.naturalWidth === 0 ? "is-missing" : "is-loaded");
    });
  }

  /* ---------- normalised items for cards and the viewer ---------- */
  function birdItem(p) {
    var b = birdById[p.species] || {};
    return { kind: "bird", id: p.id, species: p.species, src: p.src, orient: p.orient || "landscape",
      title: b[lang] || b.en || p.species, alt: lang === "en" ? b.fr : b.en, sci: b.sci,
      caption: L(p.caption), place: p.place, gps: p.gps, date: p.date };
  }
  function mammalItem(m) {
    return { kind: "mammal", id: m.id, src: m.src, orient: m.orient || "landscape",
      title: m[lang] || m.en, alt: lang === "en" ? m.fr : m.en, sci: m.sci,
      caption: L(m.caption), place: m.place, gps: m.gps, date: m.date };
  }
  function card(it, i, extra) {
    return '<button type="button" class="card" data-i="' + i + '">' + frame(it, it.orient) +
      '<span class="card-name">' + esc(it.title) + newTag(it.date) + "</span>" + (extra || "") +
      '<span class="card-meta mono">' + esc([it.place, fmtDate(it.date)].filter(Boolean).join(" · ")) + "</span></button>";
  }
  function emptyNote(key) { return '<p class="empty-note">' + esc(t(key)) + "</p>"; }
  function bindCards(sel, items) {
    $$(sel + " .card").forEach(function (b) { b.onclick = function () { openLightbox(items, +b.dataset.i); }; });
  }

  /* ---------- shared header, footer, dialogs ---------- */
  var LOGO = '<svg class="brand-logo" viewBox="322.898 319.751 1071.756 250.048" role="img" aria-label="Eddy Kadi"><g fill="currentColor" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round"><path d="M 417.93,354.56 C 415.97 354.14, 414.62 354.78, 411.86 356.83 C 409.10 358.89, 408.11 360.81, 404.15 364.83 C 400.19 368.86, 397.40 371.54, 392.04 376.96 C 386.69 382.38, 383.39 385.65, 377.36 391.94 C 371.33 398.23, 367.86 401.80, 361.90 408.40 C 355.95 415.01, 352.70 418.64, 347.58 424.96 C 342.46 431.28, 339.98 434.35, 336.30 440.01 C 332.61 445.67, 331.19 448.25, 329.16 453.25 C 327.12 458.26, 326.53 460.55, 326.12 465.04 C 325.71 469.53, 325.78 471.81, 327.10 475.70 C 328.41 479.59, 329.55 481.76, 332.69 484.48 C 335.83 487.20, 338.24 488.02, 342.81 489.29 C 347.38 490.56, 350.22 490.59, 355.54 490.83 C 360.86 491.07, 363.84 490.88, 369.41 490.49 C 374.98 490.09, 377.92 489.60, 383.40 488.86 C 388.89 488.13, 391.80 487.61, 396.85 486.82 C 401.89 486.03, 404.50 485.58, 408.61 484.92 C 412.72 484.25, 414.73 484.45, 417.40 483.49 C 420.06 482.53, 420.68 481.50, 421.94 480.11 C 423.20 478.72, 423.71 477.85, 423.69 476.55 C 423.68 475.24, 422.76 474.35, 421.87 473.59 C 420.97 472.82, 420.78 473.08, 419.21 472.74 C 417.65 472.39, 416.66 471.30, 414.06 471.85 C 411.46 472.40, 409.97 474.13, 406.21 475.47 C 402.45 476.82, 400.04 477.47, 395.26 478.56 C 390.49 479.65, 387.58 480.21, 382.33 480.93 C 377.07 481.65, 374.21 482.01, 368.99 482.16 C 363.77 482.31, 360.89 482.19, 356.22 481.69 C 351.55 481.18, 348.98 480.70, 345.63 479.65 C 342.28 478.60, 341.32 477.93, 339.49 476.44 C 337.66 474.95, 337.45 474.41, 336.46 472.18 C 335.48 469.95, 334.73 468.63, 334.56 465.30 C 334.40 461.98, 334.29 460.00, 335.63 455.56 C 336.96 451.11, 338.03 448.54, 341.23 443.07 C 344.44 437.60, 346.77 434.46, 351.66 428.21 C 356.55 421.96, 359.75 418.30, 365.67 411.82 C 371.58 405.34, 375.08 401.81, 381.26 395.81 C 387.43 389.80, 390.86 386.72, 396.56 381.77 C 402.26 376.83, 405.33 374.53, 409.73 371.07 C 414.13 367.62, 416.17 366.94, 418.56 364.51 C 420.94 362.07, 421.79 360.89, 421.66 358.90 C 421.53 356.91, 419.89 354.97, 417.93 354.56"/><path d="M 358.45,420.29 C 359.75 421.52, 360.12 421.50, 361.61 421.87 C 363.10 422.23, 363.86 422.79, 365.88 422.12 C 367.91 421.44, 368.64 419.98, 371.72 418.49 C 374.80 417.00, 376.77 416.16, 381.27 414.66 C 385.77 413.15, 388.61 412.28, 394.20 410.96 C 399.79 409.64, 402.92 408.97, 409.21 408.05 C 415.51 407.13, 419.56 406.85, 425.68 406.35 C 431.80 405.85, 435.20 406.02, 439.81 405.54 C 444.42 405.05, 446.98 405.22, 448.72 403.91 C 450.45 402.61, 450.35 400.14, 448.50 399.00 C 446.64 397.85, 444.12 398.18, 439.43 398.18 C 434.74 398.17, 431.30 398.43, 425.06 398.97 C 418.82 399.51, 414.70 400.05, 408.23 400.87 C 401.77 401.70, 398.53 402.26, 392.72 403.08 C 386.91 403.90, 384.10 404.45, 379.18 404.98 C 374.26 405.51, 371.96 405.27, 368.12 405.74 C 364.27 406.20, 362.41 406.19, 359.97 407.29 C 357.53 408.40, 356.88 409.58, 355.91 411.26 C 354.94 412.95, 354.61 413.91, 355.12 415.72 C 355.62 417.52, 357.15 419.06, 358.45 420.29"/><path d="M 492.93,414.45 C 492.02 412.69, 490.79 412.20, 488.37 411.88 C 485.94 411.56, 483.77 411.04, 480.78 412.86 C 477.79 414.69, 476.48 417.15, 473.41 420.98 C 470.35 424.82, 468.74 427.32, 465.45 432.03 C 462.17 436.74, 460.19 439.46, 456.98 444.54 C 453.78 449.62, 452.02 452.54, 449.43 457.43 C 446.83 462.32, 445.26 464.64, 444.00 469.00 C 442.75 473.36, 442.17 475.65, 443.17 479.22 C 444.16 482.79, 445.87 484.85, 448.98 486.85 C 452.09 488.86, 454.71 489.61, 458.72 489.25 C 462.73 488.90, 464.70 487.46, 469.02 485.08 C 473.33 482.70, 475.53 481.07, 480.28 477.36 C 485.03 473.66, 487.57 471.49, 492.76 466.56 C 497.94 461.64, 500.88 458.83, 506.20 452.73 C 511.51 446.63, 514.36 443.14, 519.34 436.06 C 524.31 428.99, 526.68 425.11, 531.07 417.35 C 535.45 409.60, 537.59 405.25, 541.25 397.29 C 544.91 389.33, 546.43 385.08, 549.38 377.56 C 552.32 370.04, 553.66 366.54, 555.98 359.68 C 558.31 352.83, 559.31 349.19, 561.00 343.28 C 562.68 337.36, 564.53 334.16, 564.41 330.11 C 564.28 326.06, 562.69 323.78, 560.35 323.03 C 558.02 322.27, 555.25 322.96, 552.74 326.35 C 550.23 329.73, 550.05 333.31, 547.80 339.96 C 545.54 346.62, 544.15 351.20, 541.46 359.62 C 538.76 368.03, 537.17 373.12, 534.32 382.04 C 531.47 390.95, 529.93 395.67, 527.19 404.18 C 524.46 412.69, 522.98 416.87, 520.65 424.59 C 518.33 432.31, 517.23 436.23, 515.58 442.77 C 513.92 449.31, 513.21 451.98, 512.38 457.30 C 511.56 462.62, 511.24 465.27, 511.44 469.36 C 511.65 473.46, 512.10 475.42, 513.41 477.78 C 514.72 480.13, 516.34 480.86, 517.99 481.15 C 519.64 481.44, 520.84 480.50, 521.67 479.22 C 522.50 477.94, 522.39 476.93, 522.15 474.77 C 521.90 472.61, 521.01 471.79, 520.45 468.43 C 519.88 465.07, 519.17 462.84, 519.31 457.96 C 519.46 453.08, 519.94 450.42, 521.18 444.02 C 522.41 437.63, 523.39 433.67, 525.50 425.99 C 527.61 418.31, 529.02 414.11, 531.73 405.63 C 534.44 397.16, 535.98 392.42, 539.04 383.61 C 542.10 374.80, 543.89 369.77, 547.02 361.57 C 550.16 353.38, 552.03 348.88, 554.73 342.63 C 557.44 336.37, 559.59 333.75, 560.54 330.30 C 561.50 326.85, 560.43 325.61, 559.50 325.37 C 558.58 325.12, 556.92 325.80, 555.90 329.08 C 554.88 332.36, 555.45 335.95, 554.41 341.75 C 553.37 347.54, 552.66 351.23, 550.71 358.03 C 548.76 364.83, 547.43 368.31, 544.66 375.76 C 541.88 383.20, 540.39 387.43, 536.83 395.27 C 533.27 403.11, 531.17 407.38, 526.84 414.95 C 522.51 422.51, 520.15 426.29, 515.18 433.09 C 510.22 439.89, 507.37 443.24, 502.01 448.95 C 496.66 454.67, 493.66 457.31, 488.41 461.67 C 483.15 466.04, 480.46 467.95, 475.74 470.79 C 471.01 473.63, 468.50 474.57, 464.79 475.86 C 461.09 477.16, 459.48 476.83, 457.22 477.26 C 454.96 477.69, 454.37 478.05, 453.48 478.02 C 452.58 477.98, 452.83 478.41, 452.74 477.10 C 452.66 475.80, 452.25 474.67, 453.06 471.47 C 453.87 468.28, 454.65 465.65, 456.79 461.14 C 458.93 456.63, 460.60 453.65, 463.75 448.94 C 466.91 444.23, 469.06 441.58, 472.57 437.59 C 476.09 433.60, 478.13 431.35, 481.33 428.97 C 484.54 426.58, 486.72 426.81, 488.59 425.66 C 490.47 424.51, 489.85 424.22, 490.71 423.22 C 491.57 422.22, 492.46 422.42, 492.91 420.67 C 493.35 418.92, 493.83 416.21, 492.93 414.45"/><path d="M 631.87,435.97 C 632.65 434.01, 632.45 432.23, 631.00 430.13 C 629.56 428.02, 628.01 426.41, 624.64 425.45 C 621.28 424.49, 618.57 424.35, 614.18 425.32 C 609.79 426.29, 607.48 427.86, 602.69 430.29 C 597.90 432.73, 595.35 434.19, 590.23 437.51 C 585.11 440.83, 582.05 442.87, 577.11 446.90 C 572.17 450.93, 569.61 453.36, 565.55 457.67 C 561.50 461.98, 559.18 464.09, 556.84 468.46 C 554.50 472.83, 553.44 475.39, 553.85 479.53 C 554.26 483.66, 555.72 486.51, 558.89 489.13 C 562.06 491.76, 564.81 492.33, 569.70 492.66 C 574.59 493.00, 577.47 492.22, 583.34 490.81 C 589.20 489.40, 592.43 488.31, 599.03 485.60 C 605.64 482.88, 609.38 481.18, 616.36 477.24 C 623.35 473.30, 627.19 470.82, 633.96 465.88 C 640.73 460.94, 644.20 458.15, 650.21 452.53 C 656.22 446.91, 659.16 443.67, 663.99 437.77 C 668.82 431.88, 670.87 428.87, 674.36 423.06 C 677.85 417.26, 679.02 414.20, 681.45 408.75 C 683.88 403.29, 684.86 400.51, 686.54 395.78 C 688.21 391.04, 689.35 388.99, 689.84 385.07 C 690.32 381.15, 690.66 378.62, 688.98 376.17 C 687.29 373.72, 684.30 372.40, 681.43 372.83 C 678.57 373.26, 676.94 374.72, 674.66 378.30 C 672.39 381.89, 672.22 385.06, 670.05 390.75 C 667.88 396.43, 666.46 400.03, 663.83 406.73 C 661.19 413.43, 659.47 417.56, 656.90 424.27 C 654.32 430.97, 653.13 434.16, 650.95 440.27 C 648.78 446.38, 647.68 449.29, 646.02 454.80 C 644.35 460.31, 643.49 463.17, 642.63 467.83 C 641.78 472.49, 641.83 474.45, 641.75 478.11 C 641.67 481.78, 641.53 483.56, 642.24 486.15 C 642.95 488.74, 643.98 489.75, 645.30 491.06 C 646.62 492.37, 647.65 492.47, 648.84 492.71 C 650.03 492.95, 650.56 492.94, 651.26 492.26 C 651.97 491.59, 652.06 490.16, 652.37 489.33 C 652.67 488.50, 652.52 488.69, 652.80 488.14 C 653.08 487.59, 653.63 487.51, 653.77 486.59 C 653.91 485.67, 653.82 485.37, 653.50 483.53 C 653.18 481.70, 652.70 480.37, 652.18 477.41 C 651.66 474.45, 650.77 472.90, 650.89 468.74 C 651.01 464.57, 651.56 461.88, 652.77 456.60 C 653.98 451.32, 654.94 448.34, 656.94 442.34 C 658.94 436.33, 660.11 433.15, 662.78 426.59 C 665.45 420.03, 667.23 415.97, 670.30 409.54 C 673.37 403.10, 675.30 399.64, 678.11 394.43 C 680.92 389.21, 682.94 386.80, 684.35 383.45 C 685.76 380.11, 685.89 378.90, 685.16 377.69 C 684.42 376.49, 681.81 376.20, 680.69 377.43 C 679.57 378.66, 679.90 380.61, 679.55 383.87 C 679.20 387.12, 679.77 389.21, 678.92 393.69 C 678.07 398.16, 677.22 400.96, 675.29 406.25 C 673.36 411.53, 672.38 414.51, 669.28 420.13 C 666.18 425.76, 664.30 428.65, 659.77 434.37 C 655.24 440.08, 652.41 443.27, 646.62 448.70 C 640.84 454.14, 637.44 456.86, 630.84 461.55 C 624.24 466.24, 620.44 468.61, 613.61 472.16 C 606.78 475.72, 603.05 477.20, 596.69 479.33 C 590.33 481.45, 587.02 482.06, 581.79 482.79 C 576.55 483.53, 573.86 483.36, 570.53 482.99 C 567.21 482.62, 566.57 481.82, 565.18 480.95 C 563.79 480.07, 563.73 480.32, 563.59 478.62 C 563.46 476.91, 562.97 475.56, 564.50 472.41 C 566.03 469.26, 567.79 466.81, 571.26 462.87 C 574.72 458.94, 577.19 456.42, 581.82 452.73 C 586.45 449.05, 589.49 447.18, 594.41 444.46 C 599.33 441.74, 602.19 440.50, 606.42 439.14 C 610.64 437.78, 612.78 437.48, 615.54 437.67 C 618.30 437.85, 618.65 439.51, 620.23 440.04 C 621.81 440.58, 622.08 440.37, 623.46 440.34 C 624.83 440.32, 625.41 440.80, 627.10 439.93 C 628.78 439.05, 631.09 437.93, 631.87 435.97"/><path d="M 695.36,435.80 C 693.21 436.19, 691.83 437.27, 690.53 439.58 C 689.23 441.89, 688.62 443.96, 688.86 447.33 C 689.11 450.71, 690.03 452.85, 691.76 456.45 C 693.48 460.06, 694.75 462.14, 697.50 465.37 C 700.25 468.60, 701.93 470.27, 705.49 472.59 C 709.05 474.91, 711.38 476.26, 715.29 476.98 C 719.21 477.70, 722.92 477.79, 725.08 476.20 C 727.24 474.61, 727.40 471.12, 726.11 469.03 C 724.82 466.95, 721.39 467.04, 718.62 465.78 C 715.86 464.51, 714.45 464.33, 712.28 462.71 C 710.11 461.09, 709.12 459.97, 707.76 457.70 C 706.41 455.43, 706.00 453.80, 705.49 451.37 C 704.98 448.94, 705.57 447.55, 705.23 445.54 C 704.88 443.53, 704.56 442.88, 703.77 441.30 C 702.97 439.73, 702.95 438.75, 701.27 437.65 C 699.58 436.55, 697.51 435.41, 695.36 435.80"/><path d="M 802.17,427.35 C 800.46 426.40, 798.90 426.05, 795.88 427.49 C 792.86 428.93, 791.53 430.78, 787.08 434.55 C 782.64 438.32, 779.88 440.65, 773.67 446.33 C 767.47 452.00, 763.78 455.44, 756.07 462.93 C 748.35 470.42, 743.63 475.22, 735.10 483.77 C 726.58 492.33, 721.66 497.22, 713.43 505.70 C 705.21 514.19, 700.75 518.72, 693.97 526.19 C 687.18 533.66, 684.22 537.33, 679.49 543.05 C 674.76 548.77, 672.77 550.96, 670.32 554.81 C 667.87 558.66, 667.48 559.99, 667.24 562.31 C 667.00 564.63, 668.20 565.62, 669.12 566.40 C 670.05 567.17, 671.05 566.67, 671.88 566.19 C 672.71 565.71, 672.43 565.58, 673.28 564.01 C 674.14 562.43, 674.11 561.90, 676.14 558.32 C 678.17 554.73, 679.26 551.96, 683.43 546.08 C 687.61 540.19, 690.47 536.45, 697.02 528.91 C 703.57 521.36, 707.99 516.81, 716.16 508.34 C 724.33 499.87, 729.27 494.98, 737.87 486.56 C 746.47 478.14, 751.25 473.39, 759.17 466.24 C 767.08 459.09, 770.91 455.84, 777.44 450.82 C 783.98 445.80, 787.09 443.98, 791.83 441.14 C 796.57 438.29, 798.62 438.36, 801.14 436.59 C 803.67 434.82, 804.25 434.13, 804.45 432.28 C 804.66 430.44, 803.89 428.31, 802.17 427.35"/><path d="M 985.69,333.21 C 983.77 333.43, 982.51 333.74, 981.13 336.08 C 979.76 338.41, 980.32 340.33, 978.80 344.89 C 977.28 349.44, 976.26 352.47, 973.55 358.87 C 970.84 365.26, 969.24 369.35, 965.26 376.86 C 961.28 384.36, 958.64 388.45, 953.65 396.40 C 948.66 404.34, 945.39 408.67, 940.29 416.58 C 935.19 424.50, 932.66 428.77, 928.14 435.97 C 923.62 443.16, 921.30 446.58, 917.69 452.55 C 914.07 458.52, 912.34 461.13, 910.05 465.84 C 907.76 470.54, 905.84 472.83, 906.24 476.09 C 906.64 479.35, 909.08 481.27, 912.05 482.12 C 915.03 482.97, 917.88 482.18, 921.12 480.33 C 924.36 478.49, 926.26 476.31, 928.24 472.91 C 930.22 469.51, 931.77 466.18, 931.02 463.34 C 930.27 460.50, 927.35 458.58, 924.49 458.69 C 921.64 458.81, 919.38 461.44, 916.76 463.90 C 914.14 466.36, 912.52 468.31, 911.41 470.98 C 910.29 473.66, 910.53 476.03, 911.19 477.29 C 911.85 478.55, 913.59 479.02, 914.70 477.29 C 915.81 475.57, 915.16 473.07, 916.74 468.67 C 918.31 464.27, 919.45 461.32, 922.56 455.29 C 925.68 449.26, 927.99 445.76, 932.32 438.53 C 936.65 431.29, 939.13 427.01, 944.22 419.11 C 949.31 411.21, 952.57 406.93, 957.75 399.03 C 962.93 391.13, 965.69 387.01, 970.13 379.61 C 974.57 372.21, 976.46 368.18, 979.95 362.02 C 983.44 355.87, 985.08 353.14, 987.56 348.84 C 990.05 344.54, 991.72 343.28, 992.36 340.51 C 993.00 337.74, 992.08 336.45, 990.75 334.99 C 989.41 333.53, 987.62 333.00, 985.69 333.21"/><path d="M 1066.02,337.73 C 1064.66 336.32, 1063.39 335.08, 1060.52 335.64 C 1057.64 336.20, 1056.24 338.14, 1051.65 340.54 C 1047.06 342.94, 1043.95 344.27, 1037.56 347.65 C 1031.17 351.03, 1027.09 353.25, 1019.71 357.43 C 1012.33 361.61, 1007.98 364.02, 1000.66 368.55 C 993.34 373.09, 989.33 375.60, 983.09 380.11 C 976.85 384.62, 974.22 386.96, 969.46 391.11 C 964.70 395.26, 962.58 396.95, 959.30 400.86 C 956.01 404.76, 954.30 406.60, 953.02 410.64 C 951.74 414.67, 951.75 417.31, 952.90 421.04 C 954.05 424.77, 955.68 426.63, 958.77 429.29 C 961.87 431.94, 964.04 432.66, 968.37 434.31 C 972.70 435.97, 975.32 436.54, 980.41 437.56 C 985.50 438.57, 988.23 438.88, 993.80 439.40 C 999.38 439.91, 1002.51 439.86, 1008.27 440.13 C 1014.03 440.39, 1017.17 440.63, 1022.60 440.71 C 1028.04 440.80, 1030.86 440.66, 1035.45 440.56 C 1040.03 440.46, 1042.38 440.86, 1045.53 440.21 C 1048.68 439.56, 1050.11 438.78, 1051.19 437.31 C 1052.27 435.83, 1052.17 434.16, 1050.91 432.83 C 1049.66 431.50, 1048.12 430.90, 1044.92 430.65 C 1041.72 430.40, 1039.41 431.17, 1034.94 431.59 C 1030.46 432.00, 1027.81 432.57, 1022.55 432.73 C 1017.30 432.88, 1014.22 432.64, 1008.66 432.35 C 1003.10 432.05, 999.97 431.99, 994.76 431.24 C 989.55 430.49, 987.07 429.92, 982.61 428.59 C 978.16 427.27, 975.82 426.20, 972.48 424.61 C 969.15 423.02, 967.83 422.09, 965.94 420.63 C 964.05 419.16, 963.83 418.80, 963.04 417.28 C 962.24 415.76, 961.53 415.41, 961.97 413.03 C 962.40 410.64, 962.88 408.84, 965.21 405.36 C 967.54 401.88, 969.40 399.78, 973.62 395.61 C 977.85 391.44, 980.37 389.01, 986.34 384.50 C 992.30 380.00, 996.23 377.50, 1003.46 373.11 C 1010.68 368.71, 1015.04 366.33, 1022.46 362.53 C 1029.88 358.73, 1034.02 356.76, 1040.57 354.11 C 1047.12 351.46, 1050.42 350.71, 1055.22 349.29 C 1060.02 347.86, 1062.13 348.31, 1064.55 346.99 C 1066.98 345.66, 1067.05 344.53, 1067.35 342.68 C 1067.64 340.82, 1067.39 339.14, 1066.02 337.73"/><path d="M 1147.88,402.46 C 1147.77 400.28, 1147.02 398.38, 1144.51 396.85 C 1142.00 395.33, 1139.66 394.93, 1135.33 394.83 C 1130.99 394.74, 1128.14 395.15, 1122.83 396.38 C 1117.51 397.61, 1114.48 398.58, 1108.75 400.99 C 1103.02 403.40, 1099.68 405.12, 1094.18 408.43 C 1088.67 411.74, 1085.91 413.75, 1081.22 417.54 C 1076.54 421.32, 1074.07 423.43, 1070.73 427.38 C 1067.39 431.33, 1065.70 433.17, 1064.52 437.27 C 1063.33 441.37, 1063.29 444.16, 1064.81 447.88 C 1066.32 451.59, 1068.37 453.67, 1072.10 455.85 C 1075.83 458.03, 1078.58 458.44, 1083.45 458.78 C 1088.31 459.12, 1091.00 458.67, 1096.42 457.56 C 1101.84 456.45, 1104.80 455.45, 1110.55 453.24 C 1116.30 451.03, 1119.46 449.56, 1125.16 446.50 C 1130.85 443.44, 1133.85 441.47, 1139.03 437.94 C 1144.20 434.41, 1146.71 432.41, 1151.04 428.86 C 1155.36 425.32, 1157.67 423.53, 1160.65 420.22 C 1163.63 416.92, 1165.79 415.04, 1165.95 412.32 C 1166.12 409.60, 1163.89 407.32, 1161.49 406.60 C 1159.08 405.88, 1156.51 406.31, 1153.92 408.73 C 1151.33 411.16, 1150.76 414.14, 1148.54 418.73 C 1146.31 423.32, 1144.93 426.66, 1142.79 431.69 C 1140.64 436.73, 1139.46 439.38, 1137.80 443.90 C 1136.13 448.43, 1134.72 450.61, 1134.48 454.31 C 1134.24 458.01, 1135.34 460.17, 1136.58 462.40 C 1137.83 464.62, 1139.14 465.17, 1140.70 465.44 C 1142.26 465.70, 1143.44 464.79, 1144.38 463.72 C 1145.32 462.65, 1145.17 461.79, 1145.39 460.10 C 1145.61 458.40, 1145.19 457.85, 1145.48 455.23 C 1145.76 452.62, 1145.60 450.89, 1146.83 447.01 C 1148.06 443.13, 1149.29 440.38, 1151.63 435.83 C 1153.96 431.27, 1155.98 428.28, 1158.52 424.24 C 1161.05 420.21, 1163.32 418.63, 1164.32 415.65 C 1165.32 412.67, 1164.75 410.93, 1163.52 409.34 C 1162.29 407.74, 1160.22 406.73, 1158.19 407.67 C 1156.16 408.62, 1155.82 410.96, 1153.37 414.06 C 1150.93 417.17, 1149.63 419.57, 1145.96 423.19 C 1142.29 426.80, 1139.83 428.73, 1135.00 432.13 C 1130.18 435.53, 1127.25 437.42, 1121.84 440.20 C 1116.44 442.98, 1113.34 444.29, 1107.98 446.03 C 1102.62 447.77, 1099.71 448.40, 1095.03 448.91 C 1090.34 449.43, 1088.06 449.17, 1084.55 448.61 C 1081.05 448.04, 1079.55 447.09, 1077.50 446.08 C 1075.45 445.07, 1075.05 444.78, 1074.30 443.54 C 1073.56 442.30, 1073.17 442.06, 1073.75 439.87 C 1074.34 437.67, 1074.77 435.87, 1077.22 432.56 C 1079.68 429.24, 1081.88 426.85, 1086.01 423.29 C 1090.15 419.73, 1092.80 417.72, 1097.91 414.76 C 1103.03 411.79, 1106.31 410.25, 1111.60 408.47 C 1116.88 406.68, 1119.80 406.17, 1124.32 405.85 C 1128.84 405.52, 1131.03 406.25, 1134.20 406.86 C 1137.36 407.47, 1137.98 408.71, 1140.15 408.88 C 1142.32 409.05, 1143.51 409.01, 1145.06 407.72 C 1146.61 406.44, 1147.99 404.63, 1147.88 402.46"/><path d="M 1285.32,416.57 C 1285.28 414.33, 1284.50 412.51, 1282.14 410.73 C 1279.78 408.95, 1277.62 408.46, 1273.53 407.67 C 1269.45 406.89, 1266.73 406.62, 1261.71 406.82 C 1256.68 407.01, 1254.02 407.25, 1248.41 408.63 C 1242.81 410.01, 1239.56 411.07, 1233.70 413.71 C 1227.85 416.35, 1224.63 418.21, 1219.14 421.83 C 1213.64 425.45, 1210.78 427.73, 1206.21 431.81 C 1201.63 435.90, 1199.39 438.07, 1196.26 442.26 C 1193.14 446.44, 1191.56 448.48, 1190.57 452.73 C 1189.59 456.99, 1189.65 459.86, 1191.32 463.54 C 1193.00 467.23, 1195.16 469.16, 1198.95 471.18 C 1202.74 473.20, 1205.31 473.45, 1210.26 473.64 C 1215.20 473.82, 1217.93 473.48, 1223.67 472.11 C 1229.41 470.74, 1232.59 469.51, 1238.95 466.78 C 1245.32 464.06, 1248.65 462.32, 1255.49 458.48 C 1262.33 454.64, 1266.11 452.52, 1273.17 447.59 C 1280.23 442.65, 1284.10 439.69, 1290.81 433.81 C 1297.52 427.94, 1300.73 424.63, 1306.73 418.23 C 1312.73 411.83, 1315.80 408.24, 1320.80 401.81 C 1325.81 395.38, 1328.02 391.88, 1331.74 386.07 C 1335.47 380.27, 1337.70 377.37, 1339.45 372.78 C 1341.20 368.19, 1341.83 365.81, 1340.50 363.13 C 1339.17 360.45, 1335.92 358.50, 1332.80 359.39 C 1329.68 360.28, 1328.33 363.06, 1324.89 367.57 C 1321.45 372.09, 1319.39 375.51, 1315.60 381.97 C 1311.80 388.43, 1309.89 392.80, 1305.90 399.87 C 1301.91 406.94, 1299.43 410.75, 1295.65 417.33 C 1291.86 423.90, 1289.87 427.15, 1286.97 432.74 C 1284.08 438.33, 1283.03 440.82, 1281.18 445.27 C 1279.33 449.72, 1277.89 451.38, 1277.73 455.00 C 1277.57 458.62, 1278.56 460.62, 1280.38 463.36 C 1282.19 466.11, 1283.67 467.39, 1286.82 468.74 C 1289.97 470.09, 1292.23 470.58, 1296.13 470.13 C 1300.04 469.69, 1302.50 468.25, 1306.35 466.50 C 1310.19 464.76, 1312.61 463.72, 1315.37 461.41 C 1318.14 459.09, 1319.81 457.24, 1320.17 454.92 C 1320.53 452.59, 1319.28 450.66, 1317.17 449.78 C 1315.05 448.89, 1312.81 449.68, 1309.61 450.51 C 1306.41 451.35, 1304.40 452.80, 1301.18 453.96 C 1297.97 455.12, 1295.94 455.58, 1293.52 456.32 C 1291.10 457.07, 1290.27 457.24, 1289.10 457.70 C 1287.94 458.16, 1287.94 459.05, 1287.70 458.62 C 1287.46 458.20, 1287.73 457.75, 1287.90 455.57 C 1288.07 453.39, 1287.58 451.73, 1288.54 447.71 C 1289.50 443.70, 1290.28 441.00, 1292.71 435.50 C 1295.14 430.00, 1297.02 426.72, 1300.69 420.20 C 1304.37 413.69, 1306.87 409.78, 1311.09 402.92 C 1315.30 396.06, 1317.60 391.90, 1321.75 385.91 C 1325.91 379.92, 1328.69 377.00, 1331.86 372.97 C 1335.04 368.95, 1337.06 367.68, 1337.62 365.79 C 1338.18 363.90, 1335.73 362.72, 1334.65 363.55 C 1333.57 364.37, 1333.83 366.01, 1332.22 369.91 C 1330.60 373.80, 1329.69 377.26, 1326.58 383.02 C 1323.48 388.78, 1321.38 392.32, 1316.69 398.70 C 1312.01 405.07, 1308.98 408.62, 1303.16 414.90 C 1297.34 421.19, 1294.17 424.43, 1287.59 430.11 C 1281.00 435.79, 1277.20 438.63, 1270.23 443.29 C 1263.27 447.95, 1259.50 449.95, 1252.76 453.39 C 1246.01 456.83, 1242.62 458.36, 1236.50 460.51 C 1230.38 462.66, 1227.24 463.45, 1222.15 464.13 C 1217.07 464.80, 1214.70 464.42, 1211.06 463.89 C 1207.42 463.37, 1206.02 462.53, 1203.97 461.52 C 1201.92 460.50, 1201.65 460.19, 1200.81 458.82 C 1199.96 457.45, 1199.33 457.06, 1199.75 454.68 C 1200.17 452.30, 1200.62 450.42, 1202.89 446.92 C 1205.17 443.41, 1207.11 441.00, 1211.14 437.16 C 1215.16 433.32, 1217.91 431.06, 1223.01 427.72 C 1228.10 424.39, 1231.20 422.68, 1236.61 420.48 C 1242.01 418.29, 1245.10 417.48, 1250.04 416.75 C 1254.97 416.03, 1257.24 416.29, 1261.28 416.86 C 1265.32 417.44, 1267.20 418.43, 1270.24 419.62 C 1273.27 420.80, 1274.05 422.32, 1276.47 422.79 C 1278.89 423.25, 1280.57 423.20, 1282.34 421.96 C 1284.11 420.72, 1285.36 418.82, 1285.32 416.57"/><path d="M 1362.92,409.76 C 1360.98 409.93, 1360.12 410.29, 1358.58 412.16 C 1357.03 414.04, 1356.95 415.64, 1355.18 419.13 C 1353.40 422.62, 1352.12 425.24, 1349.70 429.62 C 1347.28 433.99, 1345.62 436.87, 1343.08 441.00 C 1340.54 445.13, 1339.17 447.12, 1337.02 450.26 C 1334.86 453.40, 1333.20 454.41, 1332.28 456.70 C 1331.36 458.99, 1332.13 460.31, 1332.41 461.71 C 1332.69 463.11, 1333.19 463.07, 1333.70 463.71 C 1334.21 464.35, 1334.17 464.59, 1334.98 464.92 C 1335.80 465.25, 1336.26 465.74, 1337.76 465.35 C 1339.27 464.95, 1340.85 464.88, 1342.51 462.95 C 1344.16 461.02, 1344.26 459.09, 1346.04 455.71 C 1347.81 452.33, 1348.87 450.20, 1351.38 446.07 C 1353.89 441.95, 1355.74 439.26, 1358.59 435.09 C 1361.43 430.92, 1363.28 428.76, 1365.60 425.22 C 1367.93 421.68, 1369.68 420.17, 1370.22 417.39 C 1370.76 414.61, 1369.77 412.84, 1368.31 411.31 C 1366.85 409.78, 1364.87 409.59, 1362.92 409.76"/><path d="M 1390.20,363.74 C 1391.04 364.97, 1391.88 364.63, 1391.60 363.16 C 1391.32 361.70, 1389.64 357.65, 1388.81 356.42 C 1387.97 355.18, 1387.13 355.53, 1387.41 357.00 C 1387.69 358.46, 1389.36 362.51, 1390.20 363.74"/></g></svg>';
  function renderChrome() {
    var head = $("#site-header");
    if (head) head.innerHTML =
      '<a class="skip" href="#main">' + esc(t("skip")) + "</a>" +
      '<div id="sample-bar" class="sample-bar"' + (SITE.showSampleNotice ? "" : " hidden") + ">" + esc(t("sample")) + "</div>" +
      '<header class="topbar"><div class="wrap topbar-in">' +
        '<a class="brand" href="index.html" aria-label="' + esc(t("nav.home")) + '">' +
          '<img class="brand-mark" src="assets/img/grebe-icon.jpg" alt="" width="34" height="34">' +
          '<span class="brand-name">' + LOGO + '<span class="brand-sub">' + esc(t("brand.sub")) + "</span></span></a>" +
        '<nav class="nav" aria-label="' + esc(t("nav.label")) + '">' + PAGES.map(function (p) {
          return '<a href="' + p.href + '"' + (p.id === PAGE ? ' aria-current="page"' : "") + ">" + esc(t(p.t)) + "</a>";
        }).join("") + "</nav>" +
        '<div class="lang" role="group" aria-label="Language / Langue">' +
          '<button type="button" data-lang="en" lang="en" aria-pressed="' + (lang === "en") + '">EN</button>' +
          '<button type="button" data-lang="fr" lang="fr" aria-pressed="' + (lang === "fr") + '">FR</button></div>' +
      "</div></header>";

    var foot = $("#site-footer");
    if (foot) {
      var dates = PHOTOS.concat(MAMMALS, STORIES).map(function (x) { return x.date || ""; })
        .concat(BIRDS.map(function (b) { return b.first || ""; }), [SITE.listUpdated || ""]).sort();
      foot.innerHTML = '<footer class="footer"><div class="wrap footer-in">' +
        '<nav class="footer-nav" aria-label="' + esc(t("nav.label")) + '"><a href="index.html">' + esc(t("nav.home")) + "</a>" +
          PAGES.map(function (p) { return '<a href="' + p.href + '">' + esc(t(p.t)) + "</a>"; }).join("") + "</nav>" +
        "<p>" + esc(t("footer.rights", { year: SITE.copyrightYear || new Date().getFullYear(), name: SITE.name || "" })) + "</p>" +
        (dates.length ? '<p class="mono">' + esc(t("footer.updated")) + (lang === "fr" ? " : " : ": ") + esc(fmtDate(dates[dates.length - 1])) + "</p>" : "") +
        "</div></footer>";
    }

    var pageTitle = PAGE === "home" ? "" : t("title." + PAGE) + " · ";
    document.title = pageTitle + (SITE.name || "Eddy Kadi") + (lang === "fr" ? " : " : ": ") + t("brand.sub");
    document.documentElement.lang = lang;
  }

  function ensureDialogs() {
    if ($("#lightbox")) return;
    var wrap = document.createElement("div");
    wrap.innerHTML =
      '<dialog class="lightbox" id="lightbox" aria-label="Photo"><div class="lb-frame" id="lb-media"></div><div class="lb-info" id="lb-info"></div>' +
      '<button type="button" class="lb-btn lb-close" id="lb-close" data-aria="lb.close">×</button>' +
      '<button type="button" class="lb-btn lb-prev" id="lb-prev" data-aria="lb.prev">‹</button>' +
      '<button type="button" class="lb-btn lb-next" id="lb-next" data-aria="lb.next">›</button></dialog>' +
      '<dialog class="reader" id="reader" aria-label="Story"><div id="reader-body"></div>' +
      '<button type="button" class="lb-btn reader-close" id="reader-close" data-aria="lb.close">×</button></dialog>';
    while (wrap.firstChild) document.body.appendChild(wrap.firstChild);
    $("#lb-close").onclick = function () { $("#lightbox").close(); };
    $("#lb-prev").onclick = function () { step(-1); };
    $("#lb-next").onclick = function () { step(1); };
    $("#reader-close").onclick = function () { $("#reader").close(); };
    ["#lightbox", "#reader"].forEach(function (s) {
      $(s).addEventListener("click", function (e) { if (e.target === e.currentTarget) e.currentTarget.close(); });
    });
    document.addEventListener("keydown", function (e) {
      if (!$("#lightbox").open) return;
      if (e.key === "ArrowLeft") step(-1);
      if (e.key === "ArrowRight") step(1);
    });
  }

  function renderStatic() {
    $$("[data-t]").forEach(function (el) { el.textContent = t(el.getAttribute("data-t")); });
    $$("[data-ph]").forEach(function (el) { el.placeholder = t(el.getAttribute("data-ph")); });
    $$("[data-aria]").forEach(function (el) { el.setAttribute("aria-label", t(el.getAttribute("data-aria"))); });
    $$("[data-site-name]").forEach(function (el) { el.textContent = SITE.name || "Eddy Kadi"; });
  }

  /* ---------- home ---------- */
  function statsHtml(keys) {
    var photographed = BIRDS.filter(function (b) { return photosBySpecies[b.id]; }).length;
    var fams = {}; BIRDS.forEach(function (b) { fams[b.family] = 1; });
    var v = { species: BIRDS.length, photographed: photographed, families: Object.keys(fams).length, photos: PHOTOS.length };
    return keys.map(function (k) { return '<div class="stat"><b>' + v[k] + "</b><span>" + esc(statLabel(k, v[k])) + "</span></div>"; }).join("");
  }
  function renderHome() {
    var p = photoById[SITE.heroPhoto] || photosNewest[0];
    $("#hero-photo").innerHTML = frame(p ? birdItem(p) : { title: "" }, "", { eager: true, focus: (p && p.focus) || SITE.heroFocus });
    var cap = $("#hero-caption");
    if (photosNewest.length) {
      var latest = birdItem(photosNewest[0]);
      cap.innerHTML = '<span class="mono">' + esc(t("hero.latest")) + "</span><strong>" + esc(latest.title) + '</strong><span class="mono">' + esc([latest.place, fmtDate(latest.date)].filter(Boolean).join(" · ")) + "</span>";
      cap.setAttribute("role", "button"); cap.tabIndex = 0;
      cap.onclick = function () { openLightbox(photosNewest.map(birdItem), 0); };
      cap.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); cap.onclick(); } };
    } else if (BIRDS.length) {
      // No photos yet: point to the most recent new species on the checklist instead.
      var sp = BIRDS.slice().sort(function (a, b) { return (b.first || "").localeCompare(a.first || ""); })[0];
      cap.innerHTML = '<a class="hero-cap-link" href="checklist.html"><span class="mono">' + esc(t("hero.latestSpecies")) + "</span><strong>" + esc(sp[lang]) + '</strong><span class="mono">' + esc([sp.where, fmtDate(sp.first)].filter(Boolean).join(" · ")) + "</span></a>";
    }
    $("#stats").innerHTML = statsHtml(["species", "photographed", "families", "photos"]);

    var recent = photosNewest.slice(0, 8).map(birdItem);
    $("#recent-strip").innerHTML = recent.map(function (it, i) {
      return '<button type="button" class="tile" data-i="' + i + '">' + frame(it) +
        '<span class="tile-name">' + esc(it.title) + "</span>" +
        '<span class="tile-meta mono">' + esc(fmtDate(it.date)) + newTag(it.date) + "</span></button>";
    }).join("");
    if (!recent.length) $("#recent-strip").innerHTML = emptyNote("empty.photos");
    $$("#recent-strip .tile").forEach(function (b) { b.onclick = function () { openLightbox(recent, +b.dataset.i); }; });

    var mammalSpecies = Object.keys(MAMMALS.reduce(function (o, m) { o[m.sci || m.en] = 1; return o; }, {})).length;
    var story = STORIES.slice().sort(byDateDesc)[0];
    var cover = function (x) { return x ? birdItem(x) : { title: "" }; };
    // Checklist card photo on the home page: always the same latest photo as the main picture.
    var checklistCard = { item: cover(p), focus: (p && p.focus) || SITE.heroFocus || "", zoom: 0 };
    var cards = [
      { href: "checklist.html", key: "checklist", n: BIRDS.length, unit: statLabel("species", BIRDS.length), item: checklistCard.item, focus: checklistCard.focus, zoom: checklistCard.zoom },
      { href: "gallery.html", key: "gallery", n: PHOTOS.length, unit: statLabel("photos", PHOTOS.length), item: cover(photosNewest[2] || photosNewest[0]) },
      { href: "mammals.html", key: "mammals", n: mammalSpecies, unit: t("explore.mammals.unit" + ((lang === "fr" ? mammalSpecies <= 1 : mammalSpecies === 1) ? ".one" : "")), item: MAMMALS.length ? mammalItem(MAMMALS.slice().sort(byDateDesc)[0]) : { title: "" } },
      { href: "stories.html", key: "stories", n: STORIES.length, unit: t("explore.stories.unit"), item: story ? storyCover(story) : { title: "" } }
    ];
    $("#explore").innerHTML = cards.map(function (c) {
      return '<a class="ex-card" href="' + c.href + '">' + frame(c.item, "", { focus: c.focus, zoom: c.zoom }) +
        '<span class="ex-num mono">' + (c.n ? c.n + " " + esc(c.unit) : esc(t("empty.soon"))) + "</span>" +
        "<h3>" + esc(t("nav." + c.key)) + ' <span aria-hidden="true">→</span></h3><p>' + esc(t("explore." + c.key)) + "</p></a>";
    }).join("");
  }

  /* ---------- checklist (families fold open and closed) ---------- */
  var openFams = {};
  (load("ek-open-fams") || "").split(",").forEach(function (id) { if (id) openFams[id] = true; });
  function saveOpen() { save("ek-open-fams", Object.keys(openFams).filter(function (k) { return openFams[k]; }).join(",")); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, ""); }

  function speciesRow(b) {
    var n = (photosBySpecies[b.id] || []).length;
    var btn = n ? '<a class="sp-photos" href="gallery.html#' + b.id + '">' + n + " " + esc(t(n === 1 ? "checklist.photo" : "checklist.photos")) + " →</a>"
                : '<span class="sp-photos is-none">' + esc(t("checklist.none")) + "</span>";
    return '<div class="sp' + (n ? " has-photo" : "") + '"><span class="sp-mark" aria-hidden="true"></span>' +
      '<span class="sp-name">' + esc(b[lang]) + '<span class="sp-alt" lang="' + (lang === "en" ? "fr" : "en") + '">' + esc(lang === "en" ? b.fr : b.en) + "</span></span>" +
      '<span class="sp-sci">' + esc(b.sci) + "</span>" +
      '<span class="sp-first mono" title="' + esc(t("checklist.first") + (b.gps ? " · " + b.gps : "")) + '">' +
        (b.checklist ? '<a href="https://ebird.org/checklist/' + encodeURIComponent(b.checklist) + '" target="_blank" rel="noopener" aria-label="' + esc(t("checklist.ebird")) + '">' : "") +
        esc(fmtDate(b.first)) + (b.where ? " · " + esc(b.where) : "") + (b.checklist ? " ↗</a>" : "") + "</span>" + btn + "</div>";
  }
  // Photo at the top of the checklist page (SITE.checklistPhoto), drawn once.
  function checklistHeadPhoto() {
    var box = $("#cl-photo"); if (!box || box.dataset.done) return;
    var cp = SITE.checklistPhoto || "", p = photoById[cp];
    var item = p ? birdItem(p) : (cp.indexOf("/") > -1 ? { src: cp, title: t("nav.checklist") } : null);
    if (!item) { box.hidden = true; return; }
    box.innerHTML = frame(item, "", { eager: true, focus: SITE.checklistFocus || (p && p.focus) || "" });
    box.parentNode.classList.add("has-photo"); box.dataset.done = "1"; sweepImages(box);
  }
  function renderChecklist() {
    checklistHeadPhoto();
    $("#cl-stats").innerHTML = statsHtml(["species", "photographed", "families"]);
    var q = norm($("#cl-q").value.trim()), st = $("#cl-status").value, sort = $("#cl-sort").value;
    var filtering = !!q || st !== "all";
    var list = BIRDS.filter(function (b) {
      var has = !!photosBySpecies[b.id];
      if (st === "photo" && !has) return false;
      if (st === "nophoto" && has) return false;
      if (q && norm(b.en + " " + b.fr + " " + b.sci + " " + (famById[b.family] ? famById[b.family].en + " " + famById[b.family].fr + " " + famById[b.family].sci : "")).indexOf(q) === -1) return false;
      return true;
    });
    $("#cl-count").textContent = t("checklist.count", { n: list.length, t: BIRDS.length });
    $("#cl-tools-fold").hidden = sort === "alpha";
    var body = $("#checklist-body");
    if (!list.length) { body.innerHTML = '<p class="cl-empty">' + esc(t("checklist.empty")) + "</p>"; return; }

    if (sort === "alpha") {
      list.sort(function (a, b) { return a[lang].localeCompare(b[lang], lang); });
      body.innerHTML = '<div class="fam-flat">' + list.map(speciesRow).join("") + "</div>";
      return;
    }
    var groups = {};
    list.forEach(function (b) { (groups[b.family] = groups[b.family] || []).push(b); });
    body.innerHTML = Object.keys(groups).sort(function (a, b) { return (famOrder[a] || 0) - (famOrder[b] || 0); }).map(function (fid) {
      var f = famById[fid] || { sci: fid, en: fid, fr: fid };
      var all = BIRDS.filter(function (b) { return b.family === fid; });
      var shot = all.filter(function (b) { return photosBySpecies[b.id]; }).length;
      var pct = all.length ? Math.round(shot / all.length * 100) : 0;
      var famPhotos = PHOTOS.some(function (p) { return famOf(p) === fid; });
      var open = filtering || openFams[fid];
      return '<details class="fam" data-fam="' + esc(fid) + '"' + (open ? " open" : "") + ">" +
        '<summary><span class="fam-chev" aria-hidden="true"></span>' +
          '<span class="fam-title"><span class="fam-name">' + esc(L(f)) + '</span><span class="sci">' + esc(f.sci) + "</span></span>" +
          '<span class="fam-meta"><span class="mono">' + esc(plural("checklist.famSpecies", all.length) + " · " + plural("checklist.famShot", shot)) + "</span>" +
          '<span class="fam-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></span></span></summary>' +
        '<div class="fam-body">' + groups[fid].map(speciesRow).join("") +
          (famPhotos ? '<p class="fam-foot"><a href="gallery.html#' + esc(fid) + '">' + esc(t("checklist.famPhotos", { f: L(f) })) + " →</a></p>" : "") +
        "</div></details>";
    }).join("");
    $$("#checklist-body details.fam").forEach(function (d) {
      d.addEventListener("toggle", function () {
        if (filtering) return; // auto-opened by a search; don't remember it
        openFams[d.dataset.fam] = d.open; saveOpen();
      });
    });
  }
  function setAllFamilies(open) {
    FAMILIES.forEach(function (f) { openFams[f.id] = open; });
    saveOpen();
    $$("#checklist-body details.fam").forEach(function (d) { d.open = open; });
  }

  /* ---------- gallery ---------- */
  var galFamily = "all", galSpecies = null, galLimit = 12;
  function readGalleryHash() {
    var h = decodeURIComponent((location.hash || "").slice(1));
    galSpecies = birdById[h] ? h : null;
    galFamily = famById[h] ? h : "all";
    galLimit = galSpecies ? 999 : 12;
  }
  function setGalleryHash(id) {
    try { history.replaceState(null, "", id ? "#" + id : location.pathname + location.search); } catch (e) { /* not allowed here */ }
  }
  function renderGallery() {
    var famsWithPhotos = FAMILIES.filter(function (f) { return PHOTOS.some(function (p) { return famOf(p) === f.id; }); });
    var counts = {}; PHOTOS.forEach(function (p) { counts[famOf(p)] = (counts[famOf(p)] || 0) + 1; });
    var filt = $("#gal-filter");
    if (!PHOTOS.length) {
      filt.innerHTML = ""; $("#gal-pin").hidden = true;
      $("#gal-grid").innerHTML = emptyNote("empty.photos");
      $("#gal-more").parentNode.hidden = true;
      return;
    }
    if (famsWithPhotos.length > 12) {
      // Many families: a dropdown keeps the filter compact.
      filt.innerHTML = '<label class="field"><span>' + esc(t("checklist.family")) + '</span><select id="gal-select"><option value="all">' + esc(t("checklist.allFamilies")) + " (" + PHOTOS.length + ")</option>" +
        famsWithPhotos.map(function (f) { return '<option value="' + f.id + '"' + (galFamily === f.id ? " selected" : "") + ">" + esc(L(f)) + " (" + counts[f.id] + ")</option>"; }).join("") + "</select></label>";
      $("#gal-select").onchange = function () { galFamily = this.value; galSpecies = null; galLimit = 12; setGalleryHash(galFamily === "all" ? "" : galFamily); renderGallery(); };
    } else {
      filt.innerHTML = '<div class="chips" role="group" aria-label="' + esc(t("checklist.family")) + '">' +
        [{ id: "all", label: t("gallery.all"), n: PHOTOS.length }].concat(famsWithPhotos.map(function (f) { return { id: f.id, label: L(f), n: counts[f.id] }; })).map(function (c) {
          return '<button type="button" class="chip" data-f="' + c.id + '" aria-pressed="' + (!galSpecies && galFamily === c.id) + '">' + esc(c.label) + "<small>" + c.n + "</small></button>";
        }).join("") + "</div>";
      $$("#gal-filter .chip").forEach(function (b) { b.onclick = function () { galFamily = b.dataset.f; galSpecies = null; galLimit = 12; setGalleryHash(galFamily === "all" ? "" : galFamily); renderGallery(); }; });
    }

    var pin = $("#gal-pin");
    if (galSpecies) {
      var b = birdById[galSpecies];
      pin.hidden = false;
      pin.innerHTML = '<span class="mono">' + esc(t("gallery.species")) + "</span><strong>" + esc(b[lang]) + '</strong><span class="sci">' + esc(b.sci) + '</span><button type="button" class="chip" id="gal-clear">' + esc(t("gallery.clear")) + "</button>";
      $("#gal-clear").onclick = function () { galSpecies = null; galLimit = 12; setGalleryHash(""); renderGallery(); };
    } else { pin.hidden = true; pin.innerHTML = ""; }

    var list = photosNewest.filter(function (p) {
      if (galSpecies) return p.species === galSpecies;
      return galFamily === "all" || famOf(p) === galFamily;
    }).map(birdItem);
    $("#gal-grid").innerHTML = list.slice(0, galLimit).map(function (it, i) { return card(it, i); }).join("");
    bindCards("#gal-grid", list);
    var more = $("#gal-more");
    more.parentNode.hidden = list.length <= galLimit;
    more.onclick = function () { galLimit += 12; renderGallery(); };
    sweepImages($("#gal-grid"));
  }

  /* ---------- mammals ---------- */
  // One block per species: names and record details once, then its photos (a large lead image and smaller ones).
  function renderMammals() {
    var groups = {}, order = [];
    MAMMALS.slice().sort(byDateDesc).forEach(function (m) {
      var key = m.sci || m.en;
      if (!groups[key]) { groups[key] = []; order.push(key); }
      groups[key].push(m);
    });
    var lists = {};
    var html = order.map(function (key, gi) {
      var ms = groups[key], first = ms[0], items = ms.map(mammalItem);
      lists[gi] = items;
      var places = ms.map(function (m) { return m.place; }).filter(function (p, i, a) { return p && a.indexOf(p) === i; });
      var dates = ms.map(function (m) { return m.date; }).filter(Boolean).sort();
      var when = dates.length ? (dates[0] === dates[dates.length - 1] ? fmtDate(dates[0]) : fmtDate(dates[0]) + " – " + fmtDate(dates[dates.length - 1])) : "";
      var n = ms.length, cols = n === 1 ? 1 : n === 2 ? 2 : Math.min(2 + Math.ceil((n - 1) / 2), 6);
      return '<section class="mam" id="' + esc(slug(key)) + '">' +
        '<header class="mam-head"><h2>' + esc(first[lang] || first.en) + "</h2>" +
          '<p class="mam-alt" lang="' + (lang === "en" ? "fr" : "en") + '">' + esc(lang === "en" ? first.fr : first.en) + "</p>" +
          '<p class="sci">' + esc(first.sci || "") + "</p>" +
          '<p class="mam-meta mono">' + [places.join(" · "), when, n + " " + esc(t(n === 1 ? "checklist.photo" : "checklist.photos"))].filter(Boolean).map(function (s) { return "<span>" + s + "</span>"; }).join("") + "</p>" +
          (isNew(dates[dates.length - 1]) ? newTag(dates[dates.length - 1]) : "") +
        "</header>" +
        '<div class="mam-photos' + (n >= 3 ? " has-lead" : "") + '" style="--cols:' + cols + '">' + items.map(function (it, i) {
          return '<button type="button" class="mam-thumb" data-g="' + gi + '" data-i="' + i + '" aria-label="' + esc(it.title + (it.caption ? ": " + it.caption : "")) + '">' + frame(it) + "</button>";
        }).join("") + "</div></section>";
    }).join("");
    $("#mammal-grid").innerHTML = html || emptyNote("empty.mammals");
    $$("#mammal-grid .mam-thumb").forEach(function (b) { b.onclick = function () { openLightbox(lists[b.dataset.g], +b.dataset.i); }; });
  }
  function slug(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  /* ---------- stories ---------- */
  function storyCover(s) {
    if (s.coverPhoto && s.coverPhoto.src) return { src: s.coverPhoto.src, orient: s.coverPhoto.orient || "landscape", title: L(s.title), place: s.place, date: s.date };
    var p = photoById[s.cover], m = mammalById[s.cover]; return p ? birdItem(p) : m ? mammalItem(m) : { title: L(s.title), src: "" };
  }
  function renderStories() {
    var list = STORIES.slice().sort(byDateDesc);
    $("#story-list").innerHTML = list.map(function (s) {
      return '<button type="button" class="story" data-id="' + esc(s.id) + '">' + frame(storyCover(s)) +
        '<span class="story-txt"><span class="story-loc mono">' + esc(fmtDate(s.date)) + " · " + esc(s.place || "") + newTag(s.date) + "</span>" +
        "<h2>" + esc(L(s.title)) + '</h2><span class="story-dek">' + esc(L(s.dek)) + '</span><span class="story-go">' + esc(t("stories.read")) + " →</span></span></button>";
    }).join("") || emptyNote("empty.stories");
    $$("#story-list .story").forEach(function (b) { b.onclick = function () { openStory(b.dataset.id); }; });
  }
  var openStoryId = null;
  function openStory(id) {
    var s = STORIES.filter(function (x) { return x.id === id; })[0]; if (!s) return;
    openStoryId = id;
    var paras = (s.body && (s.body[lang] || s.body.en)) || [];
    var sp = (s.species || []).filter(function (x) { return birdById[x]; });
    // Optional extra photos for a story: photos: [{ src, orient, caption: { en, fr } }]
    var pics = (s.photos || []).map(function (p) {
      var cap = L(p.caption);
      return '<figure class="story-fig' + (p.orient && p.orient !== "landscape" ? " is-" + esc(p.orient) : "") + '">' +
        frame({ src: p.src, title: cap || L(s.title), place: s.place }, p.orient) +
        (cap ? "<figcaption>" + esc(cap) + "</figcaption>" : "") + "</figure>";
    }).join("");
    $("#reader-body").innerHTML = frame(storyCover(s)) + '<div class="reader-in"><p class="mono">' + esc(fmtDate(s.date)) + " · " + esc(s.place || "") + (s.gps ? " · " + esc(s.gps) : "") + "</p>" +
      "<h2>" + esc(L(s.title)) + '</h2><div class="prose">' + paras.map(function (p) { return "<p>" + esc(p) + "</p>"; }).join("") + "</div>" +
      (pics ? '<div class="story-figs">' + pics + "</div>" : "") +
      (sp.length ? '<div class="reader-species"><span class="mono">' + esc(t("stories.species")) + "</span>" + sp.map(function (x) {
        return '<a class="chip" href="gallery.html#' + x + '">' + esc(birdById[x][lang]) + "</a>";
      }).join("") + "</div>" : "") + "</div>";
    openDialog($("#reader"));
  }

  /* ---------- about ---------- */
  function renderAbout() {
    $("#about-body").innerHTML = (ABOUT[lang] || ABOUT.en || []).map(function (p) {
      if (p.indexOf("## ") === 0) return "<h3>" + esc(p.slice(3)) + "</h3>";
      if (p.indexOf("> ") === 0) return '<p class="tagline">' + esc(p.slice(2)) + "</p>";
      /* [text](https://…) becomes a link */
      return "<p>" + esc(p).replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>') + "</p>";
    }).join("");
    var c = "<h2>" + esc(t("contact.title")) + "</h2>";
    if (SITE.email) c += '<div class="contact-row"><code id="email-text">' + esc(SITE.email) + '</code><button type="button" id="copy-email">' + esc(t("contact.copy")) + "</button></div>";
    if (SITE.instagram) c += '<a href="' + esc(SITE.instagram) + '" target="_blank" rel="noopener">Instagram ↗</a>';
    if (SITE.ebird) c += '<a href="' + esc(SITE.ebird) + '" target="_blank" rel="noopener">eBird ↗</a>';
    $("#contact").innerHTML = c;
    $("#contact").hidden = !(SITE.email || SITE.instagram || SITE.ebird);
    var cb = $("#copy-email");
    if (cb) cb.onclick = function () {
      var done = function () { cb.textContent = t("contact.copied"); setTimeout(function () { cb.textContent = t("contact.copy"); }, 1600); };
      var fallback = function () { var r = document.createRange(); r.selectNodeContents($("#email-text")); var s = getSelection(); s.removeAllRanges(); s.addRange(r); };
      try { navigator.clipboard.writeText(SITE.email).then(done, fallback); } catch (e) { fallback(); }
    };
  }

  /* ---------- photo viewer ---------- */
  var lbList = [], lbIdx = 0;
  function openDialog(d) { if (d.showModal) { if (!d.open) d.showModal(); } else d.setAttribute("open", ""); sweepImages(d); }
  function openLightbox(list, i) { lbList = list; lbIdx = i; drawLightbox(); openDialog($("#lightbox")); }
  function drawLightbox() {
    var it = lbList[lbIdx]; if (!it) return;
    $("#lb-media").innerHTML = frame(it, "");
    $("#lb-info").innerHTML = "<h3>" + esc(it.title) + newTag(it.date) + "</h3>" +
      '<p><span class="sci">' + esc(it.sci || "") + "</span>" + (it.alt ? " · " + esc(it.alt) : "") + "</p>" +
      (it.caption ? '<p class="lb-cap">' + esc(it.caption) + "</p>" : "") +
      '<p class="mono">' + (it.place ? "<span>" + esc(it.place) + "</span>" : "") + "<span>" + esc(fmtDate(it.date)) + "</span>" + (it.gps ? "<span>" + esc(it.gps) + "</span>" : "") +
      "<span>" + (lbIdx + 1) + " / " + lbList.length + "</span></p>";
    $("#lb-prev").hidden = $("#lb-next").hidden = lbList.length < 2;
    sweepImages($("#lb-media"));
  }
  function step(d) { lbIdx = (lbIdx + d + lbList.length) % lbList.length; drawLightbox(); }

  /* ---------- wiring ---------- */
  var RENDER = { home: renderHome, checklist: renderChecklist, gallery: renderGallery, mammals: renderMammals, stories: renderStories, about: renderAbout };
  function renderAll() {
    renderChrome(); renderStatic();
    if (RENDER[PAGE]) RENDER[PAGE]();
    sweepImages(document);
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-lang]");
    if (!b) return;
    lang = b.getAttribute("data-lang"); save("ek-lang", lang);
    // Lightbox items carry text in the old language, so close it before re-rendering.
    if ($("#lightbox").open) $("#lightbox").close();
    renderAll();
    if (PAGE === "stories" && $("#reader").open && openStoryId) openStory(openStoryId);
  });

  ensureDialogs();
  if (PAGE === "checklist") {
    ["#cl-q", "#cl-status", "#cl-sort"].forEach(function (s) { $(s).addEventListener("input", renderChecklist); });
    $("#cl-filters").addEventListener("submit", function (e) { e.preventDefault(); });
    $("#cl-expand").onclick = function () { setAllFamilies(true); };
    $("#cl-collapse").onclick = function () { setAllFamilies(false); };
  }
  if (PAGE === "gallery") {
    readGalleryHash();
    window.addEventListener("hashchange", function () { readGalleryHash(); renderGallery(); });
  }
  renderAll();
  if (PAGE === "stories") {
    var h = decodeURIComponent((location.hash || "").slice(1));
    if (h) openStory(h);
  }
})();
