# DryTrigger — Plano para o Stellar Hacks: Full Orbit

> **Seguro Paramétrico Contra Seca na Stellar (Protocol 30 "Bell")** Pagamentos automáticos para pequenos produtores rurais usando um oráculo **Weather Guard** multifonte (Open-Meteo + NASA POWER), contratos inteligentes em Soroban e liquidação instantânea em stablecoins.

---

## 1. Visão Geral e Restrições do Hackathon

* **Evento:** Stellar Hacks: Full Orbit (The 2026 Year in Review Hackathon)
* **Prazo Final:** 29 de dezembro de 2026 — 17:00 (UTC-3)
* **Tempo Restante:** 10 dias (a partir de 19 de dezembro de 2026)
* **Rede Alvo:** Stellar Testnet — **Protocol 30 "Bell"**
* **Premiação:** \$10.000 em XLM (Top 10 projetos)

### Critérios de Avaliação (100 pontos)

| Critério | Peso | Nossa Estratégia |
| :--- | :---: | :--- |
| **Working product** | **30 pts** *(desempate)* | Contrato Soroban implantado na Testnet, integração real com Open-Meteo + NASA POWER e inicialização com 1 comando (`docker-compose` / `README.md`). |
| **Innovation** | **25 pts** | Foge de tracks saturadas (paywalls x402, KYC ZK). Introduz um **Weather Guard multifonte** (checagem de divergência e frescor com timestamps em milissegundos do Protocol 30). |
| **Market fit** | **25 pts** | Resolve uma dor latente e real no semiárido brasileiro (ex.: Ceará, Pernambuco) e no Sul Global: eliminar meses de burocracia e perícia em sinistros agrícolas. |
| **Code quality** | **20 pts** | Contrato Rust/Soroban limpo com testes unitários, worker FastAPI tipado, atestação de payload via SHA-256 e documentação transparente do que é real vs. simulado. |

---

## 2. Stack Tecnológica (Protocol 30 "Bell")

* **Smart Contract:** Rust + `soroban-sdk 30.0.0`
* **CLI e Tooling:** `stellar-cli 30.0.1`
* **Frontend:** Next.js + Tailwind CSS + `@stellar/stellar-sdk 17.4.0` (Node 22.12+) + **Stellar Wallets Kit** (suporte a Varial / Freighter)
* **Oracle Worker:** Python + FastAPI + API Open-Meteo + API NASA POWER (ambas gratuitas e sem necessidade de API key)
* **Assistência de IA (OpenCode):** conectar o **Stellar Raven MCP** (`https://raven.stellar.org/mcp`) e os **Stellar Skills** (`https://skills.stellar.org/`).

---

## 3. Arquitetura do Sistema

```text
[API Open-Meteo]   [API NASA POWER]   (Dados reais de chuva por lat/lon)
        \                /
         v              v
  [Oracle Worker (Python / FastAPI)]
   - Consulta precipitação acumulada (mm)
   - Monta JSON canônico + gera payload_hash (SHA-256)
   - Assina e envia `report_and_settle()` para a Testnet
                 |
                 v
  [Contrato Soroban: drytrigger_vault]
   - Valida assinatura do oráculo autorizado
   - Checa frescor (`observed_at_ms` vs `max_staleness_ms`)
   - Checa divergência (`|source_a - source_b| <= max_divergence_mm`)
   - Calcula chuva liquidada: `(source_a + source_b) / 2`
   - Se `settled_mm < threshold_mm` -> payout automático para a carteira do produtor
                 |
                 v
  [Dashboard Web (Next.js)]
   - Presets regionais (ex.: Aracoiaba-CE, Quixadá-CE, Petrolina-PE)
   - Criação de apólice e visualização da liquidez do pool
   - Botões: "Verificar Clima Real" e "Simular Seca (Modo Demo)"
   - Recibo on-chain, hash do payload e link direto para o Stellar Expert
```

### Nota de Transparência (Honest WIP)

Para maximizar a confiança dos juízes:

* **Modo Clima Real (Live Weather Mode):** consulta precipitação real na Open-Meteo e NASA POWER para as coordenadas selecionadas.
* **Modo Simulação de Seca (Demo Drought Mode):** claramente sinalizado na UI e no README, permite que juízes enviem uma leitura abaixo do gatilho (`< threshold_mm`) via oráculo autorizado para testar o payout automático na Testnet na hora.

---

## 4. Estrutura do Repositório (Monorepo)

```text
drytrigger/
├── contracts/
│   └── drytrigger_vault/
│       ├── Cargo.toml
│       └── src/
│           ├── lib.rs          # Contrato principal + lógica Weather Guard
│           └── test.rs         # Testes unitários (payout, sem seca, divergência, stale)
├── oracle-worker/
│   ├── main.py                 # FastAPI + Open-Meteo + NASA POWER + TX Stellar
│   ├── requirements.txt
│   └── .env.example            # Sem secrets/chaves privadas commitadas
├── web/                        # Next.js + Tailwind + Stellar Wallets Kit
├── docker-compose.yml          # Sobe worker + frontend com 1 comando
├── AGENTS.md                   # Instruções claras para juízes/agentes de IA rodarem
└── README.md                   # Problema, arquitetura, Contract ID, TX hashes
```

---

## 5. Cronograma de 10 Dias (19/12 a 29/12/2026)

| Datas | Fase | Entregáveis |
| :--- | :--- | :--- |
| **Dia 1–2** *(19–20/12)* | **Smart Contract** | Implementar `drytrigger_vault` (`init`, `fund_pool`, `create_policy`, `report_and_settle`, `get_policy`, `get_report`). Escrever `test.rs` cobrindo payout, chuva normal, dado vencido (*stale*) e divergência entre fontes. Deploy na Testnet. |
| **Dia 3–4** *(21–22/12)* | **Oracle Worker** | Criar serviço FastAPI integrando Open-Meteo e NASA POWER. Gerar `payload_hash` SHA-256 e enviar transações assinadas de `report_and_settle` para a Testnet via Stellar CLI/SDK. |
| **Dia 5–7** *(23–25/12)* | **Frontend Dashboard** | Construir interface em Next.js com Stellar Wallets Kit (Varial), presets regionais (Aracoiaba-CE, Quixadá-CE, Petrolina-PE), criação de apólice, gatilhos Real/Demo e links do Stellar Expert. |
| **Dia 8** *(26/12)* | **Empacotamento e QA** | Adicionar `docker-compose.yml`, `.env.example` e `AGENTS.md`. Clonar em pasta limpa e testar o fluxo exato que os juízes vão executar. |
| **Dia 9** *(27/12)* | **Vídeo Demo (Opcional)** | Gravar walkthrough curto (90 segundos): criar apólice → consulta real das APIs → simulação de seca → payout instantâneo na Testnet. |
| **Dia 10** *(28–29/12)* | **Polimento e Envio** | Atualizar `README.md` com **Contract ID**, **2–3 TX hashes reais na Testnet** e escopo honesto. Submeter no DoraHacks com folga antes das **17:00 UTC-3**. |

---

## 6. Checklist de Verificação e Evidências On-Chain

Antes de enviar, garantir no `README.md`:

* \[ \] **URL do repositório público** (GitHub / GitLab / Bitbucket)
* \[ \] **Zero secrets / chaves privadas** no histórico git (apenas `.env.example`)
* \[ \] **Contract ID na Testnet** do `drytrigger_vault`
* \[ \] **TX Hash #1:** Inicialização do contrato / depósito de liquidez no pool
* \[ \] **TX Hash #2:** Criação de apólice
* \[ \] **TX Hash #3:** Execução de `report_and_settle` disparando payout automático
* \[ \] **Seção "How to run" de 1 comando** no `README.md` e no `AGENTS.md`
* \[ \] **Todos os commits datados entre 14/12 e 29/12/2026**

---

## 7. Interface do Contrato Soroban

* `init(admin, oracle, token, max_staleness_ms)` — Configura os parâmetros do cofre.
* `fund_pool(sponsor, amount)` — Deposita liquidez para pagamentos no cofre.
* `create_policy(farmer, lat_e6, lon_e6, threshold_mm, payout_amount, max_divergence_mm, duration_ms) -> u64` — Abre uma apólice paramétrica ativa.
* `report_and_settle(oracle, policy_id, source_a_mm, source_b_mm, payload_hash, observed_at_ms) -> bool` — Aplica as regras do **Weather Guard** e transfere `payout_amount` automaticamente se `settled_mm < threshold_mm`.
* `get_policy(policy_id) -> Policy` — Retorna o estado da apólice.
* `get_report(policy_id) -> Option<WeatherReport>` — Retorna o último relatório do oráculo e o hash do payload.

---

## 8. Prompt Direto para Iniciar no OpenCode

Copie e cole este bloco no OpenCode junto com este arquivo:

```text
Você está construindo o projeto DryTrigger para o hackathon Stellar Hacks: Full Orbit (Protocol 30 "Bell").
Siga exatamente o plano em `drytrigger_hackathon_plan.md`.

Regras obrigatórias:
- Usar `soroban-sdk 30.0.0` (Rust), `stellar-cli 30.0.1` e `@stellar/stellar-sdk 17.4.0` (Node 22.12+).
- Nunca commitar chaves privadas ou secrets; criar apenas `.env.example`.
- Manter escopo enxuto, limpo e 100% testável.

Tarefa imediata (Dia 1):
1. Crie a estrutura do monorepo (`contracts/drytrigger_vault`, `oracle-worker`, `web`).
2. Implemente `contracts/drytrigger_vault/Cargo.toml`, `src/lib.rs` e `src/test.rs`.
3. Rode `cargo test` cobrindo: payout automático por seca, chuva acima do gatilho (sem payout), bloqueio por divergência entre fontes e bloqueio por relatório stale.
```