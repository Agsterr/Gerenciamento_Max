import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';
import 'shop_models.dart';

/// Relatório do salão com os vendedores no período: compras para o salão, vendas às clientes,
/// a comissão (e como foi acertada), o que pagou e quanto deve hoje a cada vendedor.
class ShopReportScreen extends StatefulWidget {
  const ShopReportScreen({super.key, required this.session});

  final Session session;

  @override
  State<ShopReportScreen> createState() => _ShopReportScreenState();
}

enum _Period { month, last, days90 }

class _ShopReportScreenState extends State<ShopReportScreen> {
  _Period _period = _Period.month;
  Map<String, dynamic>? _report;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  static String _iso(DateTime d) =>
      '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  (String, String) _range() {
    final now = DateTime.now();
    return switch (_period) {
      _Period.month => (_iso(DateTime(now.year, now.month, 1)), _iso(now)),
      _Period.last => (_iso(DateTime(now.year, now.month - 1, 1)), _iso(DateTime(now.year, now.month, 0))),
      _Period.days90 => (_iso(now.subtract(const Duration(days: 89))), _iso(now)),
    };
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final (from, to) = _range();
    try {
      final r = await widget.session.api.get('/api/shop/report?from=$from&to=$to') as Map<String, dynamic>;
      if (mounted) {
        setState(() {
          _report = r;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = e.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static int _c(Object? v) => (v as num?)?.toInt() ?? 0;

  static String _date(String iso) => iso.split('-').reversed.join('/');

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final r = _report;
    final t = (r?['totals'] as Map?)?.cast<String, dynamic>() ?? const {};
    final vendors = [for (final v in (r?['salons'] as List? ?? const [])) (v as Map).cast<String, dynamic>()];
    final products = [for (final p in (r?['products'] as List? ?? const [])) (p as Map).cast<String, dynamic>()];
    return Scaffold(
      appBar: AppBar(title: const Text('Relatório')),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (p, label) in [(_Period.month, 'Este mês'), (_Period.last, 'Mês passado'), (_Period.days90, '90 dias')])
              ChoiceChip(
                label: Text(label),
                selected: _period == p,
                onSelected: (_) {
                  setState(() => _period = p);
                  _load();
                },
              ),
          ]),
          const SizedBox(height: 8),
          if (r != null)
            Text('${_date(r['from'] as String)} a ${_date(r['to'] as String)}', style: text.bodySmall?.copyWith(color: Brand.muted)),
          if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
          if (_loading && r == null) const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
          if (r != null) ...[
            const SizedBox(height: 10),
            _Grid([
              ('Compras para o salão', cents(_c(t['ownTotalCents'])), '${_c(t['ownOrders'])} pedido(s)', null),
              ('Vendas às clientes', cents(_c(t['customerTotalCents'])), '${_c(t['customerOrders'])} pedido(s)', null),
              ('Sua comissão', cents(_c(t['commissionCents'])), 'das vendas às clientes', Brand.success),
              ('Comissão a receber', cents(_c(t['commissionOpenCents'])), 'entregues e não acertadas', null),
              ('Pago aos vendedores', cents(_c(t['receivedCents'])), 'no período', null),
              ('Você deve hoje', cents(_c(t['owedNowCents'])), 'saldo atual', _c(t['owedNowCents']) > 0 ? Brand.rose : null),
            ]),
            const SectionTitle('Por vendedor'),
            if (vendors.isEmpty)
              Text('Nenhum movimento no período.', style: text.bodyMedium?.copyWith(color: Brand.muted))
            else
              for (final v in vendors)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: SoftCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text(v['salonName'] as String? ?? '', style: text.titleMedium)),
                        Text('Deve ${cents(_c(v['owedNowCents']))}',
                            style: text.titleSmall?.copyWith(color: _c(v['owedNowCents']) > 0 ? Brand.rose : Brand.muted)),
                      ]),
                      const SizedBox(height: 4),
                      Text('Compras: ${cents(_c(v['ownTotalCents']))} (${_c(v['ownOrders'])}) · pago ${cents(_c(v['receivedCents']))}',
                          style: text.bodySmall),
                      Text('Vendas às clientes: ${cents(_c(v['customerTotalCents']))} (${_c(v['customerOrders'])})', style: text.bodySmall),
                      Text(
                        'Sua comissão: ${cents(_c(v['commissionCents']))}'
                        '${_c(v['commissionCashCents']) > 0 ? ' · dinheiro ${cents(_c(v['commissionCashCents']))}' : ''}'
                        '${_c(v['commissionDiscountCents']) > 0 ? ' · abatida ${cents(_c(v['commissionDiscountCents']))}' : ''}'
                        '${_c(v['commissionRetainedCents']) > 0 ? ' · ficou no salão ${cents(_c(v['commissionRetainedCents']))}' : ''}'
                        '${_c(v['commissionOpenCents']) > 0 ? ' · a receber ${cents(_c(v['commissionOpenCents']))}' : ''}',
                        style: text.bodySmall?.copyWith(color: Brand.success, fontWeight: FontWeight.w700),
                      ),
                    ]),
                  ),
                ),
            if (products.isNotEmpty) ...[
              const SectionTitle('Produtos no período'),
              SoftCard(
                child: Column(children: [
                  for (final p in products)
                    Padding(
                      padding: const EdgeInsets.symmetric(vertical: 4),
                      child: Row(children: [
                        Expanded(child: Text('${_c(p['quantity'])} × ${p['name']}', style: text.bodyMedium)),
                        Text(cents(_c(p['totalCents'])), style: text.titleSmall),
                      ]),
                    ),
                ]),
              ),
            ],
          ],
        ]),
      ),
    );
  }
}

/// Cartões de totais em duas colunas.
class _Grid extends StatelessWidget {
  const _Grid(this.items);

  final List<(String, String, String, Color?)> items;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return LayoutBuilder(builder: (context, c) {
      final w = (c.maxWidth - 10) / 2;
      return Wrap(spacing: 10, runSpacing: 10, children: [
        for (final (label, value, hint, color) in items)
          SizedBox(
            width: w,
            child: SoftCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(label, style: text.bodySmall?.copyWith(color: Brand.muted)),
                FittedBox(
                  fit: BoxFit.scaleDown,
                  alignment: Alignment.centerLeft,
                  child: Text(value, style: text.titleLarge?.copyWith(color: color)),
                ),
                Text(hint, style: text.labelSmall?.copyWith(color: Brand.muted), maxLines: 2),
              ]),
            ),
          ),
      ]);
    });
  }
}
