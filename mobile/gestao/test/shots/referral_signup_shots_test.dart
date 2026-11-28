import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:salao_gestao/screens/login_screen.dart';
import 'package:salao_gestao/session.dart';

import '../support/screenshot.dart';

/// Instalou pelo link da Play de um representante: o cadastro abre com o código preenchido e "Indicado por Mariana".
void main() {
  for (final (suffix, scale) in [('', 1.0), ('_fonte_grande', 1.4)]) {
    testWidgets('cadastro com código da Play$suffix', (tester) async {
      debugDefaultTargetPlatformOverride = TargetPlatform.android;
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          const MethodChannel('salaomax/install_referrer'), (call) async => 'ref=MARILKT2');
      final session = Session(
        httpClient: MockClient((r) async => r.url.path == '/api/public/referral/MARILKT2'
            ? http.Response.bytes(utf8.encode('{"valid":true,"name":"Mariana"}'), 200,
                headers: {'content-type': 'application/json; charset=utf-8'})
            : http.Response('{}', 404)),
      );
      await shot(tester, LoginScreen(session: session), 'cadastro_codigo_play$suffix', width: 360, height: 1250, textScale: scale,
          before: (t) async {
        await settleNetwork(t);
        expect(find.text('MARILKT2'), findsOneWidget);
        expect(find.text('Indicado por Mariana'), findsOneWidget);
      });
      debugDefaultTargetPlatformOverride = null;
    }, skip: !shotsEnabled);
  }
}
