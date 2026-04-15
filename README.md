# Detector de Arbitragem (1X2) — Node.js

MVP (fases 1–2) para detectar arbitragem em odds **casa/empate/fora** (1X2), escolher as melhores odds entre várias casas e calcular a divisão ideal do valor apostado.

Os dados ainda são simulados em `src/data/simulated.js`.

## Rodar

Pré-requisito: Node.js 18+.

```bash
npm run start
```

Rodar apenas uma iteração:

```bash
npm run start:once
```

## Parâmetros

O `src/index.js` aceita:

- `--total=100` valor total a ser dividido (padrão: 100)
- `--interval=5000` intervalo em ms (padrão: 5000)
- `--source=theoddsapi|json` fonte de odds (padrão: theoddsapi)
- `--file=caminho` caminho do JSON (necessário quando `--source=json`)
- `--once` executa uma única vez e sai

Exemplo:

```bash
node src/index.js --total=250 --interval=3000
```

Usando arquivo JSON:

```bash
node src/index.js --once --source=json --file=src/data/sample-odds.json
```

## O que imprime

- Jogo (times)
- Melhores odds (e a casa que fornece cada odd)
- Soma da arbitragem (∑ 1/odd)
- Se há oportunidade (`< 1`)
- Stakes sugeridos por resultado, retorno esperado e lucro %

## The Odds API (Fase 3)

Por seguran�a, a chave **n�o** fica no c�digo. Defina a vari�vel de ambiente `THE_ODDS_API_KEY`.

No PowerShell:

```powershell
$env:THE_ODDS_API_KEY = "SUA_CHAVE_AQUI"
node src/index.js --once --source=theoddsapi --sport=auto:brazil_serie_a --regions=eu --markets=h2h
```

Par�metros �teis:

- `--sport=` sport key (veja na documenta��o `/v4/sports`)
- `--regions=` ex: `us`, `uk`, `eu`, `au` (separado por v�rgula)
- `--markets=` para 1X2 use `h2h`
- `--oddsFormat=decimal` (recomendado)
- `--dateFormat=iso`

Observa��o: se voc� colou sua chave aqui no chat, considere **rotacionar** a chave no painel da The Odds API.






## Filtro: somente casas autorizadas (SPA)

Você pode filtrar as casas para considerar **apenas operadores autorizados no Brasil** usando o CSV oficial da SPA.

1) Baixe a planilha/PDF da lista de autorizações da SPA e exporte para CSV (ou gere um CSV equivalente).
2) Rode com:

```powershell
node src/index.js --once --only-authorized-br --spa-csv=CAMINHO_DO_CSV
```

Observações:
- O filtro é **heurístico** (compara `bookmaker.key/title` da The Odds API com domínios/marcas do CSV). Pode precisar de ajustes/mapeamento fino.
- Se não aparecer nada após filtrar, rode sem o filtro para ver quais `bookmakers` a The Odds API está retornando para o seu `sport/regions`.
