import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:salao_gestao/session.dart';
import 'package:salao_gestao/shop/shop_screen.dart';

import '../support/screenshot.dart';

/// Loja no app do salão: produto na vitrine com "Avisar minhas clientes" e o prazo de entrega.
/// Rode: SHOTS=1 SHOT_EMAIL=... SHOT_PASSWORD=... flutter test test/shots/shop_announce_shots_test.dart --dart-define=API_URL=http://localhost:8085
void main() {
  setUpAll(() async {
    HttpOverrides.global = null;
    await initializeDateFormatting('pt_BR');
  });
  testWidgets('loja: avisar minhas clientes', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    SharedPreferences.setMockInitialValues({});
    final s = Session();
    await tester.runAsync(() => s.login(Platform.environment['SHOT_EMAIL'] ?? '', Platform.environment['SHOT_PASSWORD'] ?? ''));
    await shot(tester, Scaffold(body: ShopScreen(session: s)), 'loja_avisar_clientes', width: 360, height: 1400,
        before: (t) async => settleNetwork(t));
  }, skip: !shotsEnabled);
}
