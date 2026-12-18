// Verificação da interface: erros de script, estouro horizontal, modo webinar, cenários, semestres,
// totais do Check-up, assistente disponível/indisponível, conferência matemática e premissas legais.
const { chromium } = require('playwright');
const arq = process.argv[2];
let ok = 0, falhas = [];
const chk = (d, c, extra) => { if (c) ok++; else falhas.push(d + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); };

(async () => {
  const b = await chromium.launch();
  const abrir = async (w, sch, mock) => {
    const p = await b.newPage({ viewport: { width: w, height: 1100 }, colorScheme: sch });
    const errs = [];
    p.on('pageerror', e => errs.push(String(e)));
    p.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errs.push(m.text()); });
    if (mock) await p.addInitScript(() => { window.claude = { use: async n => n === 'sample' ? Object.assign(async () => ({ text: 'ok' }), { json: async () => ({}) }) : null }; });
    await p.goto(arq); await p.waitForTimeout(400);
    return { p, errs };
  };
  const aba = async (p, a) => { await p.evaluate(a => { location.hash = a; }, a); await p.waitForTimeout(150); };
  const txt = (p, s) => p.$eval(s, e => e.textContent.trim()).catch(() => null);

  // 1. Sem erros e sem estouro em três larguras, em todas as abas
  for (const [w, sch] of [[1360, 'light'], [820, 'dark'], [390, 'light']]) {
    const { p, errs } = await abrir(w, sch, false);
    for (const a of ['checkup', 'comparar', 'simples', 'presumido', 'real', 'consulta', 'assistente']) {
      await aba(p, a);
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      chk(`sem estouro horizontal ${w}px aba ${a}`, ov <= 0, ov);
    }
    chk(`sem erros de script ${w}px`, errs.length === 0, errs);
    await p.close();
  }

  // 2. Modo webinar, totais e prazos
  const { p, errs } = await abrir(1360, 'light', false);
  await aba(p, 'checkup');
  chk('faixa do modo webinar visível', await p.$eval('#faixa', e => !e.classList.contains('off') && e.offsetHeight > 0));
  chk('faixa avisa que a página é pública e sem confidencialidade', /pública/.test(await txt(p, '#faixa-txt')) && /confidencialidade/.test(await txt(p, '#faixa-txt')));
  chk('etiqueta Dados fictícios no Check-up', (await txt(p, '#ck-ficticio')) === 'Dados fictícios');
  chk('nome da empresa fictício e bloqueado', await p.$eval('#qEmpresa', e => e.readOnly && /Fictícia/.test(e.value)));
  const tiles = await p.evaluate(() => ['ck-anual', 'ck-pontual', 'ck-cred', 'ck-jogo'].map(i => document.getElementById(i).textContent.trim()));
  chk('quatro totais preenchidos', tiles.every(t => t && t.length > 0), tiles);
  chk('aviso de que os totais não se somam', /não se somam/.test(await txt(p, '#ck-sub')));
  // soma dos valores exibidos nas alavancas verdes = total exibido
  const soma = await p.evaluate(() => {
    const n = s => { const m = s.match(/R\$\s?([\d.]+)/); return m ? Number(m[1].replace(/\./g, '')) : 0; };
    let t = 0; document.querySelectorAll('#alavancas .alav').forEach(a => {
      const v = a.querySelector('.valor').textContent; if (a.querySelector('.sem-verde, .verde, [data-sem="verde"]') || /verde/i.test(a.querySelector('.alav-top').innerHTML)) {
        if (!/fora do total|crédito do cliente|em jogo|pontual/.test(v)) t += n(v);
      } });
    return { t, total: n(document.getElementById('ck-anual').textContent) };
  });
  chk('soma das economias exibidas = total exibido', soma.t === soma.total, soma);
  chk('nenhum título promete híbrido para 2027 inteiro', !(await p.$$eval('#alavancas h3', hs => hs.some(h => /híbrido em 2027|híbrido para 2027/i.test(h.textContent)))));
  chk('recomendação de regime fala em 2º semestre', await p.$$eval('#alavancas h3', hs => hs.some(h => /2º semestre de 2027/.test(h.textContent))));
  chk('linha "Depende de" presente', (await p.$$('#alavancas .depende')).length > 0);
  const prazo = await txt(p, '#prazo-info');
  chk('prazo de jan–jun encerrado em 30/10/2026', /encerrada em 30\/10\/2026/.test(prazo), prazo);
  chk('cancelamento de jan–jun até 20/12/2026', /20\/12\/2026/.test(prazo), prazo);
  chk('opção de jul–dez de 1º a 31 de março de 2027', /31 de março de 2027/.test(prazo), prazo);
  chk('fonte dos prazos: Resolução CGSN nº 194/2026', /CGSN nº 194\/2026/.test(prazo), prazo);
  const rel = await txt(p, '#relatorio');
  chk('relatório marcado como DADOS FICTÍCIOS', /DADOS FICTÍCIOS/.test(rel));
  chk('relatório cita a Resolução do Senado nº 61/2026', /Resolução do Senado nº 61\/2026/.test(rel));
  chk('relatório separa os quatro resultados', /Economia estimada/.test(rel) && /Impacto pontual/.test(rel) && /Crédito do cliente/.test(rel) && /Em jogo/.test(rel));
  chk('relatório não diz "conferido com a Receita"', !/conferido com a Receita/i.test(rel));
  chk('cabeçalho não diz "conferido com as Calculadoras"', !/conferido com as Calculadoras/i.test(await txt(p, 'header')));

  // 3. Cenários de alíquota
  await aba(p, 'comparar');
  await p.evaluate(() => { document.querySelector('details.aliq').open = true; });
  const tab = await p.$$eval('#tab-aliq tbody tr', rs => rs.map(r => [...r.cells].map(c => c.textContent.trim())));
  const l27 = tab.find(r => r[0] === '2027'), l33 = tab.find(r => r[0] === '2033');
  chk('tabela: 2027 CBS 10,4% legal', l27 && /10,4/.test(l27[1]) && /legal/.test(l27[3]), l27);
  chk('tabela: 2027 IBS 0,1%', l27 && /0,1/.test(l27[2]), l27);
  chk('tabela: 2033 marcado como projeção', l33 && /projeção/.test(l33[3]), l33);
  chk('campos de projeção bloqueados no cenário atual', await p.$eval('#cbsProj', e => e.disabled));
  await p.click('#cenario button[data-v="antiga"]'); await p.waitForTimeout(150);
  const tabA = await p.$$eval('#tab-aliq tbody tr', rs => rs.map(r => [...r.cells].map(c => c.textContent.trim())));
  chk('cenário antigo: 2027 marcado como estimativa antiga', /estimativa antiga/.test(tabA.find(r => r[0] === '2027')[3]));
  chk('cenário antigo: aviso no resumo do Comparar', /estimativa antiga/.test(await txt(p, '#resumo')));
  await p.click('#cenario button[data-v="manual"]'); await p.waitForTimeout(150);
  chk('personalizar libera os campos', await p.$eval('#cbsProj', e => !e.disabled));
  await p.fill('#cbsProj', '12'); await p.dispatchEvent('#cbsProj', 'input'); await p.waitForTimeout(200);
  const tabM = await p.$$eval('#tab-aliq tbody tr', rs => rs.map(r => [...r.cells].map(c => c.textContent.trim())));
  chk('personalizar: 2027 continua 10,4%', /10,4/.test(tabM.find(r => r[0] === '2027')[1]), tabM.find(r => r[0] === '2027'));
  chk('personalizar: 2033 usa 12%', /12/.test(tabM.find(r => r[0] === '2033')[1]), tabM.find(r => r[0] === '2033'));
  await p.click('#cenario button[data-v="atual"]'); await p.waitForTimeout(150);

  // 4. Semestres do Simples
  await aba(p, 'simples');
  chk('Simples explica 2027 por semestre', /2027 por semestre/.test(await txt(p, '#resumo')));
  await aba(p, 'checkup');
  const antes = await txt(p, '#ck-anual');
  await p.click('#hbS1 button[data-v="sim"]'); await p.waitForTimeout(200);
  const depois = await txt(p, '#ck-anual'), tit = await p.$$eval('#alavancas h3', hs => hs.map(h => h.textContent));
  chk('opção do 1º semestre muda o Check-up', antes !== depois || tit.some(t => /Manter o Simples híbrido|Voltar ao Simples puro/.test(t)), { antes, depois });
  await p.click('#hbS1 button[data-v="nao"]'); await p.waitForTimeout(150);

  // 4b. Os dois estados do 1º semestre: prazos, Comparar, aba Simples, Check-up e relatório coerentes
  const estado = async () => {
    const r = {};
    await aba(p, 'checkup');
    r.prazo = await txt(p, '#prazo-info'); r.resumo = await txt(p, '#ck-resumo'); r.rel = await txt(p, '#relatorio');
    r.alav = await p.$$eval('#alavancas article', as => as.map(a => a.innerText));
    await aba(p, 'comparar'); await p.evaluate(() => { const b = document.querySelector('#linha-tempo button[data-ano="2027"]'); if (b) b.click(); }); await p.waitForTimeout(150);
    r.comp = await txt(p, '#resumo'); r.rank = await txt(p, '.ranking');
    await aba(p, 'simples'); r.simp = await txt(p, '#resumo');
    return r;
  };
  const maqTxt = r => r.alav.find(a => /Máquinas/.test(a)) || '';
  const regTxt = r => r.alav[0] || '';
  const e0 = await estado();
  chk('S1 puro: prazo-info oferece a opção de março', /pode optar pelo híbrido/.test(e0.prazo), e0.prazo);
  chk('S1 puro: check-up diz opção de março', /opção pelo híbrido de 1º a 31 de março de 2027/.test(e0.resumo), e0.resumo);
  chk('S1 puro: máquinas sem "janeiro" como data do crédito', !/Deixar para janeiro|Adiar para janeiro/.test(maqTxt(e0)) && /a partir de julho de 2027/.test(maqTxt(e0)), maqTxt(e0));
  chk('S1 puro: máquinas mostram compras a partir de jul/2027', /compras a partir de jul\/2027/.test(maqTxt(e0)));
  chk('S1 puro: relatório com a opção de março', /julho a dezembro: opção pelo híbrido de 1º a 31 de março/.test(e0.rel) && /compras a partir de jul\/2027/.test(e0.rel));
  chk('S1 puro: Comparar explica as colunas', /pode optar pelo híbrido/.test(e0.comp) && /puro até junho, híbrido depois/.test(e0.rank), e0.comp);
  chk('S1 puro: aba Simples com a opção de março', /opção pelo híbrido de 1º a 31 de março/.test(e0.simp));
  await p.click('#hbS1 button[data-v="sim"]'); await p.waitForTimeout(200);
  const e1 = await estado();
  chk('S1 híbrido: prazo-info mostra continuidade', /continua, sem nova opção/.test(e1.prazo) && /só para quem não optou/.test(e1.prazo), e1.prazo);
  chk('S1 híbrido: check-up mostra continuidade e não pede março', /continua sem nova opção/.test(e1.resumo) && !/opção pelo híbrido de 1º a 31/.test(e1.resumo), e1.resumo);
  chk('S1 híbrido: alavanca de regime sem nova opção', /sem nova opção/.test(regTxt(e1)) && !/Fazer a opção pelo regime regular/.test(regTxt(e1)), regTxt(e1));
  chk('S1 híbrido: máquinas com crédito desde janeiro', /compras a partir de jan\/2027/.test(maqTxt(e1)) && /Deixar para janeiro de 2027/.test(maqTxt(e1)));
  chk('S1 híbrido: valores anuais, sem jul–dez', !e1.alav.some(a => /jul–dez/.test(a)) && /Alavancas verdes com valor anual/.test(await txt(p, '#ck-anual-txt') || 'Alavancas verdes com valor anual'));
  chk('S1 híbrido: relatório com continuidade e sem pedir opção', /julho a dezembro: a opção pelo híbrido de janeiro a junho continua/.test(e1.rel) && !/Fazer a opção pelo regime regular/.test(e1.rel) && !/\(as que dependem do híbrido contam só julho/.test(e1.rel));
  chk('S1 híbrido: Comparar explica as colunas', /continua em julho a dezembro sem nova opção/.test(e1.comp) && /híbrido o ano todo/.test(e1.rank), e1.comp);
  chk('S1 híbrido: aba Simples com continuidade', /o híbrido continua sem nova opção/.test(e1.simp));
  chk('S1: economia anual muda entre os estados', e0.rel !== e1.rel);
  await p.click('#hbS1 button[data-v="nao"]'); await p.waitForTimeout(150);

  // 5. Base do art. 12 na DRE do Presumido
  await aba(p, 'presumido');
  chk('DRE mostra a base do art. 12', /Base de cálculo do IBS\/CBS \(art\. 12\)/.test(await p.content()));
  chk('DRE separa nominal, destacado e custo líquido', /Alíquota nominal · efetiva/.test(await p.content()) && /IBS\/CBS destacado na nota/.test(await p.content()) && /Custo líquido do cliente após o crédito/.test(await p.content()));

  // 6. Conferência matemática e premissas legais
  chk('conferência matemática: todas as contas conferem', /7 de 7 contas conferem/.test(await txt(p, '#conf-status')), await txt(p, '#conf-status'));
  const leg = await txt(p, '#leg-status');
  chk('premissas legais: todas as regras aplicadas', /(\d+) de \1 regras aplicadas/.test(leg), leg);
  chk('tabela de premissas com fontes', (await p.$$('#tab-premissas tbody tr')).length >= 16);

  // 7. Assistente sem o Claude: indisponível e marcado no menu
  await aba(p, 'assistente');
  chk('assistente indisponível fora do claude.ai', /Indisponível/.test(await txt(p, '#assist-disp')), await txt(p, '#assist-disp'));
  chk('aba do assistente marcada como indisponível', await p.$eval('#abas a[data-aba="assistente"]', a => a.dataset.off === '1'));

  // 8. Sair do modo webinar
  await p.click('#faixa-btn'); await p.waitForTimeout(150);
  chk('sair do modo webinar libera o nome', await p.$eval('#qEmpresa', e => !e.readOnly));
  chk('fora do modo webinar a faixa continua avisando que é pública', /Página pública/.test(await txt(p, '#faixa-txt')));
  await p.click('#faixa-btn'); await p.waitForTimeout(150);
  chk('voltar aos dados fictícios', await p.$eval('#qEmpresa', e => e.readOnly && /Fictícia/.test(e.value)));
  chk('sem erros de script na sessão', errs.length === 0, errs);
  await p.close();

  // 9. Assistente com o Claude simulado
  const m = await abrir(1360, 'light', true);
  await aba(m.p, 'assistente'); await m.p.waitForTimeout(200);
  chk('assistente disponível quando o Claude responde', /Disponível/.test(await txt(m.p, '#assist-disp')), await txt(m.p, '#assist-disp'));
  chk('aviso de dados fictícios no assistente', /dados fictícios/.test(await txt(m.p, '#assist-disp')));
  chk('sem erros com o Claude simulado', m.errs.length === 0, m.errs);
  await m.p.close();

  await b.close();
  console.log(`verificações de tela: ${ok}/${ok + falhas.length}`);
  falhas.forEach(f => console.log('FALHOU', f));
  process.exit(falhas.length ? 1 : 0);
})();
