// Partagé par les deux pages et par sw.js
const RELAIS = 'https://besoin-notifs.onrender.com';
const CLE_PUBLIQUE = 'BGkhsOFx_fV1OgEA-wDMmo2R38VQhOs0MqBcSiiOojQL-J9DBvWZgD-liBLfACq-2EUFGw8GLGTDNNBjkv_tD6Y';

// Modifie les textes ici. [icône, bouton, suite de la phrase]
const CHOIX = {
  quand: [
    ['🔴', 'Maintenant', 'tout de suite'],
    ['☀️', "Aujourd'hui", "aujourd'hui"],
    ['📅', 'Cette semaine', 'cette semaine'],
    ['🐢', 'Pas pressé', 'quand tu pourras'],
  ],
  attente: [
    ['💪', "Que tu t'en occupes", "que tu t'en occupes"],
    ['🤝', "Qu'on le fasse ensemble", "qu'on le fasse ensemble"],
    ['👂', "Que tu m'écoutes, sans chercher de solution", "que tu m'écoutes, sans chercher de solution"],
    ['💡', 'Que tu me donnes ton avis', 'que tu me donnes ton avis'],
  ],
};
// Message : { i: id, m: texte, q: quand, a: attente, n: prénom, r: abonnement pour répondre }
const precisions = b => [CHOIX.quand[b.q] && `⏰ C'est pour : ${CHOIX.quand[b.q][2]}.`,
  CHOIX.attente[b.a] && `👉 J'aimerais ${CHOIX.attente[b.a][2]}.`].filter(Boolean).join('\n');

const coder = o => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o))))
  .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decoder = s => JSON.parse(new TextDecoder().decode(
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0))));

// Réveille le relais, qui s'endort après 15 minutes sans visite.
const reveiller = () => fetch(RELAIS).catch(() => {});

// Réessaie pendant environ 100 s. Un message reçu deux fois garde le même id, donc ne s'affiche qu'une fois.
async function envoyer(abonnement, message) {
  const fin = Date.now() + 100000;
  for (;;) {
    let r = null;
    try {
      r = await fetch(RELAIS + '/envoyer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ abonnement, message }), signal: AbortSignal.timeout(75000),
      });
    } catch {}
    if (r?.ok) return;
    if (r && r.status < 500) throw Object.assign(new Error('refus'), { perdu: r.status === 410 });
    if (!navigator.onLine || Date.now() > fin) throw new Error('reseau');
    await new Promise(ok => setTimeout(ok, 3000));
  }
}

const pousseePossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const compact = s => { const j = s.toJSON(); return { e: j.endpoint, p: j.keys.p256dh, a: j.keys.auth }; };
async function abonnementActuel() {
  if (!pousseePossible() || Notification.permission !== 'granted') return null;
  const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
  return s && compact(s);
}
async function sAbonner() { // à appeler directement dans un clic
  if (await Notification.requestPermission() !== 'granted') throw Object.assign(new Error('refus'), { refuse: true });
  const reg = await navigator.serviceWorker.ready;
  const cle = Uint8Array.from(atob(CLE_PUBLIQUE.replace(/-/g, '+').replace(/_/g, '/')), x => x.charCodeAt(0));
  return compact(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cle }));
}

// Besoins reçus, gardés seulement sur le téléphone
async function base(mode, action) {
  const db = await new Promise((ok, non) => {
    const o = indexedDB.open('besoin', 1);
    o.onupgradeneeded = () => o.result.createObjectStore('recus', { keyPath: 'i' });
    o.onsuccess = () => ok(o.result); o.onerror = () => non(o.error);
  });
  try {
    return await new Promise((ok, non) => {
      const t = db.transaction('recus', mode), q = action(t.objectStore('recus'));
      t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => non(t.error);
    });
  } finally { db.close(); }
}
const lister = () => base('readonly', s => s.getAll());
const garder = b => base('readwrite', s => s.put(b));
const oublier = i => base('readwrite', s => s.delete(i));
