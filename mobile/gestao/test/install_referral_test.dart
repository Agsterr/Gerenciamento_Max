import 'package:flutter_test/flutter_test.dart';
import 'package:salao_gestao/install_referral.dart';

void main() {
  test('tira o código do referrer da Play', () {
    expect(referralCodeFrom('ref=MARI7K2P'), 'MARI7K2P');
    expect(referralCodeFrom('utm_source=rep&ref=mari7k2p'), 'MARI7K2P');
    expect(referralCodeFrom('ref%3DMARI7K2P'), isNull); // codificado duas vezes: não é o formato do link
    expect(referralCodeFrom('utm_source=google-play&utm_medium=organic'), isNull);
    expect(referralCodeFrom('ref=<script>'), isNull);
    expect(referralCodeFrom(''), isNull);
    expect(referralCodeFrom(null), isNull);
  });
}
