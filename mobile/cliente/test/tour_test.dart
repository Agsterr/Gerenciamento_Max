import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:salao_cliente/booking_store.dart';
import 'package:salao_cliente/screens/tour_screen.dart';
import 'package:salao_core/salao_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<void> _open(WidgetTester tester, BookingStore store) async {
  await tester.pumpWidget(MaterialApp(
    theme: AppTheme.light(),
    home: Builder(builder: (context) => TextButton(onPressed: () => TourScreen.maybeShow(context, store), child: const Text('abrir'))),
  ));
  await tester.tap(find.text('abrir'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('primeira vez, sem nada salvo: mostra o tour uma vez só', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final store = await BookingStore.load();
    await _open(tester, store);
    expect(find.text('Boas-vindas ao Salão Max!'), findsOneWidget);
    await tester.tap(find.text('Próximo'));
    await tester.pumpAndSettle();
    expect(find.text('Ache o seu salão'), findsOneWidget);
    await tester.tap(find.text('Pular'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('abrir'));
    await tester.pumpAndSettle();
    expect(find.text('Boas-vindas ao Salão Max!'), findsNothing);
  });

  testWidgets('quem já agendou não vê o tour', (tester) async {
    SharedPreferences.setMockInitialValues({
      'salons': [jsonEncode({'slug': 'bella', 'name': 'Bella'})],
    });
    final store = await BookingStore.load();
    expect(store.salons, isNotEmpty);
    await _open(tester, store);
    expect(find.text('Boas-vindas ao Salão Max!'), findsNothing);
  });
}
