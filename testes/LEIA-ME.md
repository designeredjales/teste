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
