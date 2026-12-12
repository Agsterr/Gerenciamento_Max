import 'dart:async';

import 'package:flutter/material.dart';
import 'package:in_app_purchase/in_app_purchase.dart';
import 'package:in_app_purchase_android/in_app_purchase_android.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';

/// Oferta da assinatura com teste grátis (primeira fase a R$ 0): a Play pede o cartão agora e só cobra no fim do
/// teste, se a pessoa não cancelar.
bool hasFreeTrial(ProductDetails p) {
  if (p is! GooglePlayProductDetails) return false;
  final i = p.subscriptionIndex;
  final offers = p.productDetails.subscriptionOfferDetails;
  if (i == null || offers == null || i >= offers.length) return false;
  final phases = offers[i].pricingPhases;
  return phases.length > 1 && phases.first.priceAmountMicros == 0;
}

/// Preço mensal da oferta (a última fase, depois do teste), não o "grátis" da primeira.
String monthlyPrice(ProductDetails p) {
  if (p is GooglePlayProductDetails) {
    final i = p.subscriptionIndex;
    final offers = p.productDetails.subscriptionOfferDetails;
    if (i != null && offers != null && i < offers.length && offers[i].pricingPhases.isNotEmpty) {
      return offers[i].pricingPhases.last.formattedPrice;
    }
  }
  return p.price;
}

/// Escolhe a oferta: a com teste grátis, se existir; senão a primeira.
ProductDetails pickOffer(List<ProductDetails> offers) =>
    offers.firstWhere(hasFreeTrial, orElse: () => offers.first);

/// Assinatura mensal pela Google Play. O app só entrega o token da compra;
/// quem confirma com o Google e libera o plano é o servidor.
///
/// Com [required] (salão novo na loja) é a porta de entrada: a pessoa só começa os 14 dias grátis depois de colocar
/// o cartão na Play; a 1ª mensalidade é cobrada no fim se ela não cancelar.
class SubscribeScreen extends StatefulWidget {
  const SubscribeScreen({super.key, required this.session, required this.plan, this.required = false, this.onFinished});

  final Session session;
  final PlanInfo plan;
  final bool required;

  /// Na porta de entrada a tela não é uma rota: quem a usa recarrega o plano e segue para o app.
  final VoidCallback? onFinished;

  @override
  State<SubscribeScreen> createState() => _SubscribeScreenState();
}

class _SubscribeScreenState extends State<SubscribeScreen> {
  final _iap = InAppPurchase.instance;
  StreamSubscription<List<PurchaseDetails>>? _sub;
  ProductDetails? _product;
  String? _error;
  bool _loading = true;
  bool _busy = false;
  bool _done = false;

  @override
  void initState() {
    super.initState();
    _sub = _iap.purchaseStream.listen(_onPurchases, onError: (Object e) => _fail(e));
    _loadProduct();
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }

  void _finish() => widget.onFinished != null ? widget.onFinished!() : Navigator.pop(context, true);

  void _fail(Object e) {
    if (mounted) {
      setState(() {
        _busy = false;
        _error = e.toString();
      });
    }
  }

  Future<void> _loadProduct() async {
    try {
      if (!await _iap.isAvailable()) throw 'A Google Play não está disponível neste aparelho.';
      final res = await _iap.queryProductDetails({widget.plan.playProductId});
      if (res.productDetails.isEmpty) throw 'A assinatura ainda não está disponível na loja. Tente mais tarde.';
      if (mounted) setState(() => _product = pickOffer(res.productDetails));
      // a conta Google do celular pode já ter a assinatura (outro aparelho, reinstalação ou outro salão):
      // a Play devolve como "restored" e o servidor decide o que fazer
      unawaited(_iap.restorePurchases().catchError((_) {}));
    } catch (e) {
      _error = e.toString();
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _buy() async {
    final product = _product;
    if (product == null || widget.plan.subscribed) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await _iap.buyNonConsumable(purchaseParam: PurchaseParam(productDetails: product));
    } catch (e) {
      _fail(e);
    }
  }

  Future<void> _onPurchases(List<PurchaseDetails> purchases) async {
    for (final p in purchases) {
      switch (p.status) {
        case PurchaseStatus.pending:
          if (mounted) setState(() => _busy = true);
        case PurchaseStatus.error:
          if (p.pendingCompletePurchase) await _iap.completePurchase(p);
          if (_alreadyOwned(p.error)) {
            // "Você já tem uma assinatura": busca a assinatura da conta Google e confere com o servidor
            if (mounted) setState(() => _busy = true);
            unawaited(_iap.restorePurchases().catchError((Object e) => _fail(e)));
          } else {
            _fail(p.error?.message ?? 'Não foi possível concluir a compra.');
          }
        case PurchaseStatus.canceled:
          if (mounted) setState(() => _busy = false);
          if (p.pendingCompletePurchase) await _iap.completePurchase(p);
        case PurchaseStatus.purchased:
          await _verify(p);
        case PurchaseStatus.restored:
          // conferência ao abrir a tela: sem a pessoa ter tocado em Assinar, erro comum não aparece
          await _verify(p, quiet: !_busy);
      }
    }
  }

  static bool _alreadyOwned(IAPError? e) {
    final text = '${e?.code} ${e?.message} ${e?.details}'.toLowerCase();
    return text.contains('alreadyowned') || text.contains('already_owned') || text.contains('already owned');
  }

  Future<void> _verify(PurchaseDetails p, {bool transfer = false, bool quiet = false}) async {
    if (p.productID != widget.plan.playProductId || _done) return;
    try {
      await widget.session.api.post('/api/billing/play/verify', {
        'productId': p.productID,
        'purchaseToken': p.verificationData.serverVerificationData,
        if (transfer) 'transfer': true,
      });
      if (p.pendingCompletePurchase) await _iap.completePurchase(p);
      if (!mounted) return;
      setState(() {
        _busy = false;
        _done = true;
      });
    } on ApiException catch (e) {
      if (e.code != inOtherSalonCode) return quiet ? null : _fail(e);
      if (p.pendingCompletePurchase) await _iap.completePurchase(p);
      if (!mounted) return;
      setState(() => _busy = false);
      final choice = await showSubscriptionElsewhereDialog(context, e.message);
      if (!mounted) return;
      switch (choice) {
        case SubscriptionElsewhere.move:
          setState(() => _busy = true);
          await _verify(p, transfer: true);
        case SubscriptionElsewhere.manage:
          await openUrl(Uri.parse('https://play.google.com/store/account/subscriptions'));
        case null:
          break;
      }
    } catch (e) {
      if (!quiet) _fail(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final price = _product == null ? null : monthlyPrice(_product!);
    final trial = _product != null && hasFreeTrial(_product!);
    // porta de entrada sem a oferta de teste na loja: não prende a pessoa, deixa seguir sem cartão
    final noOffer = widget.required && !_loading && !trial;
    return PopScope(
      canPop: !widget.required || _done,
      child: Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: !widget.required,
        title: Text(widget.required ? 'Comece seu teste grátis' : 'Assinar o Salão Max'),
        actions: [
          if (widget.required && !_done)
            TextButton(onPressed: () => widget.session.signOut(), child: const Text('Sair')),
        ],
      ),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(20), children: [
          if (!_done && widget.plan.subscribed) ...[
            // já é assinante (aberto por algum atalho antigo): nada de comprar de novo
            Icon(Icons.verified_rounded, size: 72, color: Brand.rose),
            const SizedBox(height: 12),
            Text('Você já é assinante', textAlign: TextAlign.center, style: text.headlineSmall),
            const SizedBox(height: 8),
            const Text('Seu plano completo está ativo. Não é preciso assinar de novo.', textAlign: TextAlign.center),
            const SizedBox(height: 20),
            if (widget.plan.managedByPlay)
              OutlinedButton(
                onPressed: () => openUrl(Uri.parse('https://play.google.com/store/account/subscriptions')),
                child: const Text('Ver na Google Play'),
              ),
            FilledButton(onPressed: () => Navigator.pop(context), child: const Text('Voltar')),
          ] else if (_done) ...[
            Icon(Icons.check_circle_rounded, size: 72, color: Brand.rose),
            const SizedBox(height: 12),
            Text('Assinatura ativa!', textAlign: TextAlign.center, style: text.headlineSmall),
            const SizedBox(height: 8),
            Text(
              widget.required
                  ? 'Seu teste grátis começou. Cancele quando quiser, direto na Google Play.'
                  : 'Obrigado! Seu plano está liberado, sem limites do teste grátis.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 20),
            FilledButton(onPressed: _finish, child: Text(widget.required ? 'Começar a usar' : 'Voltar')),
          ] else ...[
            Text(trial ? '${trialDays(_product!)} dias grátis' : 'Plano completo', style: text.headlineSmall),
            const SizedBox(height: 4),
            Text(
              price == null ? 'Mensal' : (trial ? 'Depois $price por mês' : '$price por mês'),
              style: text.titleLarge?.copyWith(color: Brand.rose),
            ),
            if (trial) ...[
              const SizedBox(height: 8),
              const Text(
                'Você coloca o cartão agora na Google Play, mas nada é cobrado durante o teste. '
                'Se não cancelar até o fim do teste, a 1ª mensalidade é cobrada.',
              ),
            ],
            const SizedBox(height: 16),
            const _Benefit('Profissionais, serviços e clientes sem limite'),
            const _Benefit('Agendamento online pelo seu link e pelo app do cliente'),
            const _Benefit('Financeiro, estoque, lembretes e portfólio de fotos'),
            const _Benefit('Cancele quando quiser, direto na Google Play'),
            const SizedBox(height: 20),
            if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_error!)),
            if (_loading)
              const Center(child: CircularProgressIndicator())
            else
              GradientButton(
                label: _busy ? 'Aguarde...' : (trial ? 'Começar teste grátis' : 'Assinar'),
                icon: Icons.workspace_premium_outlined,
                onPressed: _busy || _product == null ? null : _buy,
              ),
            if (noOffer) ...[
              const SizedBox(height: 8),
              TextButton(
                onPressed: _finish,
                child: const Text('Teste grátis indisponível agora: continuar'),
              ),
            ],
            const SizedBox(height: 12),
            Text(
              trial
                  ? 'Cancele quando quiser em Play Store › Pagamentos e assinaturas › Assinaturas. '
                      'Cancelando antes do fim do teste, você não paga nada. Depois, a cobrança é mensal pela sua conta Google.'
                  : 'A cobrança é feita pela sua conta Google e renova todo mês até você cancelar em '
                      'Play Store › Pagamentos e assinaturas › Assinaturas.',
              style: text.bodySmall?.copyWith(color: Brand.muted),
            ),
          ],
        ]),
      ),
    ));
  }
}

class _Benefit extends StatelessWidget {
  const _Benefit(this.label);

  final String label;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.check_rounded, color: Brand.rose, size: 20),
          const SizedBox(width: 8),
          Expanded(child: Text(label)),
        ]),
      );
}

/// Código que o servidor manda quando a assinatura da conta Google já está em outro salão.
const inOtherSalonCode = 'PLAY_SUBSCRIPTION_IN_OTHER_SALON';

enum SubscriptionElsewhere { move, manage }

/// A conta Google do celular já paga o Salão Max de outro salão: explica e deixa a pessoa escolher.
Future<SubscriptionElsewhere?> showSubscriptionElsewhereDialog(BuildContext context, String message) {
  final text = Theme.of(context).textTheme;
  return showModalBottomSheet<SubscriptionElsewhere>(
    context: context,
    isScrollControlled: true,
    showDragHandle: true,
    builder: (context) => SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.info_outline_rounded, size: 40, color: Brand.rose),
          const SizedBox(height: 8),
          Text('Sua conta Google já tem uma assinatura', textAlign: TextAlign.center, style: text.titleLarge),
          const SizedBox(height: 8),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 8),
          Text(
            'Você pode trazer a assinatura para este salão (o outro volta para o plano grátis) ou cancelar a antiga '
            'na Google Play e assinar de novo aqui.',
            textAlign: TextAlign.center,
            style: text.bodySmall?.copyWith(color: Brand.muted),
          ),
          const SizedBox(height: 16),
          GradientButton(
            label: 'Usar neste salão',
            icon: Icons.swap_horiz_rounded,
            onPressed: () => Navigator.pop(context, SubscriptionElsewhere.move),
          ),
          const SizedBox(height: 8),
          OutlinedButton(
            onPressed: () => Navigator.pop(context, SubscriptionElsewhere.manage),
            child: const Text('Gerenciar na Google Play'),
          ),
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Agora não')),
        ]),
      ),
    ),
  );
}

/// Dias do teste grátis da oferta (fase "P15D" ou "P2W"); 0 se não der para ler.
int trialDays(ProductDetails p) {
  if (!hasFreeTrial(p)) return 0;
  final g = p as GooglePlayProductDetails;
  final period = g.productDetails.subscriptionOfferDetails![g.subscriptionIndex!].pricingPhases.first.billingPeriod;
  final m = RegExp(r'^P(?:(\d+)W)?(?:(\d+)D)?$').firstMatch(period);
  if (m == null) return 0;
  return (int.tryParse(m.group(1) ?? '') ?? 0) * 7 + (int.tryParse(m.group(2) ?? '') ?? 0);
}
