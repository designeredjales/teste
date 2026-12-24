// Interface do Conselho Tributário. Uso: node testes/teste-conselho-tela.js http://127.0.0.1:8765/conselho-tributario-moveleiro.html
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const url = process.argv[2], b = await chromium.launch(); let ok = 0, ruim = 0; const erros = [];
  const t = (n, c, x = '') => { if (c) ok++; else { ruim++; console.log('FALHA', n, x); } };
  const ABAS = ['painel', 'regimes', 'contratos', 'estoque', 'socios', 'compras', 'simples', 'agenda', 'ata'];
  const nova = async (w, tema) => { const c = await b.newContext({ viewport: { width: w, height: 900 }, colorScheme: tema, acceptDownloads: true }), p = await c.newPage(); p.on('pageerror', e => erros.push(e.message)); await p.clock.setFixedTime(new Date('2026-12-24T12:00:00')); await p.goto(url); return p; };
  const vai = async (p, a) => { await p.click(`#abas a[href="#${a}"]`); await p.waitForSelector('#v-' + a, { state: 'visible' }); }, txt = (p, s) => p.innerText(s), poe = async (p, k, v) => { await p.fill('#f-' + k, String(v)); };
  for (const [w, tema] of [[1280, 'light'], [700, 'dark'], [390, 'light'], [360, 'dark']]) { const p = await nova(w, tema);
    for (const a of ABAS) { await vai(p, a); t(`${a} ${w}: sem rolagem lateral`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); const x = await txt(p, '#v-' + a); t(`${a} ${w}: sem valor quebrado`, !/NaN|undefined|Infinity|null|\[object/.test(x), x.match(/.{30}(NaN|undefined|Infinity|null).{20}/)?.[0]); } await p.context().close(); }
  const p = await nova(1280, 'light');
  await vai(p, 'estoque'); t('Presumido tem crédito de estoque', (await txt(p, '#r-estoque')).includes('39.313'));
  await p.click('#r-estoque [data-dec]'); t('Botão registra e trava', await p.isDisabled('#r-estoque [data-dec]')); await vai(p, 'agenda'); t('Prazo do inventário', (await txt(p, '#r-agenda')).includes('7 dias'));
  await vai(p, 'ata'); t('Decisão na ata', /1\. Fazer o inventário/.test(await txt(p, '#r-ata'))); t('Exemplo sinalizado na ata', (await txt(p, '#r-ata')).includes('números de exemplo'));
  await vai(p, 'painel'); await poe(p, 'apelido', '<img src=x onerror=alert(1)>'); await vai(p, 'ata'); t('Texto do usuário não vira código', await p.locator('#r-ata img').count() === 0);
  await vai(p, 'painel'); await poe(p, 'apelido', 'Fábrica Teste'); await poe(p, 'r26', 'abc'); t('Número inválido avisa', await p.isVisible('.field[data-c=r26] .msg')); await poe(p, 'r26', '5.400.000,00'); t('Número brasileiro aceito', !(await p.isVisible('.field[data-c=r26] .msg')) && (await txt(p, '#r-painel')).includes('1.256.894'));
  await p.reload(); t('Mantém a reunião ao recarregar', await p.inputValue('#f-apelido') === 'Fábrica Teste');
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#b-salvar')]), arq = path.join(os.tmpdir(), 'conselho-teste.json'); await d.saveAs(arq); t('Nome do arquivo', /^conselho-fabrica-teste-2026-12-24\.json$/.test(d.suggestedFilename()), d.suggestedFilename());
  await vai(p, 'ata'); const [h] = await Promise.all([p.waitForEvent('download'), p.click('#b-ata')]), ha = path.join(os.tmpdir(), 'ata.html'); await h.saveAs(ha); t('Ata em HTML', fs.readFileSync(ha, 'utf8').includes('Fábrica Teste'));
  await p.click('#b-nova'); t('Apagar pede confirmação', (await p.inputValue('#f-apelido')) === 'Fábrica Teste'); await p.click('#b-nova'); t('Começa vazio', await p.inputValue('#f-r26') === '0' && (await txt(p, '#r-painel')).includes('Informe o faturamento'));
  for (const a of ABAS) { await vai(p, a); t(`${a}: vazio sem erro`, !/NaN|undefined|Infinity/.test(await txt(p, '#v-' + a))); }
  await p.setInputFiles('#b-abrir', arq); await vai(p, 'painel'); t('Reabre a reunião', await p.inputValue('#f-apelido') === 'Fábrica Teste' && (await txt(p, '#r-painel')).includes('1.256.894'));
  fs.writeFileSync(arq, '{"a":1}'); await p.setInputFiles('#b-abrir', arq); await p.waitForTimeout(80); t('Recusa arquivo estranho', (await txt(p, '#estado')).includes('Nada foi alterado') && await p.inputValue('#f-apelido') === 'Fábrica Teste');
  fs.writeFileSync(arq, JSON.stringify({ tipo: 'conselho-tributario', e: { apelido: 'X', regime: '"><img src=x>', r26: 'x', r27: -5, socios: [{ nome: '<b>a</b>', lucro: 1e99, vezes: 'z' }], contratos: 'não' } })); await p.setInputFiles('#b-abrir', arq); await p.waitForTimeout(80); await vai(p, 'socios'); t('Arquivo adulterado é limpo', await p.locator('.wrap img').count() === 0 && await p.inputValue('#socios-0-lucro') === '10.000.000.000');
  // Empresa do Simples
  await p.evaluate(() => localStorage.clear()); await p.goto('about:blank'); await p.goto(url); await vai(p, 'painel'); await p.selectOption('#f-regime', 'simples'); t('Campos do Simples aparecem', await p.isVisible('#f-hbS1') && !(await p.isVisible('#f-pediuSN')));
  await poe(p, 'r26', 2400000); await poe(p, 'r27', 2700000); await poe(p, 'ins', 850000); await poe(p, 'folha', 380000); await poe(p, 'desp', 140000); await poe(p, 'outras', 180000);
  await vai(p, 'regimes'); let x = await txt(p, '#r-regimes'); t('Quatro caminhos no Simples', ['Simples puro', 'Simples híbrido', 'Lucro Presumido', 'Lucro Real'].every(n => x.includes(n)) && x.toLowerCase().includes('puro ou híbrido'));
  await vai(p, 'estoque'); t('Simples sem crédito de estoque', (await txt(p, '#r-estoque')).includes('Sem direito')); await vai(p, 'agenda'); x = await txt(p, '#r-agenda'); t('Janela do híbrido na agenda', x.includes('01/03/2027') && x.includes('31/03/2027') && x.includes('29/01/2027'));
  await vai(p, 'painel'); await poe(p, 'r27', 3900000); await vai(p, 'regimes'); x = await txt(p, '#r-regimes'); t('Aviso de limite do Simples', x.includes('O Simples saiu da comparação') && !x.includes('Continuar no')); t('Colunas alinhadas no teste', await p.evaluate(() => [...document.querySelectorAll('#r-regimes table')].every(t => [...t.rows].every(r => r.cells.length === t.rows[0].cells.length))));
  await vai(p, 'painel'); await poe(p, 'r26', 3900000); await vai(p, 'regimes'); t('2026 acima do sublimite explica', (await txt(p, '#r-regimes')).includes('R$ 3,6 milhões'));
  t('Sem erro de script', !erros.length, erros.join(' | ')); console.log(`${ok} de ${ok + ruim} verificações corretas`); await b.close(); process.exit(ruim ? 1 : 0);
})();
