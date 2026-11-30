/// Loja dos vendedores (representantes): modelos do que o servidor manda. Valores em centavos.
library;

import 'package:salao_core/salao_core.dart';

int _i(Object? v) => (v as num?)?.toInt() ?? 0;

class ShopProduct {
  ShopProduct.fromJson(Map<String, dynamic> j)
      : id = _i(j['id']),
        name = j['name'] as String? ?? '',
        description = j['description'] as String?,
        kind = j['kind'] as String? ?? 'PRODUCT',
        category = j['category'] as String?,
        costCents = _i(j['costCents']),
        suggestedCents = _i(j['suggestedCents']),
        priceCents = _i(j['priceCents']),
        gainCents = _i(j['gainCents']),
        onPromo = j['onPromo'] as bool? ?? false,
        tags = [for (final t in (j['tags'] as List? ?? const [])) t as String],
        imageUrl = j['imageUrl'] as String?,
        thumbUrl = j['thumbUrl'] as String?,
        hidden = j['hidden'] as bool? ?? false,
        showcase = j['showcase'] as bool? ?? false,
        vendorId = _i(j['vendorId']),
        deliveryDays = (j['deliveryDays'] as num?)?.toInt(),
        customerAllowed = j['customerAllowed'] as bool? ?? true;

  /// Prazo de entrega em dias: 0 = no dia; nulo = a combinar.
  final int? deliveryDays;

  /// false = só para uso do salão (o vendedor não libera para as clientes).
  final bool customerAllowed;
  final int id;
  final String name;
  final String? description;
  final String kind;
  final String? category;
  final int costCents;
  final int suggestedCents;

  /// O que o salão paga (promoção, se houver).
  final int priceCents;

  /// O que sobra para o salão se vender pelo preço sugerido.
  final int gainCents;
  final bool onPromo;
  final List<String> tags;
  final String? imageUrl;
  final String? thumbUrl;
  bool hidden;
  bool showcase;
  final int vendorId;
}

class ShopVendor {
  ShopVendor.fromJson(Map<String, dynamic> j)
      : id = _i(j['id']),
        name = j['name'] as String? ?? '',
        paused = j['paused'] as bool? ?? false,
        products = [for (final p in (j['products'] as List? ?? const [])) ShopProduct.fromJson(p as Map<String, dynamic>)],
        categories = [for (final c in (j['categories'] as List? ?? const [])) c as String],
        deliveryOptions = j['deliveryOptions'] as String? ?? 'BOTH',
        salonDelivery = j['salonDelivery'] as String? ?? 'DIRECT';

  /// O que o vendedor aceita nas vendas às clientes: BOTH, DIRECT ou SALON.
  final String deliveryOptions;

  /// Como este salão quer: DIRECT (o vendedor entrega à cliente) ou SALON (o salão recebe e repassa).
  final String salonDelivery;
  final int id;
  final String name;
  final bool paused;
  final List<ShopProduct> products;
  final List<String> categories;
}

class ShopInvite {
  ShopInvite.fromJson(Map<String, dynamic> j)
      : id = _i(j['id']),
        representativeName = j['representativeName'] as String? ?? '',
        status = j['status'] as String? ?? 'PENDING',
        replacesCurrent = j['replacesCurrent'] as bool? ?? false;

  final int id;
  final String representativeName;
  final String status;
  final bool replacesCurrent;
}

class ShopOrderItem {
  ShopOrderItem.fromJson(Map<String, dynamic> j)
      : name = j['name'] as String? ?? '',
        quantity = _i(j['quantity']),
        unitCents = _i(j['unitCents']);

  final String name;
  final int quantity;
  final int unitCents;
}

class ShopOrder {
  ShopOrder.fromJson(Map<String, dynamic> j)
      : id = _i(j['id']),
        origin = j['origin'] as String? ?? 'SALON',
        status = j['status'] as String? ?? 'PENDING',
        totalCents = _i(j['totalCents']),
        paidCents = _i(j['paidCents']),
        balanceCents = _i(j['balanceCents']),
        commissionCents = _i(j['commissionCents']),
        commissionSettled = j['commissionSettled'] as bool? ?? false,
        delivery = j['delivery'] as String? ?? 'DIRECT',
        commissionMethod = j['commissionMethod'] as String?,
        dueDate = DateTime.tryParse(j['dueDate'] as String? ?? ''),
        deliveryDate = DateTime.tryParse(j['deliveryDate'] as String? ?? ''),
        createdAt = DateTime.tryParse(j['createdAt'] as String? ?? '') ?? DateTime.now(),
        contactName = j['contactName'] as String? ?? '',
        vendorId = _i(j['vendorId']),
        vendorName = j['vendorName'] as String? ?? '',
        items = [for (final i in (j['items'] as List? ?? const [])) ShopOrderItem.fromJson(i as Map<String, dynamic>)];

  final int id;
  final String origin;
  final String status;
  final int totalCents;
  final int paidCents;
  final int balanceCents;
  final int commissionCents;
  final bool commissionSettled;

  /// Pedido de cliente: DIRECT (o vendedor entrega à cliente) ou SALON (entrega no salão).
  final String delivery;

  /// Acerto da comissão: CASH, DISCOUNT (abatida do saldo) ou RETAINED (o salão ficou com ela).
  final String? commissionMethod;

  /// Prazo de pagamento definido pelo vendedor (nulo = sem prazo).
  final DateTime? dueDate;

  /// Entrega prevista (nulo = a combinar).
  final DateTime? deliveryDate;
  final DateTime createdAt;
  final String contactName;
  final int vendorId;
  final String vendorName;
  final List<ShopOrderItem> items;
}

/// Situação do prazo: "Pagar até 30/12", "Vence hoje" ou "Vencido em 28/11"; nulo se não há prazo ou já foi pago.
/// O bool diz se está vencido (ou vence hoje), para pintar de alerta.
(String, bool)? dueText(DateTime? due, int balanceCents) {
  if (due == null || balanceCents <= 0) return null;
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final d = DateTime(due.year, due.month, due.day);
  String dm(DateTime x) => '${x.day.toString().padLeft(2, '0')}/${x.month.toString().padLeft(2, '0')}';
  if (d.isBefore(today)) return ('Vencido em ${dm(d)}', true);
  if (d == today) return ('Vence hoje', true);
  return ('Pagar até ${dm(d)}', false);
}

/// "Entrega no dia", "Entrega em até 7 dias" ou nulo (a combinar).
String? deliveryTerm(int? days) => days == null
    ? null
    : days == 0
        ? 'Entrega no dia'
        : days == 1
            ? 'Entrega em 1 dia'
            : 'Entrega em até $days dias';

/// Entrega do pedido: "Entrega hoje", "Entrega prevista 05/12" ou "Entrega atrasada (02/12)"; nulo se entregue/cancelado.
/// O bool diz se é hoje ou atrasada (para destacar).
(String, bool)? deliveryText(DateTime? date, String status) {
  if (date == null || status == 'DELIVERED' || status == 'CANCELED') return null;
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);
  final d = DateTime(date.year, date.month, date.day);
  String dm(DateTime x) => '${x.day.toString().padLeft(2, '0')}/${x.month.toString().padLeft(2, '0')}';
  if (d.isBefore(today)) return ('Entrega atrasada (${dm(d)})', true);
  if (d == today) return ('Entrega hoje', true);
  return ('Entrega prevista ${dm(d)}', false);
}

/// Como a comissão do salão foi acertada.
const commissionMethodLabel = {
  'CASH': 'recebida em dinheiro',
  'DISCOUNT': 'abatida do seu saldo',
  'RETAINED': 'fica com você',
};

/// Rótulos das situações do pedido.
const shopStatusLabel = {
  'PENDING': 'Pendente',
  'PREPARING': 'Em preparação',
  'SHIPPED': 'Enviado',
  'DELIVERED': 'Entregue',
  'CANCELED': 'Cancelado',
};

const shopTagLabel = {'PROMOCAO': 'Promoção', 'NOVO': 'Novo', 'EQUIPAMENTO': 'Equipamento'};

/// Centavos para texto em reais (ex.: 123450 vira "R$ 1.234,50").
String cents(int value) => formatMoney(value / 100);
