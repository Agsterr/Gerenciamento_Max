import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:salao_gestao/widgets/leave_warning.dart';

import '../support/leave_api.dart';
import '../support/screenshot.dart';

/// Aviso do "Sair" quando há alterações sem enviar.
void main() {
  for (final (suffix, scale, dark) in [('', 1.0, true), ('_fonte_grande', 1.4, false)]) {
    testWidgets('aviso ao sair$suffix', (tester) async {
      final api = await offlineApi(3);
      await shot(
        tester,
        Scaffold(
          body: Builder(
            builder: (context) => Center(
              child: TextButton(onPressed: () => confirmLeaving(context, api), child: const Text('Sair')),
            ),
          ),
        ),
        'aviso_sair$suffix',
        width: 360,
        height: 640,
        textScale: scale,
        dark: dark,
        before: (t) async => t.tap(find.text('Sair')),
      );
    }, skip: !shotsEnabled);
  }
}
