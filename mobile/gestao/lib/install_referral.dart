import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Código do representante que veio no link da Google Play
/// (`play.google.com/store/apps/details?id=...&referrer=ref%3DCODIGO`, gerado no painel do representante).
/// A Play guarda esse texto na instalação; o Android devolve por 90 dias. Sem link, ou fora do Android, devolve null.
Future<String?> installReferralCode() async {
  if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return null;
  try {
    // sem tempo-limite: nada espera por isso, o campo só é preenchido quando a resposta chegar
    final raw = await const MethodChannel('salaomax/install_referrer').invokeMethod<String>('get');
    return referralCodeFrom(raw);
  } catch (_) {
    return null;
  }
}

/// Tira o código do texto do referrer: "ref=ABC123" (ou "utm_source=...&ref=ABC123").
/// Instalação comum da Play vem como "utm_source=google-play&utm_medium=organic": sem código.
String? referralCodeFrom(String? raw) {
  if (raw == null || raw.trim().isEmpty) return null;
  Map<String, String> params;
  try {
    params = Uri.splitQueryString(raw.trim());
  } catch (_) {
    return null;
  }
  final code = (params['ref'] ?? '').trim().toUpperCase();
  return RegExp(r'^[A-Z0-9]{3,20}$').hasMatch(code) ? code : null;
}
