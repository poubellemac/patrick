// Page d'exercices. Les questions sont dans exercices.json, pas ici.
// Ouverte dans Tasker, la page lance la tâche « PN Liberer » quand le nombre de bonnes réponses est atteint.
'use strict';
const SITE = 'https://poubellemac.github.io/patrick/exercices/exercices.json';
const $ = id => document.getElementById(id);
const hasard = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const parmi = l => l[Math.floor(Math.random() * l.length)];

const memoire = {
  lire(c, d) { try { const v = localStorage.getItem('exo_' + c); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  ecrire(c, v) { try { localStorage.setItem('exo_' + c, JSON.stringify(v)); } catch (e) { /* pas de mémoire : tant pis */ } }
};

const FACILES = 2;          // les 2 premières questions d'une série restent toujours faciles
const ATTENTE = 5;          // secondes à attendre après une erreur
const ATTENTE_LONGUE = 10;  // à partir de 3 erreurs de suite : répondre au hasard ne sert à rien
const BASE = ['français', 'maths', 'orthographe', 'conjugaison'];

let donnees = null, exo = null, saisie = '', bonnes = 0, etat = 'saisie', premierEssai = null;   // premierEssai : la 1re réponse, fausse, à la question affichée
let fautes = 0;             // erreurs de suite
let ratees = [];            // leçons des questions ratées dans la série
let cran = 0;               // difficulté de la série, voir ajuster()
let programme = [];         // la matière de chacune des bonnes réponses de la série
let vues = [];              // dernières questions, pour ne pas les reposer

// ---------- Difficulté ----------
// « cran » = nombre de questions de niveau CM1 à la fin de la série, de 0 à 4.
// On monte d'un cran après quelques jours de jeu (pas de calendrier : le téléphone n'est prêté que de temps en temps) si les réponses sont bonnes, on redescend si elles ne le sont pas.
// Le compte commence à la première réponse après « reglages.debut » ; changer cette date remet tout à zéro.
// Tant que « debut » est vide, rien n'est compté : la page reste au plus facile (essais des adultes).
const jourLocal = () => { const d = new Date(Date.now()); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-'); };
const debutPrevu = () => donnees.reglages.debut || null;
function lireProgres() {
  const p = memoire.lire('progres', null), d = debutPrevu();
  const q = p && p.debut === d && Array.isArray(p.jours) ? p : { debut: d, cran: 0, jours: [], notes: [] };
  // Tant que le cran n'a jamais bougé, les jours déjà joués depuis « debut » comptent, même si cette date a été avancée après coup.
  if (!d || q.change || dateIso() < d) return q;
  const joues = Object.keys(lireHistorique().jours).filter(j => j >= d).map(j => j.replace(/-0/g, '-'));
  return { ...q, jours: [...new Set([...joues, ...q.jours])] };
}
function noter(juste) {
  if (!debutPrevu() || Date.now() < Date.parse(debutPrevu())) return;
  const p = lireProgres();
  if (!p.jours.includes(jourLocal())) p.jours.push(jourLocal());
  p.notes = [...p.notes, juste ? 1 : 0].slice(-20);
  memoire.ecrire('progres', p);
}
// Appelé au début de chaque série, jamais au milieu.
function ajuster() {
  const p = lireProgres(), n = p.notes.length;
  if (!n) return p.cran;
  const reussite = l => l.reduce((a, b) => a + b, 0) / l.length;
  const joues = p.jours.filter(j => j !== jourLocal()).length;   // jours de jeu avant aujourd'hui, à ce cran
  const jours = (donnees.reglages.joursParCran || [7, 4, 4, 4])[p.cran];
  let cran = p.cran;
  if (cran > 0 && n >= 10 && reussite(p.notes.slice(-10)) < 0.5) cran--;
  else if (jours && n >= 12 && reussite(p.notes) >= 0.8 && joues >= jours) cran++;
  if (cran !== p.cran) memoire.ecrire('progres', { ...p, cran, jours: [], notes: [], change: true });
  return cran;
}
// « cm1Minimum » : nombre de questions CM1 à la fin de la série dès le premier jour, même au cran 0.
const estFacile = () => bonnes < FACILES || bonnes < donnees.reglages.bonnesReponses - Math.max(cran, donnees.reglages.cm1Minimum || 0);
// La dernière question, si elle est de niveau CM1, est posée une fois à choix, une fois à écrire.
const avecQcm = () => donnees.reglages.qcm === true;   // sinon, toutes les réponses s'écrivent (sauf les questions de réflexion)
const derniereCm1 = () => avecQcm() && bonnes === donnees.reglages.bonnesReponses - 1 && !estFacile();
const derniereEnQcm = () => memoire.lire('derniereEnQcm', true) !== false;

// ---------- Historique ----------
// Par jour : séries finies, réponses, et pour chaque notion [bonnes, posées]. Sert au SMS du soir et à voir les progrès.
const dateIso = (d = new Date(Date.now())) => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
const JOURS_GARDES = 60;
function lireHistorique() {
  const h = memoire.lire('historique', null), jours = h && h.jours && typeof h.jours === 'object' ? h.jours : {};
  // Les essais des adultes, faits avant « debut », disparaissent quand le vrai compte commence.
  const debut = debutPrevu(), garder = Object.keys(jours).sort().filter(j => !debut || dateIso() < debut || j >= debut).slice(-JOURS_GARDES);
  return { jours: Object.fromEntries(garder.map(j => [j, jours[j]])) };
}
function historiser(change) {
  const h = lireHistorique(), j = dateIso();
  const jour = h.jours[j] || { series: 0, bonnes: 0, posees: 0, notions: {} };
  if (change) { change(jour); h.jours[j] = jour; memoire.ecrire('historique', h); }
  preparerSms(jour);
}
const compter = juste => historiser(jour => {
  jour.posees++; if (juste) jour.bonnes++;
  for (const n of exo.notions || [exo.titre]) { const c = jour.notions[n] || (jour.notions[n] = [0, 0]); c[1]++; if (juste) c[0]++; }
});
// Le temps libre diminue au fil des séries de la journée, puis reste à la dernière valeur de la liste. Il repart à zéro chaque jour.
function minutesLibres() {
  const { minutes, minutesParSerie: l } = donnees.reglages, jour = lireHistorique().jours[dateIso()];
  return Array.isArray(l) && l.length ? l[Math.min(jour ? jour.series : 0, l.length - 1)] : minutes;
}
// Le SMS de 23 h 05 est envoyé par Tasker, qui prend ce texte s'il porte la date du jour (1re ligne : la date, 2e : le texte).
const pluriel = (n, mot) => `${n} ${n > 1 ? mot.replace(/(?= |$)/g, 's') : mot}`;
function texteSms(jour) {
  const manques = Object.entries(jour.notions).map(([n, [b, t]]) => [n, t - b]).filter(x => x[1] > 0).sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0]);
  return `Exercices du jour : ${pluriel(jour.series, 'série')}, ${pluriel(jour.bonnes, 'bonne réponse')}${jour.posees ? ' sur ' + jour.posees : ''}.`
    + (manques.length ? ` À revoir : ${manques.join(', ')}.` : '');
}
function preparerSms(jour) {
  if (typeof tk === 'undefined' || !tk.writeFile) return;
  try { tk.writeFile('Tasker/petit-neveu/exercices/sms_du_jour.txt', `${dateIso()}\n${texteSms(jour).slice(0, 300)}`, false); } catch (e) { /* Tasker garde ses propres chiffres */ }
}

// ---------- Pause ----------
// « pause » : après « apres » minutes de temps libre gagné, plus d'exercices ni de jeu pendant « duree » minutes.
// Autant de temps sans jouer remet le compteur à zéro. Le temps passé à répondre ne compte pas comme du jeu, le code adulte non plus.
// « jeux » : [début, minutes] de chaque temps libre depuis la dernière remise à zéro.
function jeuxComptes() {
  const { pause } = donnees.reglages, l = memoire.lire('jeux', []), t = Date.now();
  if (!pause || !Array.isArray(l)) return [];
  let gardes = [], reprise = 0;
  for (const [d, m] of l.filter(x => Array.isArray(x) && x[0] > 0 && x[0] <= t && x[1] > 0)) {
    // Un jeu lancé après une heure complète : la pause était finie.
    if (d >= reprise || minutesJouees(gardes) >= pause.apres) gardes = [];
    gardes.push([d, m]); reprise = d + (m + pause.duree) * 60000;
    if (minutesJouees(gardes) >= pause.apres) reprise = arrondir(reprise);
  }
  return t >= reprise ? [] : gardes;
}
const minutesJouees = l => l.reduce((s, x) => s + x[1], 0);
// La pause finit à la dizaine de minutes du dessus : 10 h 45 devient 10 h 50, 10 h 50 ne change pas.
const arrondir = t => { const d = new Date(t); d.setSeconds(0, 0); d.setMinutes(Math.ceil(d.getMinutes() / 10) * 10); return d.getTime(); };
// « Reste 40 minutes de jeu » avant la pause. Sans pause réglée, la durée du prochain temps libre.
function tempsRestant() {
  const { pause } = donnees.reglages;
  return pause ? `Reste ${Math.max(0, pause.apres - minutesJouees(jeuxComptes()))} minutes de jeu` : `${minutesLibres()} min de jeu`;
}
// L'heure de fin de la pause, ou 0 s'il n'y a pas de pause.
function finPause() {
  const { pause } = donnees.reglages, l = jeuxComptes();
  if (!l.length || minutesJouees(l) < pause.apres) return 0;
  const [d, m] = l[l.length - 1];
  return arrondir(d + (m + pause.duree) * 60000);
}
const heure = t => { const d = new Date(t); return `${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`; };
// Pendant la pause, les questions continuent pour s'entraîner : elles ne font rien gagner et ne changent pas l'heure de reprise.
// « reprise » : l'heure de fin de la pause en cours, 0 hors pause.
let reprise = 0, minuteurPause = 0;
function veillerPause() {
  clearTimeout(minuteurPause);
  if (!reprise) return;
  // À l'heure dite, une vraie série commence, dès que la correction affichée est lue.
  if (!finPause() && etat !== 'attente') return demarrer();
  minuteurPause = setTimeout(veillerPause, Math.min(20000, Math.max(1000, reprise - Date.now())));
}

// ---------- Tasker ----------
function tasker(tache, param, param2 = '') {
  if (typeof tk === 'undefined') return false;
  // Tasker exige les 9 paramètres, même vides.
  tk.performTask(tache, 10, String(param), String(param2), '', false, false, '', false);
  return true;
}

// ---------- Questions ----------
const melanger = l => { const m = [...l]; for (let i = m.length - 1; i > 0; i--) { const j = hasard(0, i);[m[i], m[j]] = [m[j], m[i]]; } return m; };

function calcul(n) {
  let a, b;
  const type = parmi(n === 1 ? ['+', '-', '×'] : ['+', '-', '×', '÷']);
  if (type === '+') { a = hasard(12, [0, 80, 700, 6000][n]); b = hasard(11, [0, 60, 300, 3000][n]); return { q: `${a} + ${b} = ?`, r: [String(a + b)], notions: ['Additions'] }; }
  if (type === '-') { a = hasard([0, 30, 200, 2000][n], [0, 99, 900, 9000][n]); b = hasard(11, a - 5); return { q: `${a} − ${b} = ?`, r: [String(a - b)], notions: ['Soustractions'] }; }
  if (type === '×') { a = n === 3 ? hasard(12, 49) : hasard(n === 1 ? 2 : 6, 9); b = hasard(3, 9); return { q: `${a} × ${b} = ?`, r: [String(a * b)], notions: a > 9 ? ['Multiplications'] : [...new Set([a, b])].map(x => `Table de ${x}`) }; }
  b = hasard(3, 9); a = hasard(3, n === 3 ? 25 : 9);
  return { q: `${a * b} ÷ ${b} = ?`, r: [String(a)], notions: ['Divisions'] };
}

const PRONOMS = [['je'], ['tu'], ['il', 'elle', 'on'], ['nous'], ['vous'], ['ils', 'elles']];
const duNiveau = (liste, facile) => liste.filter(x => ((x.niveau || 1) === 1) === facile);

function conjugaison(facile) {
  const liste = duNiveau(donnees.conjugaison, facile);
  const c = parmi(liste.length ? liste : donnees.conjugaison), i = hasard(0, 5), forme = c.formes[i];
  const pronom = i === 0 && /^[aeiouyéêèh]/i.test(forme) ? "j'" : parmi(PRONOMS[i]);
  const faux = melanger([...new Set(c.formes)].filter(f => f !== forme)).slice(0, 3);
  return { q: `Conjugue « ${c.verbe} » : ${c.temps}`, avant: pronom, r: [forme], faux, aide: `${pronom}${pronom === "j'" ? '' : ' '}${forme}`, titre: 'Conjugaison', notions: [`Conjugaison (${c.temps})`] };
}

function maths(facile) {
  const liste = duNiveau(donnees.problemes, facile);
  return { ...(liste.length && Math.random() < 0.35 ? { ...parmi(liste), notions: ['Problèmes'] } : calcul(facile ? 1 : hasard(2, 3))), titre: 'Maths' };
}

// Trois nombres proches du bon, pour un QCM de calcul.
function fauxNombres(bon) {
  const y = Number(bon), ecarts = y < 12 ? [1, -1, 2, -2, 3] : [1, -1, 10, -10, 2, -2];
  return melanger([...new Set(ecarts.map(e => y + e).filter(v => v >= 0))]).slice(0, 3).map(String);
}
// Une question peut se poser en QCM si elle a des choix, de mauvaises réponses (« faux ») ou un nombre entier pour réponse.
const entier = q => /^\d+$/.test(q.r[0]);
const possibleEnQcm = q => !!(q.choix || q.faux || entier(q));

function mettreEnQcm(q) {
  const choix = q.choix || [q.r[0], ...(q.faux || fauxNombres(q.r[0]))];
  const texte = q.q.replace(/ Écris par exemple .*$/, '').replace(/^Prends une feuille et pose :/, 'Calcule :').replace(/R?[ÉEé]cris/g, 'Choisis');
  // Les nombres restent dans l'ordre, les mots sont mélangés.
  return { ...q, q: texte, choix: choix.every(c => /^\d+$/.test(c)) ? [...choix].sort((a, b) => a - b) : melanger(choix) };
}

// Une question prise dans les leçons. « poids » (1 par défaut) fait sortir une leçon plus souvent.
function lecon(matiere, facile, qcm) {
  const lots = donnees.devoirs
    .filter(d => !matiere || (d.matiere || 'français') === matiere)
    .map(d => ({ titre: d.titre, poids: d.poids || 1, questions: duNiveau(d.questions, facile).filter(q => qcm ? possibleEnQcm(q) : !q.choix) }))
    .filter(d => d.questions.length);
  if (!lots.length) return null;
  let x = Math.random() * lots.reduce((t, d) => t + d.poids, 0), i = 0;
  while (i < lots.length - 1 && (x -= lots[i].poids) >= 0) i++;
  return { ...parmi(lots[i].questions), titre: lots[i].titre };
}

// Les matières de la série, mélangées, sans deux fois la même à la suite.
function programmer() {
  const but = donnees.reglages.bonnesReponses;
  let p, essai = 0;
  do {
    const suite = [...BASE, 'monde', parmi(['maths', 'français'])];
    while (suite.length < but) suite.push(...melanger(BASE));
    p = melanger(suite.slice(0, but));
  } while (p.some((m, i) => i && m === p[i - 1]) && ++essai < 200);
  return p;
}

function tirer() {
  const { partDevoirs = 0.75, qcmDebut = 2, partQcm = 0.5 } = donnees.reglages;
  const facile = estFacile(), derniere = derniereCm1();
  const qcm = avecQcm() && (derniere ? derniereEnQcm() : bonnes < qcmDebut || Math.random() < partQcm);
  const matiere = programme[bonnes];
  const auHasard = () => matiere === 'conjugaison' ? conjugaison(facile) : maths(facile);
  let e = null;
  if (!['maths', 'conjugaison'].includes(matiere) || Math.random() < partDevoirs)
    e = lecon(matiere, facile, qcm) || avecQcm() && lecon(matiere, facile, true);   // certaines leçons n'existent qu'en QCM
  e = e || auHasard();
  return avecQcm() && e.choix || (qcm && possibleEnQcm(e)) ? mettreEnQcm(e) : e;
}

// ---------- Questions de réflexion ----------
// Sans bonne ni mauvaise réponse : toutes comptent. La réponse choisie reste sur le téléphone, 60 jours (memoire_exo_reflexions.txt).
// Posée en 2e question de la 2e série du jour, au plus « reflexionsParSemaine » jours par semaine (du lundi au dimanche),
// un jour sur deux si possible. On garde la date et la question, pour ne pas la reposer avant d'avoir fait le tour.
const jourMoins = n => { const d = new Date(Date.now()); d.setDate(d.getDate() - n); return dateIso(d); };
function lireReflexions() {
  const l = memoire.lire('reflexions', []), debut = debutPrevu();
  // Comme pour l'historique, les essais des adultes sont oubliés quand le vrai compte commence.
  return Array.isArray(l) ? l.filter(x => x && x.j > jourMoins(JOURS_GARDES) && (!debut || dateIso() < debut || x.j >= debut)) : [];
}
function reflexion() {
  const liste = donnees.reflexions || [], parSemaine = donnees.reglages.reflexionsParSemaine || 0;
  const jour = lireHistorique().jours[dateIso()];
  if (reprise || !liste.length || bonnes !== 1 || !jour || jour.series !== 1) return null;
  const faites = lireReflexions(), rang = (new Date(Date.now()).getDay() + 6) % 7;   // lundi = 0
  const reste = parSemaine - faites.filter(x => x.j >= jourMoins(rang)).length;
  if (reste <= 0 || faites.some(x => x.j === dateIso())) return null;
  if (faites.some(x => x.j === jourMoins(1)) && 7 - rang > reste) return null;       // il reste assez de jours : on attend demain
  const derniere = q => faites.map(x => x.q).lastIndexOf(q.q);                       // -1 : jamais posée
  const q = liste.reduce((m, x) => derniere(x) < derniere(m) ? x : m);
  return { ...q, r: [], choix: melanger(q.choix), libre: true, titre: 'À toi de réfléchir, sans note' };
}
function repondreLibrement() {
  bonnes++; fautes = 0;
  memoire.ecrire('reflexions', [...lireReflexions(), { j: dateIso(), q: exo.q, choix: saisie }]);
  $('retour').innerHTML = ''; ligne('bon', 'Merci pour ta réponse.'); ligne('', exo.aide);
  patienter(ATTENTE, 'Lis la suite…', 'Continuer');
}

function nouvelle() {
  if (reprise && !finPause()) return demarrer();
  if (reprise && bonnes >= donnees.reglages.bonnesReponses) { bonnes = 0; programme = programmer(); }
  exo = reflexion();
  for (let essai = 0; !(exo && exo.libre) && essai < 30; essai++) {
    exo = tirer();
    if (!vues.includes(cle(exo)) && (!derniereCm1() || !!exo.choix === derniereEnQcm())) break;
  }
  vues = [...vues, cle(exo)].slice(-60);
  saisie = ''; apres = 0; etat = exo.memoriser ? 'lecture' : 'saisie'; premierEssai = null;
  $('retour').innerHTML = '';
  afficher();
}
const cle = e => [e.q, e.avant, e.memoriser, e.horloge, e.polygone].join('|');

// ---------- Correction ----------
const propre = t => t.toLowerCase().replace(/[’`]/g, "'").replace(/œ/g, 'oe').replace(/[.?!]+\s*$/, '').replace(/\s+/g, ' ').trim();
const chiffres = t => /^[\d\s.,h/]+$/.test(t) ? t.replace(/\s/g, '').replace('.', ',') : t;
const sansAccent = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function ligne(classe, texte) { const p = document.createElement('p'); p.className = classe; p.textContent = texte; $('retour').append(p); return p; }

// Nombre de lettres à changer pour passer d'un mot à l'autre.
function distance(a, b) {
  let d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const n = [i];
    for (let j = 1; j <= b.length; j++) n[j] = Math.min(d[j] + 1, n[j - 1] + 1, d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    d = n;
  }
  return d[b.length];
}

// Les lettres communes aux deux textes, dans l'ordre : le reste est à montrer en couleur.
function communes(a, b) {
  const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    t[i][j] = a[i] === b[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const ia = new Set(), ib = new Set();
  for (let i = 0, j = 0; i < a.length && j < b.length;) {
    if (a[i] === b[j]) { ia.add(i++); ib.add(j++); } else if (t[i + 1][j] >= t[i][j + 1]) i++; else j++;
  }
  return [ia, ib];
}
function comparer(debut, texte, bonsIndices, classe) {
  const p = ligne('compare', debut);
  [...texte].forEach((c, i) => {
    const s = document.createElement('span'); s.textContent = c;
    if (!bonsIndices.has(i)) s.className = classe;
    p.append(s);
  });
}

const estNombre = t => /^\d+(,\d+)?$/.test(t);

// Une explication courte si la réponse est proche de la bonne, sinon null.
function indice(r, bonne) {
  if (bonne.includes('/')) return null;   // une fraction
  if (estNombre(r) && estNombre(bonne)) {
    const x = parseFloat(r.replace(',', '.')), y = parseFloat(bonne.replace(',', '.')), e = Math.abs(x - y);
    if (e === 0) return null;
    if (r.length === bonne.length && r.length > 1 && [...r].sort().join() === [...bonne].sort().join()) return 'Tu as les bons chiffres, mais pas dans le bon ordre.';
    if (x === y * 10 || y === x * 10) return 'Il y a un zéro en trop ou oublié.';
    if (y >= 10 && e === 1) return 'Presque ! Tu t’es trompé de 1.';
    if (y >= 20 && (e === 10 || e === 100)) return `Presque ! Tu t’es trompé de ${e} : attention à la retenue.`;
    if (y >= 20 && e <= y * 0.1) return 'Tu n’étais pas loin. Refais le calcul pas à pas.';
    return null;
  }
  if (sansAccent(r) === sansAccent(bonne)) return 'Il y a une erreur d’accent.';
  if (r.replace(/[\s'-]/g, '') === bonne.replace(/[\s'-]/g, '')) return 'Regarde bien les espaces, les tirets et les apostrophes.';
  const d = distance(r, bonne);
  if (bonne.length < 3 || d > Math.max(1, Math.floor(bonne.length * 0.35))) return null;
  let k = 0; while (k < r.length && r[k] === bonne[k]) k++;
  if (!bonne.includes(' ') && k >= 3 && k >= bonne.length / 2) return 'Le début est juste. Regarde bien la fin du mot.';
  if (d === 1) return r.length < bonne.length ? 'Il manque une lettre.' : r.length > bonne.length ? 'Il y a une lettre en trop.' : 'Une seule lettre est fausse.';
  return 'Tu n’étais pas loin. Regarde les lettres en couleur.';
}

function encourager() {
  const reste = donnees.reglages.bonnesReponses - bonnes, bravo = parmi(['Bravo !', 'Super !', 'Bien joué !', 'Exact !', 'Parfait !']);
  if (reste === 0) return 'Gagné !';
  if (reste === 1) return bravo + ' Plus qu’une et tu joues !';
  if (reste === bonnes) return bravo + ' Tu es déjà à la moitié.';
  return bravo;
}

function corriger(r) {
  const bonne = exo.r[0];
  if (exo.choix) ligne('faux', 'Pas tout à fait. La bonne réponse : ' + bonne);
  else {
    // On compare avec la réponse acceptée la plus proche de la sienne.
    const attendues = exo.r.map(x => chiffres(propre(x)));
    const proche = attendues.reduce((m, x) => distance(r, x) < distance(r, m) ? x : m);
    const aide = indice(r, proche);
    if (aide) {
      const [ia, ib] = communes(r, proche);
      ligne('presque', aide);
      comparer('Ta réponse : ', r, ia, 'enTrop');
      comparer('Il fallait : ', proche, ib, 'manque');
    } else ligne('faux', 'Pas tout à fait. La bonne réponse : ' + bonne);
  }
  if (exo.aide) ligne('', exo.aide);
  if (!reprise) ligne('', 'Pas grave, tu gardes tes points.');
}

function valider() {
  if (etat === 'attente') return;
  if (etat === 'lecture') { etat = 'saisie'; return afficher(); }
  if (etat === 'suite') return !reprise && bonnes >= donnees.reglages.bonnesReponses ? gagner() : nouvelle();
  if (!saisie.trim()) return;
  if (exo.libre) return repondreLibrement();
  let r = chiffres(propre(saisie));
  const derniere = derniereCm1();
  // « il chante » vaut « chante » : le pronom est déjà affiché.
  if (exo.avant && r.startsWith(exo.avant)) r = r.slice(exo.avant.length).trim();
  const attendues = exo.r.map(x => chiffres(propre(x)));
  if (premierEssai === r) { $('retour').innerHTML = ''; ligne('presque', 'C’est la même réponse. Cherche encore.'); return; }
  $('retour').innerHTML = '';
  if (attendues.includes(r)) {
    if (derniere) memoire.ecrire('derniereEnQcm', !exo.choix);
    bonnes++; fautes = 0; noter(true); compter(true); etat = 'suite'; ligne('bon', encourager());
  } else if (!exo.choix && premierEssai === null) {
    // Un 2e essai, sans montrer la réponse. Trouvé au 2e essai : le point compte.
    premierEssai = r;
    ligne('presque', attendues.some(x => sansAccent(x) === sansAccent(r)) ? 'Presque ! Regarde bien les accents, et recommence.' : 'Tu t’es trompé, recommence.');
    ligne('', `Tu avais écrit : ${saisie.trim()}`);
    saisie = ''; apres = 0; afficherReponse(); $('retour').scrollIntoView({ block: 'nearest' }); return;
  } else {
    if (derniere) memoire.ecrire('derniereEnQcm', !exo.choix);
    fautes++; ratees.push(exo.titre); noter(false); compter(false); corriger(r); patienter(fautes >= 3 ? ATTENTE_LONGUE : ATTENTE); return;
  }
  afficher();
}

// Après une erreur, on laisse le temps de lire la correction.
function patienter(secondes, attente = 'Lis la correction…', suite = 'Autre question') {
  etat = 'attente'; afficher();
  $('retour').scrollIntoView({ block: 'nearest' });
  const v = $('valider'); let reste = secondes;
  const tic = () => {
    if (reste <= 0) { etat = 'suite'; v.disabled = false; v.textContent = suite; return; }
    v.disabled = true; v.textContent = `${attente} ${reste--}`; setTimeout(tic, 1000);
  };
  tic();
}

// Résumé de la série pour Tasker : « bonnes/posées|leçons ratées ».
const resume = () => `${bonnes}/${bonnes + ratees.length}|${[...new Set(ratees)].join(', ')}`;

function gagner() {
  const min = minutesLibres();   // avant de compter cette série
  historiser(jour => { jour.series++; });
  $('exo').hidden = true; $('clavier').hidden = true; $('fin').hidden = false;
  // Noté avant d'appeler Tasker, qui ferme la page ; effacé si Tasker n'a pas répondu.
  const avant = jeuxComptes();
  memoire.ecrire('jeux', [...avant, [Date.now(), min]]);
  let dansTasker = false, erreur = '';
  try { dansTasker = tasker('PN Liberer', min, resume()); } catch (e) { erreur = String(e); }
  if (!dansTasker) memoire.ecrire('jeux', avant);
  $('refaire').hidden = dansTasker;
  $('texteFin').textContent = erreur ? 'Le téléphone ne s’est pas débloqué. Appelle un adulte. (' + erreur + ')'
    : dansTasker ? `Tu as ${min} minutes de temps libre.${finPause() ? ' Ensuite, ce sera la pause.' : ''}`
    : `Sur le téléphone, tu aurais ${min} minutes de temps libre.`;
}

// ---------- Affichage et clavier ----------
const LETTRES = ['azertyuiop', 'qsdfghjklm', 'wxcvbn', 'éèêàâùçîôû'];
function touche(texte, action, classe = '') {
  const b = document.createElement('button');
  b.className = 't ' + classe; b.textContent = texte; b.onclick = action; return b;
}
// Le curseur : nombre de lettres qui restent après lui (0 = à la fin). Les flèches le déplacent.
let apres = 0;
const couper = () => { const i = Math.max(0, saisie.length - apres); return [saisie.slice(0, i), saisie.slice(i)]; };
const ecrire = c => () => { if (etat === 'saisie' && saisie.length < 60) { const [a, b] = couper(); saisie = a + c + b; afficherReponse(); } };
const effacer = () => { if (etat === 'saisie') { const [a, b] = couper(); saisie = a.slice(0, -1) + b; afficherReponse(); } };
const deplacer = d => () => { if (etat === 'saisie') { apres = Math.min(saisie.length, Math.max(0, apres - d)); afficherReponse(); } };
function fleches() {
  const g = touche('←', deplacer(-1)), d = touche('→', deplacer(1));
  g.setAttribute('aria-label', 'Curseur à gauche'); d.setAttribute('aria-label', 'Curseur à droite');
  return [g, d];
}

function clavier() {
  const f = $('clavier'); f.innerHTML = '';
  if (exo.choix) {
    f.className = 'qcm';
    exo.choix.forEach(c => {
      const b = document.createElement('button'); b.className = 'choix'; b.textContent = c;
      if (etat === 'saisie') b.onclick = () => {   // on peut changer d'avis tant qu'on n'a pas touché « Valider »
        saisie = c; f.querySelectorAll('.choix').forEach(x => x.classList.toggle('choisi', x === b)); afficherReponse();
      };
      else { b.disabled = true; if (exo.libre) { if (c === saisie) b.classList.add('choisi'); } else if (c === exo.r[0]) b.classList.add('juste'); else if (c === saisie) b.classList.add('erreur'); }
      f.append(b);
    });
  } else if (etat === 'saisie') {
    const nombre = exo.r.every(x => /^[\d\s.,h/]+$/.test(x)), heure = nombre && exo.r[0].includes('h');
    f.className = nombre ? 'num' : '';
    const rangs = nombre ? ['123', '456', '789'] : LETTRES;
    rangs.forEach((r, i) => {
      const d = document.createElement('div'); d.className = 'rang';
      [...r].forEach(c => d.append(touche(c, ecrire(c))));
      if (!nombre && i === 2) d.append(touche("'", ecrire("'")), touche('⌫', effacer, 'large'));
      f.append(d);
    });
    const bas = document.createElement('div'); bas.className = 'rang';
    if (nombre) bas.append(heure ? touche('h', ecrire('h')) : exo.r[0].includes('/') ? touche('/', ecrire('/')) : touche(',', ecrire(',')), touche('0', ecrire('0')), touche('⌫', effacer));
    else bas.append(touche('-', ecrire('-')), touche('espace', ecrire(' '), 'espace'), ...fleches());
    f.append(bas);
    if (nombre) { const d = document.createElement('div'); d.className = 'rang'; d.append(...fleches()); f.append(d); }
  }
  const v = document.createElement('button');
  v.className = 'principal'; v.id = 'valider'; v.onclick = valider;
  v.textContent = etat === 'saisie' ? 'Valider' : etat === 'lecture' ? 'C’est retenu, je cache' : 'Continuer';
  f.append(v);
}

// Les dessins : une horloge { horloge: [heures, minutes] } ou un polygone { polygone: nombre de côtés }.
function dessin() {
  const pos = (angle, r) => { const a = (angle - 90) * Math.PI / 180; return [(50 + r * Math.cos(a)).toFixed(1), (50 + r * Math.sin(a)).toFixed(1)]; };
  let s = '';
  if (exo.horloge) {
    const [h, m] = exo.horloge;
    const aiguille = (angle, r, l, c) => { const [x, y] = pos(angle, r); return `<line x1="50" y1="50" x2="${x}" y2="${y}" stroke="${c}" stroke-width="${l}" stroke-linecap="round"/>`; };
    s = '<circle cx="50" cy="50" r="48" fill="#fff" stroke="#1d2939" stroke-width="2"/>';
    for (let i = 0; i < 60; i++) { const [a, b] = pos(i * 6, 47), [c, d] = pos(i * 6, i % 5 ? 45 : 43); s += `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="#1d2939" stroke-width="${i % 5 ? 0.5 : 1.2}"/>`; }
    for (let i = 1; i <= 12; i++) { const [x, y] = pos(i * 30, 36.5); s += `<text x="${x}" y="${y}" font-size="10" text-anchor="middle" dominant-baseline="central" fill="#1d2939">${i}</text>`; }
    s += aiguille((h % 12) * 30 + m / 2, 21, 4, '#1d2939') + aiguille(m * 6, 31, 2.4, '#1f5fbf') + '<circle cx="50" cy="50" r="3" fill="#1d2939"/>';
  } else if (exo.polygone) {
    const n = exo.polygone, rayon = [46, 38, 44, 41];
    const points = Array.from({ length: n }, (_, i) => pos(i * 360 / n + 14, rayon[i % 4]).join()).join(' ');
    s = `<polygon points="${points}" fill="#dfe6f1" stroke="#1f5fbf" stroke-width="2.5" stroke-linejoin="round"/>`;
  }
  $('dessin').hidden = !s; $('dessin').className = exo.polygone ? 'petit' : '';
  $('dessin').innerHTML = s && `<svg viewBox="0 0 100 100" aria-hidden="true">${s}</svg>`;
}

function afficherReponse() {
  const r = $('reponse'); r.innerHTML = ''; r.hidden = (!!exo.choix && !exo.avant) || etat === 'lecture';
  if (exo.avant) { const s = document.createElement('span'); s.className = 'avant'; s.textContent = exo.avant; r.append(s); }
  const t = document.createElement('span'); t.className = 'texte'; r.append(t);
  if (etat === 'saisie' && !exo.choix) {
    const [a, b] = couper(), c = document.createElement('span'); c.className = 'curseur';
    t.append(a, c, b);
  } else t.textContent = saisie;
  const v = $('valider'); if (v) v.disabled = etat === 'saisie' && !saisie.trim();
}

// « visage » donne « Indice : v _ _ _ _ _ (6 lettres) ».
const aTrous = mot => `Indice : ${mot[0]}${' _'.repeat(mot.length - 1)} (${mot.length} lettres)`.replace(/ (?=_)/g, '\u00a0');

function afficher() {
  document.querySelector('main').scrollTop = 0;
  const but = donnees.reglages.bonnesReponses;
  $('points').innerHTML = reprise ? `<b class="attendre">Attendre ${heure(reprise)}</b>` : Array.from({ length: but }, (_, i) => `<i class="${i < bonnes ? 'ok' : ''}"></i>`).join('') + `<b>${tempsRestant()}</b>`;
  const reste = but - bonnes;
  $('compte').textContent = reprise ? 'Tu peux t’entraîner, sans gagner de minutes.' : reste > 0 ? `Encore ${reste} bonne${reste > 1 ? 's' : ''} réponse${reste > 1 ? 's' : ''} et tu joues` : 'C’est gagné !';
  $('matiere').textContent = exo.titre; $('question').textContent = etat === 'lecture' ? 'Regarde bien, puis cache et écris de mémoire :' : exo.q.replace(/(\p{L})-(?=\p{L})/gu, '$1\u2011'); // « bout-elle » ne se coupe pas en fin de ligne
  $('indice').hidden = !exo.indice || !!exo.choix; $('indice').textContent = exo.indice ? aTrous(exo.r[0]) : '';
  $('modele').hidden = etat !== 'lecture'; $('modele').textContent = etat === 'lecture' ? exo.memoriser : '';
  dessin();
  clavier(); afficherReponse();
}

// Clavier d'ordinateur, pour essayer la page
addEventListener('keydown', e => {
  if (!$('code').hidden || !exo || exo.choix && etat === 'saisie' && e.key !== 'Enter' || !$('fin').hidden || e.ctrlKey || e.metaKey) return;
  if (e.key === 'Enter') { e.preventDefault(); valider(); }
  else if (e.key === 'Backspace') effacer();
  else if (e.key === 'ArrowLeft') deplacer(-1)();
  else if (e.key === 'ArrowRight') deplacer(1)();
  else if (e.key.length === 1) { e.preventDefault(); ecrire(e.key)(); }
});

// ---------- Démarrage ----------
const valable = d => d && d.reglages && d.reglages.bonnesReponses > 0 && d.reglages.minutes > 0
  && Array.isArray(d.devoirs) && Array.isArray(d.problemes) && Array.isArray(d.conjugaison) && d.conjugaison.length > 0;

async function telecharger() {
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 6000);
    const r = await fetch((location.protocol === 'file:' ? SITE : 'exercices.json') + '?t=' + Date.now(), { signal: c.signal, cache: 'no-store' });
    const d = await r.json(); clearTimeout(t);
    if (r.ok && valable(d)) { memoire.ecrire('donnees', d); return d; }
  } catch (e) { /* pas de réseau */ }
  return null;
}
async function charger() {
  const d = await telecharger();
  if (d) return d;
  const copie = memoire.lire('donnees', null);
  // Sans réseau : la dernière copie. Sans copie non plus : du calcul seulement, la page ne reste jamais vide.
  return valable(copie) ? copie : { reglages: { bonnesReponses: 6, minutes: 15 }, devoirs: [], problemes: [], conjugaison: [{ niveau: 1, verbe: 'chanter', temps: 'présent', formes: ['chante', 'chantes', 'chante', 'chantons', 'chantez', 'chantent'] }] };
}
// Si la page reste ouverte longtemps, elle reprend les nouvelles questions du site toutes les 10 minutes.
setInterval(async () => { const d = await telecharger(); if (d) donnees = d; }, 600000);

function demarrer() {
  reprise = finPause();
  bonnes = 0; fautes = 0; ratees = []; cran = ajuster(); historiser(); programme = programmer(); $('fin').hidden = true; $('exo').hidden = false; $('clavier').hidden = false; nouvelle(); veillerPause();
}
$('refaire').onclick = demarrer;

// ---------- Code adulte ----------
// Le code se tape ici, par-dessus la question : la page reste devant le jeu tant que Tasker n'a pas reconnu le code.
// Seul Tasker connaît le bon code. S'il est juste, il ferme la page ; sinon elle est toujours là 2 secondes après.
let code = '', codeEnvoye = false, minuteurCode = 0;
// 5 codes faux en une heure : 5 minutes d'attente avant chaque nouvel essai.
const ESSAIS_CODE = 5, PAUSE_CODE = 300000;
const codesFaux = () => memoire.lire('codesFaux', []).filter(t => t <= Date.now() && Date.now() - t < 3600000);
function attenteCode() {
  const f = codesFaux();
  return f.length < ESSAIS_CODE ? 0 : Math.max(0, Math.ceil((f[f.length - 1] + PAUSE_CODE - Date.now()) / 60000));
}
const messageAttente = () => { const m = attenteCode(); return m ? `Trop d’essais. Réessaie dans ${m} minute${m > 1 ? 's' : ''}.` : ''; };
function afficherCode(message = '') {
  $('codeSaisi').textContent = '•'.repeat(code.length); $('codeMessage').textContent = message;
  $('codeValider').disabled = codeEnvoye || !code;
}
function fermerCode() { clearTimeout(minuteurCode); code = ''; codeEnvoye = false; $('code').hidden = true; afficherCode(); }
// Sans rien toucher pendant 30 secondes, on revient à la question.
function veillerCode() { clearTimeout(minuteurCode); minuteurCode = setTimeout(fermerCode, 30000); }
function toucheCode(c) {
  if (codeEnvoye) return;
  code = c === '⌫' ? code.slice(0, -1) : (code + c).slice(0, 12);
  veillerCode(); afficherCode();
}
function envoyerCode() {
  if (codeEnvoye || !code) return;
  if (attenteCode()) { code = ''; return afficherCode(messageAttente()); }
  const essai = code; code = ''; codeEnvoye = true; afficherCode('Vérification…');
  tasker('PN Code adulte', essai);
  clearTimeout(minuteurCode);
  minuteurCode = setTimeout(() => { codeEnvoye = false; memoire.ecrire('codesFaux', [...codesFaux(), Date.now()]); afficherCode(messageAttente() || 'Code faux'); veillerCode(); }, 2000);
}
for (const c of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫']) {
  const b = document.createElement(c ? 'button' : 'span');
  if (c) { b.className = 't'; b.textContent = c; b.onclick = () => toucheCode(c); if (c === '⌫') b.setAttribute('aria-label', 'Effacer'); }
  $('codeTouches').append(b);
}
$('codeValider').onclick = envoyerCode;
$('codeAnnuler').onclick = fermerCode;
document.addEventListener('visibilitychange', () => { if (document.hidden) fermerCode(); });
if (typeof tk !== 'undefined') {
  $('adulte').hidden = false;
  $('adulte').onclick = () => { fermerCode(); $('code').hidden = false; afficherCode(messageAttente()); veillerCode(); };
}

charger().then(d => { donnees = d; demarrer(); window.pagePrete = true; }); // chargeur.js attend ce signal
