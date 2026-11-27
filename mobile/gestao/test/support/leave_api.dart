import 'dart:io';

import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:salao_core/salao_core.dart';

/// API com [pending] alterações na fila (só em memória), sem internet enquanto [online] devolver false.
Future<ApiClient> offlineApi(int pending, {bool Function()? online}) async {
  final api = ApiClient(
    baseUrl: 'http://api',
    httpClient: MockClient((_) async {
      if (online?.call() ?? false) return http.Response('', 204);
      throw const SocketException('sem rede');
    }),
    cache: ApiCache(scope: () => 'u1', baseDir: () async => throw UnsupportedError('sem disco')),
  );
  await api.cache!.saveOutbox([
    for (var i = 0; i < pending; i++)
      QueuedRequest(method: 'POST', path: '/api/appointments/$i/confirm', at: DateTime(2026)),
  ]);
  return api;
}
