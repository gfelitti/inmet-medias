# inmet-medias (caderno de estudo)

Página publicada: https://gfelitti.github.io/inmet-medias/

## TL;DR

- **A pista inicial:** ex-funcionários do INMET disseram que o instituto usa Média Compensada. Testamos essa e outras 8 fórmulas direto nos CSVs horários brutos contra os boletins oficiais.
- **O que bateu nos dados:** não é uma fórmula só. Muda conforme o tipo de estação e qual equipe do INMET gera o boletim:
  - **Estações convencionais e Normais (1961-2020):** Média Compensada.
  - **Equipe central de Brasília (CAPRE - Centro de Análise e Previsão do Tempo)** na automática de Porto Velho (`A925`, 5 boletins): **Média 24h** (erro médio `0,026°C`).
  - **Escritório regional do Sul (6º DISME - 6º Distrito de Meteorologia)** em automáticas de POA, Curitiba e Florianópolis (3 CSVs brutos + 6 boletins de 2025): **`(Tmáx+Tmín) ÷ 2`** (erro médio `0,026°C`).
- **O que isso mexe nos números:** no Sul, `(Tmáx+Tmín) ÷ 2` é comparado contra a Normal (Compensada), empurrando o desvio para cima (`+0,85°C` na média de 12 capitais em 2024; em Curitiba dez/2024 o sinal trocou de `-0,49°C` para `+0,3°C`). Em Porto Velho (`A925`), falhas de madrugada subiram o `AVG 24h` bruto (`27,67°C` vs. `26,93°C` nos dias completos no Inverno 2024; `28,12°C` vs. `25,8°C` em fev/2025).
- **Status:** caderno aberto. Os testes fecharam a conta nos 8 casos checados, mas levantaram novas dúvidas listadas no fim.

## Amostra testada até agora

| Escopo / Equipe do INMET | Fórmula que bateu | Amostra checada |
| :--- | :--- | :--- |
| Estações convencionais e Normais (1961-2020) | Média Compensada: `(Tmáx + Tmín + T12UTC + 2·T24UTC) ÷ 5` | 5/5 boletins de convencionais ficam 0,45°C a 1,15°C abaixo de `(Tmáx+Tmín)/2`. |
| Sede em Brasília (CAPRE) · automática `A925` | Média 24h: `AVG(todas as leituras horárias válidas)` | 5/5 casos batem em 0,1°C (erro médio `0,026°C`, máx. `0,04°C`). Compensada erra até `-0,76°C`. |
| Regional Sul (6º DISME) · automáticas `A801`/`A807`/`A806` | Média simples: `(Tmáx + Tmín) ÷ 2` | 3/3 CSVs brutos (erro médio `0,026°C`) + 6/6 boletins extras de 2025. 24h e Compensada ficam `0,79°C` a `1,39°C` abaixo. |

## Origem dos dados e metodologia

- **CSVs horários brutos:** baixados do [Portal de Dados Históricos do INMET](https://portal.inmet.gov.br/dadoshistoricos) (arquivos anuais 2022, 2023, 2024 e jan-fev/2025). Colunas usadas: precipitação horária, temperatura do ar instantânea (`t_air`), máxima na hora anterior (`t_max_h`) e mínima na hora anterior (`t_min_h`), todas em UTC. Células vazias e `-9999` são descartadas.
- **Boletins oficiais e Normais:** PDFs publicados em `portal.inmet.gov.br/uploads/` (com link individual na página). Extraímos estação, equipe que assinou o boletim (sede em Brasília / CAPRE ou escritório regional / DISME), período exato, média oficial, Tmín/Tmáx médias, chuva acumulada e Normal de referência.
- **Janelas diárias testadas:** `00-23 UTC`, `01-24 UTC`, horário local (`UTC-3`/`UTC-4`) e janela sinótica `13-12 UTC` (validada conferindo a chuva oficial, ex.: `281,0 mm` em Curitiba fev/2025).
- **9 fórmulas testadas:** `Média 24h` (todas as horas e média de médias diárias), `Média Compensada` (`T24 = 00 UTC D+1`, `T24 = 23 UTC` e horário local `9h/21h`), `(Tmáx+Tmín)/2` (UTC e híbrida `Tmáx_UTC + Tmín_13-12UTC`), e três fórmulas sinóticas (`(T12+T18+T24)/3`, `(T12+T18+2·T24)/4`, `(T00+T06+T12+T18)/4`).
- **Critério e filtros:** erro médio absoluto (MAE), erro máximo e acertos exatos ao arredondar para `0,1°C`. Na comparação das 12 capitais em 2024, filtramos só **dias completos 24/24h** (+ `00 UTC` do dia seguinte) para isolar o efeito puro da fórmula.

### Como reproduzir

- `index.html`, `styles.css`, `app.js`: página estática do caderno (HTML/CSS/JS puro).
- `data/audit_data.json`: dados gerados dos CSVs brutos do INMET.
- `scripts/build_dataset.py`: script em Python 3 puro (biblioteca padrão).

```bash
python3 scripts/build_dataset.py --csv-dir ./raw_csvs
python3 -m http.server 8080
```

## Dúvidas para seguir

1. **A equipe central de Brasília (CAPRE) usa `Média 24h` fora de Porto Velho?** Os 5 casos aqui são todos da `A925`. Falta checar boletins da sede em outras automáticas (`A001` Brasília, `A901` Cuiabá, Manaus, Belém).
2. **O que fazem os outros escritórios regionais (DISMEs) e o balanço nacional?** Além de Brasília, Regional Sul e regionais de Fortaleza/SP, qual fórmula usam as demais regionais e o cálculo da média anual do Brasil inteiro (ex.: 25,02°C em 2024)?
3. **Como o fuso UTC-4 entra nas Normais Climatológicas?** Em Porto Velho, Cuiabá e Campo Grande, 12 UTC cai às 08h locais e puxa a Compensada para baixo da 24h. As Normais dessas capitais usam 12 UTC / 24 UTC fixo ou horário local?
4. **Onde mais houve mistura de fórmula na troca de estação?** Quando uma convencional para (como Porto Alegre `83967` em dez/2024), quantos boletins passam a comparar `(Tmáx+Tmín)/2` contra a Normal de Média Compensada sem aviso?
5. **Qual o tamanho real das falhas noturnas na rede?** Varrer as 564 estações automáticas (2000-2025) para medir quantos meses têm falhas concentradas de madrugada como `A925`, testar o campo `TEMP_MED` da API `apitempo` e definir um corte mínimo de horas/dia.
