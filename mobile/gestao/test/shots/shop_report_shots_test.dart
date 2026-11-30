import 'dart:io';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:salao_gestao/session.dart';
import 'package:salao_gestao/shop/shop_report_screen.dart';

import '../support/screenshot.dart';

/// Relatório do salão com os vendedores (API local com compras e vendas).
/// Rode: SHOTS=1 SHOT_EMAIL=... SHOT_PASSWORD=... flutter test test/shots/shop_report_shots_test.dart --dart-define=API_URL=http://localhost:8085
void main() {
  setUpAll(() async {
    HttpOverrides.global = null;
    await initializeDateFormatting('pt_BR');
  });
  for (final (suffix, scale) in [('', 1.0), ('_fonte_grande', 1.4)]) {
    testWidgets('relatório da loja$suffix', (tester) async {
      FlutterSecureStorage.setMockInitialValues({});
      final s = Session();
      await tester.runAsync(() => s.login(Platform.environment['SHOT_EMAIL'] ?? '', Platform.environment['SHOT_PASSWORD'] ?? ''));
      await shot(tester, ShopReportScreen(session: s), 'relatorio_loja$suffix', width: 360, height: 1100, textScale: scale,
          before: (t) async => settleNetwork(t));
    }, skip: !shotsEnabled);
  }
}
