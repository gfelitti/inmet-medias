# inmet-medias

Teste direto de 9 fórmulas de média de temperatura nos CSVs horários brutos das estações automáticas do INMET contra os boletins oficiais publicados pelo instituto.

Página publicada: https://gfelitti.github.io/inmet-medias/

## O que os testes mostraram

A regra documentada nas Normais Climatológicas (pp. 22-23) é a Média Compensada. Nos testes com dados brutos, porém, apareceram três contas diferentes conforme o tipo de estação e quem gera o boletim:

| Escopo / Setor | Fórmula que bate | Resultado nos testes |
| :--- | :--- | :--- |
| Estações convencionais e Normais (1961-2020) | Média Compensada: `(Tmáx + Tmín + T12Z + 2·T24Z) ÷ 5` | 5/5 boletins de convencionais ficam 0,45°C a 1,15°C abaixo de `(Tmáx+Tmín)/2`. |
| CAPRE (Brasília) · estações automáticas | Média das 24h: `AVG(todas as leituras horárias válidas)` | 5/5 casos batem em 0,1°C (`MAE = 0,026°C`, erro máx. `0,04°C`). A Média Compensada erra até `-0,76°C`. |
| 6º DISME (Região Sul) · estações automáticas | Média simples: `(Tmáx + Tmín) ÷ 2` | 3/3 CSVs brutos (`MAE = 0,026°C`) + 6/6 boletins extras de 2025. Média 24h e Compensada ficam `0,79°C` a `1,39°C` abaixo. |

## Dois efeitos práticos nos números

1. **Comparar `(Tmáx+Tmín)/2` com Normal de Média Compensada:** no 6º DISME, a média mensal usa `(Tmáx+Tmín)/2` e o desvio é calculado contra a Normal 1991-2020 (Compensada). Em Curitiba (dez/2024), o boletim publicou `+0,3°C` acima da normal (`21,0°C` vs. `20,7°C`); na Compensada, o mês deu `20,21°C` (`-0,49°C`). Nas 12 capitais analisadas em 2024 (dias completos 24/24h), `(Tmáx+Tmín)/2` fica em média `+0,85°C` acima da Média Compensada.
2. **Falhas noturnas na média 24h:** no Inverno 2024 em Porto Velho (`A925`), 19 madrugadas sem leitura (04h-07h locais) elevaram `AVG(t_air)` de `26,93°C` (só dias completos) para `27,67°C`, batendo com os `27,7°C` publicados pela CAPRE. Em fev/2025, sem nenhuma leitura entre 18h e 07h locais, o `AVG(t_air)` bruto da `A925` deu `28,12°C` contra `25,8°C` da convencional `82824`.

## Arquivos

- `index.html`, `styles.css`, `app.js`: página estática interativa (HTML/CSS/JS puro).
- `data/audit_data.json`: base gerada a partir dos CSVs brutos do INMET.
- `scripts/build_dataset.py`: script em Python 3 puro (biblioteca padrão) que gera `data/audit_data.json`.

## Como reproduzir

Baixe os CSVs horários anuais do [Portal de Dados Históricos do INMET](https://portal.inmet.gov.br/dadoshistoricos) em `./raw_csvs` e rode:

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
python3 -m http.server 8080
```
