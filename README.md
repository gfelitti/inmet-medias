# Qual fórmula o INMET usa para calcular a temperatura média?

Auditoria empírica e explicador interativo que testa **9 fórmulas de média de temperatura** diretamente nos arquivos horários brutos das estações automáticas do INMET contra os balanços climatológicos oficiais publicados pelo instituto.

**Página publicada (GitHub Pages):** https://gfelitti.github.io/inmet-medias/

## Principais achados

Ex-funcionários do INMET afirmam que a regra oficial é a **Média Compensada** — e ela de fato consta nas *Normais Climatológicas* (pp. 22–23). Na prática, porém, o teste direto nos dados brutos mostra que **o INMET usa três métodos diferentes** conforme o tipo de estação e o setor que publica o boletim:

| Escopo / Setor do INMET | Fórmula usada | Evidência empírica |
| :--- | :--- | :--- |
| **Estações Convencionais & Normais (1961–2020)** | **Média Compensada:** `(Tmáx + Tmín + T12Z + 2·T24Z) ÷ 5` | Documentada nas Normais Climatológicas e confirmada em 5/5 balanços de convencionais (0,45°C a 1,15°C abaixo de `(Tmáx+Tmín)/2`). |
| **CAPRE / Brasília · Estações Automáticas** | **Média das 24 horas:** `AVG(todas as leituras horárias válidas)` | **5/5 casos exatos** até 0,1°C (`MAE = 0,026°C`, erro máx. `0,04°C`). A Média Compensada erra até `-0,76°C`. |
| **6º DISME / Região Sul · Estações Automáticas** | **Média Simples:** `(Tmáx + Tmín) ÷ 2` | **3/3 casos com CSV bruto exatos** (`MAE = 0,026°C`) + **6/6 boletins extras de 2025**. Média 24h e Compensada ficam `0,79°C` a `1,39°C` abaixo. |

### Dois vieses críticos revelados pela auditoria

1. **"Maçãs com laranjas" no Sul (6º DISME):** os boletins de automáticas em Porto Alegre (`A801`), Curitiba (`A807`) e Florianópolis (`A806`) calculam a média do mês com `(Tmáx + Tmín) ÷ 2`, mas comparam o resultado diretamente contra a Normal Climatológica 1991–2020 (que é Média Compensada). Em **Curitiba (dez/2024)**, isso inverteu o sinal da manchete: o boletim publicou **+0,3°C acima da normal** (`21,0°C` vs. `20,7°C`), enquanto na mesma fórmula da Normal o mês ficou **-0,49°C abaixo** (`20,21°C`).
2. **Panes noturnas em `AVG 24h`:** no **Inverno 2024 em Porto Velho (`A925`)**, 19 madrugadas sem leitura (04h–07h locais) elevaram `AVG(t_air)` de `26,93°C` (dias completos 24/24h) para `27,67°C` — exatamente o `27,7°C` publicado pela CAPRE. Em **fev/2025**, um apagão noturno total (0% de leituras entre 18h e 07h locais) inflou `A925` para `28,12°C` contra `25,8°C` da convencional `82824`.

## Estrutura do repositório

- [`index.html`](index.html), [`styles.css`](styles.css), [`app.js`](app.js) — explicador interativo estático (HTML/CSS/JS puro, sem dependências externas).
- [`data/audit_data.json`](data/audit_data.json) — base estruturada gerada a partir dos CSVs brutos do INMET (8 casos auditados, 12 capitais em 2024 e séries de disponibilidade horária).
- [`scripts/build_dataset.py`](scripts/build_dataset.py) — pipeline reprodutível em Python 3 puro (apenas biblioteca padrão) que recalcula todas as 9 fórmulas e gera `data/audit_data.json`.

## Como reproduzir localmente

1. Baixe os arquivos horários anuais do [Portal de Dados Históricos do INMET](https://portal.inmet.gov.br/dadoshistoricos) para uma pasta local (ex.: `./raw_csvs`).
2. Execute o script de auditoria:

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
```

3. Para visualizar o explicador localmente:

```bash
python3 -m http.server 8080
```
