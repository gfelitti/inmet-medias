# inmet-medias (caderno de estudo)

Página publicada: https://gfelitti.github.io/inmet-medias/

## TL;DR

- **A pista inicial:** ex-funcionários do INMET disseram que o instituto usa Média Compensada. Testamos essa e outras 8 fórmulas direto nos CSVs horários brutos contra os boletins oficiais.
- **O que bateu nos dados:** não é uma fórmula só. Convencionais e Normais usam **Média Compensada**; na CAPRE (5 casos da automática `A925`) bateu **Média 24h** (`MAE 0,026°C`); no 6º DISME/Sul (3 CSVs brutos + 6 boletins de 2025) bateu **`(Tmáx+Tmín) ÷ 2`** (`MAE 0,026°C`).
- **O que isso mexe nos números:** no Sul, `(Tmáx+Tmín) ÷ 2` é comparado contra a Normal (Compensada), empurrando o desvio para cima (`+0,85°C` na média de 12 capitais em 2024; em Curitiba dez/2024 o sinal trocou de `-0,49°C` para `+0,3°C`). Em Porto Velho (`A925`), falhas de madrugada subiram o `AVG 24h` bruto (`27,67°C` vs. `26,93°C` nos dias completos no Inverno 2024; `28,12°C` vs. `25,8°C` em fev/2025).
- **Status:** caderno aberto. Os testes fecharam a conta nos 8 casos checados, mas levantaram novas dúvidas listadas no fim.

## Amostra testada até agora

| Escopo / Setor | Fórmula que bateu | Amostra checada |
| :--- | :--- | :--- |
| Convencionais e Normais (1961-2020) | Média Compensada: `(Tmáx + Tmín + T12Z + 2·T24Z) ÷ 5` | 5/5 boletins de convencionais ficam 0,45°C a 1,15°C abaixo de `(Tmáx+Tmín)/2`. |
| CAPRE (Brasília) · automática `A925` | Média 24h: `AVG(todas as leituras horárias válidas)` | 5/5 casos batem em 0,1°C (`MAE = 0,026°C`, máx. `0,04°C`). Compensada erra até `-0,76°C`. |
| 6º DISME (Sul) · automáticas `A801`/`A807`/`A806` | Média simples: `(Tmáx + Tmín) ÷ 2` | 3/3 CSVs brutos (`MAE = 0,026°C`) + 6/6 boletins extras de 2025. 24h e Compensada ficam `0,79°C` a `1,39°C` abaixo. |

## Como reproduzir

- `index.html`, `styles.css`, `app.js`: página estática do caderno (HTML/CSS/JS puro).
- `data/audit_data.json`: dados gerados dos CSVs brutos do INMET.
- `scripts/build_dataset.py`: script em Python 3 puro (biblioteca padrão).

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
python3 -m http.server 8080
```

## Dúvidas para seguir

1. **A CAPRE usa `AVG 24h` fora de Porto Velho?** Os 5 casos aqui são todos da `A925`. Falta checar boletins da sede em outras automáticas (`A001` Brasília, `A901` Cuiabá, Manaus, Belém).
2. **O que fazem os outros distritos e o balanço nacional?** Além de CAPRE, 6º DISME e 3º/7º DISME, qual fórmula usam os demais distritos e o cálculo da média anual do Brasil inteiro (ex.: 25,02°C em 2024)?
3. **Como o fuso UTC-4 entra nas Normais Climatológicas?** Em Porto Velho, Cuiabá e Campo Grande, 12 UTC cai às 08h locais e puxa a Compensada para baixo da 24h. As Normais dessas capitais usam 12Z/24Z fixo ou horário local?
4. **Onde mais houve mistura de fórmula na troca de estação?** Quando uma convencional para (como Porto Alegre `83967` em dez/2024), quantos boletins passam a comparar `(Tmáx+Tmín)/2` contra a Normal de Média Compensada sem aviso?
5. **Qual o tamanho real das falhas noturnas na rede?** Varrer as 564 estações automáticas (2000-2025) para medir quantos meses têm falhas concentradas de madrugada como `A925`, testar o campo `TEMP_MED` da API `apitempo` e definir um corte mínimo de horas/dia.
