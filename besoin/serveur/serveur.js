// Relais de notifications : reçoit { abonnement, message }, l'envoie au service push, n'enregistre rien.
import http from 'node:http';
import webpush from 'web-push';

const { VAPID_PUBLIC, VAPID_PRIVATE, PORT = 3000, ORIGINE = 'https://sbaboot.github.io' } = process.env;
webpush.setVapidDetails('https://sbaboot.github.io', VAPID_PUBLIC, VAPID_PRIVATE);

// Seuls les vrais services de notifications sont joignables.
const SERVICES = /^https:\/\/(web\.push\.apple\.com|fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com)\//;

async function lire(req) {
  let corps = '';
  req.setEncoding('utf8');
  for await (const bout of req) { corps += bout; if (corps.length > 8000) throw new Error('trop long'); }
  return JSON.parse(corps);
}

http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', ORIGINE);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  const finir = code => { res.statusCode = code; res.end(); };
  if (req.method === 'OPTIONS') return finir(204);
  if (req.method === 'GET') return finir(200);
  if (req.method !== 'POST' || req.url !== '/envoyer' || req.headers.origin !== ORIGINE) return finir(403);
  let a, texte;
  try {
    const { abonnement, message } = await lire(req);
    a = { endpoint: String(abonnement.e), keys: { p256dh: String(abonnement.p), auth: String(abonnement.a) } };
    texte = JSON.stringify(message);
    if (!SERVICES.test(a.endpoint) || Buffer.byteLength(texte) > 3900) throw new Error('refus');
  } catch { return finir(400); }
  try {
    await webpush.sendNotification(a, texte, { TTL: 86400, urgency: 'high', timeout: 15000 });
    finir(200);
  } catch (e) {
    console.error('push', e.statusCode ?? e.code ?? e.message, String(e.body ?? '').slice(0, 200));
    finir([404, 410].includes(e.statusCode) ? 410 : e.statusCode ? 424 : 503);
  }
}).listen(PORT);
