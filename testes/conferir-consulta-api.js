// Confere a aba "Consulta NCM/NBS" contra a Calculadora oficial da Receita rodando localmente
// (perfil offline, endpoint POST /api/calculadora/observabilidade/regime-geral).
//
// Para cada classificação com lista de códigos, testa TODOS os NCM (8 dígitos) e NBS (9 dígitos) cobertos
// por algum prefixo da lista, que é onde a página e a Receita podem divergir, e mais uma amostra de códigos
// fora da lista. Veredito da Receita: sem erro = aceita; REG-011 (NCM) ou REG-012 (NBS) = recusa; outro erro
// = inconclusivo (fica fora da comparação e é listado à parte).
//
// Uso: node testes/conferir-consulta-api.js simulador-tributario-moveleiro.html [http://127.0.0.1:8080] [2027-03-15] [amostra=300]
const fs = require('fs'), path = require('path');
const [, , htmlArq, api = 'http://127.0.0.1:8080', data = '2027-03-15', amostraTxt = '300'] = process.argv;
const html = fs.readFileSync(htmlArq, 'utf8');
const CONSULTA = new Function(html.slice(html.indexOf('// CONSULTA START'), html.indexOf('// CONSULTA END')) + '\nreturn CONSULTA;')();
const dir = path.join(path.dirname(htmlArq), 'dados');
const D = JSON.parse(fs.readFileSync(path.join(dir, 'classificacao.json'), 'utf8'));
const NCM = JSON.parse(fs.readFileSync(path.join(dir, 'ncm.json'), 'utf8')).map(r => r[0]).filter(c => c.length === 8);
const NBS = D.nbs.map(r => r[0]).filter(c => c.length === 9);
const vale = (ini, fim) => ini <= data && data <= fim;

// Sorteio reprodutível (mulberry32), para a amostra de códigos fora da lista.
let semente = 20271503;
const rnd = () => { semente |= 0; semente = (semente + 0x6D2B79F5) | 0; let t = Math.imul(semente ^ (semente >>> 15), 1 | semente); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const casos = [], visto = new Set();
const add = (tipo, cod, cl, bloco) => { const k = `${tipo}:${cod}:${cl}`; if (!visto.has(k)) { visto.add(k); casos.push({ tipo, cod, cl, bloco }); } };
const vigente = cl => D.classes[String(cl)] && vale(D.classes[String(cl)].ini, D.classes[String(cl)].fim);
const id200034 = Number(Object.keys(D.classes).find(k => D.classes[k].cd === '200034'));
for (const c of NCM) if (/^0[78]/.test(c)) add('ncm', c, id200034, 'cap. 07 e 08 × 200034');
const prefNcm = new Map(), prefNbs = new Map();
for (const [, p, cl] of D.ncmApl) if (vigente(cl)) { if (!prefNcm.has(cl)) prefNcm.set(cl, new Set()); prefNcm.get(cl).add(p); }
for (const [p, cl] of D.nbsApl) if (vigente(cl)) { if (!prefNbs.has(cl)) prefNbs.set(cl, new Set()); prefNbs.get(cl).add(p); }
const cobre = (prefs, c) => [...prefs].some(p => c.startsWith(p));
for (const [cl, prefs] of prefNcm) for (const c of NCM) if (cobre(prefs, c)) add('ncm', c, cl, 'NCM coberto pela lista');
for (const [cl, prefs] of prefNbs) for (const c of NBS) if (cobre(prefs, c)) add('nbs', c, cl, 'NBS coberta pela lista');
const amostra = Number(amostraTxt), clsNcm = [...prefNcm.keys()], clsNbs = [...prefNbs.keys()];
for (let i = 0, n = 0; n < amostra && i < amostra * 50; i++) { const cl = clsNcm[Math.floor(rnd() * clsNcm.length)], c = NCM[Math.floor(rnd() * NCM.length)]; if (!cobre(prefNcm.get(cl), c)) { add('ncm', c, cl, 'NCM fora da lista (amostra)'); n++; } }
for (let i = 0, n = 0; n < amostra / 3 && i < amostra * 50; i++) { const cl = clsNbs[Math.floor(rnd() * clsNbs.length)], c = NBS[Math.floor(rnd() * NBS.length)]; if (!cobre(prefNbs.get(cl), c)) { add('nbs', c, cl, 'NBS fora da lista (amostra)'); n++; } }

// NCM sujeito ao Imposto Seletivo: a API exige o grupo do IS (REG-013) antes de criticar o vínculo do IBS/CBS.
const item = (x, i) => {
  const c = D.classes[String(x.cl)], is = x.tipo === 'ncm' && CONSULTA.sujeitoIS(D, x.cod, data);
  const it = { numero: i + 1, [x.tipo]: x.cod, quantidade: 1, unidade: 'UN', cst: c.cst, baseCalculo: 100, cClassTrib: c.cd, aliquotasNominais: { cbs: 10.4, ibsEstadual: 0.05, ibsMunicipal: 0.05 } };
  if (is) { it.impostoSeletivo = { cst: '000', baseCalculo: 100, quantidade: 1, unidade: 'UN', impostoInformado: 0, cClassTrib: '000001' }; it.aliquotasNominais.impostoSeletivo = { adValorem: 10, adRem: 0 }; }
  return it;
};
async function lote(xs) {
  const corpo = { id: 'conferencia', versao: '1.0.0', dataHoraEmissao: `${data}T10:00:00-03:00`, municipio: 3550308, uf: 'SP', itens: xs.map(item) };
  const r = await fetch(`${api}/api/calculadora/observabilidade/regime-geral`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) });
  const j = await r.json();
  if (!Array.isArray(j.objetos)) throw new Error(`resposta inesperada (${r.status}): ${JSON.stringify(j).slice(0, 300)}`);
  const porN = new Map(j.objetos.map(o => [o.nObj, o]));
  xs.forEach((x, i) => {
    const erros = (porN.get(i + 1) || {}).erros || [];
    const cods = erros.map(e => e.code);
    x.receita = !erros.length ? true : cods.includes(x.tipo === 'ncm' ? 'REG-011' : 'REG-012') ? false : null;
    x.outros = cods.join(',');
  });
}
(async () => {
  const TAM = 200, fila = [];
  for (let i = 0; i < casos.length; i += TAM) fila.push(casos.slice(i, i + TAM));
  await Promise.all(Array.from({ length: 4 }, async () => { while (fila.length) await lote(fila.shift()); }));
  for (const x of casos) x.pagina = CONSULTA.classesDoCodigo(D, x.tipo, x.cod, data).some(c => c.id === x.cl);
  const blocos = [...new Set(casos.map(x => x.bloco))];
  let falhou = false;
  console.log(`Data ${data} · base ${D.base.versao} · API ${api}`);
  for (const b of blocos) {
    const xs = casos.filter(x => x.bloco === b), conf = xs.filter(x => x.receita !== null), dif = conf.filter(x => x.pagina !== x.receita);
    const aceitas = conf.filter(x => x.receita).length;
    console.log(`\n${b}: ${conf.length - dif.length} de ${conf.length} conferem (Receita aceita ${aceitas}, recusa ${conf.length - aceitas}); inconclusivos ${xs.length - conf.length}`);
    const porCodigo = {}; for (const x of xs) if (x.receita === null) porCodigo[x.outros] = (porCodigo[x.outros] || 0) + 1;
    if (Object.keys(porCodigo).length) console.log('  inconclusivos por erro:', porCodigo);
    const porClasse = {}; for (const x of dif) { const k = D.classes[String(x.cl)].cd; (porClasse[k] = porClasse[k] || []).push(`${x.cod} (página ${x.pagina ? 'aceita' : 'recusa'})`); }
    for (const [k, v] of Object.entries(porClasse)) console.log(`  divergências em ${k} (${v.length}): ${v.slice(0, 12).join(', ')}${v.length > 12 ? ', …' : ''}`);
    if (dif.length) falhou = true;
  }
  process.exitCode = falhou ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 2; });
