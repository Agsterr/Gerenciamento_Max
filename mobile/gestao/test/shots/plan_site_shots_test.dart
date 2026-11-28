import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:salao_gestao/screens/settings_screen.dart';
import 'package:salao_gestao/session.dart';

import '../support/screenshot.dart';

/// Salão que paga pelo site (Asaas) usando o app da Play: Ajustes mostra "Plano completo ativo", sem "Assinar".
/// Precisa da API local com o salão dona@shots.test em plano PAID e asaas_subscription_id preenchido.
void main() {
  setUpAll(() async {
    HttpOverrides.global = null; // rede de verdade
    await initializeDateFormatting('pt_BR');
  });

  testWidgets('ajustes: plano pago pelo site', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    final s = Session();
    await tester.runAsync(() => s.login('dona@shots.test', 'senha123'));
    await shot(tester, SettingsScreen(session: s), 'ajustes_plano_site', width: 360, height: 900, before: (t) async {
      await settleNetwork(t);
      await t.scrollUntilVisible(find.text('Plano completo ativo'), 300, scrollable: find.byType(Scrollable).first);
      await t.pump();
      expect(find.text('Assinar o plano completo'), findsNothing);
    });
  }, skip: !shotsEnabled);
}
