import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';

/// Meu plano na versão instalada fora da loja: assina pelo Asaas (Pix, boleto ou cartão). A cobrança abre no navegador e
/// quem libera o plano é o servidor, quando o Asaas avisa o pagamento. A versão da loja usa a Google Play
/// ([SubscribeScreen]) e nunca abre esta tela.
class WebPlanScreen extends StatefulWidget {
  const WebPlanScreen({super.key, required this.session, required this.plan, this.open = openUrl});

  final Session session;
  final PlanInfo plan;

  /// Abre a página da cobrança (trocado nos testes).
  final Future<void> Function(Uri uri) open;

  @override
  State<WebPlanScreen> createState() => _WebPlanScreenState();
}

class _WebPlanScreenState extends State<WebPlanScreen> with WidgetsBindingObserver {
  late PlanInfo _plan = widget.plan;
  final _document = TextEditingController();
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _reload();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _document.dispose();
    super.dispose();
  }

  /// Voltou do navegador: o pagamento pode já ter sido confirmado.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _reload();
  }

  Future<void> _reload() async {
    try {
      final plan = PlanInfo.fromJson(await widget.session.api.get('/api/salon/plan') as Map<String, dynamic>);
      if (mounted) setState(() => _plan = plan);
    } catch (_) {
      // sem internet: fica com o que já tinha
    }
  }

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pay() => _run(() async {
        final digits = _document.text.replaceAll(RegExp(r'\D'), '');
        if (!_plan.managedByWeb && digits.length != 11 && digits.length != 14) {
          throw 'Informe o CPF (11 números) ou o CNPJ (14 números) do titular.';
        }
        final res = await widget.session.api.post('/api/billing/web/checkout', {'cpfCnpj': digits}) as Map<String, dynamic>;
        await widget.open(Uri.parse(res['url'] as String));
        await _reload();
      });

  Future<void> _cancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancelar a assinatura?'),
        content: const Text('Você continua com o plano até o fim do período já pago e não será cobrado de novo.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Voltar')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Cancelar assinatura')),
        ],
      ),
    );
    if (ok != true) return;
    await _run(() async {
      await widget.session.api.post('/api/billing/web/cancel');
      await _reload();
    });
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final plan = _plan;
    final active = plan.status == 'ACTIVE' && plan.paid;
    final canPay = plan.webBillingAvailable && !(active && plan.managedByWeb);
    // quem assina durante o teste só paga no fim dele (o servidor usa a mesma regra para o vencimento)
    final trialEnd = plan.trial && (plan.daysLeft ?? 0) > 1 && plan.trialEndsAt != null
        ? formatDate(DateTime.parse(plan.trialEndsAt!))
        : null;
    final days = plan.daysLeft;
    return Scaffold(
      appBar: AppBar(title: const Text('Meu plano')),
      body: SafeArea(
        child: ListView(padding: const EdgeInsets.all(20), children: [
          Text(
            active ? 'Plano ativo' : plan.trial ? 'Teste grátis' : 'Plano vencido',
            style: text.headlineSmall,
          ),
          if (plan.trial && days != null) Text(days == 1 ? 'Falta 1 dia de teste.' : 'Faltam $days dias de teste.'),
          if (active && days != null) Text(days == 0 ? 'Vence hoje.' : days == 1 ? 'Falta 1 dia para vencer.' : 'Faltam $days dias para vencer.'),
          if (plan.expired)
            const Text('Você ainda vê seus dados, mas para cadastrar e receber agendamentos é preciso ativar o plano.'),
          if (plan.webPriceCents > 0) ...[
            const SizedBox(height: 12),
            Text('${formatMoney(plan.webPriceCents / 100)} por mês', style: text.titleLarge?.copyWith(color: Brand.rose)),
            Text('Pix, boleto ou cartão. Sem limite de profissionais, serviços e clientes.', style: text.bodyMedium),
          ],
          if (canPay && trialEnd != null) ...[
            const SizedBox(height: 16),
            SoftCard(
              child: Text(
                plan.managedByWeb
                    ? 'Assinatura criada: a primeira cobrança vence no fim do teste, em $trialEnd. No boleto, pague uns dias antes.'
                    : 'Assinando agora, você não perde os dias grátis: a primeira cobrança vence só em $trialEnd.',
              ),
            ),
          ],
          if (canPay && !plan.managedByWeb) ...[
            const SizedBox(height: 16),
            TextField(
              controller: _document,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'CPF ou CNPJ do titular'),
            ),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          ],
          const SizedBox(height: 16),
          if (canPay)
            GradientButton(
              label: _busy ? 'Aguarde...' : plan.managedByWeb ? 'Abrir a cobrança' : 'Assinar',
              icon: Icons.workspace_premium_outlined,
              onPressed: _busy ? null : _pay,
            ),
          if (plan.managedByWeb) ...[
            const SizedBox(height: 8),
            OutlinedButton(onPressed: _busy ? null : _cancel, child: const Text('Cancelar assinatura')),
          ],
          const SizedBox(height: 16),
          Text(
            'O pagamento abre no navegador. Depois de pagar, volte ao app: o plano é liberado quando o pagamento é '
            'confirmado (boleto pode levar até 3 dias).',
            style: text.bodySmall?.copyWith(color: Brand.muted),
          ),
        ]),
      ),
    );
  }
}
