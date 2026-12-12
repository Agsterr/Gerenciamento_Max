import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';
import 'subscribe_screen.dart';

/// Porta de entrada da versão da loja: salão novo (dono) só usa o app depois de assinar na Google Play com a
/// oferta de teste grátis (cartão agora, 1ª mensalidade só no fim dos 14 dias, se não cancelar).
/// Qualquer falha ao consultar o plano deixa entrar: nunca prende quem já usa o app.
class CardGate extends StatefulWidget {
  const CardGate({super.key, required this.session, required this.child});

  final Session session;
  final Widget child;

  @override
  State<CardGate> createState() => _CardGateState();
}

class _CardGateState extends State<CardGate> {
  PlanInfo? _plan;
  bool _checking = true;

  bool get _applies => AppConfig.storeBuild && widget.session.user.isOwner;

  @override
  void initState() {
    super.initState();
    _check();
  }

  Future<void> _check() async {
    if (!_applies) {
      setState(() => _checking = false);
      return;
    }
    try {
      final plan = PlanInfo.fromJson(await widget.session.api.get('/api/salon/plan') as Map<String, dynamic>);
      if (mounted) setState(() => _plan = plan);
    } catch (_) {
      // sem conexão ou erro: segue para o app
    } finally {
      if (mounted) setState(() => _checking = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_checking) return const Scaffold(body: Center(child: CircularProgressIndicator()));
    final plan = _plan;
    if (plan != null && plan.cardRequired) {
      return SubscribeScreen(
        session: widget.session,
        plan: plan,
        required: true,
        onFinished: () => setState(() {
          _plan = null;
          _checking = true;
          _check();
        }),
      );
    }
    return widget.child;
  }
}
