import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:salao_gestao/screens/subscribe_screen.dart';

import '../support/screenshot.dart';

/// A conta Google já paga o Salão Max de outro salão: a folha explica e oferece trazer a assinatura.
void main() {
  for (final (suffix, scale) in [('', 1.0), ('_fonte_grande', 1.4)]) {
    testWidgets('assinatura em outro salão$suffix', (tester) async {
      await shot(
        tester,
        Builder(
          builder: (context) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => showSubscriptionElsewhereDialog(context,
                    'A assinatura da sua conta Google já está no salão "Studio Bela". Uma conta Google só pode ter uma assinatura do Salão Max.'),
                child: const Text('abrir'),
              ),
            ),
          ),
        ),
        'assinatura_outro_salao$suffix',
        width: 360,
        height: 780,
        textScale: scale,
        before: (t) async {
          await t.tap(find.text('abrir'));
          await t.pumpAndSettle();
          expect(find.text('Usar neste salão'), findsOneWidget);
        },
      );
    }, skip: !shotsEnabled);
  }
}
