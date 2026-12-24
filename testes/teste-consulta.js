// Confere a regra de vínculo NCM × classificação da aba "Consulta NCM/NBS" com vereditos já obtidos na
// Calculadora oficial da Receita (v1.7.3, base V0074, 15/03/2027). Roda sem a API; para conferir tudo
// contra a API local, use conferir-consulta-api.js.
const fs = require('fs'), path = require('path');
const htmlArq = process.argv[2];
const html = fs.readFileSync(htmlArq, 'utf8');
const CONSULTA = new Function(html.slice(html.indexOf('// CONSULTA START'), html.indexOf('// CONSULTA END')) + '\nreturn CONSULTA;')();
const D = JSON.parse(fs.readFileSync(path.join(path.dirname(htmlArq), 'dados', 'classificacao.json'), 'utf8'));
const tem = (cod, cd, data = '2027-03-15') => CONSULTA.classesDoCodigo(D, 'ncm', cod, data).some(c => c.cd === cd);
// [NCM, cClassTrib, a Receita aceita?]
const CASOS = [
  ['08109014', '200034', false], ['08129000', '200034', false], ['07042000', '200034', false], // Anexo XV e posição 08.12
  ['07011000', '200034', false], ['08051000', '200034', false], ['07133319', '200034', false], // Anexo XV e Anexo I
  ['07095100', '200034', true], ['07108000', '200034', true], ['07122000', '200034', true],     // vínculo próprio ou fora das exceções
  ['08021100', '200034', true], ['08134010', '200034', true],
  ['10011100', '200034', true], ['10063021', '200034', false], ['12019000', '200034', true],    // cap. 10 sem o arroz do Anexo I
  ['03061110', '200034', false], ['03063600', '200034', true],                                 // crustáceos: exceto lagostas
  ['10063021', '200003', true], ['03021300', '200003', false], ['03028910', '200003', true],    // Anexo I: peixes, exceto salmonídeos etc.
  ['90213991', '200004', false], ['22029900', '200034', true],
];
let ok = 0; const falhas = [];
for (const [cod, cd, esperado] of CASOS) {
  for (const data of ['2026-06-01', '2027-03-15', '2033-03-15']) {
    if (tem(cod, cd, data) === esperado) ok++; else falhas.push(`${cod} × ${cd} em ${data}: esperado ${esperado ? 'aceita' : 'recusa'}`);
  }
}
console.log(`${ok} de ${ok + falhas.length} vereditos da Consulta conferem com a Receita`);
for (const f of falhas) console.log('  FALHA', f);
process.exitCode = falhas.length ? 1 : 0;
