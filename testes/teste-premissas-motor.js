// Extrai o motor do HTML e roda verificações: premissas legais, semestres de 2027, arredondamento e base do art. 12.
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const ini = html.indexOf('// ENGINE START'), fim = html.indexOf('// ENGINE END');
const E = new Function(html.slice(ini, fim) + '\nreturn ENGINE;')();
const PADRAO = { atual: 'simples', anexo: 'II', rbt: 2400000, tipo: 'movel', icms: 18, enc: 20, mix: 70, ins: 30000, mo: 16000, outros: 4000, rt: 8, fix: 12, m: 12,
  icmsF: 18, pcF: 9.25, cenario: 'atual', cbsProj: 10.5, ibsUf: 8.85, ibsMun: 8.85, hbS1: 'nao', lente: 'mercado', ano: 2027,
  qEmpresa: 'x', qUf: 'SP', qResp: '', qClin: 10, qAcess: 0, qFornSN: 20, qCarteira: 150000, qMaq: 120000, qRetirada: 30000,
  qCprb: 'naosei', qImovel: 'socio', qSeparar: 'nao', qFolha: 36000, qRat: '3', qFap: 1, qDespPJ: 15000, qMontagem: 'mei', qPejot: 'avaliando',
  qVeicOp: 3, qGastoFrota: 6000, qVeicSocio: 2, qBens: 800000, qEntrega: 'propria', qFrete: 0, qTurnos: '1', qMontAut: 'sim' };
let ok = 0, falhas = [];
const t = (nome, cond) => { if (cond) ok++; else falhas.push(nome); };
const R = (ano, cen = 'atual', extra = {}) => E.regras(ano, { icms: 0, pc: 0, ...E.premissas({ cenario: cen, ...extra }) });
// Premissas legais
const r26 = R(2026), r27 = R(2027), r28 = R(2028), r33 = R(2033);
t('2026 CBS 0,9 / IBS UF 0,1 / Mun 0', r26.cbs === 0.9 && r26.ibsUf === 0.1 && r26.ibsMun === 0 && r26.status === 'legal');
t('2027 CBS 10,4 (10,5 - 0,1)', r27.cbs === 10.4 && r27.status === 'legal');
t('2027 IBS 0,05 + 0,05', r27.ibsUf === 0.05 && r27.ibsMun === 0.05);
t('2028 IBS legal, CBS projetada', r28.ibsUf === 0.05 && r28.ibsMun === 0.05 && r28.cbs === 10.4 && r28.status === 'parcial');
t('2029-2033 projeção', [2029, 2030, 2031, 2032, 2033].every(a => R(a).status === 'projecao'));
t('2029 IBS 10% da cheia e ICMS 90%', (() => { const r = E.regras(2029, { icms: 18, pc: 0, ...E.premissas({ cenario: 'atual' }) }); return r.ibsUf === 0.885 && r.icms === 16.2 && r.cbs === 10.5; })());
t('2033 cheia 28,2% no padrão', Math.abs(E.kCheio(r33) - 0.282) < 1e-12);
t('cenário antigo marcado', [2027, 2028, 2029, 2033].every(a => R(a, 'antiga').status === 'antiga') && R(2027, 'antiga').cbs === 8.7);
t('personalizado não mexe em 2027', R(2027, 'manual', { cbsProj: 12, ibsUf: 9, ibsMun: 9 }).cbs === 10.4 && R(2029, 'manual', { cbsProj: 12, ibsUf: 9, ibsMun: 9 }).cbs === 12);
t('redução proporcional 60% em 2027: CBS efetiva 4,16%', E.ibscbs(100, r27, 60).cbs.pEf === 4.16);
// Base do art. 12: receita sem ICMS e sem PIS/Cofins (2026) e sem ICMS (2027)
const sim = E.simular({ ...PADRAO, atual: 'presumido' });
const base = x => E.rhe(x.P - x.icms - x.pc, 2);
t('base 2026 = receita - ICMS - PIS/Cofins', sim.pres.anos[0].pf.trib.vBC === base(sim.pres.anos[0].pf) && sim.pres.anos[0].pf.pc > 0);
t('base 2027 = receita - ICMS (PIS/Cofins extinto)', sim.pres.anos[1].pf.trib.vBC === base(sim.pres.anos[1].pf) && sim.pres.anos[1].pf.pc === 0);
t('2026 não cobrado no contrato', sim.pres.anos[0].pf.cobrado === 0);
// Semestres de 2027 no Simples
for (const s1 of ['nao', 'sim']) {
  const sm = E.simular({ ...PADRAO, hbS1: s1 }), a = sm.sn.anos[1], c = sm.comp[1];
  const x1 = s1 === 'sim' ? a.hb : a.sn, w = PADRAO.mix / 100, bl = x => w * x.pj.lucro + (1 - w) * x.pf.lucro;
  const esperadoSN = (bl(x1) + bl(a.sn)) / 2, esperadoHB = (bl(x1) + bl(a.hb)) / 2;
  t(`2027 S1=${s1}: Simples puro = média dos semestres`, Math.abs(c.op.find(o => o.id === 'sn').lucro - esperadoSN) < 0.01);
  t(`2027 S1=${s1}: híbrido = média dos semestres`, Math.abs(c.op.find(o => o.id === 'hb').lucro - esperadoHB) < 0.01);
  t(`2028 S1=${s1}: ano inteiro`, Math.abs(sm.comp[2].op.find(o => o.id === 'hb').lucro - bl(sm.sn.anos[2].hb)) < 0.01);
}
// Check-up: totais = soma dos valores exibidos
for (const v of [PADRAO, { ...PADRAO, atual: 'presumido', mix: 40 }, { ...PADRAO, atual: 'real', rbt: 6000000, qBens: 900000 }, { ...PADRAO, hbS1: 'sim', mix: 10 }]) {
  const ck = E.checkup(v);
  const somaG = ck.ap.filter(x => x.sem === 'verde' && x.ganho > 0).reduce((s, x) => s + x.ganho, 0);
  t(`total anual = soma exibida (${v.atual}, mix ${v.mix})`, ck.total === somaG && ck.ap.every(x => x.ganho == null || Number.isInteger(x.ganho)));
  t(`regime 2027 sem "híbrido em 2027" para o ano todo (${v.atual}, S1 ${v.hbS1})`, !/híbrido em 2027/.test(ck.ap.find(x => x.id === 'regime').titulo));
}
const ck = E.checkup(PADRAO);
console.log('Check-up padrão:', { total: ck.total, pontual: ck.pontual, credCliente: ck.credCliente, emJogo: ck.emJogo, rec: ck.rec, regime: ck.ap.find(x => x.id === 'regime').titulo });
console.log(ck.ap.map(x => `${x.sem} ${x.titulo}: ganho ${x.ganho} pontual ${x.pontual} cred ${x.credCliente} jogo ${x.emJogo} ${x.rotulo || ''}`).join('\n'));
console.log(`\nverificações: ${ok}/${ok + falhas.length}`, falhas.length ? 'FALHAS: ' + falhas.join(' | ') : '');
process.exitCode = falhas.length ? 1 : 0;
