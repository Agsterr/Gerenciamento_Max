import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:salao_cliente/booking_store.dart';
import 'package:salao_cliente/screens/tour_screen.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../support/screenshot.dart';

void main() {
  for (final (page, name) in [(0, 'boas_vindas'), (1, 'salao'), (2, 'horario'), (3, 'meus_horarios')]) {
    for (final scale in [1.0, 1.3]) {
      testWidgets('tour: $name ($scale)', (tester) async {
        SharedPreferences.setMockInitialValues({});
        final store = await BookingStore.load();
        await shot(tester, TourScreen(store: store), 'tour_${page}_$name${scale > 1 ? '_fonte_grande' : ''}',
            width: 360, height: 740, textScale: scale, dark: page.isOdd, before: (t) async {
          for (var i = 0; i < page; i++) {
            await t.tap(find.text('Próximo'));
            await t.pumpAndSettle();
          }
        });
      }, skip: !shotsEnabled);
    }
  }
}
