// Faux serveur Supabase (Auth + PostgREST) pour exécuter les VRAIES fonctions serveur en local.
import http from 'node:http';
export function demarrerFauxSupabase(port = 54331) {
  const etat = {
    comptes: { 'actif@pulsar.tg': { id: '11111111-1111-4111-8111-111111111111', email: 'actif@pulsar.tg', confirme: true, mdp: 'secret123' },
               'bloque@pulsar.tg': { id: '22222222-2222-4222-8222-222222222222', email: 'bloque@pulsar.tg', confirme: false, mdp: 'ancien' } },
    inscriptions: [], cache: {}, appels: [], accesActif: true,
    projet: { reference: 'PEG-2026-000007', nom_projet: 'Maison Kossi', type_module: 'Ménage', etape: 6, statut: 'termine',
      etat: { ville: { nom: 'Lomé', mode: 'pdf', data: { pays: 'Togo' } }, IR: 6.13, equipements: [{ nom: 'Réfrigérateur', pu: 150, nombre: 1, tempsDeclare: 12, heuresActives: Array.from({ length: 24 }, (_, h) => h % 2 === 0) }] } },
  };
  const srv = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const u = new URL(req.url, 'http://x'); const corps = b ? JSON.parse(b) : null;
      etat.appels.push({ m: req.method, p: u.pathname, q: u.search, corps, auth: req.headers.authorization, apikey: req.headers.apikey });
      const json = (st, o, h = {}) => { res.writeHead(st, { 'Content-Type': 'application/json', ...h }); res.end(o === undefined ? '' : JSON.stringify(o)); };
      if (u.pathname === '/auth/v1/user') return req.headers.authorization === 'Bearer jeton-valide' ? json(200, { id: '11111111-1111-4111-8111-111111111111', email: 'actif@pulsar.tg', aud: 'authenticated', role: 'authenticated' }) : json(401, { code: 401, error_code: 'bad_jwt', msg: 'invalid JWT' });
      if (u.pathname === '/auth/v1/admin/users' && req.method === 'POST') {
        if (etat.comptes[corps.email]) return json(422, { code: 422, error_code: 'email_exists', msg: 'A user with this email address has already been registered' });
        etat.comptes[corps.email] = { id: '33333333-3333-4333-8333-' + String(Object.keys(etat.comptes).length).padStart(12, '0'), email: corps.email, confirme: !!corps.email_confirm, mdp: corps.password };
        return json(200, { id: etat.comptes[corps.email].id, email: corps.email, email_confirmed_at: new Date().toISOString() });
      }
      if (u.pathname.startsWith('/auth/v1/admin/users/') && req.method === 'PUT') {
        const c = Object.values(etat.comptes).find((x) => x.id === u.pathname.split('/').pop());
        c.mdp = corps.password; c.confirme = corps.email_confirm; return json(200, { id: c.id, email: c.email });
      }
      if (u.pathname === '/rest/v1/rpc/pulsar_compte_par_email') { const c = etat.comptes[corps.p_email]; return json(200, c ? [{ id: c.id, confirme: c.confirme }] : []); }
      if (u.pathname === '/rest/v1/pulsar_inscriptions') {
        if (req.method === 'POST') { etat.inscriptions.push(corps); return json(201); }
        const ip = (u.searchParams.get('ip') || '').replace('eq.', '');
        return json(200, undefined, { 'Content-Range': '*/' + etat.inscriptions.filter((x) => x.ip === ip).length });
      }
      if (u.pathname === '/rest/v1/projets') return req.headers.authorization === 'Bearer jeton-valide' ? json(200, etat.projet) : json(406, { code: 'PGRST116', message: 'no rows' });
      if (u.pathname === '/rest/v1/rpc/pulsar_acces_actif') return json(200, etat.accesActif);
      if (u.pathname === '/rest/v1/rpc/rechercher_passages') return json(200, [{ titre: 'Fiche Felicity IVEM6048', source: 'felicity-ivem6048-ii.md', page: 2, section: 'Entrée PV', contenu: 'Tension PV maximale : 500 V' }]);
      if (u.pathname === '/rest/v1/irradiation_cache') {
        if (req.method === 'POST') { const l = Array.isArray(corps) ? corps : [corps]; l.forEach((x) => { etat.cache[x.cle] = x; }); return json(201); }
        const cle = (u.searchParams.get('cle') || '').replace('eq.', ''); const c = etat.cache[cle];
        return json(200, c ? c : null);
      }
      json(404, { message: 'route inconnue ' + u.pathname });
    });
  });
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => ok({ etat, fermer: () => srv.close() })));
}
