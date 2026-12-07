import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:intl/date_symbol_data_local.dart';
import 'package:salao_gestao/guide/flows.dart';
import 'package:salao_gestao/guide/guided_flow.dart';
import 'package:salao_gestao/screens/catalog_screen.dart';
import 'package:salao_gestao/session.dart';

import '../support/screenshot.dart';

http.Response _json(Object body) =>
    http.Response(jsonEncode(body), 200, headers: {'content-type': 'application/json; charset=utf-8'});

Future<Session> _session() async {
  FlutterSecureStorage.setMockInitialValues({'jwt': 'x'});
  final client = MockClient((req) async {
    if (req.method == 'POST') return _json({'id': 7});
    switch (req.url.path) {
      case '/api/me':
        return _json({'id': 1, 'name': 'Ana Paula', 'email': 'ana@x.com', 'role': 'OWNER', 'salonId': 1, 'salonSlug': 'studio-ana'});
      default:
        return _json(<Object>[]);
    }
  });
  final session = Session(httpClient: client);
  await session.restore();
  return session;
}

Future<void> _tapText(WidgetTester t, String s) async {
  await t.tap(find.text(s).last);
  await t.pumpAndSettle();
}

void main() {
  setUpAll(() => initializeDateFormatting('pt_BR'));

  Future<void> flow(WidgetTester tester, String name, {int at = 0, double textScale = 1, bool dark = true, Future<void> Function(WidgetTester)? before}) async {
    final s = await _session();
    await shot(tester, GuidedFlow(title: 'Primeiros passos', steps: firstSteps(s), startAt: at), name,
        width: 360, height: 740, textScale: textScale, dark: dark, before: before);
  }

  testWidgets('passo a passo: boas-vindas', (t) => flow(t, 'guia_1_boas_vindas'), skip: !shotsEnabled);
  testWidgets('passo a passo: boas-vindas claro', (t) => flow(t, 'guia_1_boas_vindas_claro', dark: false), skip: !shotsEnabled);
  testWidgets('passo a passo: nome do serviço', (t) => flow(t, 'guia_2_servico_nome', at: 2), skip: !shotsEnabled);
  testWidgets('passo a passo: preço (com o nome escolhido)', (t) => flow(t, 'guia_3_servico_preco', at: 2, before: (t) async {
        await _tapText(t, 'Corte feminino');
        await t.enterText(find.byType(TextField), '60');
      }), skip: !shotsEnabled);
  testWidgets('passo a passo: erro sem resposta', (t) => flow(t, 'guia_3b_erro', at: 2, before: (t) async {
        await _tapText(t, 'Próximo');
      }), skip: !shotsEnabled);
  testWidgets('passo a passo: serviço salvo', (t) => flow(t, 'guia_4_servico_salvo', at: 2, before: (t) async {
        await _tapText(t, 'Escova');
        await t.enterText(find.byType(TextField), '45');
        await t.testTextInput.receiveAction(TextInputAction.next);
        await t.pumpAndSettle();
        await _tapText(t, '60');
      }), skip: !shotsEnabled);
  testWidgets('passo a passo: quem atende, fonte grande', (t) => flow(t, 'guia_5_profissional_fonte_grande', at: 7, textScale: 1.4),
      skip: !shotsEnabled);
  testWidgets('passo a passo: produto (opcional)', (t) => flow(t, 'guia_6_produto', at: 10), skip: !shotsEnabled);
  testWidgets('passo a passo: link', (t) => flow(t, 'guia_7_link', at: 20), skip: !shotsEnabled);
  testWidgets('passo a passo: pronto', (t) => flow(t, 'guia_8_pronto', at: 21), skip: !shotsEnabled);
  testWidgets('passo a passo: pronto, fonte grande', (t) => flow(t, 'guia_8_pronto_fonte_grande', at: 21, textScale: 1.4),
      skip: !shotsEnabled);

  testWidgets('ajuda (?) de Cadastros', (tester) async {
    final s = await _session();
    await shot(tester, Scaffold(body: CatalogScreen(session: s)), 'guia_9_ajuda_cadastros', width: 360, height: 740, before: (t) async {
      await t.tap(find.byTooltip('Como usar esta tela'));
      await t.pumpAndSettle();
    });
  }, skip: !shotsEnabled);
}
