// Extrai o motor do HTML e roda verificações: premissas legais, semestres de 2027, arredondamento e base do art. 12.
const fs = require('fs');
const html = fs.readFileSync(process.argv[2], 'utf8');
const ini = html.indexOf('// ENGINE START'), fim = html.indexOf('// ENGINE END');
const E = new Function(html.slice(ini, fim) + '\nreturn ENGINE;')();
const PADRAO = { atual: 'simples', anexo: 'II', rbt: 2400000, tipo: 'movel', icms: 18, enc: 20, mix: 70, ins: 30000, mo: 16000, outros: 4000, rt: 8, fix: 12, m: 12,
  icmsF: 18, pcF: 9.25, cenario: 'atual', cbsProj: 10.5, ibsUf: 8.85, ibsMun: 8.85, hbS1: 'nao', lente: 'mercado', ano: 2027,
  qEmpresa: 'x', qUf: 'SP', qResp: '', qClin: 10, qAcess: 0, qFornSN: 20, qCarteira: 150000, qMaq: 120000, qEstoque: 90000, qRetirada: 30000,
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
// Crédito presumido do estoque (LC 214, art. 381): só para quem estava no Presumido e segue no regime regular
{ const e = v => E.checkup({ ...PADRAO, ...v }), a = e({ atual: 'presumido', rbt: 6000000, mix: 40 }), b = e({ atual: 'presumido', mix: 40 }), y = b.ap.find(o => o.id === 'estoque'), x = a.ap.find(o => o.id === 'estoque');
  t('estoque: 9,25% no Presumido', (a.rec === 'presumido' || a.rec === 'real') && x && x.pontual === 8325 && /31\/12\/2026/.test(x.porque) && /30\/06\/2027/.test(x.porque));
  t('estoque: com recomendação de Simples, avisa e fica fora do total', (b.rec === 'sn' || b.rec === 'hb') && y.pontual === null && /8\.325 se continuar no Presumido/.test(y.rotulo));
  t('estoque: entra no total pontual', a.pontual === a.ap.filter(o => o.sem !== 'vermelho' && o.pontual > 0).reduce((s, o) => s + o.pontual, 0));
  t('estoque: Simples e Real sem direito', ['simples', 'real'].every(r => e({ atual: r }).na.some(o => o.id === 'estoque'))); }
// Dois estados do 1º semestre de 2027 no Simples: recomendações, prazos, valores e máquinas coerentes
const reg = c => c.ap.find(x => x.id === 'regime'), maq = c => c.ap.find(x => x.id === 'maq');
const somaP = c => c.ap.filter(x => x.sem !== 'vermelho' && x.pontual > 0).reduce((s, x) => s + x.pontual, 0);
const jan = /janeiro de 2027/;
{ // S1 = Simples puro, recomendação híbrido em julho
  const c = E.checkup(PADRAO), r = reg(c), m = maq(c);
  t('S1 puro: pede a opção de março (opta)', c.s2acao === 'opta' && r.passos.some(p => /1º e 31 de março de 2027/.test(p)));
  t('S1 puro: créditos contam só jul–dez', c.per27 === 's2' && c.ap.filter(x => ['nicho', 'forn', 'despesas', 'frota', 'contrato'].includes(x.id) && x.sem === 'verde').every(x => x.periodo === 's2'));
  t('S1 puro: máquinas com crédito só a partir de julho', m.desde === 'jul/2027' && /a partir de julho de 2027/.test(m.porque));
  t('S1 puro: máquinas não sugerem janeiro para o crédito', !m.passos.some(p => /janeiro/.test(p)) && /comprar em janeiro não dá esse crédito/.test(m.porque) && !/Adiar para janeiro|esperar janeiro de 2027/.test(m.porque));
  t('S1 puro: nenhuma alavanca manda adiar para janeiro', !c.ap.some(x => x.passos.some(p => /(Adiar|Deixar) para janeiro/.test(p))));
  t('S1 puro: pontual = soma exibida (máquinas inteiras + carteira metade)', c.pontual === somaP(c) && m.pontual === 11403);
}
{ // S1 = híbrido: continua em julho sem nova opção
  const c = E.checkup({ ...PADRAO, hbS1: 'sim' }), r = reg(c), m = maq(c);
  t('S1 híbrido: continuidade, sem pedir nova opção', c.s2acao === 'continua' && !r.passos.some(p => /^Fazer a opção/.test(p)) && /sem nova opção/.test(r.titulo) && /continua em julho a dezembro sem nova opção/.test(r.porque));
  t('S1 híbrido: março só para quem não optou', /só para quem não optou no 1º semestre/.test(r.porque) && !/com opção de 1º a 31 de março/.test(r.porque));
  t('S1 híbrido: créditos no ano todo (sem metade)', c.per27 === null && c.fAno === 1 && c.ap.every(x => !x.periodo));
  t('S1 híbrido: máquinas com crédito desde janeiro', m.desde === 'jan/2027' && m.passos.some(p => /janeiro de 2027/.test(p)));
  t('S1 híbrido: totais = somas exibidas', c.total === c.ap.filter(x => x.sem === 'verde' && x.ganho > 0).reduce((s, x) => s + x.ganho, 0) && c.pontual === somaP(c));
  const c0 = E.checkup(PADRAO), d = id => [c0, c].map(k => k.ap.find(x => x.id === id).ganho);
  t('S1 híbrido: crédito anual = dobro do semestral (±1 de arredondamento)', ['despesas', 'nicho', 'forn', 'frota'].every(id => { const [a, b] = d(id); return Math.abs(b - 2 * a) <= 1; }));
}
{ // S1 = híbrido, recomendação voltar ao Simples puro em julho
  const c = E.checkup({ ...PADRAO, hbS1: 'sim', mix: 10 }), r = reg(c), m = maq(c);
  t('S1 híbrido → puro: exige renúncia, prazo a confirmar', c.rec === 'sn' && c.s2acao === 'renuncia' && r.passos.some(p => /^Renunciar/.test(p)) && /confirme a data com o contador/.test(r.porque));
  t('S1 híbrido → puro: créditos só jan–jun', c.per27 === 's1' && c.ap.filter(x => ['nicho', 'forn', 'despesas', 'frota', 'contrato'].includes(x.id) && x.sem === 'verde').every(x => x.periodo === 's1'));
  t('S1 híbrido → puro: máquinas só até junho, fora do total', m.sem === 'amarelo' && /até jun\/2027 · fora do total/.test(m.rotulo) && m.pontual == null);
}
{ // S1 = Simples puro, recomendação seguir no puro
  const c = E.checkup({ ...PADRAO, mix: 10 }), r = reg(c), m = maq(c);
  t('S1 puro → puro: nenhuma ação em março', c.s2acao === 'nada' && /basta não fazer a opção de março/.test(r.porque));
  t('S1 puro → puro: máquinas sem promessa de janeiro', m.sem === 'amarelo' && !/esperar janeiro/.test(m.porque) && /a partir de julho de 2027/.test(m.porque));
}
{ // Fora do Simples: janeiro só onde faz sentido
  const cp = E.checkup({ ...PADRAO, atual: 'presumido', mix: 70, rbt: 6000000 }), mp = maq(cp);
  t('Presumido/Real: crédito desde janeiro', !mp || (mp.desde === 'jan/2027'));
  const cr = E.checkup({ ...PADRAO, atual: 'real', rbt: 6000000, qBens: 900000 }), mr = maq(cr);
  t('Real hoje: não manda adiar (já credita PIS/Cofins)', !mr || !mr.passos.some(p => /janeiro/.test(p)));
  const cs = E.checkup({ ...PADRAO, atual: 'presumido', mix: 40 }), rs = reg(cs);
  t('Presumido → Simples: sem passos de renúncia ao híbrido', !rs.passos.some(p => /Renunciar/.test(p)) && /15\/10\/2026/.test(rs.porque));
}
const ck = E.checkup(PADRAO);
console.log('Check-up padrão:', { total: ck.total, pontual: ck.pontual, credCliente: ck.credCliente, emJogo: ck.emJogo, rec: ck.rec, regime: ck.ap.find(x => x.id === 'regime').titulo });
console.log(ck.ap.map(x => `${x.sem} ${x.titulo}: ganho ${x.ganho} pontual ${x.pontual} cred ${x.credCliente} jogo ${x.emJogo} ${x.rotulo || ''}`).join('\n'));
console.log(`\nverificações: ${ok}/${ok + falhas.length}`, falhas.length ? 'FALHAS: ' + falhas.join(' | ') : '');
process.exitCode = falhas.length ? 1 : 0;
