import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';
import 'shop_models.dart';
import 'shop_report_screen.dart';

/// "Minhas compras": pedidos do salão separados por vendedor (com o que deve a cada um) e as vendas às clientes.
class PurchasesScreen extends StatefulWidget {
  const PurchasesScreen({super.key, required this.session});

  final Session session;

  @override
  State<PurchasesScreen> createState() => _PurchasesScreenState();
}

class _PurchasesScreenState extends State<PurchasesScreen> {
  List<ShopOrder> _orders = [];
  List<ShopOrder> _sales = [];
  Map<String, dynamic>? _balance;
  List<Map<String, dynamic>> _accounts = [];
  bool _loaded = false;
  String? _error;
  int? _vendor;

  ApiClient get _api => widget.session.api;
  String get _key => 'shop:${widget.session.user.salonSlug}';

  @override
  void initState() {
    super.initState();
    _fromCache();
    _load();
  }

  Future<void> _fromCache() async {
    final cached = await LocalCache.read('$_key:purchases');
    if (!mounted || _loaded || cached is! Map) return;
    setState(() => _apply(cached));
  }

  void _apply(Map data) {
    _orders = [for (final o in (data['orders'] as List? ?? const [])) ShopOrder.fromJson(o as Map<String, dynamic>)];
    _sales = [for (final o in (data['sales'] as List? ?? const [])) ShopOrder.fromJson(o as Map<String, dynamic>)];
    _balance = data['balance'] as Map<String, dynamic>?;
    _accounts = [for (final a in (data['accounts'] as List? ?? const [])) (a as Map).cast<String, dynamic>()];
  }

  Future<void> _load() async {
    try {
      final data = {
        'orders': await _api.get('/api/shop/orders'),
        'sales': await _api.get('/api/shop/customer-orders'),
        'balance': await _api.get('/api/shop/balance'),
        'accounts': await _api.get('/api/shop/accounts'),
      };
      await LocalCache.write('$_key:purchases', data);
      if (!mounted) return;
      setState(() {
        _apply(data);
        _loaded = true;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = _orders.isEmpty ? e.toString() : null);
    }
  }

  Future<void> _act(Future<void> Function() fn) async {
    try {
      await fn();
      await _load();
    } catch (e) {
      if (mounted) showError(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final vendors = [for (final v in (_balance?['vendors'] as List? ?? const [])) v as Map<String, dynamic>];
    final orders = _orders.where((o) => _vendor == null || o.vendorId == _vendor).toList();
    final saleCommission = _sales.where((o) => o.delivery == 'DIRECT' && o.status == 'DELIVERED' && !o.commissionSettled).fold<int>(0, (s, o) => s + o.commissionCents);

    return Scaffold(
      appBar: AppBar(title: const Text('Minhas compras'), actions: [
        TextButton.icon(
          onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ShopReportScreen(session: widget.session))),
          icon: const Icon(Icons.bar_chart_rounded),
          label: const Text('Relatório'),
        ),
      ]),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 24),
          children: [
            if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
            if (!_loaded && _orders.isEmpty && _error == null)
              const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator())),
            if (_accounts.isNotEmpty) ...[
              SoftCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Acerto com cada vendedor', style: text.titleMedium),
                  const SizedBox(height: 2),
                  Text('O que você deve, a comissão que o vendedor te deve e quanto fica para acertar.',
                      style: text.bodySmall?.copyWith(color: Brand.muted)),
                  for (final a in _accounts) _AccountRow(a),
                ]),
              ),
              const SizedBox(height: 12),
            ],
            if (_balance != null)
              Row(children: [
                Expanded(child: _Stat('Falta pagar', cents((_balance!['owedCents'] as num).toInt()), color: Brand.rose)),
                const SizedBox(width: 10),
                Expanded(child: _Stat('Já pago', cents((_balance!['paidCents'] as num).toInt()), color: Brand.success)),
              ]),
            if (vendors.length > 1) ...[
              const SizedBox(height: 12),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(children: [
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(label: const Text('Todos'), selected: _vendor == null, onSelected: (_) => setState(() => _vendor = null)),
                  ),
                  for (final v in vendors)
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: Text('${v['vendorName']} · deve ${cents((v['owedCents'] as num).toInt())}'),
                        selected: _vendor == (v['vendorId'] as num).toInt(),
                        onSelected: (_) => setState(() => _vendor = (v['vendorId'] as num).toInt()),
                      ),
                    ),
                ]),
              ),
            ],
            if (_loaded && _orders.isEmpty)
              const EmptyState(icon: Icons.shopping_bag_outlined, title: 'Nenhuma compra ainda', message: 'Seus pedidos aos vendedores aparecem aqui.'),
            for (final o in orders)
              _OrderCard(
                order: o,
                onReceived: () => _act(() async {
                  await _api.post('/api/shop/orders/${o.id}/received');
                }),
                onCancel: () async {
                  if (await confirmDialog(context, 'Cancelar o pedido #${o.id}?', confirm: 'Cancelar pedido', danger: true)) {
                    await _act(() async {
                      await _api.post('/api/shop/orders/${o.id}/cancel');
                    });
                  }
                },
              ),
            if (_sales.isNotEmpty) ...[
              const SectionTitle('Vendas para minhas clientes'),
              Text(
                  'Pedidos das suas clientes pela sua página. O vendedor entrega direto à cliente (e acerta a sua comissão em '
                  'dinheiro ou abatendo do que você deve) ou deixa no salão (você cobra, fica com a comissão e repassa o resto).',
                  style: text.bodySmall?.copyWith(color: Brand.muted)),
              const SizedBox(height: 10),
              _Stat('Comissão a receber', cents(saleCommission), color: Brand.success),
              const SizedBox(height: 10),
              for (final o in _sales)
                Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: SoftCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Row(children: [
                        Expanded(child: Text('${o.contactName} · ${cents(o.totalCents)}', style: text.titleSmall)),
                        _StatusPill(o.status),
                      ]),
                      Text('Entrega: ${o.vendorName}', style: text.bodySmall?.copyWith(color: Brand.muted)),
                      const SizedBox(height: 4),
                      Text(o.items.map((i) => '${i.quantity} × ${i.name}').join(', '), style: text.bodySmall),
                      const SizedBox(height: 4),
                      if (o.delivery == 'SALON')
                        Text(
                          'Entrega no salão: cobre ${cents(o.totalCents)} da cliente, fique com ${cents(o.commissionCents)} '
                          'e repasse ${cents(o.totalCents - o.commissionCents)} ao vendedor'
                          '${o.status == 'CANCELED' ? '' : o.balanceCents > 0 ? ' (falta ${cents(o.balanceCents)})' : ' (já repassado)'}.',
                          style: text.bodySmall?.copyWith(color: Brand.violet, fontWeight: FontWeight.w700),
                        )
                      else
                        Text(
                          'Entrega direto à cliente · sua comissão: ${cents(o.commissionCents)}'
                          '${o.commissionMethod != null ? ' · ${commissionMethodLabel[o.commissionMethod] ?? ''}' : o.status == 'DELIVERED' ? ' · a receber' : o.status == 'CANCELED' ? '' : ' · depois da entrega'}',
                          style: text.bodySmall?.copyWith(color: Brand.success, fontWeight: FontWeight.w700),
                        ),
                    ]),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat(this.label, this.value, {this.color});

  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SoftCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label, style: text.bodySmall?.copyWith(color: Brand.muted)),
        FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(value, style: text.titleLarge?.copyWith(color: color))),
      ]),
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill(this.status);

  final String status;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (status) {
      'PENDING' => (const Color(0xFFFFF3C4), const Color(0xFF7C4A03)),
      'PREPARING' => (const Color(0xFFDDEEFF), const Color(0xFF0B4A86)),
      'SHIPPED' => (const Color(0xFFEDE4FF), const Color(0xFF4C1D95)),
      'DELIVERED' => (const Color(0xFFD9F5E6), const Color(0xFF065F46)),
      _ => (const Color(0xFFE5E7EB), const Color(0xFF374151)),
    };
    return Pill(shopStatusLabel[status] ?? status, color: bg, textColor: fg);
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard({required this.order, required this.onReceived, required this.onCancel});

  final ShopOrder order;
  final VoidCallback onReceived;
  final VoidCallback onCancel;

  static const _steps = ['PENDING', 'PREPARING', 'SHIPPED', 'DELIVERED'];

  @override
  Widget build(BuildContext context) {
    final o = order;
    final text = Theme.of(context).textTheme;
    final step = _steps.indexOf(o.status);
    return Padding(
      padding: const EdgeInsets.only(top: 12),
      child: SoftCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Pedido #${o.id}', style: text.titleMedium),
                Text('Vendedor: ${o.vendorName}', style: text.bodyMedium?.copyWith(color: Brand.rose, fontWeight: FontWeight.w700)),
                Text(DateFormat("dd/MM/yyyy 'às' HH:mm", 'pt_BR').format(o.createdAt), style: text.bodySmall?.copyWith(color: Brand.muted)),
                if (deliveryText(o.deliveryDate, o.status) != null)
                  Text(
                    deliveryText(o.deliveryDate, o.status)!.$1,
                    style: text.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w800, color: deliveryText(o.deliveryDate, o.status)!.$2 ? const Color(0xFFD97706) : null),
                  ),
                if (o.status != 'CANCELED' && dueText(o.dueDate, o.balanceCents) != null)
                  Text(
                    dueText(o.dueDate, o.balanceCents)!.$1,
                    style: text.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                        color: dueText(o.dueDate, o.balanceCents)!.$2
                            ? Brand.rose
                            : Theme.of(context).brightness == Brightness.dark
                                ? const Color(0xFF7CC0FF)
                                : const Color(0xFF0B6BB8)),
                  ),
              ]),
            ),
            _StatusPill(o.status),
          ]),
          if (o.status != 'CANCELED') ...[
            const SizedBox(height: 12),
            Row(children: [
              for (var i = 0; i < _steps.length; i++)
                Expanded(
                  child: Container(
                    height: 6,
                    margin: EdgeInsets.only(right: i < _steps.length - 1 ? 4 : 0),
                    decoration: BoxDecoration(
                      gradient: i <= step ? Brand.gradient : null,
                      color: i <= step ? null : Theme.of(context).colorScheme.outlineVariant,
                      borderRadius: BorderRadius.circular(3),
                    ),
                  ),
                ),
            ]),
            const SizedBox(height: 4),
            Text(shopStatusLabel[o.status] ?? o.status, style: text.labelMedium),
          ],
          const SizedBox(height: 8),
          for (final i in o.items)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(children: [
                Expanded(child: Text('${i.quantity} × ${i.name}')),
                Text(cents(i.quantity * i.unitCents)),
              ]),
            ),
          const Divider(height: 20),
          Wrap(spacing: 18, runSpacing: 6, children: [
            Text('Total ${cents(o.totalCents)}', style: text.titleSmall),
            Text('Pago ${cents(o.paidCents)}', style: text.titleSmall?.copyWith(color: Brand.success)),
            if (o.status != 'CANCELED') Text('Falta ${cents(o.balanceCents)}', style: text.titleSmall?.copyWith(color: Brand.rose)),
          ]),
          if (o.status == 'SHIPPED') ...[
            const SizedBox(height: 10),
            Text('O vendedor enviou. Quando receber, confirme.', style: text.bodySmall),
            const SizedBox(height: 6),
            FilledButton.icon(onPressed: onReceived, icon: const Icon(Icons.check_circle_outline), label: const Text('Confirmar recebimento')),
          ],
          if (o.status == 'PENDING') ...[
            const SizedBox(height: 8),
            Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: onCancel, child: const Text('Cancelar pedido'))),
          ],
        ]),
      ),
    );
  }
}

/// Uma linha do acerto: vendedor, o que o salão deve, a comissão a receber e o resultado.
class _AccountRow extends StatelessWidget {
  const _AccountRow(this.a);

  final Map<String, dynamic> a;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    int c(String k) => (a[k] as num?)?.toInt() ?? 0;
    final net = c('netCents');
    final (label, color) = net > 0
        ? ('Você paga ${cents(net)}', Brand.rose)
        : net < 0
            ? ('Você recebe ${cents(-net)}', Brand.success)
            : ('Tudo certo', Brand.muted);
    return Padding(
      padding: const EdgeInsets.only(top: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text(a['salonName'] as String? ?? '', style: text.titleSmall)),
          Text(label, style: text.titleSmall?.copyWith(color: color)),
        ]),
        Text(
          'Você deve ${cents(c('owesYouCents'))}'
          '${c('youOweCents') > 0 ? ' · comissão a receber ${cents(c('youOweCents'))}' : ''}',
          style: text.bodySmall?.copyWith(color: Brand.muted),
        ),
        if (c('overdueCents') > 0)
          Text('Vencido: ${cents(c('overdueCents'))}', style: text.bodySmall?.copyWith(color: Brand.rose, fontWeight: FontWeight.w800))
        else if (a['nextDue'] is String)
          Text('Próximo pagamento: ${(a['nextDue'] as String).split('-').reversed.join('/')}',
              style: text.bodySmall?.copyWith(fontWeight: FontWeight.w700)),
        if ((a['phone'] as String? ?? '').isNotEmpty)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => openWhatsApp(a['phone'] as String, text: 'Olá, ${a['salonName']}! Sobre o acerto da loja do Salão Max.'),
              icon: const Icon(Icons.chat_rounded, size: 18),
              label: Text('Falar com ${a['salonName']}'),
            ),
          ),
      ]),
    );
  }
}
