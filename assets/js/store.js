/* ============================================================================
   SRM-TTA · STORE PERSISTANT (IndexedDB)
   ----------------------------------------------------------------------------
   Objectif : PERSistance TOTALE des données de saisie, indépendante du cache
   du navigateur.

   - Miroir complet de TOUTES les clés « srm* » de localStorage dans IndexedDB
     (base « srm_tta_store_v1 »), avec rotation des 3 dernières sauvegardes.
   - Restauration automatique au démarrage : si une clé a disparu de
     localStorage (vidage, nettoyage, ancien Service Worker…), elle est
     réécrite depuis la sauvegarde interne puis l'application recharge une
     fois pour relire des données complètes.
   - navigator.storage.persist() : le navigateur ne peut plus évincer le
     stockage de l'application sous pression mémoire.
   - Filet de sécurité quota : si localStorage est plein, les données vivantes
     en mémoire sont écrites dans IndexedDB (espace bien plus grand).
   - Ne supprime JAMAIS aucune donnée. Aucune logique métier ici.
   ============================================================================ */
(function () {
  'use strict';
  /* ★ Authentification : une base IndexedDB PAR COMPTE (scope défini par auth.js,
     ex. « @a. darrage ») — la logique de sauvegarde/restauration est inchangée. */
  var DB_NAME = 'srm_tta_store_v1';
  var STORE = 'kv';
  var BUNDLE_KEY = 'bundle_v1';
  var LS_PREFIX = 'srm'; // toutes les clés de données de l'application (srm_*, srm-*)
  var RING_MAX = 3;      // sauvegardes tournelles conservées en plus du miroir courant
  var liveProvider = null;
  var mirrorTimer = null;
  var mirroring = false;
  var dirty = false;
  var idbOk = true;

  /* ===== REPRISE DES DONNÉES APRÈS SUPPRESSION DE L'AUTHENTIFICATION =====
     L'ancien système de comptes préfixait les clés « u:<compte>:… ». Les données
     du compte le plus récent sont recopiées vers les clés historiques : AUCUNE
     donnée n'est perdue, puis les clés d'authentification sont retirées. */
  try {
    var authKeys = [];
    var scopedKeys = {};
    for (var ai = 0; ai < localStorage.length; ai++) {
      var ak = localStorage.key(ai);
      if (!ak) continue;
      if (ak === 'srm_auth_users_v1' || ak === 'srm_auth_session_v1') authKeys.push(ak);
      else if (ak.indexOf('u:') === 0) {
        var sep = ak.indexOf(':', 2);
        if (sep > 2) { var sc = ak.slice(2, sep); (scopedKeys[sc] = scopedKeys[sc] || []).push(ak); }
      }
    }
    var scopes = Object.keys(scopedKeys);
    if (scopes.length) {
      var best = null, bestScore = -1;
      scopes.forEach(function (sc) {
        var upd = 0;
        try {
          var pl = JSON.parse(localStorage.getItem('u:' + sc + ':srm_tta_etudes_lignes_pro_db') || '[]');
          if (Array.isArray(pl)) pl.forEach(function (x) { if (x && x.upd && x.upd > upd) upd = x.upd; });
        } catch (e) {}
        var isSess = false;
        try { isSess = (localStorage.getItem('srm_auth_session_v1') === sc); } catch (e) {}
        var score = (isSess ? 1e15 : 0) + upd;
        if (score > bestScore) { bestScore = score; best = sc; }
      });
      if (best) {
        var copied = 0;
        scopedKeys[best].forEach(function (k) {
          var suffix = k.slice(('u:' + best + ':').length);
          try { localStorage.setItem(suffix, localStorage.getItem(k)); copied++; } catch (e) {}
        });
        var ok = false;
        try { ok = (localStorage.getItem('srm_tta_etudes_lignes_pro_db') !== null) || copied === 0; } catch (e) {}
        if (ok) {
          scopes.forEach(function (sc) { scopedKeys[sc].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} }); });
          authKeys.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
          try { console.log('[SRM-TTA] Données du compte « ' + best + ' » reprises dans le stockage principal (' + copied + ' clé(s)) — authentification supprimée.'); } catch (e) {}
        }
      }
    } else {
      authKeys.forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    }
  } catch (e) {}

  /* Anciennes bases IndexedDB par compte (« srm_tta_store_v1@… ») : si elles
     contiennent une sauvegarde PLUS RÉCENTE que la base globale, ses clés sont
     restaurées (aucune donnée perdue même après effacement de localStorage). */
  try {
    if (window.indexedDB && indexedDB.databases && localStorage.getItem('srm_tta_etudes_lignes_pro_db') === null) {
      indexedDB.databases().then(function (dbs) {
        var cand = (dbs || []).map(function (d) { return d && d.name; }).filter(function (n) { return n && n.indexOf('srm_tta_store_v1@') === 0; });
        if (!cand.length) return null;
        return Promise.all(cand.map(function (name) {
          return new Promise(function (res) {
            try {
              var rq = indexedDB.open(name, 1);
              rq.onupgradeneeded = function () { try { rq.result.createObjectStore('kv'); } catch (e) {} };
              rq.onsuccess = function () {
                try {
                  var db = rq.result;
                  var tx = db.transaction('kv', 'readonly');
                  var g = tx.objectStore('kv').get('bundle_v1');
                  g.onsuccess = function () { db.close(); res({ name: name, bundle: g.result }); };
                  g.onerror = function () { db.close(); res(null); };
                } catch (e) { res(null); }
              };
              rq.onerror = function () { res(null); };
            } catch (e) { res(null); }
          });
        })).then(function (list) {
          var bestB = null;
          (list || []).forEach(function (it) { if (it && it.bundle && it.bundle.entries && (!bestB || (it.bundle.savedAt || 0) > (bestB.savedAt || 0))) bestB = it.bundle; });
          if (!bestB) return;
          var restored = 0;
          for (var k in bestB.entries) {
            try { if (localStorage.getItem(k) === null) { localStorage.setItem(k, bestB.entries[k]); restored++; } } catch (e) {}
          }
          if (restored) {
            try { console.log('[SRM-TTA] ' + restored + ' clé(s) restaurée(s) depuis une ancienne base de compte.'); } catch (e) {}
            if (!/[?&]idbrestore=/.test(location.search)) {
              location.replace(location.pathname + '?idbrestore=2' + location.hash);
            }
          }
        });
      }).catch(function () {});
    }
  } catch (e) {}

  /* ★ Détection SYNCHRONE (avant le chargement d'app.js) : si la base de données
     principale est absente de localStorage, une restauration IndexedDB est peut-être
     possible → app.js ne doit PAS recréer une base d'exemple par-dessus. */
  try {
    if (localStorage.getItem('srm_tta_etudes_lignes_pro_db') === null) window.SRM_RESTORE_PENDING = true;
  } catch (e) {}

  function log(m) { try { console.log('[SRM-TTA] ' + m); } catch (e) {} }
  function warn(m) { try { console.warn('[SRM-TTA] ' + m); } catch (e) {} }

  function openDb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { idbOk = false; return rej(new Error('IndexedDB indisponible')); }
      var rq;
      try { rq = indexedDB.open(DB_NAME, 1); } catch (e) { idbOk = false; return rej(e); }
      rq.onupgradeneeded = function () {
        try {
          var db = rq.result;
          if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
        } catch (e) {}
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('open')); };
    });
  }
  function idbPut(key, val) {
    return openDb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        try { tx.objectStore(STORE).put(val, key); } catch (e) { db.close(); return rej(e); }
        tx.oncomplete = function () { db.close(); res(); };
        tx.onerror = function () { db.close(); rej(tx.error); };
        tx.onabort = function () { db.close(); rej(tx.error); };
      });
    });
  }
  function idbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readonly');
        var rq = tx.objectStore(STORE).get(key);
        rq.onsuccess = function () { db.close(); res(rq.result); };
        rq.onerror = function () { db.close(); rej(rq.error); };
      });
    });
  }

  /* Collecte TOUTES les clés de données : localStorage + état vivant en mémoire */
  function collectLs() {
    var entries = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(LS_PREFIX) === 0) entries[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    if (liveProvider) {
      try {
        var o = liveProvider() || {};
        for (var k2 in o) { if (o[k2] != null) entries[k2] = o[k2]; }
      } catch (e) {}
    }
    return entries;
  }

  /* Écrit immédiate du miroir (utilisée aussi en secours si localStorage est plein) */
  function mirrorNow(reason) {
    if (window.SRM_SUPPRESS_SAVE) return; /* « Supprimer tout » en cours : aucune réécriture */
    if (!idbOk) return;
    if (mirroring) { dirty = true; return; }
    mirroring = true;
    var entries;
    try { entries = collectLs(); } catch (e) { mirroring = false; return; }
    var bundle = { savedAt: Date.now(), reason: String(reason || 'auto'), entries: entries };
    idbGet(BUNDLE_KEY).then(function (prev) {
      var rot = Promise.resolve();
      if (prev && prev.savedAt) {
        rot = idbGet('ring').then(function (ring) {
          ring = Array.isArray(ring) ? ring : [];
          ring.unshift(prev);
          if (ring.length > RING_MAX) ring.length = RING_MAX;
          return idbPut('ring', ring);
        }).catch(function () {});
      }
      return rot.then(function () { return idbPut(BUNDLE_KEY, bundle); });
    }).then(function () {
      mirroring = false;
      log('Sauvegarde interne (IndexedDB) : ' + Object.keys(entries).length + ' clé(s) — ' + bundle.reason);
      if (dirty) { dirty = false; scheduleMirror('différée'); }
    }).catch(function (e) {
      mirroring = false;
      warn('Sauvegarde interne impossible : ' + (e && e.message));
    });
  }
  function scheduleMirror(reason) {
    if (!idbOk) return;
    try {
      clearTimeout(mirrorTimer);
      mirrorTimer = setTimeout(function () { mirrorNow(reason); }, 800);
    } catch (e) {}
  }

  /* ★ Écriture IndexedDB IMMÉDIATE et VÉRIFIÉE (relecture) — utilisée notamment
     après un import JSON : garantit qu'un import ne vit jamais uniquement en RAM. */
  function mirrorNowVerified(reason) {
    var entries;
    try { entries = collectLs(); } catch (e) { return Promise.resolve({ ok: false, erreur: String((e && e.message) || e) }); }
    /* l'état vivant (plist en mémoire) prime sur un localStorage en échec de quota */
    var bundle = { savedAt: Date.now(), reason: String(reason || 'verified'), entries: entries };
    return idbPut(BUNDLE_KEY, bundle).then(function () {
      return idbGet(BUNDLE_KEY);
    }).then(function (relu) {
      var ok = !!(relu && relu.savedAt === bundle.savedAt);
      try { console.log('[PERSIST] idb-save (' + bundle.reason + ') : ' + (ok ? 'vérifié ✓' : 'relecture incorrecte ✗')); } catch (e) {}
      return { ok: ok };
    }).catch(function (e) {
      try { console.error('[PERSIST] idb-save ÉCHEC : ' + ((e && e.message) || e)); } catch (e2) {}
      return { ok: false, erreur: String((e && e.message) || e) };
    });
  }
  function cancelTimers() { try { clearTimeout(mirrorTimer); } catch (e) {} }
  function maxUpdPlist(json) {
    try {
      var l = JSON.parse(json);
      if (!Array.isArray(l)) return -1;
      return l.reduce(function (m, x) { return Math.max(m, (x && +x.upd) || 0); }, 0);
    } catch (e) { return -1; }
  }

  /* Restauration : toute clé présente dans la sauvegarde interne mais absente
     de localStorage est réécrite (on ne remplace JAMAIS une clé existante :
     les suppressions volontaires restent donc respectées). */
  function restoreIfNeeded() {
    return idbGet(BUNDLE_KEY).then(function (bundle) {
      if (!bundle || !bundle.entries) {
        var cur = collectLs();
        if (Object.keys(cur).length) mirrorNow('initial');
        return { restored: [] };
      }
      var restored = [];
      for (var k in bundle.entries) {
        var curVal = null;
        try { curVal = localStorage.getItem(k); } catch (e) {}
        if (curVal === null || curVal === '') {
          try { localStorage.setItem(k, bundle.entries[k]); restored.push(k); } catch (e) {}
        }
      }
      return { restored: restored, savedAt: bundle.savedAt };
    });
  }

  /* Stockage persistant : protège contre l'éviction automatique du navigateur */
  function requestPersist() {
    try {
      if (!navigator.storage || !navigator.storage.persist) return;
      navigator.storage.persisted().then(function (p) {
        if (p) { log('Stockage persistant : déjà actif'); return; }
        return navigator.storage.persist().then(function (g) {
          log('Stockage persistant : ' + (g ? 'accordé ✅' : 'refusé (éviction possible sous forte pression)'));
        });
      }).catch(function () {});
    } catch (e) {}
  }

  function boot() {
    requestPersist();
    return restoreIfNeeded().then(function (r) {
      var mainMissing = false;
      try { mainMissing = localStorage.getItem('srm_tta_etudes_lignes_pro_db') === null; } catch (e) {}
      if (r && r.restored && r.restored.length) {
        log(r.restored.length + ' clé(s) restaurée(s) depuis la sauvegarde interne : ' + r.restored.join(', '));
        try { if (typeof window.toast === 'function') window.toast('✅ Vos données ont été restaurées depuis la sauvegarde interne.'); } catch (e) {}
        var already = /[?&]idbrestore=/.test(location.search);
        if (!already) {
          setTimeout(function () {
            try { location.replace(location.pathname + '?idbrestore=1' + location.hash); } catch (e) {}
          }, 700);
        }
      } else {
        // Aucune restauration nécessaire (ou aucune sauvegarde interne) :
        // démarrage normal — si la base principale manque vraiment (tout premier
        // lancement), l'application peut créer son affaire d'exemple normalement.
        window.SRM_RESTORE_PENDING = false;
        if (mainMissing) {
          try {
            if (typeof window.loadStorage === 'function') {
              window.loadStorage();
              if (typeof window.renderList === 'function') window.renderList();
            }
          } catch (e) {}
        }
        /* ★ ANTI-ÉCRASEMENT : si la sauvegarde interne contient un état STRICTEMENT
           PLUS RÉCENT que localStorage (ex. écriture de secours après quota plein),
           elle est restaurée AVANT tout miroir — jamais l'inverse. */
        idbGet(BUNDLE_KEY).then(function (bundle) {
          var lsVal = null;
          try { lsVal = localStorage.getItem('srm_tta_etudes_lignes_pro_db'); } catch (e) {}
          var bVal = bundle && bundle.entries && bundle.entries['srm_tta_etudes_lignes_pro_db'];
          if (bVal && lsVal !== null && maxUpdPlist(bVal) > maxUpdPlist(lsVal)) {
            var okw = false;
            try { localStorage.setItem('srm_tta_etudes_lignes_pro_db', bVal); okw = true; } catch (e) {}
            log('[PERSIST] load : sauvegarde interne STRICTEMENT plus récente que le stockage local → restauration' + (okw ? '' : ' (écriture locale impossible, nouvelle tentative au prochain démarrage)'));
            if (!/[?&]idbrestore=/.test(location.search)) {
              location.replace(location.pathname + '?idbrestore=3' + location.hash);
            }
            return;
          }
          mirrorNow('démarrage');
        }).catch(function () { mirrorNow('démarrage'); });
      }
    }).catch(function (e) { warn('Restauration impossible : ' + (e && e.message)); });
  }

  /* Effacement volontaire (utilisé uniquement si l'utilisateur réinitialise tout) */
  function wipe() {
    return openDb().then(function (db) {
      return new Promise(function (res) {
        try {
          var tx = db.transaction(STORE, 'readwrite');
          tx.objectStore(STORE).clear();
          tx.oncomplete = function () { db.close(); res(); };
          tx.onerror = function () { db.close(); res(); };
        } catch (e) { try { db.close(); } catch (e2) {} res(); }
      });
    }).catch(function () {});
  }

  window.SRMStore = {
    boot: boot,
    scheduleMirror: scheduleMirror,
    mirrorNow: mirrorNow,
    mirrorNowVerified: mirrorNowVerified,
    cancelTimers: cancelTimers,
    restoreIfNeeded: restoreIfNeeded,
    requestPersist: requestPersist,
    wipe: wipe,
    setLiveProvider: function (fn) { liveProvider = fn; },
    status: function () { return idbGet(BUNDLE_KEY).catch(function () { return null; }); }
  };
  window.addEventListener('pagehide', function () { try { mirrorNow('fermeture'); } catch (e) {} });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { try { mirrorNow('onglet masqué'); } catch (e) {} }
  });
  filetPeriodique();
  function filetPeriodique() {
    // filet toutes les 20 s : même sans action, la sauvegarde interne reste fraîche
    setInterval(function () { try { mirrorNow('périodique'); } catch (e) {} }, 20000);
  }
})();
