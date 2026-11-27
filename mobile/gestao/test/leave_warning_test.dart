import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:salao_core/salao_core.dart';
import 'package:salao_gestao/widgets/leave_warning.dart';

import 'support/leave_api.dart';

void main() {
  Future<List<bool>> open(WidgetTester tester, ApiClient api) async {
    final results = <bool>[];
    await tester.pumpWidget(MaterialApp(
      home: Builder(
        builder: (context) => TextButton(
          onPressed: () async => results.add(await confirmLeaving(context, api)),
          child: const Text('Sair'),
        ),
      ),
    ));
    await tester.tap(find.text('Sair'));
    await tester.pumpAndSettle();
    return results;
  }

  testWidgets('sem nada para enviar, sai direto', (tester) async {
    final results = await open(tester, await offlineApi(0));
    expect(find.byType(AlertDialog), findsNothing);
    expect(results, [true]);
  });

  testWidgets('com alteração presa sem internet, avisa e "Voltar" não sai', (tester) async {
    var online = false;
    final api = await offlineApi(2, online: () => online);
    final results = await open(tester, api);
    expect(find.textContaining('2 alterações feitas sem internet'), findsOneWidget);
    await tester.tap(find.text('Voltar'));
    await tester.pumpAndSettle();
    expect(results, [false]);
    expect(await api.cache!.outbox(), hasLength(2));
    // a internet volta: a fila é enviada e a nova tentativa agendada se encerra
    online = true;
    await api.sync();
    expect(await api.cache!.outbox(), isEmpty);
    await tester.pump(const Duration(seconds: 21));
  });
}
