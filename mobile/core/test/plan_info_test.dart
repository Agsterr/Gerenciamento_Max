import 'package:flutter_test/flutter_test.dart';
import 'package:salao_core/salao_core.dart';

PlanInfo _p(String status, {bool paid = false, bool play = false, bool web = false}) => PlanInfo(
      status: status,
      paid: paid,
      professionals: (0, 0),
      services: (0, 0),
      customers: (0, 0),
      contactWhatsapp: '',
      contactEmail: '',
      billingAvailable: true,
      managedByPlay: play,
      managedByWeb: web,
    );

void main() {
  test('quem já paga fora da loja não vê assinar pela Play (não paga duas vezes)', () {
    expect(_p('ACTIVE', paid: true, web: true).canSubscribeInStore, isFalse);
    expect(_p('ACTIVE', paid: true).canSubscribeInStore, isFalse); // liberado pela plataforma
    expect(_p('ACTIVE', paid: true, web: true).activeOutsideStore, isTrue);
    expect(_p('ACTIVE', paid: true, play: true).activeOutsideStore, isFalse);
    // já assina pela Play: também não aparece "Assinar" de novo
    expect(_p('ACTIVE', paid: true, play: true).canSubscribeInStore, isFalse);
    expect(_p('ACTIVE', paid: true, play: true).subscribed, isTrue);
  });

  test('teste grátis e plano vencido podem assinar pela loja', () {
    expect(_p('TRIAL').canSubscribeInStore, isTrue);
    expect(_p('EXPIRED', paid: true, web: true).canSubscribeInStore, isTrue);
  });

  test('lê managedByWeb do servidor', () {
    final j = {
      'status': 'ACTIVE', 'plan': 'PAID', 'daysLeft': 20, 'managedByWeb': true,
      'professionals': {'used': 1, 'max': 0}, 'services': {'used': 1, 'max': 0}, 'customers': {'used': 1, 'max': 0},
    };
    expect(PlanInfo.fromJson(j).activeOutsideStore, isTrue);
  });
}
