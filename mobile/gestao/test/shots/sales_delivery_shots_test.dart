import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:salao_gestao/session.dart';
import 'package:salao_gestao/shop/purchases_screen.dart';

import '../support/screenshot.dart';

/// "Vendas para minhas clientes" com pedido entregue no salão (API local com o pedido em delivery SALON).
/// Rode: SHOTS=1 SHOT_EMAIL=... SHOT_PASSWORD=... flutter test test/shots/sales_delivery_shots_test.dart --dart-define=API_URL=http://localhost:8085
void main() {
  setUpAll(() async {
    HttpOverrides.global = null;
    await initializeDateFormatting('pt_BR');
  });
  testWidgets('vendas: entrega no salão', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    final s = Session();
    await tester.runAsync(() => s.login(Platform.environment['SHOT_EMAIL'] ?? '', Platform.environment['SHOT_PASSWORD'] ?? ''));
    await shot(tester, PurchasesScreen(session: s), 'vendas_entrega_salao', width: 360, height: 1000, textScale: 1.2,
        before: (t) async => settleNetwork(t));
  }, skip: !shotsEnabled);
}
