import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

import '../booking_store.dart';

class _Page {
  const _Page(this.icon, this.title, this.text, this.tips);

  final IconData icon;
  final String title;
  final String text;
  final List<String> tips;
}

const _pages = [
  _Page(Icons.auto_awesome_rounded, 'Boas-vindas ao Salão Max!', 'Agende no seu salão em 1 minuto, a qualquer hora, sem precisar ligar nem esperar resposta.', [
    'Veja os serviços e os preços',
    'Escolha um horário livre',
    'Receba lembrete antes do horário',
  ]),
  _Page(Icons.search_rounded, 'Ache o seu salão', 'Digite o nome do salão na busca. Se o salão te mandou um link, é só tocar nele que abre direto aqui.', [
    'Os salões que você visita ficam salvos na tela inicial',
    'Toque no salão para ver serviços, fotos e produtos',
  ]),
  _Page(Icons.event_available_rounded, 'Escolha serviço e horário', 'Toque no serviço, escolha o dia e um horário livre. Depois, seu nome e WhatsApp, e pronto: está marcado.', [
    'O salão recebe na hora',
    'Você recebe a confirmação no celular',
  ]),
  _Page(Icons.confirmation_number_rounded, 'Meus horários', 'Na aba Meus horários ficam os seus agendamentos.', [
    'Confirme presença quando chegar o lembrete',
    'Remarque ou cancele com um toque',
    'Fique sabendo das promoções do seu salão',
  ]),
];

/// Tour de boas-vindas do app das clientes: 4 telas curtas, dá para pular. Volta pelo botão ? da tela inicial.
class TourScreen extends StatefulWidget {
  const TourScreen({super.key, required this.store});

  final BookingStore store;

  /// Abre o tour só na primeira vez de quem está começando.
  static Future<void> maybeShow(BuildContext context, BookingStore store) async {
    if (!store.shouldShowTour) return;
    await store.markTourSeen();
    if (context.mounted) await open(context, store);
  }

  static Future<void> open(BuildContext context, BookingStore store) => Navigator.of(context).push(
        MaterialPageRoute(fullscreenDialog: true, builder: (_) => TourScreen(store: store)),
      );

  @override
  State<TourScreen> createState() => _TourScreenState();
}

class _TourScreenState extends State<TourScreen> {
  final _pager = PageController();
  int _page = 0;

  @override
  void dispose() {
    _pager.dispose();
    super.dispose();
  }

  void _next() {
    if (_page == _pages.length - 1) {
      Navigator.pop(context);
    } else {
      _pager.nextPage(duration: const Duration(milliseconds: 300), curve: Curves.easeOut);
    }
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final last = _page == _pages.length - 1;
    return Scaffold(
      body: SafeArea(
        child: Column(children: [
          Align(
            alignment: Alignment.centerRight,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(8, 4, 8, 0),
              child: TextButton(onPressed: () => Navigator.pop(context), child: Text(last ? 'Fechar' : 'Pular')),
            ),
          ),
          Expanded(
            child: PageView(
              controller: _pager,
              onPageChanged: (i) => setState(() => _page = i),
              children: [
                for (final p in _pages)
                  SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(24, 16, 24, 16),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Container(
                        width: 84,
                        height: 84,
                        decoration: BoxDecoration(gradient: Brand.gradient, borderRadius: BorderRadius.circular(28)),
                        child: Icon(p.icon, color: Colors.white, size: 44),
                      ),
                      const SizedBox(height: 24),
                      Text(p.title, style: text.headlineSmall),
                      const SizedBox(height: 10),
                      Text(p.text, style: text.bodyLarge),
                      const SizedBox(height: 18),
                      for (final t in p.tips)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                            Icon(Icons.check_circle_rounded, color: Brand.rose, size: 22),
                            const SizedBox(width: 10),
                            Expanded(child: Text(t, style: text.bodyMedium)),
                          ]),
                        ),
                    ]),
                  ),
              ],
            ),
          ),
          Row(mainAxisAlignment: MainAxisAlignment.center, children: [
            for (var i = 0; i < _pages.length; i++)
              AnimatedContainer(
                duration: const Duration(milliseconds: 250),
                margin: const EdgeInsets.symmetric(horizontal: 4),
                width: i == _page ? 22 : 8,
                height: 8,
                decoration: BoxDecoration(
                  color: i == _page ? Brand.rose : Brand.rose.withValues(alpha: 0.25),
                  borderRadius: BorderRadius.circular(8),
                ),
              ),
          ]),
          Padding(
            padding: const EdgeInsets.fromLTRB(24, 16, 24, 12),
            child: GradientButton(
              label: last ? 'Começar a agendar' : 'Próximo',
              icon: last ? Icons.check_rounded : Icons.arrow_forward_rounded,
              onPressed: _next,
            ),
          ),
        ]),
      ),
    );
  }
}
