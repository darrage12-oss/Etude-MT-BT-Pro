/* ════════════════════════════════════════════════════════════════════════
   ÉTUDES LIGNES MT-BT · MODULE PV (Procès-Verbaux)
   - PV DE PIQUETAGE  ·  PV DE RECOLEMENT
   - Numéro de demande repris automatiquement des données de l'affaire
     (P.info.demande, sinon n° d'affaire) — les 2 PV
   - PV de piquetage aligné sur le PV de récolement : Demande N° + OBJET +
     MEMBRES PRESENTS (M. + signataires numérotés) + tableau de signatures
   - Signataires dynamiques : ajouter / supprimer
   - Ajouter / Modifier / Aperçu / Imprimer (Logo SRM) / Supprimer
   Chaque PV est rattaché à l'affaire courante (P.pv) et sauvegardé dans le
   LocalStorage avec le reste du dossier (Offline-First, synchro Cloud incluse).
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const LOGO = 'assets/img/logo-srm.jpg';

  /* ─────────────────────────── utilitaires ─────────────────────────── */
  function h(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function frDate(iso) {
    if (!iso) return '';
    const p = String(iso).slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : String(iso);
  }
  function pvErr(msg) {
    try { if (typeof toast === 'function') { toast(msg); return; } } catch (e) {}
    try { console.log('[PV]', msg); } catch (e) {}
  }
  /* N° de demande : priorité à la saisie du PV, sinon repris de l'affaire */
  function affDemande() {
    const info = (window.P && P.info) || {};
    return info.demande || info.num || info.refAffaire || '';
  }
  function resolveDemande(f) {
    const v = f && f.demande != null ? String(f.demande).trim() : '';
    return v || affDemande();
  }

  /* ─────────────────────────── données ─────────────────────────── */
  function pvStore() {
    if (!window.P) return null;
    if (!P.pv || typeof P.pv !== 'object') P.pv = {};
    if (!Array.isArray(P.pv.piquetage)) P.pv.piquetage = [];
    if (!Array.isArray(P.pv.recolement)) P.pv.recolement = [];
    return P.pv;
  }
  function savePv() {
    try { if (typeof touch === 'function') touch(); else if (typeof saveStorage === 'function') saveStorage(); } catch (e) {}
  }

  const DEF_SIGNS_PIQ = () => ([
    { nom: '', qualite: 'Représentant de la Commune' },
    { nom: 'DARRAGE Ayoub', qualite: 'Représentant SRM-TTA/Dp Ouazzane' },
    { nom: '', qualite: 'Représentant du conseil provincial Ouazzane' },
    { nom: '', qualite: 'Représentant Entreprise HS INFRA' }
  ]);
  const DEF_SIGNS_REC = () => ([
    { nom: '', qualite: 'Représentant de la Commune' },
    { nom: '', qualite: 'Représentant du conseil provincial Ouazzane' },
    { nom: 'DARRAGE Ayoub', qualite: 'Représentant SRM-TTA/Dp Ouazzane' },
    { nom: 'HS INFRA', qualite: 'Représentant Entreprise HS INFRA' }
  ]);
  const OBJET_PIQ_DEF = "Déviation du réseau électrique Basse Tension (BT) situé sur l'artère principale de la ville d'Ouezzane (à proximité de la Commune), relevant de la Commune Territoriale Ouezzane, Province de Ouezzane.";
  const DECL_PIQ_DEF = "Contradictoirement et d'un commun accord à l'examen du tracé et à " + OBJET_PIQ_DEF;
  const DEF_PIQ = () => ({
    demande: affDemande(),
    objet: ((window.P && P.info && P.info.objet) || '').trim() || OBJET_PIQ_DEF,
    decl: DECL_PIQ_DEF,
    date_op: todayISO(),
    obs: "Au cours de cette opération, aucune remarque défavorable n'a été soulevée par la commission et par conséquent SRM-TTA est autorisé à implanter les supports et faire passer les câbles pour alimenter en énergie électrique le Projet sus-cité.",
    fait_ville: 'Ouezzane',
    fait_date: todayISO(),
    plan: '',
    signs: DEF_SIGNS_PIQ()
  });
  const DEF_REC = () => ({
    ville: 'Ouezzane',
    date_pv: todayISO(),
    demande: affDemande(),
    objet: (window.P && P.info && P.info.objet) || '',
    entreprise: 'HS INFRA',
    date_decl: '',
    date_sortie: todayISO(),
    constat: 'les travaux sont réalisés conformément aux plans de piquetage approuvés par SRM-TTA',
    signs: DEF_SIGNS_REC()
  });

  /* Migration des anciens PV (champs sig1-4 / m1-4-q1-4) → signataires */
  function normalizeF(type, f) {
    if (!f || typeof f !== 'object') f = type === 'piq' ? DEF_PIQ() : DEF_REC();
    if (!Array.isArray(f.signs)) {
      if (type === 'piq' && (f.sig1 || f.sig2 || f.sig3 || f.sig4)) {
        f.signs = [
          { nom: f.sig1 || 'SRM-TTA', qualite: '' },
          { nom: f.sig2 || '', qualite: '' },
          { nom: f.sig3 || '', qualite: '' },
          { nom: f.sig4 || '', qualite: '' }
        ];
      } else if (type !== 'piq' && (f.m1 !== undefined || f.q1 !== undefined)) {
        f.signs = [
          { nom: f.m1 || '', qualite: f.q1 || 'Représentant de la Commune' },
          { nom: f.m2 || '', qualite: f.q2 || 'Représentant du conseil provincial Ouazzane' },
          { nom: f.m3 || 'DARRAGE Ayoub', qualite: f.q3 || 'Représentant SRM-TTA/Dp Ouazzane' },
          { nom: f.m4 || '', qualite: f.q4 || 'Représentant Entreprise' }
        ];
      } else {
        f.signs = type === 'piq' ? DEF_SIGNS_PIQ() : DEF_SIGNS_REC();
      }
      ['sig1', 'sig2', 'sig3', 'sig4', 'm1', 'm2', 'm3', 'm4', 'q1', 'q2', 'q3', 'q4'].forEach(k => { delete f[k]; });
    }
    if (type === 'piq' && (f.decl === undefined || f.decl === null)) {
      const oldObjet = f.objet != null ? String(f.objet).trim() : '';
      f.decl = oldObjet || DECL_PIQ_DEF;
      f.objet = ((window.P && P.info && P.info.objet) || '').trim() || OBJET_PIQ_DEF;
    }
    if (type === 'piq') ['rep1', 'monsieur', 'qualite'].forEach(k => { delete f[k]; });
    if (f.demande === undefined || f.demande === null) f.demande = affDemande();
    return f;
  }

  /* ─────────────────────────── feuilles A4 (rendu) ─────────────────────────── */
  function sheetLogo() {
    return `<img class="pv-logo" src="${LOGO}" alt="Logo SRM-TTA">`;
  }
  function sigListHtml(signs, withM) {
    return `<div class="pv-mems">` + signs.map((s, i) =>
      `<p class="pv-mem"><b>${i + 1}-</b> ${withM ? 'M. ' : ''}<span class="pv-dots">${h(s.nom)}</span> : ${h(s.qualite)}</p>`
    ).join('') + `</div>`;
  }
  function sigTableHtml(signs) {
    const n = Math.max(1, signs.length);
    let head = '', cells = '';
    for (let i = 1; i <= n; i++) { head += `<th>${i}</th>`; cells += '<td></td>'; }
    return `<table class="pv-sig"><tr>${head}</tr><tr>${cells}</tr></table>`;
  }
  function sheetPiq(f) {
    const d = resolveDemande(f);
    return `
    <div class="pv-sheet">
      ${sheetLogo()}
      <h1 class="pv-title"><u>PV de piquetage</u></h1>
      <p class="pv-p"><u><b>Demande N° :</b></u> <b>${h(d)}</b></p>
      <p class="pv-p"><u><b>OBJET</b></u> : <b>${h(f.objet)}</b></p>
      <p class="pv-p"><u><b>MEMBRES PRESENTS:</b></u></p>
      ${sigListHtml(f.signs || [], true)}
      <p class="pv-p">Déclarent avoir procédé le <b>${h(frDate(f.date_op))}</b>. ${h(f.decl)}</p>
      <p class="pv-p">${h(f.obs)}</p>
      <p class="pv-p">-: Plan</p>
      ${f.plan ? `<div class="pv-plan"><img src="${h(f.plan)}" alt="Plan"></div>` : '<div class="pv-plan-empty"></div>'}
      <p class="pv-p pv-right"><u><b>Fait à ${h(f.fait_ville)}, le : ${h(frDate(f.fait_date))}</b></u></p>
      ${sigTableHtml(f.signs || [])}
    </div>`;
  }
  function sheetRec(f) {
    const d = resolveDemande(f);
    return `
    <div class="pv-sheet">
      ${sheetLogo()}
      <p class="pv-p pv-right"><b>${h(f.ville)} le : ${h(frDate(f.date_pv))}</b></p>
      <h1 class="pv-title"><u>Procès-Verbal de Récolement des travaux</u></h1>
      <p class="pv-p"><u><b>Demande N° :</b></u> <b>${h(d)}</b></p>
      <p class="pv-p"><u><b>OBJET</b></u> : <b>${h(f.objet)}</b></p>
      <p class="pv-p"><u><b>MEMBRES PRESENTS:</b></u></p>
      ${sigListHtml(f.signs || [], true)}
      <p class="pv-p pv-indent">Suite à la déclaration de fin travaux émanant par l'entreprise ${h(f.entreprise)} de la date ${h(frDate(f.date_decl))}, une sortie sur les lieux pour le récolement des travaux d'électrification en basse tension des foyers de la liste ce jour le ${h(frDate(f.date_sortie))}.</p>
      <p class="pv-p pv-indent">Apres examen et vérification nous avons constaté ce qui suit :</p>
      <p class="pv-p pv-bullet">• &nbsp;${h(f.constat)}</p>
      ${sigTableHtml(f.signs || [])}
    </div>`;
  }
  function sheetHtml(type, f) {
    return type === 'piq' ? sheetPiq(f) : sheetRec(f);
  }

  /* ─────────────────────────── modale aperçu + impression ─────────────────────────── */
  function ensurePrintRoot() {
    let root = document.getElementById('pvPrintRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'pvPrintRoot';
      document.body.appendChild(root);
    }
    return root;
  }
  function closeModal() {
    const m = document.getElementById('pvModal');
    if (m && m.parentNode) m.parentNode.removeChild(m);
  }
  function doPrint(type, f) {
    const root = ensurePrintRoot();
    root.innerHTML = sheetHtml(type, f);
    setTimeout(() => { try { window.print(); } catch (e) { pvErr('⚠️ Impression impossible : ' + e.message); } }, 60);
  }
  function openPreview(type, f) {
    closeModal();
    const div = document.createElement('div');
    div.id = 'pvModal';
    div.className = 'pv-modal';
    div.innerHTML = `
      <div class="pv-modal-card">
        <div class="pv-modal-bar">
          <b>🖨️ Aperçu du PV — ${type === 'piq' ? 'PV de piquetage' : 'PV de récolement'}</b>
          <span>
            <button class="btn pri sm" id="pvPrintBtn">🖨️ Imprimer / Enregistrer en PDF</button>
            <button class="btn sm" id="pvCloseBtn">✖ Fermer</button>
          </span>
        </div>
        <div class="pv-modal-body" id="pvModalBody">${sheetHtml(type, f)}</div>
      </div>`;
    document.body.appendChild(div);
    div.querySelector('#pvCloseBtn').onclick = closeModal;
    div.querySelector('#pvPrintBtn').onclick = () => doPrint(type, f);
  }

  /* ─────────────────────────── formulaire éditeur ─────────────────────────── */
  const FLDS = {
    piq: [
      ['demande', 'Demande N° (reprise automatique)', 'demande'],
      ['objet', 'OBJET', 'area'],
      ['decl', 'Déclaration (après la date de l\'opération)', 'area'],
      ['date_op', "Date de l'opération", 'date'],
      ['obs', 'Observations', 'area'],
      ['fait_ville', 'Fait à (ville)', 'text'],
      ['fait_date', 'Fait le', 'date'],
      ['plan', 'Plan (image facultative)', 'img']
    ],
    rec: [
      ['demande', 'Demande N° (reprise automatique)', 'demande'],
      ['ville', 'Ville', 'text'],
      ['date_pv', 'Date du PV', 'date'],
      ['objet', 'OBJET', 'area'],
      ['entreprise', 'Entreprise', 'text'],
      ['date_decl', 'Date déclaration fin travaux', 'date'],
      ['date_sortie', 'Date sortie sur les lieux', 'date'],
      ['constat', 'Constat', 'area']
    ]
  };

  function signRowsHtml(signs) {
    return (signs || []).map((s, i) => `
      <div class="pv-sign-row" data-si="${i}">
        <span class="pv-sign-num">${i + 1}-</span>
        <input class="pv-inp pv-sign-nom" type="text" placeholder="Nom du signataire" value="${h(s.nom || '')}">
        <input class="pv-inp pv-sign-qualite" type="text" placeholder="Qualité / fonction" value="${h(s.qualite || '')}">
        <button type="button" class="btn sm danger pv-sign-del" title="Supprimer ce signataire">🗑️ Supprimer</button>
      </div>`).join('');
  }
  function fieldHtml(key, label, kind, val, f) {
    if (kind === 'area') {
      return `<label class="pv-fld pv-fld-w"><span>${h(label)}</span><textarea id="pv_f_${key}" class="pv-inp pv-area">${h(val || '')}</textarea></label>`;
    }
    if (kind === 'demande') {
      return `<label class="pv-fld"><span>${h(label)}</span>
        <span class="pv-demande-ctl">
          <input id="pv_f_${key}" class="pv-inp" type="text" value="${h(val || '')}" placeholder="ex. 800117174">
          <button type="button" class="btn sm" id="pvDemandeAuto" title="Reprendre le numéro de l'affaire courante">🔄 N° de l'affaire</button>
        </span></label>`;
    }
    if (kind === 'signs') {
      return `<div class="pv-fld pv-fld-w">
        <span>${h(label)}</span>
        <div id="pvSigns">${signRowsHtml(f && f.signs)}</div>
        <button type="button" class="btn pri sm" id="pvSignAdd" style="align-self:flex-start;margin-top:4px">➕ Ajouter un signataire</button>
      </div>`;
    }
    if (kind === 'img') {
      return `<label class="pv-fld pv-fld-w"><span>${h(label)}</span>
        <input id="pv_f_${key}" class="pv-inp" type="file" accept="image/*">
        <span class="pv-img-ctl">
          ${val ? `<img class="pv-img-thumb" src="${h(val)}" alt="plan"> <button type="button" class="btn sm" id="pvImgClear">✖ Retirer le plan</button>` : '<i style="font-size:11px;opacity:.7">Aucun plan inséré (facultatif)</i>'}
        </span></label>`;
    }
    return `<label class="pv-fld"><span>${h(label)}</span><input id="pv_f_${key}" class="pv-inp" type="${kind === 'date' ? 'date' : 'text'}" value="${h(val || '')}"></label>`;
  }

  /* ─────────────────────────── panePV (vue principale) ─────────────────────────── */
  let pvView = 'home';   // 'home' | 'list' | 'edit'
  let pvType = 'piq';    // 'piq' | 'rec'
  let pvEditId = null;

  window.panePV = function (el) {
    if (!el) return;
    const store = pvStore();
    if (!store) {
      el.innerHTML = '<div class="card pane"><p class="note">Sélectionnez d\'abord une affaire pour gérer ses PV.</p></div>';
      return;
    }

    /* ── vue : accueil (2 boutons) ── */
    const homeHtml = () => `
      <div class="cat-home-wrap">
        <h2 class="cat-home-title">📋 Procès-Verbaux (PV)</h2>
        <p class="note" style="text-align:center;margin:2px 0 12px">Sélectionnez le type de PV à créer ou à modifier — les PV sont rattachés à l'affaire courante.</p>
        <button class="cat-home-btn" id="pvGoPiq"><span class="cat-home-ic">📝</span><span class="cat-home-t">PV DE PIQUETAGE</span></button>
        <button class="cat-home-btn" id="pvGoRec"><span class="cat-home-ic">✅</span><span class="cat-home-t">PV DE RECOLEMENT</span></button>
      </div>`;

    /* ── vue : liste des PV d'un type ── */
    const listHtml = (type) => {
      const items = store[type === 'piq' ? 'piquetage' : 'recolement'];
      return `
      <div class="card pane">
        <div class="pv-head">
          <h3>${type === 'piq' ? '📝 PV DE PIQUETAGE' : '✅ PV DE RECOLEMENT'} <span class="pv-count">(${items.length})</span></h3>
          <div class="pv-head-btns">
            <button class="btn pri sm" id="pvAdd">➕ Ajouter un PV</button>
            <button class="btn sm" id="pvBack">← Retour</button>
          </div>
        </div>
        <div class="tw"><table class="db-table">
          <thead><tr><th style="width:40px">N°</th><th style="width:100px">Date</th><th>Demande N°</th><th>Objet</th><th style="width:110px">MAJ</th><th style="width:280px">Actions</th></tr></thead>
          <tbody>
            ${items.length === 0 ? '<tr><td colspan="6" style="text-align:center;opacity:.7">Aucun PV pour l\'instant — cliquez sur « Ajouter un PV ».</td></tr>' : ''}
            ${items.map((it, i) => {
              const f = normalizeF(type, it.f || {});
              return `<tr>
                <td><b>${i + 1}</b></td>
                <td>${h(frDate(type === 'piq' ? f.date_op : f.date_pv))}</td>
                <td><b>${h(resolveDemande(f))}</b></td>
                <td>${h(String(f.objet || '').slice(0, 60))}</td>
                <td>${it.upd ? new Date(it.upd).toLocaleDateString('fr-FR') : '—'}</td>
                <td>
                  <button class="btn sm" data-pv-act="edit" data-pv-id="${h(it.id)}">✏️ Modifier</button>
                  <button class="btn pri sm" data-pv-act="preview" data-pv-id="${h(it.id)}">👁️ Aperçu</button>
                  <button class="btn sm" data-pv-act="print" data-pv-id="${h(it.id)}">🖨️ Imprimer</button>
                  <button class="btn sm danger" data-pv-act="del" data-pv-id="${h(it.id)}">🗑️</button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table></div>
      </div>`;
    };

    /* ── vue : éditeur (ajouter / modifier) ── */
    const editHtml = (type, item) => {
      const f = normalizeF(type, item ? (item.f || {}) : (type === 'piq' ? DEF_PIQ() : DEF_REC()));
      const fields = FLDS[type === 'piq' ? 'piq' : 'rec'];
      return `
      <div class="card pane">
        <div class="pv-head">
          <h3>${item ? '✏️ Modifier le PV' : '➕ Nouveau PV'} — ${type === 'piq' ? 'PV DE PIQUETAGE' : 'PV DE RECOLEMENT'}</h3>
          <div class="pv-head-btns">
            <button class="btn ok sm" id="pvSave">💾 Enregistrer</button>
            <button class="btn pri sm" id="pvPreview">👁️ Aperçu / Imprimer</button>
            <button class="btn sm" id="pvCancel">✖ Annuler</button>
          </div>
        </div>
        <div class="pv-form">
          ${fields.map(([k, l, kind]) => fieldHtml(k, l, kind, f[k], f)).join('')}
          ${fieldHtml('signs', 'Signataires (ajouter / supprimer)', 'signs', null, f)}
        </div>
      </div>`;
    };

    /* ── rendu + câblage ── */
    function renderView() {
      if (pvView === 'home') {
        el.innerHTML = homeHtml();
        el.querySelector('#pvGoPiq').onclick = () => { pvType = 'piq'; pvView = 'list'; renderView(); };
        el.querySelector('#pvGoRec').onclick = () => { pvType = 'rec'; pvView = 'list'; renderView(); };
        return;
      }
      if (pvView === 'list') {
        el.innerHTML = listHtml(pvType);
        el.querySelector('#pvBack').onclick = () => { pvView = 'home'; renderView(); };
        el.querySelector('#pvAdd').onclick = () => { pvEditId = null; pvView = 'edit'; renderView(); };
        el.querySelectorAll('[data-pv-act]').forEach(b => {
          b.onclick = () => {
            const items = store[pvType === 'piq' ? 'piquetage' : 'recolement'];
            const it = items.find(x => x.id === b.dataset.pvId);
            if (!it) return;
            const act = b.dataset.pvAct;
            if (act === 'edit') { pvEditId = it.id; pvView = 'edit'; renderView(); }
            else if (act === 'preview') openPreview(pvType, normalizeF(pvType, it.f || {}));
            else if (act === 'print') doPrint(pvType, normalizeF(pvType, it.f || {}));
            else if (act === 'del') {
              if (b.dataset.arm) {
                const idx = items.findIndex(x => x.id === it.id);
                if (idx >= 0) items.splice(idx, 1);
                savePv();
                pvErr('🗑️ PV supprimé.');
                renderView();
                return;
              }
              b.dataset.arm = '1';
              b.textContent = 'Confirmer ?';
              setTimeout(() => { try { b.dataset.arm = ''; b.textContent = '🗑️'; } catch (e) {} }, 3000);
            }
          };
        });
        return;
      }
      // éditeur
      const items = store[pvType === 'piq' ? 'piquetage' : 'recolement'];
      const item = pvEditId ? items.find(x => x.id === pvEditId) : null;
      el.innerHTML = editHtml(pvType, item);

      /* signataires dynamiques */
      const signsBox = el.querySelector('#pvSigns');
      const renumberSigns = () => {
        signsBox.querySelectorAll('.pv-sign-row').forEach((r, i) => {
          r.dataset.si = i;
          const n = r.querySelector('.pv-sign-num');
          if (n) n.textContent = (i + 1) + '-';
        });
      };
      const bindSignDel = (row) => {
        const b = row.querySelector('.pv-sign-del');
        if (b) b.onclick = () => { row.remove(); renumberSigns(); };
      };
      signsBox.querySelectorAll('.pv-sign-row').forEach(bindSignDel);
      el.querySelector('#pvSignAdd').onclick = () => {
        const row = document.createElement('div');
        row.className = 'pv-sign-row';
        row.innerHTML = `
          <span class="pv-sign-num">-</span>
          <input class="pv-inp pv-sign-nom" type="text" placeholder="Nom du signataire">
          <input class="pv-inp pv-sign-qualite" type="text" placeholder="Qualité / fonction">
          <button type="button" class="btn sm danger pv-sign-del" title="Supprimer ce signataire">🗑️ Supprimer</button>`;
        signsBox.appendChild(row);
        bindSignDel(row);
        renumberSigns();
        const inp = row.querySelector('.pv-sign-nom');
        if (inp) inp.focus();
      };

      /* n° de demande : reprise automatique */
      const demandBtn = el.querySelector('#pvDemandeAuto');
      if (demandBtn) {
        demandBtn.onclick = () => {
          const inp = el.querySelector('#pv_f_demande');
          if (inp) { inp.value = affDemande(); pvErr('🔄 N° de demande repris de l\'affaire : ' + (affDemande() || '(vide)')); }
        };
      }

      const collect = () => {
        const f = {};
        FLDS[pvType === 'piq' ? 'piq' : 'rec'].forEach(([k, , kind]) => {
          if (kind === 'demande') {
            const input = el.querySelector('#pv_f_demande');
            f.demande = input ? (input.value || '').trim() : '';
            return;
          }
          const input = el.querySelector('#pv_f_' + k);
          if (input && input.type !== 'file') f[k] = input.value || '';
        });
        f.signs = [...signsBox.querySelectorAll('.pv-sign-row')].map(r => ({
          nom: (r.querySelector('.pv-sign-nom') || {}).value || '',
          qualite: (r.querySelector('.pv-sign-qualite') || {}).value || ''
        })).filter(s => s.nom.trim() || s.qualite.trim());
        f.plan = item ? (item.f && item.f.plan) || '' : '';
        return f;
      };
      const mergePlan = (f) => {
        const holder = el.querySelector('#pv_f_plan');
        if (holder && holder.dataset.keep) f.plan = holder.dataset.keep;
        else if (item && item.f && item.f.plan) f.plan = item.f.plan;
        return f;
      };

      /* image du plan */
      const planInput = el.querySelector('#pv_f_plan');
      const clearBtn = el.querySelector('#pvImgClear');
      if (clearBtn) {
        clearBtn.onclick = () => {
          if (item && item.f) item.f.plan = '';
          const holder = el.querySelector('#pv_f_plan');
          if (holder) holder.dataset.keep = '';
          const wrap = clearBtn.closest('.pv-img-ctl');
          if (wrap) wrap.innerHTML = '<i style="font-size:11px;opacity:.7">Aucun plan inséré (facultatif)</i>';
        };
      }
      if (planInput) {
        planInput.onchange = () => {
          const file = planInput.files && planInput.files[0];
          if (!file) return;
          const rd = new FileReader();
          rd.onload = () => {
            const holder = el.querySelector('#pv_f_plan');
            if (holder) holder.dataset.keep = rd.result;
            const wrap = el.querySelector('.pv-img-ctl');
            if (wrap) wrap.innerHTML = `<img class="pv-img-thumb" src="${rd.result}" alt="plan"> <button type="button" class="btn sm" id="pvImgClear2">✖ Retirer le plan</button>`;
            const c2 = el.querySelector('#pvImgClear2');
            if (c2) c2.onclick = () => {
              if (item && item.f) item.f.plan = '';
              const holder2 = el.querySelector('#pv_f_plan');
              if (holder2) holder2.dataset.keep = '';
              wrap.innerHTML = '<i style="font-size:11px;opacity:.7">Aucun plan inséré (facultatif)</i>';
            };
          };
          rd.readAsDataURL(file);
        };
      }

      el.querySelector('#pvCancel').onclick = () => { pvView = 'list'; renderView(); };
      el.querySelector('#pvPreview').onclick = () => {
        openPreview(pvType, mergePlan(collect()));
      };
      el.querySelector('#pvSave').onclick = () => {
        const f = mergePlan(collect());
        const arr = store[pvType === 'piq' ? 'piquetage' : 'recolement'];
        if (item) {
          item.f = f;
          item.upd = Date.now();
          pvErr('✅ PV modifié et enregistré.');
        } else {
          arr.push({ id: 'pv_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), upd: Date.now(), f });
          pvErr('✅ PV ajouté et enregistré.');
        }
        savePv();
        pvView = 'list';
        renderView();
      };
    }

    renderView();
  };
})();
