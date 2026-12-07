import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:salao_core/salao_core.dart';
import 'package:salao_gestao/guide/flows.dart';
import 'package:salao_gestao/guide/guided_flow.dart';
import 'package:salao_gestao/session.dart';
import 'package:shared_preferences/shared_preferences.dart';

http.Response _json(Object body) =>
    http.Response(jsonEncode(body), 200, headers: {'content-type': 'application/json; charset=utf-8'});

/// [services]: quantos serviços o salão já tem. [posts] recebe o que o passo a passo gravou.
Future<Session> _session({int services = 0, String role = 'OWNER', List<(String, Object?)>? posts}) async {
  FlutterSecureStorage.setMockInitialValues({'jwt': 'x'});
  final client = MockClient((req) async {
    if (req.method == 'POST') {
      posts?.add((req.url.path, jsonDecode(req.body)));
      return _json({'id': 9});
    }
    return switch (req.url.path) {
      '/api/me' => _json({'id': 1, 'name': 'Ana Paula', 'email': 'ana@x.com', 'role': role, 'salonId': 1, 'salonSlug': 'ana'}),
      '/api/services' => _json([
          for (var i = 0; i < services; i++) {'id': i, 'name': 'S$i', 'durationMinutes': 30, 'price': 10, 'cost': 0, 'active': true},
        ]),
      _ => _json(<Object>[]),
    };
  });
  final s = Session(httpClient: client);
  await s.restore();
  return s;
}

Future<void> _open(WidgetTester tester, Session s) async {
  await tester.pumpWidget(MaterialApp(
    theme: AppTheme.light(),
    home: Builder(builder: (context) {
      return Scaffold(body: TextButton(onPressed: () => maybeStartFirstSteps(context, s), child: const Text('abrir')));
    }),
  ));
  await tester.tap(find.text('abrir'));
  await tester.pumpAndSettle();
}

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  testWidgets('salão novo (sem cadastros): abre os primeiros passos uma vez só', (tester) async {
    final s = await _session();
    await _open(tester, s);
    expect(find.text('Vamos começar'), findsOneWidget);
    await tester.tap(find.text('Já sei usar, pular tudo'));
    await tester.pumpAndSettle();
    expect(find.text('Vamos começar'), findsNothing);
    await tester.tap(find.text('abrir'));
    await tester.pumpAndSettle();
    expect(find.text('Vamos começar'), findsNothing, reason: 'já foi mostrado: só pelo botão ?');
  });

  testWidgets('quem já usa (tem serviço cadastrado) não vê o passo a passo', (tester) async {
    await _open(tester, await _session(services: 2));
    expect(find.text('Vamos começar'), findsNothing);
  });

  testWidgets('funcionário não vê o passo a passo do salão', (tester) async {
    await _open(tester, await _session(role: 'STAFF'));
    expect(find.text('Vamos começar'), findsNothing);
  });

  testWidgets('responder e apertar Enter cadastra o serviço', (tester) async {
    final posts = <(String, Object?)>[];
    final s = await _session(posts: posts);
    await tester.pumpWidget(MaterialApp(theme: AppTheme.light(), home: GuidedFlow(title: 't', steps: serviceSteps(s, intro: false))));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Escova');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    expect(find.text('Quanto custa Escova?'), findsOneWidget);
    await tester.enterText(find.byType(TextField), '1.250,50');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    await tester.tap(find.text('45'));
    await tester.pumpAndSettle();
    expect(find.text('Pronto! Cadastrei: Escova'), findsOneWidget);
    expect(posts.single.$1, '/api/services');
    expect(posts.single.$2, containsPair('price', 1250.5));
    expect(posts.single.$2, containsPair('durationMinutes', 45));
  });

  test('números como as pessoas digitam', () {
    expect(parseGuideNumber('R\$ 1.500,00'), 1500);
    expect(parseGuideNumber('45'), 45);
    expect(parseGuideNumber('49,9'), 49.9);
    expect(parseGuideNumber('abc'), isNull);
  });
}
