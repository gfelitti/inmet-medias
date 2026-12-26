# inmet-medias (caderno de estudo)

Site: https://gfelitti.github.io/inmet-medias/

## TL;DR

- **Ponto de partida:** ex-funcionários do INMET disseram que o padrão é Média Compensada. Testamos 9 fórmulas nos CSVs horários brutos contra os PDFs oficiais.
- **O que bateu:** não há fórmula única.
  - Manuais e Normais (1961-2020): **Média Compensada**.
  - Sede em Brasília (CAPRE, 5 casos de `A925`): **Média das 24h** (erro médio `0,03°C`).
  - Regional Sul (6º DISME, 3 CSVs + 6 PDFs de 2025): **`(máx+mín) ÷ 2`** (erro médio `0,03°C`).
- **Efeitos:** `(máx+mín) ÷ 2` fica em média `+0,85°C` acima da Compensada (em Curitiba dez/2024, `+0,3°C` no PDF vs. `-0,49°C` na Compensada). Em `A925`, falhas noturnas subiram a Média 24h (`27,67°C` vs. `26,93°C` nos dias completos no Inverno 2024; `28,12°C` vs. `25,8°C` em fev/2025).

## Dados e metodologia

- **CSVs horários:** [portal.inmet.gov.br/dadoshistoricos](https://portal.inmet.gov.br/dadoshistoricos) (2022-fev/2025). Colunas: chuva, `t_air`, `t_max_h`, `t_min_h` (UTC). Vazios e `-9999` descartados.
- **PDFs oficiais:** balanços e Normais em `portal.inmet.gov.br/uploads/`.
- **Testes:** 4 janelas diárias (`00-23 UTC`, `01-24 UTC`, local, `13-12 UTC`), 9 fórmulas, erro médio absoluto e acerto em `0,1°C`. Nas 12 capitais (2024), só dias completos 24/24h.

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
python3 -m http.server 8080
```

## Dúvidas para seguir

1. Sede em Brasília usa Média 24h fora de Porto Velho (`A925`)?
2. Qual fórmula usam os demais regionais e a média anual do Brasil (ex.: 25,02°C em 2024)?
3. No fuso UTC-4, as Normais usam 12/24 UTC fixo ou 9h/21h locais?
4. Em quantas cidades a troca de estação manual por automática misturou fórmulas sem aviso?
5. Em quantas das 564 automáticas (2000-2025) há falhas noturnas como em `A925`, o que retorna o `TEMP_MED` da API do INMET e qual corte mínimo de horas/dia limpa isso?
