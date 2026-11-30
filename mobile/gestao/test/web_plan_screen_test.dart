import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:salao_core/salao_core.dart';
import 'package:salao_gestao/screens/web_plan_screen.dart';
import 'package:salao_gestao/session.dart';

import 'support/screenshot.dart';

Map<String, Object?> _plan({String status = 'TRIAL', bool managedByWeb = false}) => {
      'status': status,
      'plan': status == 'ACTIVE' ? 'PAID' : 'TRIAL',
      'trialEndsAt': '2026-12-13T18:38:00',
      'daysLeft': status == 'EXPIRED' ? 0 : 13,
      'professionals': {'used': 1, 'max': 2},
      'services': {'used': 3, 'max': 5},
      'customers': {'used': 4, 'max': 10},
      'webBillingAvailable': true,
      'webPriceCents': 4990,
      'managedByWeb': managedByWeb,
    };

/// Meu plano da versão instalada fora da loja: assinatura pelo Asaas.
void main() {
  setUpAll(() async => initializeDateFormatting('pt_BR'));

  (Session, List<String>) server(Map<String, Object?> plan) {
    final posted = <String>[];
    final client = MockClient((req) async {
      if (req.method == 'POST') {
        posted.add('${req.url.path} ${req.body}');
        return http.Response(jsonEncode({'url': 'https://pagamento.test/fatura'}), 200, headers: {'content-type': 'application/json'});
      }
      return http.Response(jsonEncode(plan), 200, headers: {'content-type': 'application/json'});
    });
    return (Session(httpClient: client), posted);
  }

  testWidgets('pede o CPF, abre a cobrança no navegador e avisa que só vence no fim do teste', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    final (session, posted) = server(_plan());
    final opened = <Uri>[];
    await tester.pumpWidget(MaterialApp(
      home: WebPlanScreen(session: session, plan: PlanInfo.fromJson(_plan()), open: (u) async => opened.add(u)),
    ));
    await tester.pumpAndSettle();
    expect(find.textContaining('vence só em 13/12/2026'), findsOneWidget);

    await tester.scrollUntilVisible(find.text('Assinar'), 200, scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('Assinar'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Informe o CPF'), findsOneWidget);
    expect(posted, isEmpty);

    await tester.enterText(find.byType(TextField), '529.982.247-25');
    await tester.ensureVisible(find.text('Assinar'));
    await tester.tap(find.text('Assinar'));
    await tester.pumpAndSettle();
    expect(posted.single, '/api/billing/web/checkout {"cpfCnpj":"52998224725"}');
    expect(opened.single.toString(), 'https://pagamento.test/fatura');
  });

  testWidgets('com assinatura criada: abre a cobrança sem pedir CPF e permite cancelar', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    final (session, _) = server(_plan(managedByWeb: true));
    await tester.pumpWidget(MaterialApp(home: WebPlanScreen(session: session, plan: PlanInfo.fromJson(_plan(managedByWeb: true)))));
    await tester.pumpAndSettle();
    expect(find.byType(TextField), findsNothing);
    await tester.scrollUntilVisible(find.text('Cancelar assinatura'), 200, scrollable: find.byType(Scrollable).first);
    expect(find.text('Abrir a cobrança'), findsOneWidget);
  });

  for (final (suffix, scale) in [('', 1.0), ('_fonte_grande', 1.4)]) {
    testWidgets('captura: meu plano$suffix', (tester) async {
      for (final (name, status, byWeb) in [('teste', 'TRIAL', false), ('com_assinatura', 'TRIAL', true), ('vencido', 'EXPIRED', false)]) {
        FlutterSecureStorage.setMockInitialValues({});
        final plan = _plan(status: status, managedByWeb: byWeb);
        final (session, _) = server(plan);
        await shot(tester, WebPlanScreen(key: ValueKey(name), session: session, plan: PlanInfo.fromJson(plan)), 'web_plano_$name$suffix',
            width: 360, height: 800, textScale: scale, dark: false);
      }
    }, skip: !shotsEnabled);
  }
}
