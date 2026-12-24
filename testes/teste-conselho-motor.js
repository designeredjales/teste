// Contas do Conselho Tributário conferidas contra valores calculados à mão e contra o motor do simulador público.
// Uso: node testes/teste-conselho-motor.js conselho-tributario-moveleiro.html simulador-tributario-moveleiro.html
const fs = require('fs'), vm = require('vm');
const ler = (f, a, b, n) => { const s = fs.readFileSync(f, 'utf8'); const t = s.slice(s.indexOf(a), s.indexOf(b)); return vm.runInNewContext(t + ';' + n, { Intl, Math }); };
const M = ler(process.argv[2], '// MOTOR START', '// MOTOR END', 'MOTOR'), E = ler(process.argv[3], '// ENGINE START', '// ENGINE END', 'ENGINE');
let ok = 0, ruim = 0;
const eq = (nome, a, b, tol = 0.01) => { if (Math.abs(a - b) <= tol) ok++; else { ruim++; console.log('FALHA', nome, 'obtido', a, 'esperado', b); } };
const sim = (nome, c) => { if (c) ok++; else { ruim++; console.log('FALHA', nome); } };
const est = { chapas: 0, ferragens: 0, insumos: 0, processo: 0, acabados: 0, fora: 0, importado: 0 };
const base = { regime: 'presumido', hbS1: 'nao', pediuSN: 'nao', anexo: 'II', r26: 3000000, r27: 3000000, ipi: 0, mix: 0, clin: 0, icms: 18, icmsF: 18, ins: 1000000, fornSN: 0, desp: 0, folha: 500000, prol: 100000, outras: 0, cresc: 0, rat: 3, fap: 1, rt: 0, rep: 100, repF: 100, caminho: 'auto', est };

// 2026, Lucro Presumido, à mão
const p = M.regular(base, 'presumido', 2026);
eq('ICMS 2026', p.icms, 540000 - 180000);
eq('PIS/Cofins 2026 sem ICMS na base', p.pc, 3000000 * 0.82 * 0.0365);
eq('INSS patronal + RAT + terceiros + pró-labore', p.inss, 500000 * 0.288 + 20000);
eq('IRPJ', p.irpj, 240000 * 0.15); eq('CSLL', p.csll, 360000 * 0.09);
eq('Lucro 2026', p.lucro, 3000000 - 360000 - 89790 - 164000 - 1000000 - 500000 - 40000 - 100000 - 36000 - 32400);
eq('Lucro = contrato - tributos - custos', p.lucro, p.contrato - p.tributos - p.custos);
// 2026, Lucro Real: crédito de PIS/Cofins nas compras
const r = M.regular(base, 'real', 2026);
eq('PIS/Cofins Real', r.pc, (3000000 * 0.82 - 1000000 * 0.82) * 0.0925);
// 2027, cliente pessoa física: total pago não muda
const p27 = M.regular(base, 'presumido', 2027), k = 0.105, P = 3000000 / (1 + k * 0.82);
eq('Total do cliente PF', p27.contrato, 3000000); eq('Receita sem IBS/CBS', p27.receita, P); eq('Débito', p27.deb, P * 0.82 * k);
const N = 1000000 * 0.82 * (1 - 0.0925); eq('Crédito', p27.cred, N * k); eq('Compras pagas', p27.compras, N / 0.82 + N * k);
eq('Sem PIS/Cofins em 2027', p27.pc, 0); eq('Fechamento 2027', p27.lucro, p27.contrato - p27.tributos - p27.custos);
// cliente empresa paga por fora
const pj = M.regular({ ...base, mix: 100 }, 'presumido', 2027); eq('Cliente empresa: receita líquida mantida', pj.receita, 3000000); eq('Crédito do cliente', pj.credCliente, 3000000 * 0.82 * k);
// LC 224: 10% a mais na presunção só acima de R$ 5 milhões
const x = M.irpjCsllPresumido(7000000); eq('LC 224 IRPJ', x.irpj, 0.15 * (400000 + 176000) + 0.1 * (576000 - 240000)); eq('LC 224 CSLL', x.csll, 0.09 * (600000 + 264000)); eq('LC 224 adicional', x.extra224, 0.25 * 16000 + 0.09 * 24000);
// Igual ao simulador público
for (const R of [900000, 3000000, 5000000, 6600000, 12000000]) { const a = M.irpjCsllPresumido(R), b = E.irpjCsllPresumido(R); eq('IRPJ/CSLL x simulador ' + R, a.irpj + a.csll, b.irpj + b.csll); }
for (const an of ['I', 'II']) for (const R of [150000, 300000, 700000, 1500000, 3400000]) { const a = M.das(an, R), b = E.das(an, R); const ef = b.ef ?? b.efetiva ?? b.aliq; eq('DAS ' + an + ' ' + R, a.ef * 100, ef > 1 ? ef : ef * 100, 1e-6); }
// Simples 2026
const s = { ...base, regime: 'simples', r26: 2400000, r27: 2400000 }, s26 = M.simples(s, 'sn', 2026);
eq('DAS 2026', s26.das, 2400000 * 0.147 - 85500); eq('Simples sem INSS patronal por fora', s26.inss, 0);
const s27 = M.simples(s, 'sn', 2027); eq('Simples puro, PF, mesma receita', s27.contrato, 2400000, 1); eq('Fechamento Simples', s27.lucro, s27.contrato - s27.tributos - s27.custos, 0.5);
const h27 = M.simples(s, 'hb', 2027); eq('Híbrido, PF, mesmo total', h27.contrato, 2400000, 1); eq('Fechamento híbrido', h27.lucro, h27.contrato - h27.tributos - h27.custos, 0.5);
sim('Acima de 3,6 mi sai do modelo', M.apurar({ ...s, r26: 3700000 }).erro); sim('Presumido que não pediu Simples: fechado', M.apurar(base).c27.find(o => o.id === 'sn').st === 'fechado');
const v = M.viradaHibrido(s); if (v.tipo === 'acima') { sim('Virada do híbrido', M.simples({ ...s, mix: v.w + 1 }, 'hb', 2027).lucro > M.simples({ ...s, mix: v.w + 1 }, 'sn', 2027).lucro); } else ok++;
// Estoque (art. 381)
const e = { ...est, chapas: 300000, ferragens: 120000, fora: 20000 };
const q = M.estoque({ ...base, est: e }, 'presumido'); eq('Crédito do estoque', q.credito, 37000); eq('12 parcelas', q.parcela, 37000 / 12); eq('Uso em 2027 apurando em janeiro', q.em2027, 37000 * 11 / 12);
sim('Simples e Real sem direito', !M.estoque({ ...base, regime: 'simples', est: e }, 'presumido').direito && !M.estoque({ ...base, regime: 'real', est: e }, 'real').direito);
// Contrato: o reajuste devolve o resultado de 2026
for (const [rg, via] of [['presumido', 'presumido'], ['presumido', 'real'], ['simples', 'sn'], ['simples', 'hb']]) {
  const i = { ...s, regime: rg, rt: 5, repF: 0 }, ct = { valor: 100000, sinal: 0, mes: 9 }, a = M.contrato(i, ct, via);
  if (a.perda > 0) { const u = { ...ct, valor: 100000 + a.reajuste }, b = M.contrato({ ...i, ins: i.ins * 100000 / u.valor }, u, via); eq('Reajuste ' + rg + '→' + via, b.novo, a.hoje, 0.5); } else ok++;
}
// Sócios
const so = M.socio({ prol: 0, lucro: 1200000, vezes: 12, outros: 0 }, 0.1); eq('Mínimo de 10% em R$ 1,2 mi', so.minimo, 120000); eq('Retenção do ano', so.retido, 120000); eq('Saldo', so.saldo, 0);
const s9 = M.socio({ prol: 0, lucro: 900000, vezes: 12, outros: 0 }, 0.1); eq('Alíquota mínima 5% em R$ 900 mil', s9.minimo, 45000); eq('A restituir', s9.saldo, 45000 - 90000);
const sr = M.socio({ prol: 0, lucro: 1200000, vezes: 12, outros: 0 }, 0.30); eq('Redutor: 30% + 10% - 34%', sr.redutor, 72000); eq('Mínimo com redutor', sr.minimo, 48000);
const sm = M.socio({ prol: 5000, lucro: 600000, vezes: 12, outros: 0 }, 0.1); eq('R$ 50 mil exatos não retêm', sm.retido, 0); eq('Pró-labore de R$ 5 mil: IR zero', sm.ir, 0); eq('INSS 11%', sm.inss, 6600);
eq('INSS no teto', M.socio({ prol: 20000, lucro: 0, vezes: 12, outros: 0 }, 0).inss, 8475.55 * 0.11 * 12);
eq('IRPF anual de R$ 120 mil', M.irpfAnual(120000, 0), (120000 - 17640) * 0.275 - 10904.66);
// Compras
const c = M.cotacao({ preco: 11050, frete: 0, icms: 0, credSN: 0, prazo: 0, regime: 'rr' }, 'presumido', 0); eq('Crédito de 10,5% por fora', c.ibs, 1050); eq('Custo líquido', c.liquido, 10000);
eq('Simples puro não credita', M.cotacao({ preco: 11050, frete: 0, icms: 18, credSN: 0, prazo: 0, regime: 'rr' }, 'sn', 0).liquido, 11050);
eq('Híbrido não credita ICMS', M.cotacao({ preco: 11050, frete: 0, icms: 18, credSN: 0, prazo: 0, regime: 'rr' }, 'hb', 0).icms, 0);
eq('Prazo de 30 dias a 2%', M.cotacao({ preco: 1020, frete: 0, icms: 0, credSN: 0, prazo: 30, regime: 'pf' }, 'sn', 2).liquido, 1000);
// Limites e DAS
const l = M.limites(3000000, 9, 300000); sim('Sublimite em novembro ou dezembro', l.itens[0].mes === 12 && l.itens[1].mes === null); eq('Projeção do ano', l.total, 3900000);
eq('DAS pago a mais', M.conferirDas('II', 2400000, 200000, 25000).dif, 25000 - 200000 * (0.147 - 85500 / 2400000));
console.log(`${ok} de ${ok + ruim} conferências corretas`); process.exit(ruim ? 1 : 0);
