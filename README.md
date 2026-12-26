# inmet-medias (caderno de estudo)

Caderno de estudo aberto para testar qual fórmula o INMET usa na prática para calcular a temperatura média oficial - e documentar as novas dúvidas que apareceram ao cruzar os CSVs horários brutos com os boletins do instituto.

Página publicada: https://gfelitti.github.io/inmet-medias/

## Ponto de partida e o que apareceu até agora

Ex-funcionários do INMET disseram que o instituto usa Média Compensada (que de fato está documentada nas Normais Climatológicas, pp. 22-23). Testamos essa e outras 8 fórmulas direto nos CSVs horários brutos contra boletins oficiais do portal do INMET. Na amostra levantada até agora, apareceram três contas diferentes:

| Escopo / Setor | Fórmula que bateu nos testes | Amostra checada |
| :--- | :--- | :--- |
| Convencionais e Normais (1961-2020) | Média Compensada: `(Tmáx + Tmín + T12Z + 2·T24Z) ÷ 5` | 5/5 boletins de convencionais ficam 0,45°C a 1,15°C abaixo de `(Tmáx+Tmín)/2`. |
| CAPRE (Brasília) · automática `A925` | Média 24h: `AVG(todas as leituras horárias válidas)` | 5/5 casos batem em 0,1°C (`MAE = 0,026°C`, máx. `0,04°C`). Compensada erra até `-0,76°C`. |
| 6º DISME (Sul) · automáticas `A801`/`A807`/`A806` | Média simples: `(Tmáx + Tmín) ÷ 2` | 3/3 CSVs brutos (`MAE = 0,026°C`) + 6/6 boletins extras de 2025. 24h e Compensada ficam `0,79°C` a `1,39°C` abaixo. |

## Dúvidas novas que os dados levantaram

1. **Outras automáticas na CAPRE e nos demais distritos:** os 5 casos da CAPRE aqui são todos de Porto Velho (`A925`). A CAPRE usa `AVG 24h` em outras capitais? E o que fazem os demais distritos (além de 6º, 3º e 7º DISME) e os balanços nacionais?
2. **Fuso UTC-4 nas Normais:** em Porto Velho, Cuiabá e Campo Grande, 12 UTC cai às 08h locais e puxa a Média Compensada para baixo da Média 24h (`+0,12°C` a `+0,27°C` no ano; `+0,67°C` no inverno seco de PVH). As Normais dessas capitais usam 12Z/24Z fixo ou horário local?
3. **Mistura de fórmulas na troca de estação:** no 6º DISME, `(Tmáx+Tmín)/2` é comparado contra a Normal de Média Compensada (em Curitiba dez/2024, `+0,3°C` publicado vs. `-0,49°C` na Compensada). Em quantas capitais a migração de convencional para automática mistura fórmulas sem ajuste?
4. **Escala das falhas noturnas na rede:** em Porto Velho `A925`, 19 madrugadas faltando no Inverno 2024 elevaram `AVG(t_air)` de `26,93°C` (dias completos) para `27,67°C` (igual aos `27,7°C` publicados); em fev/2025, 0% à noite levou `AVG(t_air)` a `28,12°C` contra `25,8°C` da convencional `82824`. Quantas das 564 estações (2000-2025) têm esse tipo de falha?

## Arquivos e reprodução

- `index.html`, `styles.css`, `app.js`: página estática do caderno (HTML/CSS/JS puro).
- `data/audit_data.json`: dados estruturados gerados dos CSVs brutos do INMET.
- `scripts/build_dataset.py`: script em Python 3 puro (biblioteca padrão).

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
python3 -m http.server 8080
```
