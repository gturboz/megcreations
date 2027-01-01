(function(){
  'use strict';

  /* ========== capture static, author-only DOM for self-republish ========== */
  var SELF_SCRIPT = document.currentScript.outerHTML;
  var STYLE_TAG = document.getElementById('app-style').outerHTML;
  var FONT_LINKS = Array.prototype.map.call(document.querySelectorAll('link[data-app-font]'), function(l){ return l.outerHTML; }).join('\n');
  var TITLE_TEXT = document.title;

  /* ========== config ========== */
  var ADMIN_PIN_HASH = 'cada71c2ebc268ec4dea9b5300297dfb550205630b7fbe148a79ad347f6d569c'; // SHA-256 of the studio PIN
  var DEFAULT_IG = '_megsstudio_';
  var IG_HANDLE = DEFAULT_IG;
  var IG_URL = 'https://www.instagram.com/' + IG_HANDLE + '/';
  var SLOGAN = 'Give furniture a second chance';
  var MEG_PHOTO = 'assets/meg.jpg';
  var PORTFOLIO_PHOTO_1 = 'assets/piece-1.jpg';
  var PORTFOLIO_PHOTO_2 = 'assets/piece-2.jpg';
  var PORTFOLIO_PHOTO_3 = 'assets/piece-3.jpg';
  var PORTFOLIO_PHOTO_4 = 'assets/piece-4.jpg';
  var ABOUT_TEXT = "It started with one good dresser someone else didn’t want. Now it’s units and tables, stripped back, repainted and ready for a second home.";
  var CATEGORIES = ['Consoles','Pair of units','Bedside table','Other'];
  var CATEGORY_ICON = { 'Consoles':'🗄️', 'Pair of units':'🗃️', 'Bedside table':'🛏️', 'Other':'✨' };
  var CONDITIONS = ['Like new','Great','Good','Well-loved'];
  var TAG_OPTIONS = ['One off','Found by Meg'];
  var MAX_PHOTOS = 3;
  var NEW_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
  var LOGO_TAP_COUNT = 5;          // taps on the nav logo that open the studio gate
  var LOGO_TAP_WINDOW_MS = 2000;   // ...within this long, so stray clicks never count
  var logoTapCount = 0, logoTapLast = 0;
  /* the four portfolio pieces, shared by the hero pinboard and the portfolio section */
  var PORTFOLIO_PINS = [
      {photo: PORTFOLIO_PHOTO_1, alt:'Black-painted console with an oiled oak top, three drawers and open shelving below', title:'Black & oak console', desc:'Painted base and oiled oak top, with three deep drawers and open shelving below.', rot:2, color:'yellow'},
      {photo: PORTFOLIO_PHOTO_2, alt:'Slim two-drawer console with an oak top and dark painted frame', title:'Slim hallway console', desc:'Two oak drawers on a dark painted frame, finished with an open shelf underneath.', rot:-2, color:'pink'},
      {photo: PORTFOLIO_PHOTO_3, alt:'A matching pair of sage-green two-drawer bedside tables', title:'Sage bedside pair', desc:'A matching pair, stripped back and repainted in a soft sage with new handles.', rot:1.5, color:'blue'},
      {photo: PORTFOLIO_PHOTO_4, alt:'Dove-grey two-drawer bedside table', title:'Grey bedside table', desc:'Two deep drawers in dove grey, simple and sturdy, ready for a new room.', rot:-1.5, color:'yellow'}
  ];


  /* Before & after pairs. Drop the photos into assets/ and fill in `before`/`after`;
     a pair with a missing photo shows a labelled placeholder instead of a broken image. */
  var BEFORE_AFTER = [
    {title:'Black & oak console', note:'Stripped back, painted and topped with oiled oak.',
     before:'', beforeAlt:'The console before Meg worked on it',
     after:'assets/piece-1.jpg', afterAlt:'Black-painted console with an oiled oak top'},
    {title:'Sage bedside pair', note:'Sanded down, repainted in a soft sage and given new handles.',
     before:'', beforeAlt:'The bedside tables before Meg worked on them',
     after:'assets/piece-3.jpg', afterAlt:'A matching pair of sage-green two-drawer bedside tables'}
  ];

  var ACCENTS = ['blue','pink','yellow','sage'];
  var CATEGORY_ACCENT = {};
  CATEGORIES.forEach(function(c, i){ CATEGORY_ACCENT[c] = ACCENTS[i % ACCENTS.length]; });
  var STICKER_ACCENT = { 'JUST IN':'sage', 'One off':'pink', 'Found by Meg':'blue', 'Sold as a pair':'yellow' };

  var DOODLE_UNDERLINE = '<svg class="doodle-underline" viewBox="0 0 220 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M4 12C40 2 80 2 110 9C140 16 180 4 216 8" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';

  /* ========== logo mark (the studio logo supplied by Meg) ========== */
  var BRAND_NAME = 'megs studio';
  var BRAND_NAME_CAPS = 'Megs Studio';
  var LOGO_MARK_FULL = '<img src="assets/logo.png" alt="megs studio" width="366" height="337">';
  var LOGO_MARK_NAV  = '<img src="assets/logo-nav.png" alt="" width="240" height="221" aria-hidden="true">';

  /* ========== state ========== */
  function loadState(){
    try{
      var el = document.getElementById('app-state');
      var data = JSON.parse(el.textContent);
      if(!data || !Array.isArray(data.listings)) return {listings:[]};
      return data;
    }catch(e){ return {listings:[]}; }
  }
  var state = loadState();

  var adminUnlocked = false;
  // Studio mode never opens on its own: it always starts locked and needs Alt+G and the PIN.
  try{ localStorage.removeItem('megAdminUnlocked'); }catch(e){}

  var activeCategory = 'All';
  var showSold = false;
  var editingId = null;
  var stagedPhotos = []; // data urls staged in the open form
  var stagedTags = [];
  var saving = false;
  var underlineDrawn = false;

  /* ========== capability ========== */
  var artifactApi = null;
  var artifactChecked = false;
  if (window.claude && typeof window.claude.use === 'function'){
    window.claude.use('artifact').then(function(api){ artifactApi = api; artifactChecked = true; });
  } else {
    artifactChecked = true;
  }

  /* ========== helpers ========== */
  function escapeHtml(str){
    return String(str == null ? '' : str).replace(/[&<>"']/g, function(c){
      return ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c];
    });
  }
  function jsonForScriptTag(obj){
    return JSON.stringify(obj).replace(/</g, '\\u003c');
  }
  function uid(){ return 'l_' + Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
  function byId(id){ return document.getElementById(id); }
  function isNewItem(it){ return !it.sold && (Date.now() - (it.createdAt||0) < NEW_WINDOW_MS); }

  var toastTimer = null;
  function toast(msg, ms){
    var root = byId('toast-root');
    root.innerHTML = '<div class="toast">' + escapeHtml(msg) + '</div>';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function(){ root.innerHTML=''; }, ms || 3200);
  }

  /* ========== image compression ========== */
  function compressFile(file, maxDim, quality, type){
    return new Promise(function(resolve, reject){
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function(){
        var w = img.naturalWidth, h = img.naturalHeight;
        if (w > h && w > maxDim){ h = Math.round(h * maxDim / w); w = maxDim; }
        else if (h >= w && h > maxDim){ w = Math.round(w * maxDim / h); h = maxDim; }
        var canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        try{ resolve(canvas.toDataURL(type || 'image/jpeg', quality)); }
        catch(e){ reject(e); }
      };
      img.onerror = function(){ URL.revokeObjectURL(url); reject(new Error('image load failed')); };
      img.src = url;
    });
  }

  /* ========== rendering: public content ========== */
  function pinList(){ return Array.isArray(state.portfolio) ? state.portfolio : PORTFOLIO_PINS; }

  function renderHeader(){
    var pins = pinList();
    return '' +
    '<header class="hero wrap" id="top">' +
      '<div class="hero-inner hero-anim">' +
        '<div class="hero-copy">' +
          '<h1 class="brand-mark">' + LOGO_MARK_FULL + '</h1>' +
          '<p class="brand-eyebrow">Secondhand furniture upcycled<br>ready for a new home</p>' +
          '<p class="brand-tagline">' + escapeHtml(SLOGAN) + '</p>' +
          '<div class="hero-ctas">' +
            '<a class="btn btn-sage btn-caps" href="#portfolio">See the portfolio ↓</a>' +
          '</div>' +
        '</div>' +
        '<div class="hero-photo-frame hero-creations-block" id="portfolio">' +
          '<span class="plate-heading-wrap hero-creations-mark">' +
            '<span class="plate-chip plate-chip-pink">The</span>' +
            '<span class="plate-heading">Creations</span>' +
          '</span>' +
          '<div class="pinboard-frame hero-pinboard-frame"><div class="pinboard">' +
            pins.map(function(p, i){
              return '' +
              '<div class="pin-item" style="--pin-rot:' + p.rot + 'deg;">' +
                '<span class="pin-dot pin-dot-' + p.color + '"></span>' +
                '<button type="button" class="polaroid-frame pin-photo pin-zoom-btn" data-pin-zoom="' + i + '" aria-label="View ' + escapeHtml(p.title) + ' larger">' +
                  '<img src="' + p.photo + '" alt="' + escapeHtml(p.alt) + '" loading="lazy">' +
                  '<span class="polaroid-caption"><strong>' + escapeHtml(p.title) + '</strong></span>' +
                '</button>' +
              '</div>';
            }).join('') +
          '</div></div>' +
          (adminUnlocked ? '<button type="button" class="btn btn-caps" id="pin-add-btn">+ Add portfolio photo</button>' : '') +
        '</div>' +
      '</div>' +
    '</header>';
  }

  // categories that currently have something in them (available pieces,
  // or sold ones too while "show sold" is on). Nothing shows until Meg adds a piece.
  function usedCategories(includeSold){
    return CATEGORIES.filter(function(c){
      return state.listings.some(function(it){ return it.category === c && (includeSold || !it.sold); });
    });
  }
  function availableCount(c){
    return state.listings.filter(function(it){ return it.category === c && !it.sold; }).length;
  }

  function renderFilters(){
    var used = usedCategories(showSold);
    if (activeCategory !== 'All' && used.indexOf(activeCategory) < 0) activeCategory = 'All';
    if (!used.length) return '';
    var cats = ['All'].concat(used);
    return '<div class="filters" role="tablist" aria-label="Filter by category">' +
      cats.map(function(c){
        var acc = CATEGORY_ACCENT[c];
        var tint = acc ? ' style="--chip-bg:var(--' + acc + '-tint); --chip-edge:var(--' + acc + '-deep);"' : '';
        return '<button type="button" class="chip' + (acc ? ' chip-tinted' : '') + '" data-cat="' + escapeHtml(c) + '" aria-pressed="' + (c===activeCategory) + '"' + tint + '>' + escapeHtml(c) + '</button>';
      }).join('') +
    '</div>';
  }

  function primaryBadge(item){
    if (item.sold) return null;
    if (isNewItem(item)) return 'JUST IN';
    if (item.tags && item.tags.length) return item.tags[0];
    return null;
  }

  function teaser(desc){
    if (!desc) return '';
    var t = desc.trim();
    if (t.length > 46) t = t.slice(0,44).replace(/\s+\S*$/, '') + '…';
    return '<p class="card-teaser">“' + escapeHtml(t) + '”</p>';
  }

  function renderCard(item, admin){
    var accent = CATEGORY_ACCENT[item.category] || 'sage';
    var photo = item.photos && item.photos[0];
    var allPhotos = (item.photos || []).filter(Boolean);
    var photoHtml;
    if (allPhotos.length > 1){
      photoHtml = '<div class="card-slides" data-slide="0">' +
          allPhotos.map(function(src, i){
            return '<img src="' + src + '" alt="' + escapeHtml(item.title) + ' photo ' + (i+1) + ' of ' + allPhotos.length + '"' + (i === 0 ? ' class="on"' : ' loading="lazy"') + '>';
          }).join('') +
        '</div>' +
        '<button type="button" class="card-flip card-flip-prev" data-flip="-1" aria-label="Previous photo">‹</button>' +
        '<button type="button" class="card-flip card-flip-next" data-flip="1" aria-label="Next photo">›</button>' +
        '<div class="card-dots" aria-hidden="true">' + allPhotos.map(function(_, i){ return '<span' + (i === 0 ? ' class="on"' : '') + '></span>'; }).join('') + '</div>';
    } else {
      photoHtml = photo
        ? '<img src="' + photo + '" alt="' + escapeHtml(item.title) + '" loading="lazy">'
        : '<span>no photo yet</span>';
    }
    var soldHtml = item.sold ? '<div class="sold-stamp"><span>SOLD</span></div>' : '';
    var badge = primaryBadge(item);
    var badgeHtml = badge ? '<span class="sticker sticker-solo sticker-' + (STICKER_ACCENT[badge]||'sage') + '">' + escapeHtml(badge.toUpperCase()) + '</span>' : '';
    var adminStrip = admin ? (
      '<div class="admin-strip">' +
        '<button type="button" data-action="edit" data-id="' + item.id + '">Edit</button>' +
        '<button type="button" data-action="toggle-sold" data-id="' + item.id + '">' + (item.sold ? 'Mark available' : 'Mark sold') + '</button>' +
        '<button type="button" class="danger" data-action="delete" data-id="' + item.id + '">Delete</button>' +
      '</div>'
    ) : '';
    return '' +
    '<article class="card" data-open="' + item.id + '" style="--card-accent:var(--' + accent + '-deep);">' +
      '<div class="card-photo-wrap' + (photo?'':' empty') + '">' + photoHtml +
        badgeHtml +
        soldHtml +
      '</div>' +
      '<div class="card-body">' +
        '<div class="card-title">' + escapeHtml(item.title) + '</div>' +
        '<div class="card-meta">' + escapeHtml(item.category) + ' · ' + escapeHtml(item.condition) + (item.pair ? ' · sold as a pair' : '') + '</div>' +
        teaser(item.desc) +
      '</div>' +
      adminStrip +
    '</article>';
  }

  function emptyBoard(){
    return '' +
    '<div class="pinboard-frame empty-board">' +
      '<div class="pinboard">' +
        '<div class="eb-scene">' +
          '<div class="board-note eb-note">' +
            '<span class="pin-dot" aria-hidden="true"></span>' +
            '<h3>Nothing on the board just now</h3>' +
            '<p>New finds land here first.</p>' +
            '<a class="eb-link" href="' + IG_URL + '" target="_blank" rel="noopener">Follow along ↗</a>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderGrid(){
    var items = state.listings.filter(function(it){
      var catOk = activeCategory === 'All' || it.category === activeCategory;
      var soldOk = showSold ? true : !it.sold;
      return catOk && soldOk;
    }).sort(function(a,b){ return (b.createdAt||0) - (a.createdAt||0); });

    var soldCount = state.listings.filter(function(it){ return it.sold; }).length;
    var toggleLine = soldCount ? (
      '<button type="button" id="toggle-sold-view" class="sold-pin">' +
        '<span class="pin-dot" aria-hidden="true"></span>' +
        (showSold ? 'Hide sold' : 'Show ' + soldCount + ' sold') +
      '</button>'
    ) : '';

    if (!items.length){
      return emptyBoard().replace('<div class="pinboard">', toggleLine + '<div class="pinboard">');
    }
    var ROTS = [-2.5, 1.8, -1.2, 2.4, -1.8, 1.2];
    var cardsHtml = items.map(function(it, i){
      return '<div class="ff-pin" style="--pin-rot:' + ROTS[i % ROTS.length] + 'deg;"><span class="pin-dot" aria-hidden="true"></span>' + renderCard(it, adminUnlocked) + '</div>';
    }).join('');
    // when there are only one or two pieces, add a single friendly
    // placeholder so the row doesn't look unfinished
    var fillerHtml = items.length < 3 ? (
      '<div class="board-slot board-slot-c ff-slot" aria-hidden="true">' +
        '<span class="pin-dot"></span>' +
        '<div class="board-slot-inner">?</div>' +
        '<span class="board-slot-cap">more coming soon</span>' +
      '</div>'
    ) : '';
    return '<div class="pinboard-frame ff-board">' + toggleLine + '<div class="pinboard ff-pinboard">' + cardsHtml + fillerHtml + '</div></div>';
  }

  function renderAdminBanner(){
    if (!adminUnlocked) return '';
    return '<div class="admin-banner"><span>' + (hasLocalEdits()
        ? 'Your changes are saved on this device but not live yet.'
        : 'Hi Meg, tap any wording or portfolio photo to change it.') + '</span>' +
      '<div class="admin-banner-actions">' +
        '<button type="button" class="nav-pill nav-pill-sage admin-btn" id="banner-add-btn">+ Add a piece</button>' +
        '<button type="button" class="nav-pill nav-pill-studio admin-btn" id="exit-admin-inline">exit studio ✕</button>' +
        (hasLocalEdits() ? '<button type="button" class="nav-pill nav-pill-studio admin-btn" id="download-listings-btn">download listings.json</button>' : '') +
        (hasLocalEdits() ? '<button type="button" class="nav-pill nav-pill-studio admin-btn" id="discard-edits-btn">discard my edits</button>' : '') +
      '</div></div>';
  }

  function renderFreshFinds(){
    return '' +
    '<section class="section fresh-finds" id="fresh-finds">' +
      (function(){
        var head = '<div class="section-head"><h2 class="plate-heading-wrap section-plate"><span class="plate-chip plate-chip-blue">Fresh</span><span class="plate-heading">finds</span></h2></div>';
        var banner = renderAdminBanner();
        return banner ? '<div class="ff-head-row">' + head + banner + '</div>' : head;
      })() +
      renderFilters() +
      renderGrid() +
    '</section>';
  }

  function renderShopByType(){
    return ''; // removed at Meg's request
    var cats = usedCategories(false);
    if (!cats.length) return '';
    return '' +
    '<section class="section shop-by-type" id="shop-by-type">' +
      '<div class="section-head"><h2 class="plate-heading-wrap section-plate"><span class="plate-chip plate-chip-sage">Shop</span><span class="plate-heading">by type</span></h2></div>' +
      '<div class="type-tiles">' +
        cats.map(function(c){
          var n = availableCount(c);
          return '<button type="button" class="type-tile" data-cat-tile="' + escapeHtml(c) + '" style="background:var(--' + CATEGORY_ACCENT[c] + '-tint); --tile-accent:var(--' + CATEGORY_ACCENT[c] + '-deep);">' +
            '<span class="type-tile-icon" aria-hidden="true">' + (CATEGORY_ICON[c]||'✨') + '</span>' +
            '<span class="type-tile-text">' +
              '<span class="type-tile-label">' + escapeHtml(c) + '</span>' +
              '<span class="type-tile-count">' + n + (n === 1 ? ' piece' : ' pieces') + ' available</span>' +
            '</span>' +
            '<span class="type-tile-arrow" aria-hidden="true">→</span>' +
          '</button>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function renderPortfolio(){
    var pins = PORTFOLIO_PINS;
    return '' +
    '<section class="section portfolio" id="portfolio">' +
      '<div class="section-head portfolio-title-head"><h2 class="plate-heading-wrap"><span class="plate-chip plate-chip-pink">The</span><span class="plate-heading">Creations</span></h2></div>' +
      '<div class="pinboard-frame"><div class="pinboard">' +
        pins.map(function(p, i){
          return '' +
          '<div class="pin-item" style="--pin-rot:' + p.rot + 'deg;">' +
            '<span class="pin-dot pin-dot-' + p.color + '"></span>' +
            '<button type="button" class="polaroid-frame pin-photo pin-zoom-btn" data-pin-zoom="' + i + '" aria-label="View ' + escapeHtml(p.title) + ' larger">' +
              '<img src="' + p.photo + '" alt="' + escapeHtml(p.alt) + '" loading="lazy">' +
              '<span class="polaroid-caption"><strong>' + escapeHtml(p.title) + '</strong></span>' +
            '</button>' +
          '</div>';
        }).join('') +
      '</div></div>' +
    '</section>';
  }

  function renderBeforeAfter(){
    if (!BEFORE_AFTER.length) return '';
    function shot(src, alt, label, after){
      var inner = src
        ? '<img src="' + src + '" alt="' + escapeHtml(alt) + '" loading="lazy">'
        : '<div class="ba-empty">' + (after ? 'after photo to come' : 'before photo to come') + '</div>';
      return '<figure class="ba-shot">' +
        '<span class="ba-label' + (after ? ' ba-label-after' : '') + '">' + label + '</span>' +
        inner +
      '</figure>';
    }
    return '' +
    '<section class="section before-after" id="before-after">' +
      '<div class="section-head"><h2 class="plate-heading-wrap section-plate"><span class="plate-chip">Before</span><span class="plate-heading">&amp; after</span></h2></div>' +
      '<div class="ba-grid">' +
        BEFORE_AFTER.map(function(p){
          return '<div class="ba-pair">' +
            '<div class="ba-shots">' +
              shot(p.before, p.beforeAlt, 'Before', false) +
              shot(p.after, p.afterAlt, 'After', true) +
            '</div>' +
            '<p class="ba-caption">' + escapeHtml(p.title) + '</p>' +
            (p.note ? '<p class="ba-note">' + escapeHtml(p.note) + '</p>' : '') +
          '</div>';
        }).join('') +
      '</div>' +
    '</section>';
  }

  function renderHowItWorks(){
    return '' +
    '<section class="section how-it-works" id="how-it-works">' +
      '<div class="section-head"><h2 class="plate-heading-wrap section-plate"><span class="plate-chip plate-chip-pink">How it</span><span class="plate-heading">works</span></h2></div>' +
      '<div class="how-grid">' +
        '<div class="how-step"><span class="how-num">1</span><h3>Finds</h3><p>Meg hunts charity shops, house clearances and online listings for pieces with good bones.</p></div>' +
        '<div class="how-step"><span class="how-num">2</span><h3>Fixes</h3><p>Cleaned, repaired and touched up where it needs it. Nothing goes out half-done.</p></div>' +
        '<div class="how-step"><span class="how-num">3</span><h3>Gives it another life</h3><p>Ready for a new home, with no flat-pack required.</p></div>' +
      '</div>' +
    '</section>';
  }

  function renderWhySecondhand(){
    return '' +
    '<section class="section why-secondhand">' +
      '<div class="why-panel" style="--tile-bg:var(--sage-tint)">' +
        '<div class="section-head"><h2>Why secondhand?</h2></div>' +
        '<div class="why-grid">' +
          '<div class="why-item"><span class="why-emoji">🌍</span><p>Better for the planet: every piece here is one less thing in landfill.</p></div>' +
          '<div class="why-item"><span class="why-emoji">🧩</span><p>Actually one-of-a-kind: no flat-pack twins in your living room.</p></div>' +
          '<div class="why-item"><span class="why-emoji">✨</span><p>Full of character: marks, grain and age that new furniture simply doesn’t have.</p></div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderWhyMeg(){
    return '' +
    '<section class="section why-meg">' +
      '<div class="why-panel" style="--tile-bg:var(--sage-tint)">' +
        '<div class="section-head"><h2>Why Meg?</h2></div>' +
        '<div class="why-grid">' +
          '<div class="why-item"><span class="why-emoji">🔎</span><p>Individually sourced: Meg picks every piece herself, not a bulk pallet.</p></div>' +
          '<div class="why-item"><span class="why-emoji">✨</span><p>Cleaned and ready for a new home: no extra work needed on your end.</p></div>' +
          '<div class="why-item"><span class="why-emoji">📍</span><p>Local and personal: message Meg directly, no faceless checkout.</p></div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderAboutContact(){
    return '' +
    '<section class="section about-contact" id="about">' +
      '<div class="contact-panel about-contact-panel">' +
        '<div class="about-contact-row">' +
          '<div class="about-contact-top">' +
            '<div class="polaroid-frame about-photo-frame"><img src="' + MEG_PHOTO + '" alt="Meg"></div>' +
            '<div class="about-text">' +
              '<h2 style="margin-bottom:10px;">Hi, I’m Meg</h2>' +
              '<p class="brand-eyebrow" style="margin-top:0;">Welcome to my page</p>' +
              '<p class="bio">' + escapeHtml(ABOUT_TEXT) + '</p>' +
              '<p class="ig-line">follow along <a href="' + IG_URL + '" target="_blank" rel="noopener">@' + IG_HANDLE + ' ↗</a></p>' +
            '</div>' +
          '</div>' +
          '<div class="about-contact-divider"></div>' +
          '<div class="contact-cta" id="contact">' +
            '<div class="section-head"><h2>Say hi</h2></div>' +
            '<p class="contact-copy">Seen something you love? Have you got some old furniture you want to refresh? Send me a message and I’ll get straight back to you.</p>' +
            '<a class="btn btn-sage btn-caps" href="' + IG_URL + '" target="_blank" rel="noopener">Get in touch ↗</a>' +
          '</div>' +
        '</div>' +
      '</div>' +
    '</section>';
  }

  function renderFooter(){
    var year = new Date().getFullYear();
    return '' +
    '<footer class="site-footer">' +
      '<div class="footer-grid">' +
        '<div class="footer-panel footer-brand">' +
          '<a class="footer-logo" href="#top">' + LOGO_MARK_NAV + '<span class="mark-word">' + BRAND_NAME + '</span></a>' +
          '<p>Secondhand furniture, found and finished by Meg. One-off pieces, given a second chance.</p>' +
        '</div>' +
        '<nav class="footer-panel footer-links" aria-label="Footer">' +
          '<h3>Explore</h3>' +
          '<a href="#fresh-finds">Finds</a>' +
          '<a href="#portfolio">Portfolio</a>' +
          '<a href="#about">About</a>' +
          '<a href="' + IG_URL + '" target="_blank" rel="noopener">Contact</a>' +
        '</nav>' +
        '<div class="footer-panel footer-contact">' +
          '<h3>Say hi</h3>' +
          '<p>Spotted something you love, or got a piece that needs a refresh? Message Meg.</p>' +
          '<a class="btn btn-sage btn-caps" href="' + IG_URL + '" target="_blank" rel="noopener">Message on Instagram ↗</a>' +
          '<a class="footer-handle" href="' + IG_URL + '" target="_blank" rel="noopener">@' + IG_HANDLE + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="footer-bottom">' +
        '<span>© ' + year + ' ' + BRAND_NAME_CAPS + '</span>' +
        '<a href="#top" class="footer-top">Back to top ↑</a>' +
      '</div>' +
    '</footer>';
  }

  var WAVE = '<svg class="wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true" focusable="false">' +
    '<path d="M0,38 C180,88 340,2 560,26 C760,48 900,96 1120,66 C1260,47 1360,22 1440,30 L1440,90 L0,90 Z"></path></svg>';
  var WAVE_FLIP = '<svg class="wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true" focusable="false" style="transform:scaleY(-1);">' +
    '<path d="M0,38 C180,88 340,2 560,26 C760,48 900,96 1120,66 C1260,47 1360,22 1440,30 L1440,90 L0,90 Z"></path></svg>';

  var SECTION_NAMES = {about:'About Meg', 'before-after':'Before & after', 'fresh-finds':'Fresh finds', 'how-it-works':'How it works'};
  function blockList(){ return Array.isArray(state.blocks) ? state.blocks : []; }
  function sectionOrder(){
    var all = ['before-after','shop-by-type','fresh-finds','how-it-works'].concat(blockList().map(function(b){ return b.id; }));
    var order = (state.order || []).filter(function(id){ return all.indexOf(id) >= 0; });
    all.forEach(function(id){ if (order.indexOf(id) < 0) order.push(id); });
    return order;
  }
  function renderBlock(b){
    return '<section class="section custom-block" data-block="' + escapeHtml(b.id) + '">' +
      (b.title ? '<div class="section-head"><h2>' + escapeHtml(b.title) + '</h2></div>' : '') +
      (b.photo ? '<img src="' + escapeHtml(b.photo) + '" alt="' + escapeHtml(b.title) + '">' : '') +
      (b.text ? '<p>' + escapeHtml(b.text).replace(/\n/g,'<br>') + '</p>' : '') +
    '</section>';
  }
  function renderSection(id){
    if (state.hidden && state.hidden[id]) return '';
    if (id === 'before-after') return renderBeforeAfter();
    if (id === 'shop-by-type') return renderShopByType();
    if (id === 'fresh-finds') return renderFreshFinds();
    if (id === 'how-it-works') return renderHowItWorks();
    return blockList().filter(function(b){ return b.id === id; }).map(renderBlock).join('');
  }
  function applyLook(){
    var c = state.colors || {}, st = document.documentElement.style;
    function set(name, val){ if (/^#[0-9a-f]{6}$/i.test(val || '')) st.setProperty(name, val); else st.removeProperty(name); }
    set('--brand', c.brand); set('--brand-deep', c.deep); set('--espresso', c.text); set('--cream', c.page);
    ['soft:55','tint:28','wash:20'].forEach(function(t){
      var x = t.split(':');
      if (c.brand) st.setProperty('--brand-' + x[0], 'color-mix(in srgb, var(--brand) ' + x[1] + '%, white)');
      else st.removeProperty('--brand-' + x[0]);
    });
    IG_HANDLE = String(state.ig || DEFAULT_IG).replace(/[^A-Za-z0-9._]/g,'');
    IG_URL = 'https://www.instagram.com/' + IG_HANDLE + '/';
  }

  function renderContent(){
    applyLook();
    return '' +
      renderHeader() +
      (state.hidden && state.hidden.about ? '' : WAVE + '<div class="about-band"><div class="wrap">' + renderAboutContact() + '</div></div>' + WAVE_FLIP) +
      '<div class="wrap">' + sectionOrder().map(renderSection).join('') + '</div>' +
      '<div class="footer-wave">' + WAVE + '</div>' +
      '<div class="wrap">' + renderFooter() + '</div>';
  }

  /* ========== rendering: full document (for republish) ========== */
  function buildFullDocument(){
    var head = '' +
      '<meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + escapeHtml(TITLE_TEXT) + '</title>' +
      FONT_LINKS +
      STYLE_TAG;
    var body = '' +
      '<nav class="topnav" id="studio-bar" hidden>' +
        '<div class="topnav-inner">' +
          '<a class="topnav-mark" href="#top">' + LOGO_MARK_NAV + '<span class="mark-word">' + BRAND_NAME + '</span></a>' +
          '<div class="topnav-links">' +
            '<a class="nav-pill nav-pill-sage" href="#fresh-finds">Finds</a>' +
            '<a class="nav-pill nav-pill-sage" href="#shop-by-type">Shop</a>' +
            '<a class="nav-pill nav-pill-sage" href="#portfolio">Portfolio</a>' +
            '<a class="nav-pill nav-pill-sage" href="#about">About</a>' +
            '<a class="nav-pill nav-pill-sage" href="' + IG_URL + '" target="_blank" rel="noopener">Contact</a>' +
            '<button type="button" class="nav-pill nav-pill-sage" id="nav-add-btn" hidden>+ Add a piece</button>' +
            '<button type="button" class="nav-pill nav-pill-studio" id="studio-nav-btn" hidden>exit studio ✕</button>' +
          '</div>' +
        '</div>' +
        '<div class="topnav-progress"><span id="navProgressFill"></span></div>' +
      '</nav>' +
      '<div class="intro-overlay" id="introOverlay" role="presentation" aria-hidden="true">' +
        '<div class="intro-stamp">' + LOGO_MARK_FULL + '</div>' +
      '</div>' +
      '<div id="page-root">' + renderContent() + '</div>' +
      '<div id="modal-root"></div>' +
      '<div id="toast-root"></div>' +
      '<script id="app-state" type="application/json">' + jsonForScriptTag(state) + '<' + '/script>' +
      SELF_SCRIPT;
    return '<!doctype html><html lang="en"><head>' + head + '</head><body>' + body + '</body></html>';
  }

  /* ========== saving without a GitHub token ==========
     Studio mode no longer asks for a personal access token. Meg's changes are kept
     on her own device, and she exports a listings.json for George to commit to the
     repo (Cloudflare Pages rebuilds from there). Nothing here holds a credential. */
  var STORE_PATH = 'data/listings.json';
  var LOCAL_KEY  = 'megStudioListings';

  function checkPin(val){
    if (!val || !window.crypto || !crypto.subtle) return Promise.resolve(false);
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(val)).then(function(buf){
      var hex = Array.prototype.map.call(new Uint8Array(buf), function(b){ return ('0' + b.toString(16)).slice(-2); }).join('');
      return hex === ADMIN_PIN_HASH;
    });
  }

  var EXTRA = ['texts','portfolio','images','colors','hidden','order','blocks','ig'];
  function contentData(){
    var d = {listings: state.listings};
    if (state.texts) d.texts = state.texts;
    EXTRA.forEach(function(k){ if (state[k]) d[k] = state[k]; });
    return d;
  }
  function applyContent(d){
    state.listings = d.listings;
    EXTRA.forEach(function(k){ state[k] = d[k]; });
  }
  function listingsJson(){
    return JSON.stringify(contentData(), null, 2);
  }
  function localSave(onDone){
    try{
      var d = contentData(); d.savedAt = Date.now();
      localStorage.setItem(LOCAL_KEY, JSON.stringify(d));
      onDone && onDone(null);
    }catch(e){
      onDone && onDone({code:'local_full'});
    }
  }
  function localLoad(){
    try{
      var raw = localStorage.getItem(LOCAL_KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      return (d && Array.isArray(d.listings)) ? d : null;
    }catch(e){ return null; }
  }
  function hasLocalEdits(){ return !!localLoad(); }
  function discardLocalEdits(){
    try{ localStorage.removeItem(LOCAL_KEY); }catch(e){}
    var el = byId('app-state');
    try{ applyContent(JSON.parse(el.textContent)); }catch(e){}
  }

  // backup route if publishing isn't set up: send this file to George
  function downloadListings(){
    try{
      var blob = new Blob([listingsJson()], {type:'application/json'});
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = 'listings.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
      toast('Saved listings.json \u2014 send it to George to put the changes live.', 5200);
    }catch(e){
      toast('Couldn\u2019t download the file on this device.');
    }
  }

  // the published content file, which is what visitors see
  function loadListings(){
    return fetch(STORE_PATH + '?t=' + Date.now(), {cache:'no-store'})
      .then(function(res){ return res.ok ? res.json() : null; })
      .then(function(d){
        if (!d || !Array.isArray(d.listings)) return;
        if (saving) return;
        // Meg's own unsent edits win on her device; everyone else sees the published file
        if (adminUnlocked && hasLocalEdits()) return;
        applyContent(d);
        rerenderRoot();
      }).catch(function(){});
  }

  /* ========== publish: every save is signed with a passkey on Meg's device ========== */
  var IS_PREVIEW = /(^|\.)(claude\.ai|claude\.site|claudeusercontent\.com|claudemcpcontent\.com)$/.test(location.hostname) || !!(window.claude && window.claude.use) || !/^https?:$/.test(location.protocol);
  var saveChain = Promise.resolve();

  function b64url(buf){
    var bytes = new Uint8Array(buf), bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function signAndSend(){
    var ts = Date.now();
    var data = contentData(); data.savedAt = ts;
    var body = JSON.stringify(data, null, 2);
    var sent = listingsJson();
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(ts + '.' + body)).then(function(challenge){
      return navigator.credentials.get({publicKey:{challenge:challenge, rpId:location.hostname, userVerification:'required', timeout:60000}})
        .catch(function(){ throw {code:'no_passkey'}; });
    }).then(function(c){
      var r = c.response;
      return fetch('/api/save', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ts:ts, body:body, assertion:{
        id:c.id, clientDataJSON:b64url(r.clientDataJSON), authenticatorData:b64url(r.authenticatorData), signature:b64url(r.signature)}})});
    }).then(function(res){
      if (!res.ok) throw {code: res.status === 401 ? 'not_allowed' : res.status === 409 ? 'conflict' : res.status === 413 ? 'too_large' : 'upstream_error'};
      if (sent === listingsJson()){ try{ localStorage.removeItem(LOCAL_KEY); }catch(e){} }
    });
  }

  // every change is kept on the device; nothing goes live until Publish is tapped
  function publishState(onDone){
    localSave(function(err){ rerenderRoot(); onDone && onDone(err); });
  }
  function publishNow(){
    if (IS_PREVIEW){ toast('This is the preview. Publishing works on the live site.', 4500); return; }
    if (!hasLocalEdits()){ toast('Nothing new to publish.'); return; }
    if (saving) return;
    saving = true; toast('Publishing\u2026');
    signAndSend().then(function(){ saving = false; rerenderRoot(); toast('Published. It\u2019s live in about a minute.', 4500); })
      .catch(function(err){ saving = false; toast(friendlyError(err && err.code ? err : {code:'upstream_error'}), 5200); });
  }

  // one-off, per device: open the site with #add-device on the end of the address
  function openDeviceSetup(){
    sheet('Set up this device', '<p class="form-hint" style="margin-top:0;">Creates a passkey for this device. Then send George the code it shows.</p>' +
      '<button type="button" class="btn btn-block" id="dev-create">Create passkey</button><div id="dev-out"></div>');
    byId('dev-create').addEventListener('click', function(){
      navigator.credentials.create({publicKey:{
        challenge: crypto.getRandomValues(new Uint8Array(32)), rp:{name:'megs studio', id:location.hostname},
        user:{id: crypto.getRandomValues(new Uint8Array(16)), name:'Meg', displayName:'Meg'},
        pubKeyCredParams:[{type:'public-key', alg:-7}],
        authenticatorSelection:{residentKey:'required', userVerification:'required'}
      }}).then(function(c){
        var code = JSON.stringify({id:c.id, key:btoa(String.fromCharCode.apply(null, new Uint8Array(c.response.getPublicKey())))});
        byId('dev-out').innerHTML = '<div class="field" style="margin-top:14px;"><label>Send this to George</label><textarea id="dev-code" readonly>' + escapeHtml(code) + '</textarea></div>';
        byId('dev-code').select();
      }).catch(function(){ byId('dev-out').innerHTML = '<p class="form-error">No passkey was created. Try again.</p>'; });
    });
  }

  /* ========== edit mode: tap any wording or portfolio photo ========== */
  var EDITABLE = ['.brand-eyebrow','.brand-tagline','.hero-ctas a','.plate-chip','.plate-heading','.about-text h2','.about-text .bio',
    '.contact-cta h2','.contact-copy','.contact-cta .btn','.ba-caption','.ba-note','.how-step h3','.how-step p',
    '.eb-note h3','.eb-note p','.footer-brand p','.footer-contact h3','.footer-contact p','.how-num','.ba-label','.eb-link','.footer-links h3','.footer-bottom span','.footer-contact .btn'];
  var PHOTOS = ['.brand-mark img','.about-photo-frame img','.ba-shot','.footer-logo img'];

  function plainText(el){
    var c = el.cloneNode(true);
    Array.prototype.forEach.call(c.querySelectorAll('br'), function(br){ br.parentNode.replaceChild(document.createTextNode('\n'), br); });
    return c.textContent;
  }
  function applyTexts(){
    var root = byId('page-root');
    EDITABLE.forEach(function(sel){
      Array.prototype.filter.call(root.querySelectorAll(sel), function(el){ return !el.closest('.admin-banner'); }).forEach(function(el, i){
        var key = sel + '|' + i;
        el.setAttribute('data-edit', key);
        if (state.texts && typeof state.texts[key] === 'string') el.innerHTML = escapeHtml(state.texts[key]).replace(/\n/g, '<br>');
      });
    });
    PHOTOS.forEach(function(sel){
      Array.prototype.forEach.call(root.querySelectorAll(sel), function(el, i){
        var key = sel + '|' + i, src = state.images && state.images[key];
        el.setAttribute('data-photo', key);
        if (!src) return;
        var img = el.tagName === 'IMG' ? el : el.querySelector('img');
        if (!img){
          img = document.createElement('img'); img.alt = '';
          var empty = el.querySelector('.ba-empty'); if (empty) empty.parentNode.removeChild(empty);
          el.appendChild(img);
        }
        img.src = src;
      });
    });
    document.body.classList.toggle('editing', adminUnlocked);
    var bar = byId('edit-bar');
    if (!bar){
      bar = document.createElement('div'); bar.id = 'edit-bar';
      bar.innerHTML = '<button type="button" data-tool="look">Design</button><button type="button" data-tool="add">+ Section</button>' +
        '<button type="button" data-tool="undo">Undo</button><button type="button" data-tool="publish">Publish</button>';
      document.body.appendChild(bar);
    }
    bar.hidden = !adminUnlocked;
  }

  function pickPhoto(done, type){
    var input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*';
    input.addEventListener('change', function(){
      var f = input.files[0]; if (!f) return;
      compressFile(f, type ? 600 : 1000, 0.72, type).then(done).catch(function(){ toast('Couldn\u2019t read that photo.'); });
    });
    input.click();
  }
  function changePhoto(key){
    // logos need to stay see-through, so keep them as PNG
    pickPhoto(function(data){
      remember(); state.images = state.images || {}; state.images[key] = data; rerenderRoot(); saved();
    }, /logo|brand-mark/.test(key) ? 'image/png' : '');
  }

  function openBlockEditor(id){
    var old = blockList().filter(function(b){ return b.id === id; })[0];
    var photo = old ? old.photo : '';
    sheet(old ? 'Edit section' : 'Add a section', '<form id="block-form">' +
      '<div class="field"><label for="b-title">Heading</label><input type="text" id="b-title" maxlength="60" value="' + escapeHtml(old ? old.title : '') + '"></div>' +
      '<div class="field"><label for="b-text">Text</label><textarea id="b-text" maxlength="900">' + escapeHtml(old ? old.text : '') + '</textarea></div>' +
      '<div class="field"><button type="button" class="btn" id="b-photo">' + (photo ? 'Change photo' : 'Add a photo') + '</button></div>' +
      '<button class="btn btn-block" type="submit">Save</button>' +
      (old ? '<button type="button" class="btn btn-danger btn-block" id="b-remove" style="margin-top:10px;">Remove section</button>' : '') + '</form>');
    byId('b-photo').addEventListener('click', function(){ pickPhoto(function(d){ photo = d; byId('b-photo').textContent = 'Photo added'; }); });
    byId('block-form').addEventListener('submit', function(e){
      e.preventDefault();
      var b = {id: old ? old.id : 'block_' + uid(), title: byId('b-title').value.trim(), text: byId('b-text').value.trim(), photo: photo};
      if (!b.title && !b.text && !b.photo) return;
      remember();
      state.blocks = old ? blockList().map(function(x){ return x.id === b.id ? b : x; }) : blockList().concat([b]);
      closeModal(); rerenderRoot(); saved();
    });
    var rm = byId('b-remove');
    if (rm) rm.addEventListener('click', function(e){
      e.stopPropagation(); if (!armDelete(rm)) return;
      remember(); state.blocks = blockList().filter(function(x){ return x.id !== id; }); closeModal(); rerenderRoot(); saved();
    });
  }

  function openDesign(){
    var c = state.colors || {};
    var colours = [['brand','Main colour','#C6BAB8'],['deep','Accent','#8F7C7C'],['text','Writing','#3F3737'],['page','Background','#F8F7F6']].map(function(x){
      return '<div class="field"><label for="c-' + x[0] + '">' + x[1] + '</label><input type="color" id="c-' + x[0] + '" data-colour="' + x[0] + '" value="' + escapeHtml(c[x[0]] || x[2]) + '"></div>';
    }).join('');
    function row(id, name, movable){
      var off = state.hidden && state.hidden[id];
      return '<div class="design-row"><span>' + escapeHtml(name) + '</span>' +
        (movable ? '<button type="button" data-up="' + id + '" aria-label="Move up">\u2191</button><button type="button" data-down="' + id + '" aria-label="Move down">\u2193</button>' : '') +
        '<button type="button" data-hide="' + id + '">' + (off ? 'Show' : 'Hide') + '</button></div>';
    }
    var rows = row('about', SECTION_NAMES.about, false) + sectionOrder().filter(function(id){ return id !== 'shop-by-type'; }).map(function(id){
      var b = blockList().filter(function(x){ return x.id === id; })[0];
      return row(id, b ? (b.title || 'My section') : SECTION_NAMES[id], true);
    }).join('');
    sheet('Design', '<div class="two-col">' + colours + '</div><button type="button" class="btn" id="c-reset">Original colours</button>' +
      '<h3 style="margin:18px 0 8px;">Sections</h3>' + rows +
      '<div class="field" style="margin-top:18px;"><label for="d-ig">Instagram name</label><input type="text" id="d-ig" value="' + escapeHtml(IG_HANDLE) + '"></div>');
    var root = byId('form-overlay');
    function change(fn){ remember(); fn(); rerenderRoot(); saved(); openDesign(); }
    root.addEventListener('change', function(e){
      var k = e.target.getAttribute('data-colour');
      if (k) change(function(){ var n = {}; for (var x in state.colors) n[x] = state.colors[x]; n[k] = e.target.value; state.colors = n; });
      if (e.target.id === 'd-ig') change(function(){ state.ig = e.target.value.replace(/[^A-Za-z0-9._]/g,''); });
    });
    root.addEventListener('click', function(e){
      var t = e.target, id;
      if (t.id === 'c-reset') return change(function(){ state.colors = null; });
      if ((id = t.getAttribute('data-hide'))) return change(function(){ var h = {}; for (var x in state.hidden) h[x] = state.hidden[x]; h[id] = !h[id]; state.hidden = h; });
      var up = t.getAttribute('data-up'), down = t.getAttribute('data-down'); id = up || down;
      if (!id) return;
      var order = sectionOrder(), i = order.indexOf(id), j = i + (up ? -1 : 1);
      while (order[j] === 'shop-by-type') j += up ? -1 : 1;
      if (j < 0 || j >= order.length) return;
      change(function(){ order.splice(i, 1); order.splice(j, 0, id); state.order = order; });
    });
  }

  function sheet(title, inner){
    byId('modal-root').innerHTML = '<div class="overlay" id="form-overlay"><div class="sheet"><div class="sheet-inner">' +
      '<div class="sheet-head"><h2>' + title + '</h2><button class="close-x" type="button" data-close="form">\u2715</button></div>' +
      inner + '</div></div></div>';
  }
  var undoStack = [];
  function remember(){ undoStack.push(JSON.stringify(contentData())); if (undoStack.length > 20) undoStack.shift(); }
  function saved(){
    publishState(function(err){ toast(err ? friendlyError(err) : 'Saved. Tap Publish to go live.'); });
  }
  function undo(){
    if (!undoStack.length){ toast('Nothing to undo.'); return; }
    applyContent(JSON.parse(undoStack.pop())); saved();
  }

  function openTextEditor(el){
    var key = el.getAttribute('data-edit');
    sheet('Change wording', '<form id="text-form"><div class="field"><textarea id="t-value" maxlength="600">' + escapeHtml(plainText(el)) + '</textarea></div>' +
      '<p>Leave it empty to show no text.</p>' +
      '<button class="btn btn-block" type="submit">Save</button></form>');
    byId('text-form').addEventListener('submit', function(e){
      e.preventDefault();
      var v = byId('t-value').value.trim();
      remember(); state.texts = state.texts || {};
      state.texts[key] = v;
      closeModal(); rerenderRoot(); saved();
    });
  }

  function openPinEditor(i){
    var pins = pinList().slice();
    var p = i === null ? {photo:'', title:'', desc:'', alt:'', rot:[2,-2,1.5,-1.5][pins.length % 4], color:'yellow'} : pins[i];
    var photo = p.photo;
    sheet(i === null ? 'Add portfolio photo' : 'Edit portfolio photo', '<form id="pin-edit-form">' +
      '<div class="field"><label for="p-file">Photo</label><img id="p-preview" alt="" style="max-height:160px;margin-bottom:8px;"' + (photo ? ' src="' + photo + '"' : ' hidden') + '><input type="file" id="p-file" accept="image/*" style="display:block;"></div>' +
      '<div class="field"><label for="p-title">Title</label><input type="text" id="p-title" maxlength="60" value="' + escapeHtml(p.title) + '"></div>' +
      '<div class="field"><label for="p-desc">Description</label><textarea id="p-desc" maxlength="300">' + escapeHtml(p.desc) + '</textarea></div>' +
      '<div id="p-error"></div><button class="btn btn-block" type="submit">Save</button>' +
      (i === null ? '' : '<button type="button" class="btn btn-danger btn-block" id="p-remove" style="margin-top:10px;">Remove photo</button>') +
      '</form>');
    byId('p-file').addEventListener('change', function(e){
      var f = e.target.files[0]; if (!f) return;
      compressFile(f, 1000, 0.68).then(function(data){ photo = data; var img = byId('p-preview'); img.src = data; img.hidden = false; })
        .catch(function(){ byId('p-error').innerHTML = '<p class="form-error">Couldn\u2019t read that photo. Try another.</p>'; });
    });
    byId('pin-edit-form').addEventListener('submit', function(e){
      e.preventDefault();
      var title = byId('p-title').value.trim();
      if (!photo || !title){ byId('p-error').innerHTML = '<p class="form-error">Add a photo and a title.</p>'; return; }
      var next = {photo:photo, title:title, desc:byId('p-desc').value.trim(), alt:title, rot:p.rot, color:p.color};
      if (i === null) pins.push(next); else pins[i] = next;
      remember(); state.portfolio = pins; closeModal(); rerenderRoot(); saved();
    });
    var rm = byId('p-remove');
    if (rm) rm.addEventListener('click', function(e){
      e.stopPropagation();
      if (!armDelete(rm)) return;
      remember(); pins.splice(i, 1); state.portfolio = pins; closeModal(); rerenderRoot(); saved();
    });
  }

  // in studio mode a tap on wording edits it instead of following the link
  document.addEventListener('click', function(e){
    if (!adminUnlocked || !e.target.closest) return;
    if (e.target.closest('#pin-add-btn')){ e.preventDefault(); e.stopPropagation(); openPinEditor(null); return; }
    var tool = e.target.closest('[data-tool]');
    if (tool){
      e.preventDefault(); e.stopPropagation();
      var what = tool.getAttribute('data-tool');
      if (what === 'look') openDesign(); else if (what === 'add') openBlockEditor(null); else if (what === 'undo') undo(); else publishNow();
      return;
    }
    var pic = e.target.closest('#page-root [data-photo]');
    if (pic){ e.preventDefault(); e.stopPropagation(); changePhoto(pic.getAttribute('data-photo')); return; }
    var block = e.target.closest('#page-root [data-block]');
    if (block){ e.preventDefault(); e.stopPropagation(); openBlockEditor(block.getAttribute('data-block')); return; }
    var el = e.target.closest('#page-root [data-edit]');
    if (!el) return;
    e.preventDefault(); e.stopPropagation(); openTextEditor(el);
  }, true);

  function friendlyError(err){
    var code = err && err.code;
    if (code === 'no_passkey') return 'Not published: Face ID or Touch ID wasn\u2019t confirmed. Your change is saved on this device.';
    if (code === 'not_allowed') return 'This device isn\u2019t allowed to publish. Your change is saved on this device.';
    if (code === 'upstream_error') return 'Couldn\u2019t publish just now. Your change is saved on this device.';
    if (code === 'not_granted' || code === 'not_writer'){
      return 'This view can’t save changes right now. Make sure you’re opening this page from your own Claude account with edit access. Ask whoever set up the site to share it with you.';
    }
    if (code === 'conflict'){
      return 'Someone just updated the site. Refreshing to the latest version.';
    }
    if (code === 'local_full'){
      return 'This device is out of room for photos. Download your listings file, then remove an older piece.';
    }
    if (code === 'too_large'){
      return 'That’s too much for one save. Try fewer or smaller photos, or remove an older piece first.';
    }
    if (code === 'rate_limited'){
      return 'Saving too fast. Wait a few seconds and try again.';
    }
    return 'Couldn’t save just now. Check your connection and try again.';
  }

  /* ========== modal: detail view ========== */
  function openDetail(id){
    var item = state.listings.filter(function(it){ return it.id === id; })[0];
    if (!item) return;
    var photos = (item.photos && item.photos.length) ? item.photos : [];
    var photosHtml = photos.length
      ? '<div class="detail-photos">' + photos.map(function(p){ return '<img src="' + p + '" alt="">'; }).join('') + '</div>'
      : '';
    var dims = item.dims ? '<div class="detail-dims mono">' + escapeHtml(item.dims) + '</div>' : '';
    var soldNote = item.sold ? '<p class="detail-dims" style="color:var(--brand-deep);font-weight:600;">This piece has found a new home.</p>' : '';
    var stickerList = [];
    if (isNewItem(item)) stickerList.push('JUST IN');
    (item.tags||[]).forEach(function(t){ stickerList.push(t); });
    if (item.pair) stickerList.push('Sold as a pair');
    var stickersHtml = stickerList.length ? ('<div class="detail-stickers">' + stickerList.map(function(s){
      var accent = STICKER_ACCENT[s] || 'sage';
      return '<span class="sticker sticker-' + accent + '">' + escapeHtml(s.toUpperCase()) + '</span>';
    }).join('') + '</div>') : '';
    var ctaHtml = item.sold ? '' :
      '<div class="detail-cta-bar"><a class="btn btn-sage btn-block btn-caps btn-enquire" href="' + IG_URL + '" target="_blank" rel="noopener">Ask about this piece ↗</a></div>';
    byId('modal-root').innerHTML = '' +
      '<div class="overlay" id="detail-overlay">' +
        '<div class="sheet">' +
          '<div class="sheet-inner">' +
            '<div class="sheet-head"><h2>Details</h2><button class="close-x" type="button" data-close="detail">✕</button></div>' +
            photosHtml +
            stickersHtml +
            '<div class="detail-title">' + escapeHtml(item.title) + '</div>' +
            dims +
            '<p class="detail-desc">' + escapeHtml(item.desc || '') + '</p>' +
            soldNote +
          '</div>' +
          ctaHtml +
        '</div>' +
      '</div>';
  }
  function closeModal(){ byId('modal-root').innerHTML = ''; }

  /* ========== lightbox: tap a portfolio polaroid to see it big ========== */
  var pinZoomEsc = null;
  function closePinZoom(){
    if (pinZoomEsc){ document.removeEventListener('keydown', pinZoomEsc); pinZoomEsc = null; }
    try{ document.documentElement.style.overflow = ''; }catch(e){}
    closeModal();
  }
  function openPinZoom(i){
    if (adminUnlocked){ openPinEditor(i); return; }
    var p = pinList()[i];
    if (!p) return;
    byId('modal-root').innerHTML = '' +
      '<div class="overlay pin-zoom-overlay" id="pin-zoom-overlay" role="dialog" aria-modal="true" aria-label="' + escapeHtml(p.title) + '">' +
        '<div class="pin-zoom-sheet">' +
          '<button type="button" class="close-x pin-zoom-close" data-close="pin-zoom" aria-label="Close">\u2715</button>' +
          '<div class="polaroid-frame pin-zoom-photo">' +
            '<img src="' + p.photo + '" alt="' + escapeHtml(p.alt) + '">' +
            '<span class="polaroid-caption"><strong>' + escapeHtml(p.title) + '</strong></span>' +
          '</div>' +
          (p.desc ? '<p class="pin-zoom-desc">' + escapeHtml(p.desc) + '</p>' : '') +
        '</div>' +
      '</div>';
    try{ document.documentElement.style.overflow = 'hidden'; }catch(e){}
    pinZoomEsc = function(e){ if (e.key === 'Escape'){ closePinZoom(); } };
    document.addEventListener('keydown', pinZoomEsc);
    var btn = document.querySelector('.pin-zoom-close');
    if (btn) try{ btn.focus(); }catch(e){}
  }

  /* ========== modal: pin gate ========== */
  function openPinGate(){
    byId('modal-root').innerHTML = '' +
      '<div class="overlay" id="pin-overlay">' +
        '<div class="sheet"><div class="sheet-inner">' +
          '<div class="sheet-head"><h2>Meg’s Studio</h2><button class="close-x" type="button" data-close="pin">✕</button></div>' +
          '<p class="form-hint" style="margin-top:0;">Enter your PIN to add or edit listings.</p>' +
          '<form id="pin-form">' +
            '<div class="field"><input class="pin-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="8" id="pin-value" autocomplete="off"></div>' +
            '<div id="pin-error"></div>' +
            '<button class="btn btn-blue btn-block" type="submit">Unlock</button>' +
          '</form>' +
        '</div></div>' +
      '</div>';
    setTimeout(function(){ var el = byId('pin-value'); if(el) el.focus(); }, 30);
  }

  /* ========== modal: add / edit form ========== */
  function openForm(id){
    editingId = id || null;
    var item = editingId ? state.listings.filter(function(it){ return it.id === editingId; })[0] : null;
    stagedPhotos = item ? (item.photos || []).slice() : [];
    stagedTags = item ? (item.tags || []).slice() : [];

    var catList = CATEGORIES.slice();
    if (item && item.category && catList.indexOf(item.category) === -1) catList.push(item.category); // keep a legacy category selectable so saving doesn't silently reassign it
    var catOptions = catList.map(function(c){
      return '<option ' + ((item && item.category===c) ? 'selected' : '') + '>' + c + '</option>';
    }).join('');
    var condOptions = CONDITIONS.map(function(c){
      return '<option ' + ((item && item.condition===c) ? 'selected' : '') + '>' + c + '</option>';
    }).join('');

    byId('modal-root').innerHTML = '' +
      '<div class="overlay" id="form-overlay">' +
        '<div class="sheet"><div class="sheet-inner">' +
          '<div class="sheet-head"><h2>' + (editingId ? 'Edit piece' : 'Add a piece') + '</h2><button class="close-x" type="button" data-close="form">✕</button></div>' +
          '<div id="form-error-slot"></div>' +
          '<form id="listing-form">' +
            '<div class="field"><label>Photos (up to ' + MAX_PHOTOS + ')</label>' +
              '<div class="photo-row" id="photo-row"></div>' +
              '<button type="button" class="photo-add-btn" id="photo-add-btn">+</button>' +
              '<input type="file" id="photo-input" accept="image/*" multiple>' +
            '</div>' +
            '<div class="field"><label for="f-title">Title</label><input type="text" id="f-title" maxlength="60" value="' + (item?escapeHtml(item.title):'') + '" placeholder="e.g. Oak dresser, 6 drawers"></div>' +
            '<div class="field"><label for="f-dims">Dimensions <span style="font-weight:400;">(optional)</span></label><input type="text" id="f-dims" value="' + (item?escapeHtml(item.dims||''):'') + '" placeholder="32”W x 18”D x 30”H"></div>' +
            '<div class="two-col">' +
              '<div class="field"><label for="f-cat">Category</label><select id="f-cat">' + catOptions + '</select></div>' +
              '<div class="field"><label for="f-cond">Condition</label><select id="f-cond">' + condOptions + '</select></div>' +
            '</div>' +
            '<div class="field"><label for="f-pair">Sold as</label><select id="f-pair">' +
              '<option value="single"' + (item && item.pair ? '' : ' selected') + '>Single piece</option>' +
              '<option value="pair"' + (item && item.pair ? ' selected' : '') + '>Sold as a pair</option>' +
            '</select></div>' +
            '<div class="field"><label>Tags <span style="font-weight:400;">(optional, pick up to 2)</span></label><div class="tag-chip-row" id="tag-chip-row"></div></div>' +
            '<div class="field"><label for="f-desc">Description</label><textarea id="f-desc" maxlength="600" placeholder="What buyers should know: wear, story, why you love it.">' + (item?escapeHtml(item.desc||''):'') + '</textarea></div>' +
            '<button class="btn btn-sage btn-block" type="submit" id="form-submit-btn">' + (editingId ? 'Save changes' : 'Post listing') + '</button>' +
            (editingId ? '<button type="button" class="btn btn-danger btn-block" id="form-delete-btn" style="margin-top:10px;">Delete listing</button>' : '') +
          '</form>' +
        '</div></div>' +
      '</div>';
    renderPhotoRow();
    renderTagChips();
  }

  function renderPhotoRow(){
    var row = byId('photo-row');
    if (!row) return;
    var html = stagedPhotos.map(function(p, i){
      return '<div class="photo-thumb"><img src="' + p + '" alt=""><button type="button" data-remove-photo="' + i + '">✕</button></div>';
    }).join('');
    row.innerHTML = html;
    var addBtn = byId('photo-add-btn');
    if (addBtn) addBtn.hidden = stagedPhotos.length >= MAX_PHOTOS;
  }

  function renderTagChips(){
    var row = byId('tag-chip-row');
    if (!row) return;
    row.innerHTML = TAG_OPTIONS.map(function(opt){
      var active = stagedTags.indexOf(opt) >= 0;
      return '<button type="button" class="tag-chip' + (active?' active':'') + '" data-tag-toggle="' + escapeHtml(opt) + '">' + (active ? '✓ ' : '') + escapeHtml(opt) + '</button>';
    }).join('');
  }

  /* ========== one-time intro note ========== */
  function maybeShowIntroNote(){
    if (!state.listings.length) return;
    var shown = false;
    try{ shown = sessionStorage.getItem('megIntroShown') === '1'; }catch(e){}
    if (shown) return;
    try{ sessionStorage.setItem('megIntroShown','1'); }catch(e){}
    var note = document.createElement('div');
    note.className = 'intro-note';
    note.innerHTML = '<p>psst… Meg found some new stuff 👀</p><a href="#fresh-finds" class="intro-note-link">see what’s new ↓</a>';
    document.body.appendChild(note);
    var removed = false;
    function leave(){
      if (removed) return; removed = true;
      note.classList.add('leave');
      setTimeout(function(){ if (note.parentNode) note.parentNode.removeChild(note); }, 420);
    }
    var link = note.querySelector('a');
    if (link) link.addEventListener('click', leave);
    requestAnimationFrame(function(){ note.classList.add('show'); });
    setTimeout(leave, 1800);
  }

  /* ========== hand-drawn underline: draw in once on scroll ========== */
  function initUnderlineDraw(){
    var svg = document.querySelector('.doodle-underline');
    if (!svg) return;
    var path = svg.querySelector('path');
    if (!path) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (underlineDrawn || reduced || !path.getTotalLength || !('IntersectionObserver' in window)){
      path.style.strokeDasharray = 'none';
      path.style.strokeDashoffset = '0';
      return;
    }
    var len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (en.isIntersecting){
          path.style.strokeDashoffset = '0';
          underlineDrawn = true;
          io.disconnect();
        }
      });
    }, {threshold:0.4});
    io.observe(svg);
  }

  /* ========== sticky nav: scroll progress bar ========== */
  function initTopNavProgress(){
    try{
      var fill = byId('navProgressFill');
      if (!fill) return;
      var ticking = false;
      function update(){
        var h = document.documentElement;
        var scrollTop = h.scrollTop || document.body.scrollTop;
        var height = (h.scrollHeight - h.clientHeight) || 1;
        var pct = Math.min(100, Math.max(0, (scrollTop / height) * 100));
        fill.style.width = pct + '%';
        ticking = false;
      }
      update();
      window.addEventListener('scroll', function(){
        if (!ticking){ window.requestAnimationFrame(update); ticking = true; }
      }, {passive:true});
      window.addEventListener('resize', update);
    }catch(e){}
  }

  /* ========== scroll-reveal: one-time, applied to the first paint only ========== */
  function initSectionReveal(){
    try{
      var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var root = byId('page-root');
      if (!root) return;
      var sections = Array.prototype.slice.call(root.querySelectorAll('.section'));
      if (!sections.length || reduced || !('IntersectionObserver' in window)) return;
      sections.forEach(function(el){ el.classList.add('reveal', 'pre'); });
      var io = new IntersectionObserver(function(entries){
        entries.forEach(function(entry){
          if (entry.isIntersecting){
            entry.target.classList.remove('pre');
            io.unobserve(entry.target);
          }
        });
      }, {threshold:0.12});
      sections.forEach(function(el){ io.observe(el); });
    }catch(e){}
  }

  /* ========== opening intro: a one-time "stamp" before the page reveals ========== */
  function startIntro(onDone){
    var overlay = byId('introOverlay');
    var reduced = false;
    try{ reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
    if (!overlay || reduced){
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      document.body.classList.remove('pre-reveal');
      onDone && onDone();
      return;
    }
    try{
      var seen = false;
      try{ seen = sessionStorage.getItem('megIntroSeen') === '1'; }catch(e){}
      document.documentElement.style.overflow = 'hidden';
      function finish(){
        try{ sessionStorage.setItem('megIntroSeen', '1'); }catch(e){}
        if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
        document.documentElement.style.overflow = '';
        document.body.classList.remove('pre-reveal');
        onDone && onDone();
      }
      if (seen){
        overlay.classList.add('intro-fast');
        setTimeout(function(){ overlay.classList.add('intro-exit'); }, 420);
        setTimeout(finish, 680);
      } else {
        setTimeout(function(){
          overlay.classList.add('intro-exit');
          document.body.classList.remove('pre-reveal');
        }, 2300);
        setTimeout(finish, 2750);
      }
    }catch(e){
      try{ if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay); }catch(e2){}
      document.documentElement.style.overflow = '';
      document.body.classList.remove('pre-reveal');
      onDone && onDone();
    }
  }

  /* ========== event delegation ========== */
  function saveDraft(){
    try{
      sessionStorage.setItem('megDraft', JSON.stringify({
        editingId: editingId,
        title: (byId('f-title')||{}).value || '',
        dims: (byId('f-dims')||{}).value || '',
        cat: (byId('f-cat')||{}).value || '',
        cond: (byId('f-cond')||{}).value || '',
        pair: (byId('f-pair')||{}).value || '',
        desc: (byId('f-desc')||{}).value || '',
        photos: stagedPhotos,
        tags: stagedTags
      }));
    }catch(e){}
  }
  function clearDraft(){ try{ sessionStorage.removeItem('megDraft'); }catch(e){} }

  document.addEventListener('click', function(e){
    var t = e.target;

    var tile = t.closest && t.closest('[data-cat-tile]');
    if (tile){
      activeCategory = tile.getAttribute('data-cat-tile');
      rerenderRoot();
      var ff = byId('fresh-finds');
      if (ff) ff.scrollIntoView({behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block:'start'});
      return;
    }

    var catBtn = t.closest && t.closest('[data-cat]');
    if (catBtn){ activeCategory = catBtn.getAttribute('data-cat'); rerenderRoot(); return; }

    var toggleSoldView = t.closest && t.closest('#toggle-sold-view');
    if (toggleSoldView){ showSold = !showSold; rerenderRoot(); return; }

    // tapping the nav logo a few times quickly opens the studio PIN gate.
    // a single tap must stay a plain "back to top" link for visitors.
    var mark = t.closest && (t.closest('.topnav-mark') || t.closest('.brand-mark'));
    if (mark && !adminUnlocked){
      var now = Date.now();
      if (now - logoTapLast > LOGO_TAP_WINDOW_MS) logoTapCount = 0;
      logoTapLast = now;
      logoTapCount++;
      if (logoTapCount >= LOGO_TAP_COUNT){
        logoTapCount = 0;
        e.preventDefault();
        openPinGate();
        return;
      }
    }

    if (t.closest && t.closest('#download-listings-btn')){
      downloadListings();
      return;
    }

    if (t.closest && t.closest('#discard-edits-btn')){
      if (armDelete(t.closest('#discard-edits-btn'))){
        discardLocalEdits();
        loadListings().then(function(){ rerenderRoot(); });
        toast('Back to the published version.');
      }
      return;
    }

    var studioLink = t.closest && (t.closest('#studio-nav-btn') || t.closest('#exit-admin-inline'));
    if (studioLink){
      if (adminUnlocked){
        adminUnlocked = false;
        try{ localStorage.removeItem('megAdminUnlocked'); }catch(e){}
        rerenderRoot(); updateFab(); updateStudioNavBtn();
      } else {
        openPinGate();
      }
      return;
    }

    var pinZoom = t.closest && t.closest('[data-pin-zoom]');
    if (pinZoom){ openPinZoom(Number(pinZoom.getAttribute('data-pin-zoom'))); return; }

    var flipBtn = t.closest && t.closest('[data-flip]');
    if (flipBtn){ flipCardPhoto(flipBtn.closest('.card-photo-wrap'), Number(flipBtn.getAttribute('data-flip'))); return; }

    var card = t.closest && t.closest('[data-open]');
    if (card && !t.closest('.admin-strip')){ openDetail(card.getAttribute('data-open')); return; }

    var closeBtn = t.closest && t.closest('[data-close]');
    if (closeBtn){ if (closeBtn.getAttribute('data-close') === 'pin-zoom'){ closePinZoom(); } else { closeModal(); } return; }

    if (t.id === 'pin-zoom-overlay'){ closePinZoom(); return; }
    if (t.id === 'detail-overlay' || t.id === 'pin-overlay' || t.id === 'form-overlay'){ closeModal(); return; }

    if (t.closest && t.closest('#paint-egg-btn')){ playPaint(); return; }
    if (t.closest && t.closest('#bomb-egg-btn')){ playBomb(); return; }
    if (t.id === 'fab-add' || t.id === 'nav-add-btn' || t.id === 'banner-add-btn'){ openForm(null); return; }

    var editBtn = t.closest && t.closest('[data-action="edit"]');
    if (editBtn){ openForm(editBtn.getAttribute('data-id')); return; }

    var soldBtn = t.closest && t.closest('[data-action="toggle-sold"]');
    if (soldBtn){
      var id1 = soldBtn.getAttribute('data-id');
      var it1 = state.listings.filter(function(x){ return x.id===id1; })[0];
      if (it1){
        it1.sold = !it1.sold;
        toast('Saving…');
        publishState(function(err){ if (err) toast(friendlyError(err)); });
        rerenderRoot();
      }
      return;
    }

    var delBtn = t.closest && t.closest('[data-action="delete"]');
    if (delBtn){
      var id2 = delBtn.getAttribute('data-id');
      if (armDelete(delBtn)){
        var prevListings2 = state.listings;
        state.listings = state.listings.filter(function(x){ return x.id !== id2; });
        rerenderRoot();
        toast('Deleting…');
        publishState(function(err){
          if (err){
            state.listings = prevListings2;
            rerenderRoot();
            toast(friendlyError(err));
          } else {
            toast('Listing deleted.');
          }
        });
      }
      return;
    }

    if (t.id === 'photo-add-btn'){ byId('photo-input').click(); return; }

    var rmPhoto = t.closest && t.closest('[data-remove-photo]');
    if (rmPhoto){ stagedPhotos.splice(Number(rmPhoto.getAttribute('data-remove-photo')), 1); renderPhotoRow(); return; }

    var tagToggle = t.closest && t.closest('[data-tag-toggle]');
    if (tagToggle){
      var tval = tagToggle.getAttribute('data-tag-toggle');
      var tidx = stagedTags.indexOf(tval);
      if (tidx >= 0) stagedTags.splice(tidx, 1);
      else if (stagedTags.length < 2) stagedTags.push(tval);
      renderTagChips();
      return;
    }

    if (t.id === 'form-delete-btn'){
      if (editingId && armDelete(t)){
        var prevListings3 = state.listings;
        var delId3 = editingId;
        state.listings = state.listings.filter(function(x){ return x.id !== delId3; });
        closeModal();
        rerenderRoot();
        toast('Deleting…');
        publishState(function(err){
          if (err){
            state.listings = prevListings3;
            rerenderRoot();
            toast(friendlyError(err));
          } else {
            toast('Listing deleted.');
          }
        });
      }
      return;
    }
  });

  // Browsers block confirm() pop-ups inside the hosted page, so deletes
  // use a two-tap confirm on the button itself instead.
  function flipCardPhoto(wrap, dir){
    if (!wrap) return;
    var slides = wrap.querySelector('.card-slides'); if (!slides) return;
    var imgs = slides.querySelectorAll('img'), dots = wrap.querySelectorAll('.card-dots span');
    var n = imgs.length; if (n < 2) return;
    var cur = Number(slides.getAttribute('data-slide')) || 0;
    var next = (cur + dir + n) % n;
    imgs[cur].classList.remove('on'); imgs[next].classList.add('on');
    if (dots[cur]) dots[cur].classList.remove('on');
    if (dots[next]) dots[next].classList.add('on');
    slides.setAttribute('data-slide', String(next));
  }
  // swipe left/right on a card photo to flip through it
  (function(){
    var sx = 0, sy = 0, wrap = null;
    document.addEventListener('touchstart', function(e){
      var w = e.target.closest && e.target.closest('.card-photo-wrap');
      wrap = (w && w.querySelector('.card-slides')) ? w : null;
      if (wrap){ sx = e.touches[0].clientX; sy = e.touches[0].clientY; }
    }, {passive:true});
    document.addEventListener('touchend', function(e){
      if (!wrap) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 35 && Math.abs(dx) > Math.abs(dy)){
        flipCardPhoto(wrap, dx < 0 ? 1 : -1);
        wrap.setAttribute('data-swiped', '1');
        setTimeout(function(w){ return function(){ w.removeAttribute('data-swiped'); }; }(wrap), 400);
      }
      wrap = null;
    }, {passive:true});
    // a swipe shouldn't also open the listing
    document.addEventListener('click', function(e){
      var w = e.target.closest && e.target.closest('.card-photo-wrap[data-swiped]');
      if (w){ e.stopPropagation(); e.preventDefault(); }
    }, true);
  })();

  function armDelete(btn){
    if (btn.getAttribute('data-armed') === '1') return true;
    var original = btn.textContent;
    btn.setAttribute('data-armed', '1');
    btn.classList.add('delete-armed');
    btn.textContent = 'Tap again to delete';
    setTimeout(function(){
      if (!btn.isConnected) return;
      btn.removeAttribute('data-armed');
      btn.classList.remove('delete-armed');
      btn.textContent = original;
    }, 3500);
    return false;
  }

  document.addEventListener('change', function(e){
    if (e.target && e.target.id === 'photo-input'){
      var files = Array.prototype.slice.call(e.target.files || []).slice(0, MAX_PHOTOS - stagedPhotos.length);
      if (!files.length) return;
      Promise.all(files.map(function(f){ return compressFile(f, 1000, 0.68).catch(function(){ return null; }); })).then(function(results){
        results.forEach(function(r){ if (r) stagedPhotos.push(r); });
        renderPhotoRow();
      });
      e.target.value = '';
    }
  });

  /* ========== hidden studio access: Alt+G ========== */
  document.addEventListener('keydown', function(e){
    if (!e.altKey || (e.key !== 'g' && e.key !== 'G')) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable)) return;
    e.preventDefault();
    if (adminUnlocked){
      adminUnlocked = false;
      try{ localStorage.removeItem('megAdminUnlocked'); }catch(err){}
      rerenderRoot(); updateFab(); updateStudioNavBtn();
      toast('Exited studio.');
    } else {
      openPinGate();
    }
  });

  document.addEventListener('submit', function(e){
    if (e.target && e.target.id === 'pin-form'){
      e.preventDefault();
      var val = (byId('pin-value').value || '').trim();
      checkPin(val).then(function(ok){
      if (ok){
        adminUnlocked = true;
        try{ localStorage.setItem('megAdminUnlocked','1'); }catch(err){}
        // bring back any changes she made on this device but hasn't sent on yet
        var mine = localLoad();
        if (mine) applyContent(mine);
        closeModal(); rerenderRoot(); updateFab(); updateStudioNavBtn();
        toast(mine ? 'Studio unlocked \u2014 your unsent changes are back.' : 'Studio unlocked.');
      } else {
        byId('pin-error').innerHTML = '<p class="form-error">That’s not right. Try again.</p>';
      }
      });
      return;
    }

    if (e.target && e.target.id === 'listing-form'){
      e.preventDefault();
      var title = (byId('f-title').value || '').trim();
      if (!title){
        byId('form-error-slot').innerHTML = '<p class="form-error">Add a title at least.</p>';
        return;
      }
      var data = {
        id: editingId || uid(),
        title: title,
        dims: (byId('f-dims').value || '').trim(),
        category: byId('f-cat').value,
        condition: byId('f-cond').value,
        pair: (byId('f-pair')||{}).value === 'pair',
        desc: (byId('f-desc').value || '').trim(),
        photos: stagedPhotos.slice(),
        tags: stagedTags.slice(),
        sold: (function(){ var ex = editingId && state.listings.filter(function(x){return x.id===editingId;})[0]; return ex ? !!ex.sold : false; })(),
        createdAt: (function(){ var ex = editingId && state.listings.filter(function(x){return x.id===editingId;})[0]; return ex ? ex.createdAt : Date.now(); })()
      };
      saveDraft();
      var btn = byId('form-submit-btn'); if (btn){ btn.disabled = true; btn.textContent = 'Saving…'; }
      if (editingId){
        state.listings = state.listings.map(function(x){ return x.id===editingId ? data : x; });
      } else {
        state.listings.push(data);
      }
      publishState(function(err){
        if (err){
          if (btn){ btn.disabled = false; btn.textContent = editingId ? 'Save changes' : 'Post listing'; }
          byId('form-error-slot').innerHTML = '<p class="form-error">' + escapeHtml(friendlyError(err)) + '</p>';
          return;
        }
        clearDraft();
        closeModal();
        toast('Saved. Tap Publish to go live.');
      });
      return;
    }
  });

  /* ========== paint-in ========== */
  var paintLayer = null;
  function preparePaint(){
    try{
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      paintLayer = document.createElement('div');
      paintLayer.className = 'paint-layer';
      paintLayer.setAttribute('aria-hidden','true');
      var strokes = ['var(--sage-deep)','var(--pink-deep)','var(--blue-deep)','var(--yellow-deep)','var(--sage-deep)','var(--pink-deep)'];
      var n = strokes.length, html = '';
      for (var i=0;i<n;i++){
        html += '<div class="paint-band' + (i%2 ? ' rtl' : '') + '" style="top:' + (i*100/n) + '%;height:calc(' + (100/n) + '% + 2px);' +
          '--stroke:' + strokes[i] + ';--d:' + (i*380) + 'ms;--dur:640ms;"></div>';
      }
      paintLayer.innerHTML = html;
      document.body.appendChild(paintLayer);
    }catch(e){ paintLayer = null; }
  }
  function runPaint(onDone){
    if (!paintLayer){ onDone && onDone(); return; }
    var total = 5*380 + 640 + 80;
    requestAnimationFrame(function(){ paintLayer.classList.add('go'); });
    setTimeout(function(){
      if (paintLayer && paintLayer.parentNode) paintLayer.parentNode.removeChild(paintLayer);
      paintLayer = null;
      onDone && onDone();
    }, total);
  }


  /* ========== boot ========== */
  function rerenderRoot(){
    byId('page-root').innerHTML = renderContent(); applyTexts(); initUnderlineDraw();
    // hide nav links to Shop by type while there's nothing to shop
    var hasShop = !!byId('shop-by-type');
    Array.prototype.forEach.call(document.querySelectorAll('.topnav a[href="#shop-by-type"]'), function(a){ a.hidden = !hasShop; });
  }
  function updateFab(){ var fab = byId('fab-add'); if (fab) fab.hidden = !adminUnlocked; }
  var painting = false;
  var EGG_LINES_BEFORE = [
    'Oh wow, what would life be without colour?',
    'Guess it’s my mission to paint all these units to a great standard!',
    'Well… hang on, let’s start with my website!'
  ];
  var EGG_LINE_AFTER = 'God, that George is so creative? He’s probably been building this all of August and September!';

  function playPaint(){
    if (painting) return;
    painting = true;
    var timers = [];
    function later(fn, ms){ timers.push(setTimeout(fn, ms)); }

    var stage = document.createElement('div');
    stage.className = 'egg-stage';
    stage.setAttribute('role', 'dialog');
    stage.setAttribute('aria-label', 'A message for Meg');
    stage.innerHTML =
      '<button type="button" class="nav-pill nav-pill-studio egg-close" aria-label="Close">✕</button>' +
      '<div class="polaroid-frame egg-photo"><img src="' + MEG_PHOTO + '" alt="Meg"><span class="polaroid-caption hand">that’s me!</span></div>' +
      '<div class="egg-bubble" aria-live="polite"></div>' +
      '<button type="button" class="nav-pill nav-pill-sage egg-done">close ♥</button>';
    document.body.appendChild(stage);
    var bubble = stage.querySelector('.egg-bubble');
    var doneBtn = stage.querySelector('.egg-done');

    function say(lines){
      bubble.innerHTML = lines.map(function(l){
        return '<p class="egg-line' + (l.cls ? ' ' + l.cls : '') + '">' + escapeHtml(l.text) + '</p>';
      }).join('');
      var ps = bubble.querySelectorAll('.egg-line');
      Array.prototype.forEach.call(ps, function(p, i){
        setTimeout(function(){ p.classList.add('in'); }, 40 + i * 900);
      });
    }
    function close(){
      timers.forEach(clearTimeout);
      stage.classList.remove('show');
      if (paintLayer && paintLayer.parentNode) paintLayer.parentNode.removeChild(paintLayer);
      paintLayer = null;
      setTimeout(function(){ if (stage.parentNode) stage.parentNode.removeChild(stage); painting = false; }, 460);
    }
    stage.querySelector('.egg-close').addEventListener('click', close);
    doneBtn.addEventListener('click', close);

    preparePaint(); // page (and Meg) go grey
    requestAnimationFrame(function(){ stage.classList.add('show'); });

    var t = 700;
    EGG_LINES_BEFORE.forEach(function(text, i){
      later(function(){ say([{text:text}]); }, t);
      t += i === 1 ? 3600 : 2800;
    });
    // "let's start with my website!" -> paint
    later(function(){
      runPaint(function(){
        later(function(){ say([{text:EGG_LINE_AFTER}]); }, 300);
        later(function(){ doneBtn.classList.add('in'); }, 300 + 1800);
      });
    }, t - 600);
  }
  function ensurePaintBtn(){
    var btn = byId('paint-egg-btn');
    if (!btn){
      var exitBtn = byId('studio-nav-btn');
      if (!exitBtn || !exitBtn.parentNode) return null;
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'paint-egg-btn';
      btn.className = 'nav-pill paint-egg-btn';
      btn.setAttribute('aria-label', 'Paint the page');
      btn.title = 'Paint the page';
      btn.textContent = '🖌️';
      exitBtn.parentNode.insertBefore(btn, exitBtn.nextSibling);
    }
    return btn;
  }
  /* ========== bomb easter egg (purely visual, nothing is deleted) ========== */
  var bombing = false;
  function playBomb(){
    if (bombing || painting) return;
    bombing = true;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var stage = document.createElement('div');
    stage.className = 'bomb-stage';
    stage.innerHTML = '<div class="bomb-icon fizz" aria-hidden="true">💣</div><div class="bomb-count" aria-live="assertive">3</div>';
    document.body.appendChild(stage);
    var count = stage.querySelector('.bomb-count');
    var n = 3;
    var tick = setInterval(function(){
      n--;
      if (n > 0){ count.textContent = n; count.classList.remove('pop'); void count.offsetWidth; count.classList.add('pop'); }
      else { clearInterval(tick); boom(); }
    }, 900);

    var pieces = [];
    function boom(){
      stage.innerHTML = '';
      var flash = document.createElement('div'); flash.className = 'bomb-flash'; document.body.appendChild(flash);
      setTimeout(function(){ if (flash.parentNode) flash.parentNode.removeChild(flash); }, 750);
      var root = byId('page-root');
      if (!reduced && root){ root.classList.add('bomb-shake'); setTimeout(function(){ root.classList.remove('bomb-shake'); }, 650); }

      // debris
      var bits = ['💥','🔥','✨','🪵','🔩','🪑','💥','✨','🖼️','💨','🔥','💥','🪛','✨'];
      bits.forEach(function(b, i){
        var d = document.createElement('span'); d.className = 'bomb-debris'; d.textContent = b;
        d.style.transform = 'translate(-50%,-50%)';
        document.body.appendChild(d);
        var ang = (i / bits.length) * Math.PI * 2 + Math.random() * .4;
        var dist = 260 + Math.random() * 420;
        requestAnimationFrame(function(){ requestAnimationFrame(function(){
          d.style.transform = 'translate(' + (Math.cos(ang) * dist - 17) + 'px,' + (Math.sin(ang) * dist - 17) + 'px) rotate(' + (Math.random()*720-360) + 'deg) scale(' + (0.8 + Math.random()*0.9) + ')';
          d.style.opacity = '0';
        }); });
        setTimeout(function(){ if (d.parentNode) d.parentNode.removeChild(d); }, 1200);
      });

      // blow the page apart
      var sel = '.topnav, .hero-copy > *, .plate-heading-wrap, .pin-item, .ff-pin, .about-contact-top > *, .contact-cta, .section-head, .admin-banner, .filters, .empty-state, .board-note, .board-slot, .type-tile, .word-box, .how-step, .footer-panel, .footer-bottom';
      var cx = window.innerWidth / 2, cy = window.innerHeight / 2;
      pieces = Array.prototype.slice.call(document.querySelectorAll(sel));
      pieces.forEach(function(el){
        var r = el.getBoundingClientRect();
        var ex = r.left + r.width / 2 - cx, ey = r.top + r.height / 2 - cy;
        var len = Math.sqrt(ex*ex + ey*ey) || 1;
        var push = 500 + Math.random() * 700;
        var dx = ex / len * push + (Math.random()*160-80), dy = ey / len * push + (Math.random()*160-80) - 80;
        el.style.transition = 'transform ' + (0.8 + Math.random()*0.4).toFixed(2) + 's cubic-bezier(.15,.75,.3,1)';
        el.style.transform = 'translate(' + dx.toFixed(0) + 'px,' + dy.toFixed(0) + 'px) rotate(' + (Math.random()*140-70).toFixed(0) + 'deg)';
      });

      // oops card
      setTimeout(function(){
        stage.classList.add('interactive');
        stage.innerHTML = '<div class="bomb-card" role="dialog" aria-label="Oh no Meg, what did you do">' +
          '<h2>Oh no Meg, what did you do!!</h2>' +
          '<p>Ah nevermind, you’ve blown up my life’s creations.</p>' +
          '<button type="button" class="nav-pill nav-pill-sage" id="bomb-rebuild">put it back together 🔧</button></div>';
        var card = stage.querySelector('.bomb-card');
        requestAnimationFrame(function(){ requestAnimationFrame(function(){ card.classList.add('in'); }); });
        byId('bomb-rebuild').addEventListener('click', rebuild);
      }, 1300);
    }

    function rebuild(){
      stage.innerHTML = '';
      pieces.forEach(function(el, i){
        el.style.transition = 'transform ' + (0.7 + Math.random()*0.35).toFixed(2) + 's cubic-bezier(.3,1.35,.5,1) ' + (i * 18) + 'ms';
        el.style.transform = '';
      });
      var total = 1100 + pieces.length * 18;
      setTimeout(function(){
        pieces.forEach(function(el){ el.style.transition = ''; el.style.transform = ''; });
        pieces = [];
        if (stage.parentNode) stage.parentNode.removeChild(stage);
        bombing = false;
        toast('All back together ✨');
      }, total);
    }
  }

  function ensureBombBtn(){
    var btn = byId('bomb-egg-btn');
    if (!btn){
      var paintBtn = byId('paint-egg-btn');
      if (!paintBtn || !paintBtn.parentNode) return null;
      btn = document.createElement('button');
      btn.type = 'button';
      btn.id = 'bomb-egg-btn';
      btn.className = 'nav-pill bomb-egg-btn';
      btn.setAttribute('aria-label', 'Blow up the website (just for fun)');
      btn.title = 'Blow it up (just for fun)';
      btn.textContent = '💣';
      paintBtn.parentNode.insertBefore(btn, paintBtn.nextSibling);
    }
    return btn;
  }

  function updateStudioNavBtn(){ var navBar = document.querySelector('.topnav'); if (navBar) navBar.hidden = !adminUnlocked; var pb = ensurePaintBtn(); if (pb) pb.hidden = !adminUnlocked; var bb = ensureBombBtn(); if (bb) bb.hidden = !adminUnlocked; var b = byId('studio-nav-btn'); if (b) b.hidden = !adminUnlocked; var a = byId('nav-add-btn'); if (a) a.hidden = !adminUnlocked; }

  try{
    var introPending = byId('introOverlay') && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var introAlreadySeen = false;
    try{ introAlreadySeen = sessionStorage.getItem('megIntroSeen') === '1'; }catch(e){}
    if (introPending && !introAlreadySeen) document.body.classList.add('pre-reveal');
  }catch(e){}

  rerenderRoot();
  updateFab();
  updateStudioNavBtn();
  if (location.hash === '#add-device' && !IS_PREVIEW) setTimeout(openDeviceSetup, 3000);
  if (!IS_PREVIEW){
    loadListings();
  }
  initSectionReveal();
  initTopNavProgress();
  startIntro(maybeShowIntroNote);

  try{
    var draftRaw = sessionStorage.getItem('megDraft');
    if (draftRaw && adminUnlocked){
      var draft = JSON.parse(draftRaw);
      openForm(draft.editingId || null);
      setTimeout(function(){
        if (byId('f-title')) byId('f-title').value = draft.title || '';
        if (byId('f-dims')) byId('f-dims').value = draft.dims || '';
        if (byId('f-cat') && draft.cat) byId('f-cat').value = draft.cat;
        if (byId('f-cond') && draft.cond) byId('f-cond').value = draft.cond;
        if (byId('f-pair') && draft.pair) byId('f-pair').value = draft.pair;
        if (byId('f-desc')) byId('f-desc').value = draft.desc || '';
        stagedPhotos = draft.photos || [];
        stagedTags = draft.tags || [];
        renderPhotoRow();
        renderTagChips();
        toast('Restored your unfinished listing. Tap Save to post it.');
      }, 30);
    }
  }catch(e){}
})();
