# Testes do Simulador Tributário Moveleiro

Dois tipos de verificação, que não se confundem:

1. **Conferência matemática do motor** (na própria página, em Anexos): 7 casos refeitos com os números das Calculadoras oficiais da Receita Federal. Confirma que as contas (base, arredondamento, redução, DAS) batem. As alíquotas desses casos são de exemplo e não confirmam as alíquotas legais nem as recomendações.
2. **Premissas legais** (na página, em Anexos, e em `teste-premissas-motor.js`): confirma que o motor aplica a CBS de 2027 (10,5% − 0,1 = 10,4%), o IBS de 0,05% + 0,05%, a base do art. 12 da LC 214, os semestres do Simples híbrido em 2027 (nos dois estados do 1º semestre: Simples puro com opção em março, ou híbrido que continua em julho sem nova opção), o momento do crédito em máquinas por regime, a marcação de 2028 em diante como projeção e a soma dos totais do Check-up. Não confirma que a lei não mudou: as fontes e datas estão na tabela de premissas.

Rodar:

```bash
node testes/teste-premissas-motor.js simulador-tributario-moveleiro.html
```

```bash
python3 testes/servidor-utf8.py . &
node testes/teste-tela.js http://127.0.0.1:8765/simulador-tributario-moveleiro.html
```

O segundo usa o Playwright e confere a interface: erros de script, três larguras de tela, modo webinar, cenários de alíquota, semestres, totais e disponibilidade do assistente.

## Consulta NCM/NBS

A aba Consulta usa `dados/classificacao.json`, exportado da base da Calculadora da Receita sem alteração. O vínculo entre NCM e classificação segue a regra do `NcmAplicavelService` da Receita: o anexo é gravado como um vínculo genérico repetido, uma cópia por exceção (o item 14 do Anexo VII, por exemplo, vira 15 linhas `07` e 12 linhas `08`, cada uma com uma exceção), e **a exceção vale para a classificação inteira**, não só para a linha em que está. Ler cada linha isoladamente faz a soma das cópias cobrir o capítulo todo, que era o erro corrigido em 200034, 200003 e 200004.

```bash
node testes/teste-consulta.js simulador-tributario-moveleiro.html
```

Roda sem a API: 21 pares NCM × classificação com o veredito já obtido na Calculadora oficial, nos três anos da tela.

```bash
node testes/conferir-consulta-api.js simulador-tributario-moveleiro.html http://127.0.0.1:8080 2027-03-15
```

Precisa da Calculadora oficial rodando localmente no perfil `offline` (repositório `ReceitaFederal/calculadora-rtc-regime-regular`, Java 25). Testa todos os NCM e NBS cobertos por alguma lista de classificação, onde a página e a Receita podem divergir, mais uma amostra de códigos fora das listas. Sai com código 1 se houver divergência. Em datas de 2026 o endpoint de regime geral responde REG-036 e o resultado fica inconclusivo.

## Conselho Tributário Moveleiro

`conselho-tributario-moveleiro.html` é um app separado, para reunião com cliente. Não usa rede nem IA: as contas rodam na página. Os números ficam no navegador e no arquivo JSON que a pessoa salva.

```bash
node testes/teste-conselho-motor.js conselho-tributario-moveleiro.html simulador-tributario-moveleiro.html
```

Confere 72 contas: casos feitos à mão (ICMS, PIS/Cofins, INSS, IRPJ/CSLL, IBS/CBS, estoque, sócios, compras, limites do Simples) e o cruzamento do IRPJ/CSLL e do DAS com o motor do simulador.

```bash
node testes/teste-conselho-tela.js http://127.0.0.1:8765/conselho-tributario-moveleiro.html
```

Precisa do servidor `servidor-utf8.py` ligado. Confere as nove abas em quatro larguras, claro e escuro, salvar e reabrir a reunião, arquivo adulterado, ata e avisos do Simples.

As contas não confirmam que a lei não mudou. As fontes estão no fim da página.
