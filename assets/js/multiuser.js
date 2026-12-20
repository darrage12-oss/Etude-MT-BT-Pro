/* ════════════════════════════════════════════════════════════════════════
   ÉTUDES LIGNES MT-BT · MODULE MULTI-UTILISATEURS / OFFLINE-FIRST
   - Écran de connexion & rôles (Utilisateur / Administrateur)
   - Cloisonnement des affaires par utilisateur
   - Synchronisation temps réel EMQX Cloud (MQTT over WSS, canal « etude_line_mtbt ») + hors-ligne
   - Espace Administration : comptes + configuration Cloud + consolidation
   Les données restent toujours maîtresses dans le LocalStorage (Offline-First) :
   le Cloud n'est qu'un miroir de sauvegarde / partage.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const K_USERS = 'srm_users_v1';
  const K_CLOISON = 'srm_cloison_v1'; // 'on' = filtre automatique par utilisateur (défaut), 'off' = désactivé par l'admin
  const K_SESSION = 'srm_session_v1';
  const K_CACHE = 'srm_cloud_cache_v1';
  const K_META = 'srm_sync_meta_v1';

  /* ─────────────────────────── utilitaires ─────────────────────────── */
  function h(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function loadJ(key, dflt) {
    try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch (e) {}
    return dflt;
  }
  function saveJ(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {}
  }
  function hashPw(username, pw) {
    const s = String(username || '').toLowerCase() + '::' + String(pw || '') + '::srm-tta-ouezzane';
    let h1 = 5381, h2 = 52711;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      h1 = ((h1 << 5) + h1) ^ c;
      h2 = ((h2 << 5) + h2) ^ (c + i);
    }
    return 'h' + (h1 >>> 0).toString(16) + (h2 >>> 0).toString(16);
  }
  function toastMsg(msg) {
    try { if (typeof toast === 'function') { toast(msg); return; } } catch (e) {}
    try { console.log('[MU]', msg); } catch (e) {}
  }
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  /* ─────────────────────────── comptes ─────────────────────────── */
  function ensureUsers() {
    let users = loadJ(K_USERS, null);
    if (!Array.isArray(users) || !users.length) {
      users = [{
        id: 'u_admin',
        username: 'admin',
        pass: hashPw('admin', 'admin123'),
        role: 'admin',
        full: 'Administrateur',
        email: '',
        created: Date.now(),
        updated: Date.now()
      }];
      saveJ(K_USERS, users);
    }
    return users;
  }
  function findUser(username) {
    const un = String(username || '').trim().toLowerCase();
    return ensureUsers().find(u => String(u.username || '').toLowerCase() === un) || null;
  }
  function currentUser() {
    const s = loadJ(K_SESSION, null);
    if (!s || !s.userId) return null;
    return ensureUsers().find(u => u.id === s.userId) || null;
  }
  function currentUserId() { const u = currentUser(); return u ? u.id : null; }
  function currentUserName() {
    const u = currentUser();
    return u ? (u.full || u.username) : 'A. DARRAGE';
  }
  function isAdmin() { const u = currentUser(); return !!u && u.role === 'admin'; }
  function cloisonEnabled() { try { return loadJ(K_CLOISON, 'on') !== 'off'; } catch (e) { return true; } }
  function setCloison(on) { saveJ(K_CLOISON, on ? 'on' : 'off'); }

  /* ─────────────────── cloisonnement des affaires ─────────────────── */
  function filterPlist(list) {
    const arr = Array.isArray(list) ? list : [];
    const u = currentUser();
    if (!u || u.role === 'admin' || !cloisonEnabled()) return arr.slice();
    return arr.filter(x => (x.owner || 'admin') === u.id);
  }

  /* ─────────────────── chrome : nom, badge, boutons ─────────────────── */
  function topUserHtml() {
    const u = currentUser();
    const name = currentUserName();
    const pi = pillInfo();
    return `
      <div class="mu-sync-pill ${pi.cls}" id="syncPill" title="${h(pi.title)}">${pi.html}</div>
      <button class="btn ok sm" id="btnSyncNow" title="Synchroniser immédiatement les données vers le Cloud">🔄 Synchroniser maintenant</button>
      ${u && u.role === 'admin' ? '<button class="btn sm mu-admin-btn" id="btnAdminPanel" title="Administration des comptes & consolidation des affaires">🛠️ Administration &amp; Consolidation</button>' : ''}
      <div class="top-user" title="Utilisateur connecté"><span class="top-avatar">${h(initials(name))}</span><span id="topUserName">${h(name)}</span></div>
      <button class="btn sm" id="btnLogout" title="Se déconnecter de la session">⎋ Déconnexion</button>
    `;
  }
  function applyChrome() {
    const name = currentUserName();
    const el = document.getElementById('sidePrepName');
    if (el) el.textContent = name;
    const tn = document.getElementById('topUserName');
    if (tn) tn.textContent = name;
    const av = document.querySelector('.top-user .top-avatar');
    if (av) av.textContent = initials(name);
    refreshPill();
  }

  /* ─────────────────────────── session ─────────────────────────── */
  function login(username, password) {
    const u = findUser(username);
    if (!u || u.pass !== hashPw(username, password)) return false;
    saveJ(K_SESSION, { userId: u.id, ts: Date.now() });
    hideLogin();
    applyChrome();
    try { mode = 'affaires'; } catch (e) {}
    try { if (typeof render === 'function') render(); } catch (e) {}
    syncNow(false);
    return true;
  }
  function logout() {
    saveJ(K_SESSION, null);
    showLogin();
    toastMsg('👋 Vous êtes déconnecté(e).');
  }

  /* ─────────────────────────── écran de connexion ─────────────────────────── */
  function hideLogin() {
    const el = document.getElementById('muLogin');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }
  function showLogin() {
    hideLogin();
    const div = document.createElement('div');
    div.id = 'muLogin';
    div.className = 'mu-login';
    div.innerHTML = `
      <div class="mu-login-card">
        <div class="mu-login-brand"><span class="mu-login-ic">⚡</span> ÉTUDES LIGNES MT-BT</div>
        <div class="mu-login-sub">SRM Tanger-Tétouan-Al Hoceima · Direction Provinciale d'Ouezzane</div>
        <div id="muLoginForm">
          <h2 class="mu-login-title">Connexion</h2>
          <label class="mu-lbl">Nom d'utilisateur</label>
          <input id="muUser" class="mu-inp" type="text" autocomplete="username" placeholder="Nom d'utilisateur">
          <label class="mu-lbl">Mot de passe</label>
          <input id="muPass" class="mu-inp" type="password" autocomplete="current-password" placeholder="Mot de passe">
          <div id="muLoginErr" class="mu-login-err"></div>
          <button id="muLoginBtn" class="mu-login-btn">Se connecter</button>
          <button type="button" id="muForgotLink" class="mu-link">🔑 Mot de passe oublié ? Récupérer via le Gmail</button>
          <div class="mu-login-hint">Compte <b>Administrateur</b> par défaut : <b>admin / admin123</b> — à modifier depuis « Administration & Consolidation ».</div>
          <div class="mu-login-hint" style="opacity:.75">Fonctionne hors-ligne : vos données sont d'abord enregistrées sur ce PC (LocalStorage), puis synchronisées en temps réel entre tous les appareils via le canal EMQX.</div>
        </div>
        <div id="muRecover" style="display:none">
          <h2 class="mu-login-title">🔑 Récupération du mot de passe</h2>
          <div class="mu-login-hint" style="margin:0 0 6px">Saisissez votre nom d'utilisateur et le <b>Gmail</b> enregistré par l'Administrateur.</div>
          <label class="mu-lbl">Nom d'utilisateur</label>
          <input id="muRecUser" class="mu-inp" type="text" placeholder="Nom d'utilisateur">
          <label class="mu-lbl">Gmail enregistré (e-mail)</label>
          <input id="muRecMail" class="mu-inp" type="email" placeholder="ex. nom@gmail.com">
          <div id="muRecErr" class="mu-login-err"></div>
          <button id="muRecVerify" class="mu-login-btn">Vérifier le Gmail</button>
          <div id="muRecNew" style="display:none">
            <label class="mu-lbl">Nouveau mot de passe</label>
            <input id="muRecPass1" class="mu-inp" type="password" placeholder="nouveau mot de passe (4 car. min.)">
            <label class="mu-lbl">Confirmer le nouveau mot de passe</label>
            <input id="muRecPass2" class="mu-inp" type="password" placeholder="confirmer le mot de passe">
            <button id="muRecSave" class="mu-login-btn">🔑 Réinitialiser le mot de passe</button>
          </div>
          <button type="button" id="muRecBack" class="mu-link">← Retour à la connexion</button>
        </div>
      </div>`;
    document.body.appendChild(div);
    const setErr = (el, txt, ok) => {
      el.textContent = txt;
      el.style.color = ok ? '#0d7a5b' : '#b91c1c';
    };
    const submit = () => {
      const un = div.querySelector('#muUser').value;
      const pw = div.querySelector('#muPass').value;
      const err = div.querySelector('#muLoginErr');
      if (!un.trim() || !pw) { setErr(err, '⚠️ Veuillez saisir le nom d\'utilisateur et le mot de passe.'); return; }
      if (!login(un, pw)) { setErr(err, '⛔ Identifiants incorrects.'); return; }
    };
    div.querySelector('#muLoginBtn').onclick = submit;
    let recUser = null;
    const recErr = div.querySelector('#muRecErr');
    div.querySelector('#muForgotLink').onclick = () => {
      div.querySelector('#muLoginForm').style.display = 'none';
      div.querySelector('#muRecover').style.display = '';
      recUser = null;
      setErr(recErr, '', true);
      div.querySelector('#muRecNew').style.display = 'none';
      setTimeout(() => { const u = div.querySelector('#muRecUser'); if (u) u.focus(); }, 40);
    };
    div.querySelector('#muRecBack').onclick = () => {
      div.querySelector('#muRecover').style.display = 'none';
      div.querySelector('#muLoginForm').style.display = '';
    };
    const verifyRec = () => {
      const un = (div.querySelector('#muRecUser').value || '').trim();
      const mail = (div.querySelector('#muRecMail').value || '').trim().toLowerCase();
      const u = findUser(un);
      if (!u) { setErr(recErr, '⛔ Aucun compte avec ce nom d\'utilisateur.'); return; }
      if (!u.email) { setErr(recErr, '⛔ Aucun Gmail enregistré pour ce compte — contactez l\'Administrateur.'); return; }
      if (String(u.email).trim().toLowerCase() !== mail) { setErr(recErr, '⛔ Le Gmail ne correspond pas à ce compte.'); return; }
      recUser = u;
      setErr(recErr, '✅ Gmail vérifié — définissez votre nouveau mot de passe.', true);
      div.querySelector('#muRecNew').style.display = '';
      setTimeout(() => { const p = div.querySelector('#muRecPass1'); if (p) p.focus(); }, 40);
    };
    div.querySelector('#muRecVerify').onclick = verifyRec;
    const saveRec = () => {
      const p1 = div.querySelector('#muRecPass1').value || '';
      const p2 = div.querySelector('#muRecPass2').value || '';
      if (!recUser) { setErr(recErr, '⛔ Veuillez d\'abord vérifier votre Gmail.'); return; }
      if (p1.length < 4) { setErr(recErr, '⚠️ Nouveau mot de passe : 4 caractères minimum.'); return; }
      if (p1 !== p2) { setErr(recErr, '⛔ Les deux mots de passe ne correspondent pas.'); return; }
      const users = ensureUsers();
      const u = users.find(x => x.id === recUser.id);
      if (u) {
        u.pass = hashPw(u.username, p1);
        u.updated = Date.now();
        saveJ(K_USERS, users);
        markDirty();
      }
      hideLogin();
      showLogin();
      const e2 = document.querySelector('#muLoginErr');
      if (e2) setErr(e2, '✅ Mot de passe réinitialisé — connectez-vous avec le nouveau mot de passe.', true);
    };
    div.querySelector('#muRecSave').onclick = saveRec;
    div.querySelector('#muUser').addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    div.querySelector('#muPass').addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    div.querySelector('#muRecUser').addEventListener('keydown', e => { if (e.key === 'Enter') verifyRec(); });
    div.querySelector('#muRecMail').addEventListener('keydown', e => { if (e.key === 'Enter') verifyRec(); });
    div.querySelector('#muRecPass1').addEventListener('keydown', e => { if (e.key === 'Enter') saveRec(); });
    div.querySelector('#muRecPass2').addEventListener('keydown', e => { if (e.key === 'Enter') saveRec(); });
    setTimeout(() => { const u = div.querySelector('#muUser'); if (u) u.focus(); }, 60);
  }

  /* ─────────────────── synchronisation temps réel (EMQX Cloud · MQTT over WSS) ─────────────────── */
  const K_EMQX = 'srm_emqx_cfg_v1';
  const K_RM = 'srm_tomb_v1';          // tombstones d'affaires supprimées
  const K_RM_USERS = 'srm_urm_v1';     // comptes utilisateurs supprimés
  const DEFAULT_TOPIC = 'etude_line_mtbt';
  let syncState = 'off';    // 'off' (non configuré) | 'connecting' | 'online' | 'local' (configuré, pas connecté)
  let lastSyncTs = 0;
  let dirty = false;
  let syncTimer = null;
  let client = null;        // client MQTT (mqtt.js) — temps réel
  let applyingRemote = false;
  const pubLog = {};        // id -> upd déjà publié (anti-écho / détection de suppressions)

  function emqxCfg() {
    return loadJ(K_EMQX, { url: '', clientId: '', user: '', pass: '', topic: DEFAULT_TOPIC });
  }
  function setEmqxCfg(cfg) {
    const c = Object.assign(emqxCfg(), cfg || {});
    if (!c.topic) c.topic = DEFAULT_TOPIC;
    saveJ(K_EMQX, c);
    refreshPill();
    return c;
  }
  function emqxTopic() { return (emqxCfg().topic || DEFAULT_TOPIC).trim() || DEFAULT_TOPIC; }
  function myClientId() {
    const cfg = emqxCfg();
    if (!cfg.clientId) {
      cfg.clientId = 'ttamtbt-' + Math.random().toString(36).slice(2, 9);
      saveJ(K_EMQX, cfg);
    }
    return cfg.clientId;
  }

  function pillInfo() {
    const cfg = emqxCfg();
    if (!navigator.onLine) return { cls: 'mu-off', html: '🔴 Hors-ligne (sauvegarde locale)', title: 'Aucune connexion Internet : données enregistrées localement' };
    if (!cfg.url) return { cls: 'mu-local', html: '💾 Local (EMQX non configuré)', title: 'Cliquez sur la pastille pour configurer le canal de synchronisation' };
    if (syncState === 'connecting') return { cls: 'mu-syncing', html: '🔄 Connexion EMQX en cours...', title: 'Connexion au canal « ' + emqxTopic() + ' »' };
    if (syncState === 'online') return { cls: 'mu-on', html: '🟢 En ligne - Synchronisé', title: 'Canal « ' + emqxTopic() + ' » · temps réel · dernière synchro : ' + (lastSyncTs ? new Date(lastSyncTs).toLocaleString('fr-FR') : '—') };
    return { cls: 'mu-warn', html: '🟠 En ligne — non synchronisé', title: 'Canal EMQX configuré mais non connecté' };
  }
  function refreshPill() {
    const el = document.getElementById('syncPill');
    if (el) {
      const pi = pillInfo();
      el.className = 'mu-sync-pill ' + pi.cls;
      el.innerHTML = pi.html;
      el.title = pi.title;
      el.style.cursor = 'pointer';
      el.onclick = openSyncModal;
    }
    refreshSyncModal();
  }

  /* ─────────────────── modale « Synchronisation Temps Réel » ─────────────────── */
  function syncBannerInfo() {
    const cfg = emqxCfg();
    if (!navigator.onLine) return { cls: 'msm-red', ic: '🔴', t: 'Hors-ligne — sauvegarde locale active', d: 'Aucune connexion Internet : chaque ajout, modification ou suppression reste enregistré sur cet appareil et sera propagé automatiquement dès le retour du réseau.' };
    if (!cfg.url) return { cls: 'msm-grey', ic: '💾', t: 'Aucun canal de synchronisation configuré', d: 'Indiquez le canal de l\'équipe puis enregistrez : tous les téléphones et PC de l\'équipe seront reliés automatiquement en temps réel.' };
    if (syncState === 'connecting' || syncState === 'testing') return { cls: 'msm-blue', ic: '🔄', t: 'Connexion au canal en cours…', d: 'Établissement de la liaison sécurisée (WSS) avec EMQX Cloud sur le canal « ' + emqxTopic() + ' ».' };
    if (syncState === 'online') return { cls: 'msm-green', ic: '✅', t: 'Connexion directe ultra-rapide active', d: 'Protocole WebSockets sécurisé (WSS) : tout ajout, modification ou suppression se reflète en moins d\'une seconde sur les autres appareils du canal.' };
    return { cls: 'msm-amber', ic: '🟠', t: 'Canal configuré — non connecté', d: 'La liaison avec le canal « ' + emqxTopic() + ' » n\'est pas établie pour le moment. Testez la connexion ou vérifiez les paramètres du serveur.' };
  }
  function readSyncForm() {
    const v = (id) => { const e = document.querySelector(id); return e ? (e.value || '').trim() : ''; };
    return { url: v('#msmUrl'), user: v('#msmUser'), pass: v('#msmPass'), topic: v('#msmChannel') || DEFAULT_TOPIC };
  }
  function refreshSyncModal() {
    const m = document.getElementById('muSyncModal');
    if (!m) return;
    const b = syncBannerInfo();
    const el = document.getElementById('msmBanner');
    if (el) {
      el.className = 'msm-banner ' + b.cls;
      el.innerHTML = '<div class="msm-ic">' + b.ic + '</div><div><div class="msm-t">' + h(b.t) + '</div><div class="msm-d">' + h(b.d) + '</div></div>';
    }
    const st = document.getElementById('msmServerSt');
    if (st) {
      const cfg = emqxCfg();
      let host = '';
      try { host = cfg.url ? (new URL(cfg.url.replace(/^ws/, 'http'))).host : ''; } catch (e) {}
      st.textContent = cfg.url ? ('📡 Serveur actif : EMQX Cloud' + (host ? ' — ' + host : '')) : '📡 Serveur : non configuré';
    }
  }
  function closeSyncModal() {
    const m = document.getElementById('muSyncModal');
    if (m) m.remove();
  }
  function forceSyncAll() {
    const f = readSyncForm();
    if (f.url) setEmqxCfg(f);
    Object.keys(pubLog).forEach(k => { delete pubLog[k]; });
    dirty = true;
    syncNow(true);
    const m = document.getElementById('msmMsg');
    if (m) m.innerHTML = '📤 Envoi de toutes les données en cours…';
  }
  function openSyncModal() {
    closeSyncModal();
    const cfg = emqxCfg();
    const d = document.createElement('div');
    d.id = 'muSyncModal';
    d.className = 'mu-overlay';
    d.innerHTML = `
      <div class="mu-modal-card" role="dialog" aria-modal="true" aria-label="Synchronisation Temps Réel">
        <div class="mu-modal-head">
          <h3>⚡ Synchronisation Temps Réel</h3>
          <button class="mu-modal-x" id="msmClose" type="button" title="Fermer">✕</button>
        </div>
        <div class="mu-modal-body">
          <div class="msm-banner" id="msmBanner"></div>
          <label class="msm-lbl" for="msmChannel">Canal de l'équipe</label>
          <input id="msmChannel" class="mu-inp" spellcheck="false" autocomplete="off" value="${h(cfg.topic || DEFAULT_TOPIC)}">
          <p class="msm-help">Tous vos téléphones et PC utilisant ce même canal sont automatiquement reliés.</p>
          <div class="msm-server">
            <div class="msm-server-st" id="msmServerSt"></div>
            <div class="msm-actions">
              <button class="btn pri sm" id="msmTest" type="button">📡 Tester la connexion</button>
              <button class="btn sm" id="msmForce" type="button">🔄 Forcer l'envoi de toutes mes données</button>
            </div>
            <details class="msm-adv">
              <summary>⚙️ Paramètres du serveur (avancé)</summary>
              <input id="msmUrl" class="mu-inp" placeholder="URL WSS (ex. wss://xxxx.emqxsl.com:8084/mqtt)" value="${h(cfg.url || '')}">
              <input id="msmUser" class="mu-inp" placeholder="Utilisateur MQTT" value="${h(cfg.user || '')}">
              <input id="msmPass" class="mu-inp" placeholder="Mot de passe MQTT" value="${h(cfg.pass || '')}">
            </details>
          </div>
          <div class="msm-msg" id="msmMsg"></div>
        </div>
        <div class="mu-modal-foot">
          <button class="btn sm" id="msmCancel" type="button">Fermer</button>
          <button class="btn pri sm" id="msmSave" type="button">💾 Enregistrer</button>
        </div>
      </div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (e) => { if (e.target === d) closeSyncModal(); });
    document.getElementById('msmClose').onclick = closeSyncModal;
    document.getElementById('msmCancel').onclick = closeSyncModal;
    document.getElementById('msmTest').onclick = async () => {
      const tcfg = readSyncForm();
      const m = document.getElementById('msmMsg');
      if (!tcfg.url) { if (m) m.innerHTML = '⚠️ Saisissez l\'URL WSS du serveur EMQX (paramètres avancés).'; return; }
      if (m) m.innerHTML = '🔄 Test de connexion en cours…';
      try {
        await testEmqx(tcfg);
        if (m) m.innerHTML = '✅ Connexion réussie — canal « ' + h(tcfg.topic) + ' » opérationnel.';
      } catch (e) {
        if (m) m.innerHTML = '⛔ Échec : ' + h(String((e && e.message) || e)) + '.';
      }
    };
    document.getElementById('msmForce').onclick = forceSyncAll;
    document.getElementById('msmSave').onclick = () => {
      setEmqxCfg(readSyncForm());
      closeSyncModal();
      connectEmqx(true);
      refreshPill();
      toastMsg('⚡ Canal « ' + emqxTopic() + ' » enregistré — synchronisation temps réel.');
    };
    refreshSyncModal();
  }

  function ownerName(ownerId) {
    const u = ensureUsers().find(x => x.id === ownerId);
    return u ? (u.full || u.username) : String(ownerId || '');
  }

  /* ── enveloppe de messages du canal ── */
  function publishEnvelope(obj) {
    if (!client || syncState !== 'online') return false;
    try {
      const msg = JSON.stringify(Object.assign({ v: 1, from: myClientId(), ts: Date.now() }, obj));
      if (msg.length > 950000) {
        toastMsg('⚠️ Message trop volumineux pour le canal (limite ~1 Mo) — allégez les plans joints.');
        return false;
      }
      client.publish(emqxTopic(), msg, { qos: 1 });
      return true;
    } catch (e) { return false; }
  }

  function affaireRow(item) {
    const d = item.data || {};
    return {
      id: item.id,
      owner_id: item.owner || 'admin',
      owner_name: ownerName(item.owner),
      name: item.name || '',
      statut: (d.info && d.info.statut) || 'En étude',
      payload: d,
      updated_at: new Date(item.upd || Date.now()).toISOString(),
      deleted: false
    };
  }
  function cacheRow(r) {
    try {
      const cache = loadJ(K_CACHE, { rows: {} }) || { rows: {} };
      if (!cache.rows) cache.rows = {};
      if (r.deleted) delete cache.rows[r.id]; else cache.rows[r.id] = r;
      saveJ(K_CACHE, cache);
    } catch (e) {}
  }
  function exportUsers() {
    return ensureUsers().map(u => ({
      id: u.id, username: u.username, pass: u.pass || '', role: u.role === 'admin' ? 'admin' : 'user',
      full: u.full || '', email: u.email || '', created: u.created || Date.now(), updated: u.updated || u.created || Date.now()
    }));
  }

  /* ── publication des changements locaux (diff anti-écho) ── */
  function publishPending() {
    if (!client || syncState !== 'online') return;
    (Array.isArray(plist) ? plist : []).forEach(item => {
      if (!item || !item.id) return;
      const upd = item.upd || 0;
      if (pubLog[item.id] !== upd) {
        const row = affaireRow(item);
        if (publishEnvelope({ kind: 'affaire', item: row })) {
          pubLog[item.id] = upd;
          cacheRow(row);
        }
      }
    });
    (loadJ(K_RM, []) || []).forEach(r => {
      const key = 'rm:' + r.id;
      if (pubLog[key] !== r.upd) {
        if (publishEnvelope({ kind: 'del', id: r.id, upd: r.upd })) pubLog[key] = r.upd;
      }
    });
    const usig = JSON.stringify(exportUsers().map(u => [u.id, u.updated])) + '|' + JSON.stringify(loadJ(K_RM_USERS, []) || []);
    if (pubLog.__users !== usig) {
      if (publishEnvelope({ kind: 'users', users: exportUsers(), removed: loadJ(K_RM_USERS, []) || [] })) pubLog.__users = usig;
    }
  }

  /* ── réception : fusion temps réel (dernière modification gagne) ── */
  function persistMerged() {
    try { if (typeof saveStorage === 'function') saveStorage(); } catch (e) {}
  }
  function mergeAffaire(r) {
    if (!r || !r.id) return;
    const remoteTs = Date.parse(r.updated_at) || 0;
    cacheRow(r);
    const idx = plist.findIndex(x => x.id === r.id);
    const localTs = idx >= 0 ? (plist[idx].upd || 0) : -1;
    if (r.deleted) {
      pubLog[r.id] = Math.max(pubLog[r.id] || 0, remoteTs);
      if (idx >= 0) { plist.splice(idx, 1); persistMerged(); }
      return;
    }
    const me = currentUserId();
    const own = me && r.owner_id === me;
    // cloisonnement : un utilisateur identifié ne stocke que ses affaires (sauf admin) ;
    // AVANT connexion, tout est accepté pour que les affaires soient là dès l'ouverture.
    if (me && !own && !isAdmin()) return;
    if (remoteTs > localTs && r.payload) {
      pubLog[r.id] = Math.max(pubLog[r.id] || 0, remoteTs);
      const item = { id: r.id, name: r.name || r.payload.name || '', upd: remoteTs, owner: r.owner_id || 'admin', data: r.payload };
      if (idx >= 0) plist[idx] = item; else plist.push(item);
      try { if (typeof sortPlistByOrder === 'function') sortPlistByOrder(); } catch (e) {}
      persistMerged();
    }
  }
  function mergeDel(id, upd) {
    pubLog['rm:' + id] = Math.max(pubLog['rm:' + id] || 0, upd || Date.now());
    const idx = plist.findIndex(x => x.id === id);
    if (idx >= 0) { plist.splice(idx, 1); persistMerged(); }
    cacheRow({ id, deleted: true });
  }
  function mergeUsers(remote, removed) {
    let list = ensureUsers();
    let changed = false;
    (removed || []).forEach(id => {
      const i = list.findIndex(u => u.id === id);
      if (i >= 0) { list.splice(i, 1); changed = true; }
    });
    (remote || []).forEach(ru => {
      if (!ru || !ru.id) return;
      const ts = Date.parse(ru.updated) || 0;
      pubLog['u:' + ru.id] = Math.max(pubLog['u:' + ru.id] || 0, ts);
      const ex = list.find(u => u.id === ru.id);
      if (!ex) {
        list.push({ id: ru.id, username: ru.username || ru.id, pass: ru.pass || '', role: ru.role === 'admin' ? 'admin' : 'user', full: ru.full || '', email: ru.email || '', created: ts || Date.now(), updated: ts || Date.now() });
        changed = true;
      } else if (ts >= (ex.updated || ex.created || 0)) {
        if (ru.username) ex.username = ru.username;
        if (ru.pass) ex.pass = ru.pass;
        ex.role = ru.role === 'admin' ? 'admin' : 'user';
        ex.full = ru.full || ex.full;
        if (ru.email !== undefined) ex.email = ru.email || ex.email;
        ex.updated = ts || Date.now();
        changed = true;
      }
    });
    if (changed) saveJ(K_USERS, list);
    return changed;
  }

  function onMessage(payload) {
    let m = null;
    try { m = JSON.parse(payload && payload.toString ? payload.toString() : String(payload)); } catch (e) { return; }
    if (!m || m.v !== 1) return;
    if (m.from === myClientId()) return;             // ignorer son propre écho
    applyingRemote = true;
    let changed = false;
    try {
      if (m.kind === 'hello') {
        // un appareil vient de se connecter : lui envoyer notre état (rattrapage)
        publishPending();
        publishEnvelope({ kind: 'users', users: exportUsers(), removed: loadJ(K_RM_USERS, []) || [] });
      } else if (m.kind === 'affaire') {
        mergeAffaire(m.item);
        changed = true;
      } else if (m.kind === 'del' && m.id) {
        mergeDel(m.id, m.upd || Date.now());
        changed = true;
      } else if (m.kind === 'users') {
        changed = mergeUsers(m.users, m.removed || []);
      }
    } finally {
      applyingRemote = false;
    }
    lastSyncTs = Date.now();
    saveJ(K_META, { lastSync: lastSyncTs });
    refreshPill();
    if (changed) maybeRerender();
  }

  let rerenderTimer = null;
  function maybeRerender() {
    const busy = (function () {
      const a = document.activeElement;
      if (!a) return false;
      const mEl = document.getElementById('main');
      const inMain = mEl && mEl.contains(a);
      return inMain && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
    })();
    if (busy) {
      // ne pas interrompre la saisie : le re-rendu se fait automatiquement dès que possible
      if (rerenderTimer) clearTimeout(rerenderTimer);
      rerenderTimer = setTimeout(() => { rerenderTimer = null; maybeRerender(); }, 1500);
      return;
    }
    try {
      // rafraîchir l'affaire active si une version plus récente est arrivée
      if (window.P && P && P.id) {
        const it = plist.find(x => x.id === P.id);
        if (it && it.data && (it.upd || 0) > (P.upd || 0)) { P = JSON.parse(JSON.stringify(it.data)); P.upd = it.upd; }
      }
      if (typeof renderList === 'function') renderList();
      if (typeof render === 'function') render();
    } catch (e) {}
  }

  /* ── connexion / déconnexion au canal ── */
  function disconnectEmqx() {
    try { if (client) client.end(true); } catch (e) {}
    client = null;
    syncState = 'off';
    refreshPill();
  }
  function connectEmqx(manual) {
    const cfg = emqxCfg();
    if (!cfg.url) {
      syncState = 'off';
      refreshPill();
      if (manual) toastMsg('⚙️ Configurez d\'abord le canal dans « Synchronisation Temps Réel » (cliquez sur la pastille).');
      return false;
    }
    if (typeof mqtt === 'undefined') {
      if (manual) toastMsg('⚠️ Librairie MQTT absente (assets/js/vendor/mqtt.min.js).');
      return false;
    }
    try { if (client) client.end(true); } catch (e) {}
    client = null;
    syncState = 'connecting';
    refreshPill();
    try {
      client = mqtt.connect(cfg.url, {
        clientId: myClientId(),
        username: cfg.user || undefined,
        password: cfg.pass || undefined,
        clean: true,
        reconnectPeriod: 4000,
        connectTimeout: 8000,
        keepalive: 30,
        resubscribe: true
      });
    } catch (e) {
      syncState = 'local';
      refreshPill();
      if (manual) toastMsg('⛔ Connexion EMQX impossible : ' + ((e && e.message) || e));
      return false;
    }
    client.on('connect', () => {
      syncState = 'online';
      lastSyncTs = Date.now();
      saveJ(K_META, { lastSync: lastSyncTs });
      refreshPill();
      try { client.subscribe(emqxTopic(), { qos: 1 }); } catch (e) {}
      publishEnvelope({ kind: 'hello' });   // se présenter → les autres appareils envoient leur état
      publishPending();                     // pousser nos changements locaux
      dirty = false;
      if (manual) {
        toastMsg('✅ Connecté au canal « ' + emqxTopic() + ' » — synchronisation temps réel active.');
        manual = false;
      }
    });
    client.on('message', (topic, payload) => { try { onMessage(payload); } catch (e) {} });
    client.on('close', () => {
      if (syncState === 'online' || syncState === 'connecting') { syncState = 'local'; refreshPill(); }
    });
    client.on('error', (err) => {
      syncState = 'local';
      refreshPill();
      if (manual) { toastMsg('⛔ Échec de la connexion EMQX : ' + ((err && err.message) || err)); manual = false; }
    });
    return true;
  }

  function testEmqx(cfg) {
    return new Promise((resolve, reject) => {
      if (typeof mqtt === 'undefined') { reject(new Error('librairie MQTT absente')); return; }
      let done = false;
      let c = null;
      const finish = (ok, err) => {
        if (done) return;
        done = true;
        try { if (c) c.end(true); } catch (e) {}
        if (ok) resolve(); else reject(err || new Error('connexion refusée'));
      };
      try {
        c = mqtt.connect(cfg.url, {
          clientId: (cfg.clientId || 'ttamtbt') + '-test-' + Math.random().toString(36).slice(2, 6),
          username: cfg.user || undefined,
          password: cfg.pass || undefined,
          clean: true, reconnectPeriod: 0, connectTimeout: 3500, keepalive: 20
        });
      } catch (e) { finish(false, e); return; }
      c.on('connect', () => finish(true));
      c.on('error', (e) => finish(false, e));
      c.on('close', () => finish(false, new Error('connexion fermée — vérifiez l\'URL WSS et les identifiants')));
      setTimeout(() => finish(false, new Error('délai dépassé — vérifiez l\'URL WSS et les identifiants')), 4500);
    });
  }

  function syncNow(manual) {
    const cfg = emqxCfg();
    if (!cfg.url) {
      refreshPill();
      if (manual) toastMsg('⚙️ Configurez d\'abord le canal EMQX dans « Administration & Consolidation ».');
      return false;
    }
    if (!navigator.onLine) {
      refreshPill();
      if (manual) toastMsg('🔴 Hors-ligne : vos données restent sauvegardées localement.');
      return false;
    }
    if (!client || syncState !== 'online') {
      connectEmqx(!!manual);
      return true;
    }
    publishEnvelope({ kind: 'hello' });   // demander l'état des autres appareils (rattrapage)
    publishPending();
    lastSyncTs = Date.now();
    saveJ(K_META, { lastSync: lastSyncTs });
    dirty = false;
    refreshPill();
    if (manual) toastMsg('✅ Synchronisation temps réel active sur le canal « ' + emqxTopic() + ' ».');
    return true;
  }

  function markDirty() {
    if (applyingRemote) return;
    dirty = true;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      dirty = false;
      if (!emqxCfg().url || !navigator.onLine) return;
      if (!client || syncState !== 'online') { connectEmqx(false); return; }
      publishPending();
    }, 900);
    refreshPill();
  }

  /* ── tombstones : suppressions synchronisées ── */
  function noteDeleted(id) {
    if (!id) return;
    const rm = loadJ(K_RM, []) || [];
    rm.push({ id, upd: Date.now() });
    saveJ(K_RM, rm.slice(-500));
    cacheRow({ id, deleted: true });
    dirty = true;
    markDirty();
  }
  function noteRemovedUser(id) {
    if (!id) return;
    const rm = loadJ(K_RM_USERS, []) || [];
    if (rm.indexOf(id) < 0) { rm.push(id); saveJ(K_RM_USERS, rm.slice(-200)); }
    markDirty();
  }

  /* ─────────────────── statistiques d'affaire (consolidation) ─────────────────── */
  function affaireStats(d) {
    const out = { ht: 0, ttc: 0, supports: 0, poteaux: 0, pylones: 0, massif: 0, poidsT: 0, menuKg: 0 };
    try {
      const ev0 = (typeof computeEvalForAffaire === 'function') ? computeEvalForAffaire(d) : null;
      if (ev0) {
        out.ttc = num2(ev0.globalTtc != null ? ev0.globalTtc : ev0.worksTtc);
        out.ht = ev0.ht != null ? num2(ev0.ht) : num2(out.ttc / (1 + num2((d && d.tva != null ? d.tva : 20)) / 100));
      }
    } catch (e) {}
    try { if (typeof countTotalPiqSupports === 'function') out.supports = countTotalPiqSupports(d) || 0; } catch (e) {}
    try {
      const ev = (typeof ensureEvalState === 'function') ? ensureEvalState(d) : (d && d.evalTrx);
      if (ev && typeof evalBetonCompute === 'function') {
        const b = evalBetonCompute(ev, (typeof getSheetDb === 'function' ? getSheetDb('piq') : null));
        out.massif = b.massif; out.poidsT = b.pylone; out.menuKg = b.menuiserie;
      }
      if (ev && Array.isArray(ev.carnets)) {
        ev.carnets.forEach(c => {
          Object.values(c.tabs || {}).forEach(tb => {
            ((tb && tb.rows) || []).forEach(r => {
              const fam = String(r.family || '');
              const sup = String((r.slots && r.slots.sup1 && r.slots.sup1.key) || '');
              if (fam === 'PYL' || sup.indexOf('PYL:') === 0) out.pylones++;
              else if (fam === 'BA' || fam === 'BOIS' || /^0[24]-02-/.test(sup.replace('CODE:', ''))) out.poteaux++;
            });
          });
        });
      }
    } catch (e) {}
    return out;
  }
  function num2(x) { const n = Number(x); return isFinite(n) ? n : 0; }
  function r2n(x) { return Math.round(num2(x) * 100) / 100; }

  function consolidationRows() {
    const cache = (loadJ(K_CACHE, { rows: {} }) || {}).rows || {};
    const byId = {};
    (Array.isArray(plist) ? plist : []).forEach(x => {
      if (!x || !x.id) return;
      byId[x.id] = { id: x.id, owner: x.owner || 'admin', name: x.name, upd: x.upd || 0, data: x.data || {}, src: 'local' };
    });
    Object.values(cache).forEach(r => {
      if (!r || !r.id || r.deleted) return;
      const ts = Date.parse(r.updated_at) || 0;
      const cur = byId[r.id];
      if (!cur || ts > cur.upd) byId[r.id] = { id: r.id, owner: r.owner_id || 'admin', name: r.name, upd: ts, data: r.payload || {}, src: 'cloud' };
    });
    return Object.values(byId).map(x => {
      const info = x.data.info || {};
      return {
        id: x.id,
        owner: x.owner,
        ownerName: ownerName(x.owner),
        num: info.num || info.refAffaire || '',
        objet: info.objet || x.name || '',
        statut: info.statut || 'En étude',
        upd: x.upd,
        src: x.src,
        st: affaireStats(x.data)
      };
    });
  }

  function exportConsolidation(rows) {
    const head = ['N° Demande', 'Ouvrage', 'Utilisateur', 'Statut', 'Date MAJ', 'Source', 'HT (DH)', 'TTC (DH)', 'Supports', 'Poteaux', 'Pylônes', 'Massif (m³)', 'Poids métallique (T)', 'M.M.G. (Kg)'];
    const aoa = [head];
    rows.forEach(r => {
      aoa.push([
        r.num, r.objet, r.ownerName, r.statut,
        r.upd ? new Date(r.upd).toLocaleDateString('fr-FR') : '',
        r.src === 'cloud' ? 'Cloud' : 'Local',
        r2n(r.st.ht), r2n(r.st.ttc), r.st.supports, r.st.poteaux, r.st.pylones,
        r2n(r.st.massif), r2n(r.st.poidsT), r2n(r.st.menuKg)
      ]);
    });
    const tot = rows.reduce((a, r) => {
      a.ht += r.st.ht; a.ttc += r.st.ttc; a.sup += r.st.supports; a.pot += r.st.poteaux;
      a.pyl += r.st.pylones; a.mas += r.st.massif; a.poi += r.st.poidsT; a.men += r.st.menuKg;
      return a;
    }, { ht: 0, ttc: 0, sup: 0, pot: 0, pyl: 0, mas: 0, poi: 0, men: 0 });
    aoa.push(['TOTAL', rows.length + ' affaire(s)', '', '', '', '', r2n(tot.ht), r2n(tot.ttc), tot.sup, tot.pot, tot.pyl, r2n(tot.mas), r2n(tot.poi), r2n(tot.men)]);
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (typeof XLSX !== 'undefined') {
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'Consolidation');
        XLSX.writeFile(wb, 'Consolidation_' + stamp + '.xlsx');
        toastMsg('📥 Consolidation exportée (Excel).');
        return;
      }
    } catch (e) {}
    try {
      const csv = '\uFEFF' + aoa.map(l => l.map(c => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      a.download = 'Consolidation_' + stamp + '.csv';
      a.click();
      toastMsg('📥 Consolidation exportée (CSV).');
    } catch (e) {
      toastMsg('⚠️ Export impossible : ' + e.message);
    }
  }

  /* ═══════════════════ PANNEAU ADMINISTRATION & CONSOLIDATION ═══════════════════ */


  let admEdit = null; // { uid, mode: 'name'|'pass'|'role' }
  let admFilter = { user: '', statut: '', from: '', to: '' };

  window.paneAdmin = function (el) {
    if (!el) return;
    if (!isAdmin()) {
      el.innerHTML = '<div class="adm-wrap"><div class="adm-card"><h3>⛔ Accès réservé</h3><p class="note">L\'espace « Administration & Consolidation » est réservé au compte Administrateur.</p></div></div>';
      return;
    }
    const users = ensureUsers();
    const me = currentUser();
    const cfg = emqxCfg();
    const meta = loadJ(K_META, {});

    // ── lignes de consolidation (filtrées) ──
    let rows = consolidationRows();
    const statutSet = Array.from(new Set(rows.map(r => r.statut))).sort();
    const ownerSet = Array.from(new Set(rows.map(r => r.ownerName))).sort();
    if (admFilter.user) rows = rows.filter(r => r.ownerName === admFilter.user);
    if (admFilter.statut) rows = rows.filter(r => r.statut === admFilter.statut);
    if (admFilter.from) rows = rows.filter(r => r.upd && new Date(r.upd).toISOString().slice(0, 10) >= admFilter.from);
    if (admFilter.to) rows = rows.filter(r => r.upd && new Date(r.upd).toISOString().slice(0, 10) <= admFilter.to);
    rows.sort((a, b) => (b.upd || 0) - (a.upd || 0));
    const tot = rows.reduce((a, r) => {
      a.ht += r.st.ht; a.ttc += r.st.ttc; a.sup += r.st.supports; a.pot += r.st.poteaux;
      a.pyl += r.st.pylones; a.mas += r.st.massif; a.poi += r.st.poidsT; a.men += r.st.menuKg;
      return a;
    }, { ht: 0, ttc: 0, sup: 0, pot: 0, pyl: 0, mas: 0, poi: 0, men: 0 });

    const editRowHtml = (u) => {
      if (!admEdit || admEdit.uid !== u.id) return '';
      if (admEdit.mode === 'name') {
        return `<tr class="adm-edit-row"><td colspan="6">
          <div class="adm-edit-strip">Nouveau nom complet :
            <input id="admEditVal" class="mu-inp" style="width:220px" value="${h(u.full || '')}">
            <button class="btn ok sm" id="admEditSave">💾 Enregistrer</button>
            <button class="btn sm" id="admEditCancel">Annuler</button>
          </div></td></tr>`;
      }
      if (admEdit.mode === 'mail') {
        return `<tr class="adm-edit-row"><td colspan="6">
          <div class="adm-edit-strip">Gmail (récupération du mot de passe) pour <b>${h(u.username)}</b> :
            <input id="admEditVal" class="mu-inp" style="width:230px" type="email" value="${h(u.email || '')}" placeholder="ex. nom@gmail.com">
            <button class="btn ok sm" id="admEditSave">💾 Enregistrer</button>
            <button class="btn sm" id="admEditCancel">Annuler</button>
          </div></td></tr>`;
      }
      if (admEdit.mode === 'pass') {
        return `<tr class="adm-edit-row"><td colspan="6">
          <div class="adm-edit-strip">Nouveau mot de passe pour <b>${h(u.username)}</b> :
            <input id="admEditVal" class="mu-inp" style="width:180px" type="text" placeholder="nouveau mot de passe">
            <button class="btn ok sm" id="admEditSave">🔑 Réinitialiser</button>
            <button class="btn sm" id="admEditCancel">Annuler</button>
          </div></td></tr>`;
      }
      return '';
    };

    el.innerHTML = `
    <div class="adm-wrap">
      <div class="adm-card">
        <h3 class="adm-h">🛠️ Administration &amp; Consolidation</h3>
        <p class="note" style="margin:2px 0 0">Connecté en tant que : <b>${h(me.full || me.username)}</b> (Administrateur) · Session locale permanente jusqu'à déconnexion.</p>
      </div>

      <div class="adm-card">
        <h4 class="adm-h2">🔒 Filtrage des affaires par utilisateur</h4>
        <label style="display:flex;align-items:center;gap:9px;cursor:pointer;font-weight:700">
          <input type="checkbox" id="admCloisonChk" ${cloisonEnabled() ? 'checked' : ''}>
          Filtrer automatiquement la vue par utilisateur (chaque compte ne voit que ses affaires)
        </label>
        <p class="note" style="margin:6px 0 0">Décochez pour <b>désactiver ce filtre</b> : tous les comptes verront, ouvriront et importeront toutes les affaires sans restriction de droits.</p>
      </div>

      <div class="adm-card">
        <h4 class="adm-h2">👥 Gestion des utilisateurs</h4>
        <div class="adm-newuser">
          <input id="admNewUser" class="mu-inp" placeholder="Nom d'utilisateur" style="width:170px">
          <input id="admNewFull" class="mu-inp" placeholder="Nom complet" style="width:180px">
          <input id="admNewMail" class="mu-inp" placeholder="Gmail (récupération mdp)" style="width:200px">
          <select id="admNewRole" class="mu-inp" style="width:150px">
            <option value="user">Utilisateur (Préparateur)</option>
            <option value="admin">Administrateur</option>
          </select>
          <input id="admNewPass" class="mu-inp" placeholder="Mot de passe" style="width:150px">
          <button class="btn pri sm" id="admCreateUser">➕ Créer le compte</button>
          <span id="admUserMsg" class="adm-msg"></span>
        </div>
        <div class="tw" style="margin-top:8px"><table class="db-table">
          <thead><tr><th>Nom d'utilisateur</th><th>Nom complet</th><th>Gmail (récupération)</th><th style="width:170px">Rôle</th><th style="width:120px">Créé le</th><th style="width:420px">Actions</th></tr></thead>
          <tbody>
            ${users.map(u => `
              <tr>
                <td><b>${h(u.username)}</b>${u.id === me.id ? ' <span class="adm-badge">vous</span>' : ''}</td>
                <td>${h(u.full || '—')}</td>
                <td>${h(u.email || '—')}</td>
                <td>${u.role === 'admin' ? '🛡️ Administrateur' : '👷 Utilisateur'}</td>
                <td>${u.created ? new Date(u.created).toLocaleDateString('fr-FR') : '—'}</td>
                <td>
                  <button class="btn sm" data-act="name" data-uid="${h(u.id)}">✏️ Nom</button>
                  <button class="btn sm" data-act="mail" data-uid="${h(u.id)}">📧 Gmail</button>
                  <button class="btn sm" data-act="role" data-uid="${h(u.id)}" title="Basculer le rôle">🔁 Rôle</button>
                  <button class="btn sm" data-act="pass" data-uid="${h(u.id)}">🔑 Mot de passe</button>
                  ${u.id === me.id ? '' : `<button class="btn sm danger" data-act="del" data-uid="${h(u.id)}">🗑️ Supprimer</button>`}
                </td>
              </tr>
              ${editRowHtml(u)}
            `).join('')}
          </tbody>
        </table></div>
        <div class="adm-newuser" style="margin-top:10px">
          <b style="font-size:12.5px">🔑 Mon mot de passe :</b>
          <input id="admMyOld" class="mu-inp" type="password" placeholder="mot de passe actuel" style="width:170px">
          <input id="admMyNew" class="mu-inp" type="password" placeholder="nouveau mot de passe" style="width:170px">
          <button class="btn sm" id="admChangeMyPass">Changer mon mot de passe</button>
          <span id="admMyMsg" class="adm-msg"></span>
        </div>
      </div>

      <div class="adm-card">
        <h4 class="adm-h2">⚡ Synchronisation temps réel — EMQX Cloud (WSS)</h4>
        <div class="adm-newuser">
          <button class="btn pri sm" id="admSyncOpen">⚙️ Synchronisation Temps Réel</button>
          <span id="admSyncSt" class="adm-msg">${pillInfo().html}</span>
        </div>
        <p class="note" style="margin:6px 2px">Canal actuel : <b>${h(cfg.topic || DEFAULT_TOPIC)}</b> · Identifiant appareil : <b>${h(myClientId())}</b> · Dernière synchro : <b>${meta.lastSync ? new Date(meta.lastSync).toLocaleString('fr-FR') : 'jamais'}</b>. La configuration (canal + serveur) se règle dans la fenêtre « Synchronisation Temps Réel » — également accessible en cliquant sur la pastille d'état en haut. Hors-ligne, tout reste sauvegardé localement (LocalStorage).</p>
      </div>

      <div class="adm-card">
        <h4 class="adm-h2">📊 Consolidation globale — toutes les affaires (${rows.length})</h4>
        <div class="adm-newuser">
          <select id="admFUser" class="mu-inp" style="width:180px">
            <option value="">Tous les utilisateurs</option>
            ${ownerSet.map(o => `<option value="${h(o)}" ${admFilter.user === o ? 'selected' : ''}>${h(o)}</option>`).join('')}
          </select>
          <select id="admFStatut" class="mu-inp" style="width:150px">
            <option value="">Tous les statuts</option>
            ${statutSet.map(s => `<option value="${h(s)}" ${admFilter.statut === s ? 'selected' : ''}>${h(s)}</option>`).join('')}
          </select>
          <label style="font-size:11.5px;font-weight:700">Du <input id="admFFrom" type="date" class="mu-inp" style="width:145px" value="${h(admFilter.from)}"></label>
          <label style="font-size:11.5px;font-weight:700">au <input id="admFTo" type="date" class="mu-inp" style="width:145px" value="${h(admFilter.to)}"></label>
          <button class="btn sm" id="admFReset">✖️ Réinitialiser les filtres</button>
          <button class="btn pri sm" id="admExport">📥 Exporter la consolidation</button>
        </div>
        <div class="tw" style="margin-top:8px;max-height:52vh"><table class="db-table">
          <thead><tr>
            <th>N° Demande</th><th>Ouvrage</th><th>Utilisateur</th><th style="width:95px">Statut</th>
            <th style="width:85px">MAJ</th><th style="width:100px">HT (DH)</th><th style="width:110px">TTC (DH)</th>
            <th style="width:75px">Supports</th><th style="width:65px">Poteaux</th><th style="width:65px">Pylônes</th>
            <th style="width:85px">Massif m³</th><th style="width:90px">Poids mét. T</th><th style="width:85px">M.M.G. Kg</th>
          </tr></thead>
          <tbody>
            ${rows.map(r => `<tr>
              <td><b>${h(r.num || '—')}</b></td>
              <td>${h(String(r.objet || '').slice(0, 60))}</td>
              <td>${h(r.ownerName)}</td>
              <td>${h(r.statut)}</td>
              <td>${r.upd ? new Date(r.upd).toLocaleDateString('fr-FR') : '—'}</td>
              <td>${r2n(r.st.ht).toLocaleString('fr-FR')}</td>
              <td>${r2n(r.st.ttc).toLocaleString('fr-FR')}</td>
              <td>${r.st.supports}</td>
              <td>${r.st.poteaux}</td>
              <td>${r.st.pylones}</td>
              <td>${r2n(r.st.massif)}</td>
              <td>${r2n(r.st.poidsT)}</td>
              <td>${r2n(r.st.menuKg)}</td>
            </tr>`).join('')}
            <tr class="adm-total-row">
              <td colspan="5"><b>TOTAL (${rows.length} affaire(s))</b></td>
              <td><b>${r2n(tot.ht).toLocaleString('fr-FR')}</b></td>
              <td><b>${r2n(tot.ttc).toLocaleString('fr-FR')}</b></td>
              <td><b>${tot.sup}</b></td><td><b>${tot.pot}</b></td><td><b>${tot.pyl}</b></td>
              <td><b>${r2n(tot.mas)}</b></td><td><b>${r2n(tot.poi)}</b></td><td><b>${r2n(tot.men)}</b></td>
            </tr>
          </tbody>
        </table></div>
        <p class="note" style="margin:6px 2px">La consolidation regroupe les affaires locales de ce PC et les affaires synchronisées via le canal EMQX (colonne MAJ = dernière modification). Export Excel/CSV disponible.</p>
      </div>
    </div>`;

    /* ── câblage ── */
    const cloChk = el.querySelector('#admCloisonChk');
    if (cloChk) cloChk.onchange = () => {
      setCloison(cloChk.checked);
      toast(cloChk.checked ? '🔒 Filtrage par utilisateur activé' : '🌐 Filtrage par utilisateur désactivé : toutes les affaires sont visibles pour tous');
    };
    const q = (s) => el.querySelector(s);
    const msg = (id, t, ok) => {
      const e = q(id);
      if (e) { e.textContent = t; e.style.color = ok ? '#0d7a5b' : '#b45309'; }
    };

    // création de compte
    const createUser = () => {
      const un = (q('#admNewUser').value || '').trim();
      const full = (q('#admNewFull').value || '').trim();
      const mail = (q('#admNewMail').value || '').trim();
      const role = q('#admNewRole').value === 'admin' ? 'admin' : 'user';
      const pw = q('#admNewPass').value || '';
      if (!un) { msg('#admUserMsg', '⚠️ Nom d\'utilisateur requis.', false); return; }
      if (String(pw).length < 4) { msg('#admUserMsg', '⚠️ Mot de passe (4 caractères min.).', false); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { msg('#admUserMsg', '⚠️ Gmail requis (ex. nom@gmail.com) — sert à récupérer le mot de passe.', false); return; }
      if (findUser(un)) { msg('#admUserMsg', '⛔ Ce nom d\'utilisateur existe déjà.', false); return; }
      const list = ensureUsers();
      list.push({ id: 'u_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), username: un, pass: hashPw(un, pw), role, full, email: mail, created: Date.now(), updated: Date.now() });
      saveJ(K_USERS, list);
      markDirty();
      toastMsg('✅ Compte « ' + un + ' » créé.');
      window.paneAdmin(el);
    };
    if (q('#admCreateUser')) q('#admCreateUser').onclick = createUser;

    // actions par utilisateur
    el.querySelectorAll('[data-act]').forEach(b => {
      b.onclick = () => {
        const uid = b.dataset.uid;
        const act = b.dataset.act;
        const list = ensureUsers();
        const u = list.find(x => x.id === uid);
        if (!u) return;
        if (act === 'name') { admEdit = { uid, mode: 'name' }; window.paneAdmin(el); return; }
        if (act === 'mail') { admEdit = { uid, mode: 'mail' }; window.paneAdmin(el); return; }
        if (act === 'pass') { admEdit = { uid, mode: 'pass' }; window.paneAdmin(el); return; }
        if (act === 'role') {
          if (u.id === me.id && u.role === 'admin') {
            const nbAdmin = list.filter(x => x.role === 'admin').length;
            if (nbAdmin <= 1) { toastMsg('⛔ Impossible : au moins un administrateur est requis.'); return; }
          }
          u.role = u.role === 'admin' ? 'user' : 'admin';
          u.updated = Date.now();
          saveJ(K_USERS, list);
          markDirty();
          toastMsg('🔁 Rôle de « ' + u.username + ' » : ' + (u.role === 'admin' ? 'Administrateur' : 'Utilisateur'));
          window.paneAdmin(el);
          if (typeof render === 'function') render();
          return;
        }
        if (act === 'del') {
          if (b.dataset.arm) {
            const idx = list.findIndex(x => x.id === uid);
            if (idx >= 0) list.splice(idx, 1);
            saveJ(K_USERS, list);
            noteRemovedUser(uid);
            markDirty();
            toastMsg('🗑️ Compte supprimé.');
            window.paneAdmin(el);
            return;
          }
          b.dataset.arm = '1';
          b.textContent = 'Confirmer ?';
          setTimeout(() => { b.dataset.arm = ''; b.textContent = '🗑️ Supprimer'; }, 3000);
        }
      };
    });
    if (q('#admEditSave')) {
      q('#admEditSave').onclick = () => {
        const list = ensureUsers();
        const u = list.find(x => x.id === admEdit.uid);
        const val = (q('#admEditVal').value || '').trim();
        if (u && val) {
          if (admEdit.mode === 'name') { u.full = val; u.updated = Date.now(); toastMsg('✅ Nom modifié.'); }
          else if (admEdit.mode === 'mail') {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) { toastMsg('⚠️ Gmail invalide (ex. nom@gmail.com).'); return; }
            u.email = val; u.updated = Date.now(); toastMsg('✅ Gmail enregistré pour la récupération du mot de passe.');
          }
          else if (admEdit.mode === 'pass') { u.pass = hashPw(u.username, val); u.updated = Date.now(); toastMsg('🔑 Mot de passe réinitialisé.'); }
          saveJ(K_USERS, list);
          markDirty();
        }
        admEdit = null;
        window.paneAdmin(el);
      };
    }
    if (q('#admEditCancel')) q('#admEditCancel').onclick = () => { admEdit = null; window.paneAdmin(el); };

    // mon mot de passe
    if (q('#admChangeMyPass')) {
      q('#admChangeMyPass').onclick = () => {
        const oldP = q('#admMyOld').value || '';
        const newP = q('#admMyNew').value || '';
        if (me.pass !== hashPw(me.username, oldP)) { msg('#admMyMsg', '⛔ Mot de passe actuel incorrect.', false); return; }
        if (String(newP).length < 4) { msg('#admMyMsg', '⚠️ Nouveau mot de passe (4 caractères min.).', false); return; }
        const list = ensureUsers();
        const u = list.find(x => x.id === me.id);
        u.pass = hashPw(u.username, newP);
        u.updated = Date.now();
        saveJ(K_USERS, list);
        markDirty();
        msg('#admMyMsg', '✅ Mot de passe changé.', true);
        q('#admMyOld').value = ''; q('#admMyNew').value = '';
      };
    }

    // synchronisation temps réel (modale)
    if (q('#admSyncOpen')) q('#admSyncOpen').onclick = () => openSyncModal();

    // filtres consolidation
    const updFilter = () => {
      admFilter.user = q('#admFUser').value;
      admFilter.statut = q('#admFStatut').value;
      admFilter.from = q('#admFFrom').value;
      admFilter.to = q('#admFTo').value;
      window.paneAdmin(el);
    };
    if (q('#admFUser')) q('#admFUser').onchange = updFilter;
    if (q('#admFStatut')) q('#admFStatut').onchange = updFilter;
    if (q('#admFFrom')) q('#admFFrom').onchange = updFilter;
    if (q('#admFTo')) q('#admFTo').onchange = updFilter;
    if (q('#admFReset')) {
      q('#admFReset').onclick = () => {
        admFilter = { user: '', statut: '', from: '', to: '' };
        window.paneAdmin(el);
      };
    }
    if (q('#admExport')) {
      q('#admExport').onclick = () => exportConsolidation(rows);
    }
  };

  /* ─────────────────────────── initialisation ─────────────────────────── */
  function wireGlobalEvents() {
    document.addEventListener('click', (e) => {
      let t = null;
      try { t = e.target.closest ? e.target.closest('#btnLogout') : null; } catch (err) {}
      if (t) { logout(); return; }
      try { t = e.target.closest ? e.target.closest('#btnSyncNow') : null; } catch (err) {}
      if (t) { syncNow(true); return; }
      try { t = e.target.closest ? e.target.closest('#btnAdminPanel') : null; } catch (err) {}
      if (t) {
        if (isAdmin()) {
          try { tab = 'admin'; } catch (err) {}
          try { if (typeof render === 'function') render(); } catch (err) {}
        }
        return;
      }
    });
    window.addEventListener('online', () => {
      refreshPill();
      if (emqxCfg().url) connectEmqx(false);
    });
    window.addEventListener('offline', () => { refreshPill(); });
    // contrôle périodique : synchronisation dès qu'une modification est en attente
    setInterval(() => {
      const c0 = emqxCfg();
      if (c0.url && navigator.onLine && (!client || syncState !== 'online') && syncState !== 'connecting') connectEmqx(false);
      refreshPill();
    }, 45000);
  }

  function initAfterLoad() {
    ensureUsers();
    // Migration : les affaires créées sans propriétaire reviennent à l'Administrateur
    let changed = false;
    if (Array.isArray(plist)) {
      plist.forEach(x => {
        if (!x.owner) { x.owner = 'admin'; changed = true; }
      });
    }
    if (changed) { try { if (typeof saveStorage === 'function') saveStorage(); } catch (e) {} }
    wireGlobalEvents();
    const u = currentUser();
    if (u) {
      hideLogin();
      applyChrome();
    } else {
      showLogin();
    }
    refreshPill();
    if (emqxCfg().url && navigator.onLine) setTimeout(() => { try { connectEmqx(false); } catch (e) {} }, 500);
  }

  /* ─────────────────────────── exports internes ─────────────────────────── */
  window.MU = {
    initAfterLoad,
    currentUser,
    currentUserId,
    currentUserName,
    isAdmin,
    cloisonEnabled,
    setCloison,
    filterPlist,
    topUserHtml,
    applyChrome,
    showLogin,
    hideLogin,
    login,
    logout,
    markDirty,
    syncNow,
    refreshPill,
    consolidationRows,
    affaireStats,
    emqxCfg,
    connectEmqx,
    testEmqx,
    noteDeleted,
    noteRemovedUser,
    openSyncModal,
    closeSyncModal
  };
  window.muTopUserHtml = topUserHtml;
})();
