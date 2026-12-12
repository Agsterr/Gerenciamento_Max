# Pagamentos e representantes

Duas formas de a pessoa assinar o Salão Max, as duas gerando o mesmo plano pago. O preço da Play é mais alto
(**R$ 58,90** contra **R$ 49,90** no site) para cobrir a taxa da loja (~15%) e sobrar o mesmo líquido:

| Onde | Como | Quem cobra |
|---|---|---|
| **Site** (`/painel/assinatura`, "Meu plano") | Pix, boleto ou cartão, R$ 49,90 | Asaas |
| **App de gestão na Play Store** | assinatura da loja, R$ 58,90 | Google Play (`docs/PLAY_STORE.md`) |

Quem instala o app de gestão **fora da loja** (APK do site) assina pelo Asaas dentro do app (**Meu plano**), como no site.
Quem assina pelo site ou por esse app **durante o teste grátis** só paga no fim dele: a primeira cobrança vence no último
dia do teste e o mês pago conta a partir daí.

O plano vale até o fim do período pago (+1 dia de folga). Cancelar não derruba na hora: o acesso segue até o vencimento.
Quem assinou pelo app não vê o botão do site, e vice-versa (regra de pagamentos da Google). Não mostre o preço do site
dentro do app da loja.

## Como funciona o pagamento pelo site (Asaas)

Mesmo desenho do sistema de estoque (`Gerenciamento_de_estoque`), que já usa o Asaas: o botão **Assinar pelo site**
pede o **CPF ou CNPJ** do titular (o Asaas exige), cria o **cliente** e uma **assinatura mensal** (`billingType
UNDEFINED`) e abre a página da primeira cobrança, onde a pessoa escolhe Pix, boleto ou cartão. **Cartão renova sozinho**;
**Pix e boleto** o Asaas manda por e-mail todo mês, e o plano é estendido quando o pagamento é confirmado (boleto pode
levar 1 a 3 dias). Cada pagamento recebido avisa o servidor por webhook, estende o plano e gera a comissão do
representante. **Cancelar assinatura** (botão em "Meu plano") cancela a cobrança no Asaas. Clicar de novo em "Assinar"
reaproveita a cobrança em aberto, sem criar assinatura duplicada.

O servidor liga o aviso ao salão pelo id da assinatura (ou do cliente, ou pela referência `salon:ID` que vai na
assinatura). Eventos tratados: `PAYMENT_CONFIRMED` e `PAYMENT_RECEIVED` (pago), `PAYMENT_REFUNDED` e
`PAYMENT_CHARGEBACK_REQUESTED` (estorno/contestação: perde acesso do período e a comissão).

## Ligar (uma vez)

**Sem acesso ao servidor:** crie no GitHub (Settings → Secrets and variables → Actions) os secrets `ASAAS_API_KEY` e
`ASAAS_WEBHOOK_TOKEN` e, para testar no sandbox, a variável `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3`. Depois
rode o fluxo **Definir chaves do Asaas** (`.github/workflows/asaas-keys.yml`) na aba Actions: ele grava no `.env` e
reinicia a API. Para passar para produção, troque o secret pela chave `$aact_prod_...`, apague a variável e rode de novo.
Os passos abaixo continuam valendo para o webhook e o teste.

1. **Sandbox (teste):** crie uma conta em https://sandbox.asaas.com, gere a chave de API (Integrações → Chaves de API,
   prefixo `$aact_hmlg_`) e, no `.env` do servidor, coloque `ASAAS_API_KEY`, um `ASAAS_WEBHOOK_TOKEN` inventado por você
   (32+ caracteres, sem espaços) e `ASAAS_BASE_URL=https://api-sandbox.asaas.com/v3`.
2. No Asaas (Integrações → Webhooks → Novo webhook): URL `https://salaomax.focodev.com.br/api/asaas/webhook`, o mesmo
   token em "Token de autenticação", fila ativa, eventos de **Cobranças**.
3. `docker compose up -d`, abra **Meu plano** num salão de teste e clique em **Assinar pelo site**. No sandbox o CPF pode
   ficar em branco (usa um CPF de teste). Para simular o pagamento sem pagar de verdade, confirme a cobrança no painel do
   sandbox ou pela API (`POST /v3/sandbox/payment/{id}/confirm` com o header `access_token`, como faz o sistema de
   estoque). Confira que o plano ficou ativo e que a comissão apareceu para o representante.
4. **Produção:** repita com a conta de produção (chave `$aact_prod_...`, `ASAAS_BASE_URL=https://api.asaas.com/v3`,
   webhook novo na conta de produção). Se a conta já tem webhook de outro sistema (o de estoque), crie um webhook
   separado para esta URL, com um token só dele.

Sem `ASAAS_API_KEY` e `ASAAS_WEBHOOK_TOKEN`, o botão do site não aparece. A chave e o token ficam só no servidor.

**Link para o salão assinar pelo site:** `https://salaomax.focodev.com.br/assinar` (entra e cai em Meu plano). Fica
também no painel do representante, em Divulgar.

## Representantes

- Qualquer pessoa se cadastra em **/representantes** e recebe um **código** e um **link** (`/r/CODIGO`).
- O salão que abrir o link e se cadastrar fica ligado àquele representante (só no cadastro; não muda depois).
- **Cada mensalidade paga** desse salão (site ou Play) gera **R$ 15,00** de comissão (`REFERRAL_COMMISSION_CENTS`).
- **Cancelou**: os próximos meses não geram comissão; o que já foi pago continua do representante.
- **Estornou ou contestou** (estorno, chargeback; na Play, pedido anulado): aquela comissão é perdida.
- A comissão fica **em espera por 7 dias** (`REFERRAL_HOLD_DAYS`, prazo de arrependimento/estorno) e depois fica
  **disponível**. O administrador faz o Pix e clica **Marcar como pago** em *Plataforma → Representantes*.
- O representante vê no painel (`/representante`): link, salões indicados (pagando / em teste / vencido), comissões
  (em espera, disponível, pago, estornado) e informa a chave Pix.

Limitação conhecida: se um estorno acontecer *depois* de a comissão já ter sido repassada, ela aparece como estornada, mas
não há desconto automático do próximo repasse (faça o acerto à mão).

## Preço na Play

O valor se muda no Play Console (plano base da assinatura `salao_max_mensal`), não no código. `PLAY_PRICE_CENTS` (padrão
5890) é só o valor de referência guardado no registro de pagamentos; mantenha igual ao do Play Console. O preço do site
(`ASAAS_PRICE_CENTS`, padrão 4990) vai no link de pagamento criado no Asaas.

## Loja do representante (R$ 49,90/mês pelo Asaas)

- O representante tem **15 dias de teste** a partir da primeira vez que abre a loja (`SHOP_TRIAL_DAYS`) e depois paga
  `SHOP_PRICE_CENTS` (padrão 4990) por mês, pela mesma conta do Asaas dos salões (`ASAAS_API_KEY`, webhook `/api/asaas/webhook`).
- Quem assina **durante o teste** só paga no fim dele: a primeira cobrança vence no último dia do teste e o mês pago conta
  a partir daí. Fora do teste (ou faltando um dia ou menos), vence no dia seguinte.
- A cobrança leva `externalReference = rep:<id do representante>`; o webhook separa pagamento de salão (`salon:<id>`) do da loja.
- Sem assinatura (teste vencido): ele não cadastra produtos nem recebe pedidos novos e a vitrine dos salões pausa; pedidos,
  baixas e comissões antigos continuam visíveis. Estorno tira o acesso pago do período, como no plano do salão.
- O programa de indicação (R$ 15 por mensalidade de salão) continua gratuito e independente da loja.

## Convites entre representantes e salões

- O representante convida um salão que já existe (link `/s/slug` ou e-mail do dono); o salão aceita ou recusa.
- Salão sem representante: aceitar vale na hora. Salão que já tem outro representante: o convite fica **pendente** com aviso
  ("já foi indicada por outro fornecedor") e, ao aceitar, **em espera**, sem comissão.
- Se o plano do salão venceu e ele volta a pagar, o convite aceito mais recente passa a ser o titular e ganha a comissão desse
  pagamento em diante (`InviteService.claimWaiting`, chamado em `ReferralService.recordPayment`).

### Vendas às clientes do salão: quem entrega e o acerto da comissão

Em cada pedido de cliente (vitrine do salão), o representante escolhe como entrega:

- **Direto à cliente:** ele recebe o valor cheio da cliente e acerta a comissão do salão de dois jeitos:
  **em dinheiro** ou **abatendo do que o salão deve** a ele. No abatimento, o sistema dá baixa nos pedidos em aberto
  do salão, do mais antigo para o mais novo. Só é possível abater se a dívida for pelo menos o valor da comissão.
- **No salão:** a cabeleireira entrega à cliente, cobra o valor cheio, fica com a comissão e deve ao representante só a
  parte dele. Essa parte entra no saldo devedor do salão.

## Versão da loja: teste grátis com cartão (Google Play)
- Salão novo (criado a partir de `app.billing.card-required-from`, padrão 2026-12-13) só entra no app da loja depois de assinar
  na Play. A oferta da assinatura no Play Console precisa ter uma fase **teste grátis de 14 dias**; o app escolhe sozinho a
  oferta com teste. Sem essa oferta, o app deixa continuar sem cartão.
- A Play pede o cartão na hora e só cobra a 1ª mensalidade no fim dos 14 dias, se a pessoa não cancelar.
- Durante o teste o servidor libera o plano até o fim dele e **não** registra pagamento/comissão (`PlaySubscription.trial`).
