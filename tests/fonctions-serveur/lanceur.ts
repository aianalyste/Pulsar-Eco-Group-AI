// Lance une vraie fonction serveur sous Deno en remplaçant les services EXTERNES (Google, PVGIS, NASA)
// par des réponses enregistrées. Usage : deno run -A lanceur.ts <fonction> <port> <scenario>
const [fonction, port, scenario] = Deno.args;
const journal: any[] = [];
const vraiFetch = globalThis.fetch;
const json = (o: unknown, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { 'Content-Type': 'application/json' } });
globalThis.fetch = (async (entree: any, init?: any) => {
  const url = typeof entree === 'string' ? entree : entree.url;
  if (url.startsWith('https://generativelanguage.googleapis.com/')) {
    const corps = init?.body ? JSON.parse(init.body) : null;
    journal.push({ url, cle: (init?.headers || {})['x-goog-api-key'], corps });
    await Deno.writeTextFile(`/tmp/gemini-${port}.json`, JSON.stringify(journal));
    if (scenario === 'cle-invalide') return json({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT' } }, 400);
    if (url.includes(':embedContent')) return json({ embedding: { values: Array.from({ length: 1024 }, (_, i) => (i < 2 ? 1 : 0)) } });
    if (url.includes('/models/gemini-flash-latest:')) return json({ error: { code: 404, message: 'models/gemini-flash-latest is not found', status: 'NOT_FOUND' } }, 404);
    const texte = corps.generationConfig?.responseMimeType === 'application/json' ? '{"fabricant":"Felicity","puissance":6000}' : 'La tension PV maximale est de 500 V [1].';
    return json({ candidates: [{ content: { role: 'model', parts: [{ text: texte }] }, finishReason: 'STOP' }] });
  }
  if (url.startsWith('https://re.jrc.ec.europa.eu/')) {
    journal.push({ url }); await Deno.writeTextFile(`/tmp/externe-${port}.json`, JSON.stringify(journal));
    const monthly: any[] = [];
    for (const year of [2022, 2023]) for (let m = 1; m <= 12; m++) { const j = new Date(Date.UTC(year, m, 0)).getUTCDate(); monthly.push({ year, month: m, 'H(h)_m': (m === 2 ? 6.0 : 5.0) * j, 'H(i_opt)_m': (m === 2 ? 6.25 : 5.1) * j }); }
    return json({ inputs: { plane: { 'fixed(i_opt)': { slope: { value: 9, optimal: true } } } }, outputs: { monthly } });
  }
  if (url.startsWith('https://power.larc.nasa.gov/')) {
    journal.push({ url }); await Deno.writeTextFile(`/tmp/externe-${port}.json`, JSON.stringify(journal));
    const p = (b: number) => Object.fromEntries(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC', 'ANN'].map((m) => [m, m === 'FEB' ? b + 1 : b]));
    return json({ header: { fill_value: -999 }, properties: { parameter: { ALLSKY_SFC_SW_DWN: p(4.97), CLRSKY_SFC_SW_DWN: p(6.1) } } });
  }
  if (url.startsWith('https://sandbox-api.fedapay.com/')) {   // relayé vers le faux FedaPay du test
    return vraiFetch(url.replace('https://sandbox-api.fedapay.com', Deno.env.get('FAUX_FEDAPAY')!), init);
  }
  return vraiFetch(entree, init);
}) as typeof fetch;
const serve = Deno.serve;
(Deno as any).serve = (h: any) => serve({ port: Number(port), hostname: '127.0.0.1', onListen() { console.log('PRET'); } }, h);
await import(`../../supabase/functions/${fonction}/index.ts`);
