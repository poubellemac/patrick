'use strict';
// Sur le téléphone, la page est un fichier local. Ce chargeur prend la dernière version du site,
// et revient à la copie du téléphone si cette version ne démarre pas.
// Une version est téléchargée pendant l'utilisation, et sert à partir de l'ouverture suivante.

// Dans la scène de Tasker, localStorage n'existe pas : la mémoire passe par des fichiers à côté de la page.
if (location.protocol === 'file:' && typeof tk !== 'undefined') {
  let present = false;
  try { present = !!window.localStorage; } catch (e) { /* absent */ }
  if (!present) {
    const fichier = cle => 'Tasker/petit-neveu/exercices/memoire_' + cle + '.txt';
    Object.defineProperty(window, 'localStorage', { configurable: true, value: {
      // Pour un fichier absent, Tasker renvoie le texte « undefined ».
      getItem(cle) { const v = tk.readFile(fichier(cle)); return !v || v === 'undefined' ? null : v; },
      setItem(cle, v) { if (!tk.writeFile(fichier(cle), String(v), false)) throw new Error('écriture'); },
      removeItem(cle) { tk.writeFile(fichier(cle), '', false); }
    } });
  }
}

(() => {
  const SITE = 'https://poubellemac.github.io/patrick/exercices/', PATIENCE = 200; // passages de 100 ms : le temps où la page est cachée ne compte pas
  const lire = cle => { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } };
  const ecrire = (cle, v) => { try { v === null ? localStorage.removeItem(cle) : localStorage.setItem(cle, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const lancer = remplir => { const s = document.createElement('script'); remplir(s); document.body.append(s); };
  const copieLocale = () => lancer(s => { s.src = 'page.js'; });

  if (location.protocol !== 'file:') return copieLocale();

  const page = lire('page');
  const refuser = () => { ecrire('pageRefusee', page.version); ecrire('page', null); ecrire('pageEssais', null); };
  // Démarrages non terminés de suite : l'enfant peut quitter la page pendant qu'elle s'ouvre, d'où la tolérance.
  const essais = lire('pageEssais') || 0;
  if (page && essais >= 5) { refuser(); copieLocale(); }
  else if (page && ecrire('pageEssais', essais + 1)) {
    let passages = 0;
    const abandonner = () => { clearInterval(suivi); refuser(); location.reload(); };
    const suivi = setInterval(() => {
      if (window.pagePrete) { clearInterval(suivi); removeEventListener('error', abandonner); ecrire('pageEssais', null); }
      else if (++passages > PATIENCE) abandonner();
    }, 100);
    addEventListener('error', abandonner);
    document.querySelector('style').textContent = page.style;
    document.body.innerHTML = page.corps;
    lancer(s => { s.textContent = page.js; });
  } else copieLocale();

  async function telecharger() {
    try {
      const prendre = async f => { const r = await fetch(SITE + f + '?t=' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw f; return r.text(); };
      const [html, js] = await Promise.all([prendre('index.html'), prendre('page.js')]);
      const d = new DOMParser().parseFromString(html, 'text/html');
      d.querySelectorAll('script').forEach(s => s.remove());
      new Function(js); // une erreur d'écriture arrête tout ici
      // Le bouton Adulte et le signal de démarrage sont obligatoires.
      if (!d.getElementById('adulte') || !js.includes('PN Code adulte') || !js.includes('pagePrete')) return;
      const style = d.querySelector('style').textContent, corps = d.body.innerHTML;
      let version = 0; for (const c of style + corps + js) version = (version * 31 + c.codePointAt(0)) | 0;
      const actuelle = lire('page');
      if (version !== lire('pageRefusee') && (!actuelle || actuelle.version !== version)) ecrire('page', { version, style, corps, js });
    } catch (e) { /* pas de réseau : on réessaiera */ }
  }
  setTimeout(telecharger, 3000);
  setInterval(telecharger, 600000);
})();
