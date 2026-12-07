import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../session.dart';
import '../widgets/booking_link_card.dart';
import 'guided_flow.dart';

/// Passos guiados do app de gestão: o primeiro acesso (tudo em sequência) e cada cadastro sozinho (pelo botão ?).

String firstNameOf(Session s) => s.user.name.trim().split(RegExp(r'\s+')).first;

String bookingLinkOf(Session s) => '${AppConfig.siteUrl}/s/${s.user.salonSlug}';

num _n(Map<String, String> v, String k) => parseGuideNumber(v[k] ?? '') ?? 0;

/// Cadastrar um serviço: nome → preço → duração → salva.
List<GuideStep> serviceSteps(Session s, {bool intro = true}) {
  final sec = intro ? 'Seu primeiro serviço' : 'Novo serviço';
  return [
    if (intro)
      GuideInfo(sec,
          icon: Icons.content_cut_rounded,
          title: 'Vamos cadastrar um serviço',
          text: 'Serviço é o que suas clientes agendam: corte, escova, unha... Com ele cadastrado, já dá para marcar horários.',
          button: 'Cadastrar serviço'),
    GuideAsk(sec,
        key: 'service.name',
        question: (_) => 'Qual serviço você mais faz?',
        hint: 'Ex.: Corte feminino',
        suggestions: const ['Corte feminino', 'Escova', 'Manicure', 'Design de sobrancelha', 'Corte masculino']),
    GuideAsk(sec,
        key: 'service.price',
        kind: GuideKind.money,
        question: (v) => 'Quanto custa ${v['service.name']}?',
        help: 'O valor que a cliente paga. Dá para mudar quando quiser.',
        hint: '50,00'),
    GuideAsk(sec,
        key: 'service.duration',
        kind: GuideKind.number,
        question: (v) => 'Quanto tempo leva?',
        help: 'Em minutos. A agenda usa isso para não marcar duas clientes no mesmo horário.',
        hint: '60',
        suffix: 'minutos',
        suggestions: const ['30', '45', '60', '90', '120']),
    GuideSave(sec,
        save: (v) async {
          await s.api.post('/api/services', {
            'name': v['service.name'],
            'price': _n(v, 'service.price'),
            'cost': 0,
            'durationMinutes': _n(v, 'service.duration').round().clamp(5, 600),
            'active': true,
          });
          s.api.changed();
        },
        done: (v) => 'Pronto! Cadastrei: ${v['service.name']}',
        doneText: 'Para pôr mais serviços depois: aba Cadastros › Serviços › botão +.'),
  ];
}

/// Cadastrar quem atende: nome → salva.
List<GuideStep> professionalSteps(Session s, {bool intro = true, bool startWithMe = true}) {
  const sec = 'Quem atende';
  return [
    if (intro)
      const GuideInfo(sec,
          icon: Icons.badge_rounded,
          title: 'Quem atende no salão?',
          text: 'A agenda é separada por profissional. Se só você atende, cadastre só você. '
              'Se tem equipe, comece por você e ponha as outras depois.',
          button: 'Continuar'),
    GuideAsk(sec,
        key: 'pro.name',
        question: (_) => startWithMe ? 'Qual nome aparece para as clientes?' : 'Qual o nome da profissional?',
        help: startWithMe ? 'Já deixamos o seu nome. Pode trocar, se quiser.' : null,
        initial: startWithMe ? (_) => s.user.name : null,
        hint: 'Ex.: Ana'),
    GuideAsk(sec,
        key: 'pro.commission',
        kind: GuideKind.number,
        question: (v) => 'Quanto ${v['pro.name']} ganha de comissão?',
        help: 'Em %. Se é você, a dona, deixe 0. O app calcula a comissão de cada atendimento sozinho.',
        hint: '0',
        suffix: '%',
        initial: startWithMe ? (_) => '0' : null,
        suggestions: const ['0', '30', '40', '50']),
    GuideSave(sec,
        save: (v) async {
          await s.api.post('/api/professionals', {
            'name': v['pro.name'],
            'commissionPercent': _n(v, 'pro.commission').clamp(0, 100),
            'active': true,
            'categories': const <String>[],
          });
          s.api.changed();
        },
        done: (v) => '${v['pro.name']} está na agenda!',
        doneText: 'Mais gente na equipe: aba Cadastros › Equipe › botão +.'),
  ];
}

/// Cadastrar um produto (com o estoque de agora): nome → custo → venda → quantidade → salva.
List<GuideStep> productSteps(Session s, {bool intro = true, bool optional = false}) {
  const sec = 'Produtos';
  return [
    if (intro)
      GuideInfo(sec,
          icon: Icons.inventory_2_rounded,
          title: 'Você vende ou usa produtos?',
          text: 'Cadastrando, o app controla o estoque, avisa quando está acabando e mostra o lucro de cada venda. '
              'Os que têm preço de venda aparecem na vitrine para suas clientes.',
          button: 'Cadastrar um produto',
          skip: optional ? 'Agora não' : null),
    GuideAsk(sec, key: 'product.name', question: (_) => 'Qual o nome do produto?', hint: 'Ex.: Shampoo hidratante 300 ml'),
    GuideAsk(sec,
        key: 'product.cost',
        kind: GuideKind.money,
        question: (_) => 'Quanto você pagou em cada um?',
        help: 'O preço de custo. Serve para calcular o seu lucro.',
        hint: '25,00'),
    GuideAsk(sec,
        key: 'product.sale',
        kind: GuideKind.money,
        question: (_) => 'Por quanto você vende?',
        help: 'Se é só para usar no salão, digite 0.',
        hint: '45,00'),
    GuideAsk(sec,
        key: 'product.qty',
        kind: GuideKind.number,
        question: (_) => 'Quantos você tem agora?',
        help: 'O estoque de hoje. Depois, cada venda ou uso desconta sozinho.',
        hint: '0',
        suffix: 'un.'),
    GuideSave(sec,
        save: (v) async {
          final created = await s.api.post('/api/products', {
            'name': v['product.name'],
            'unit': 'un',
            'costPrice': _n(v, 'product.cost'),
            'salePrice': _n(v, 'product.sale'),
            'minStock': 0,
            'active': true,
            'showcase': _n(v, 'product.sale') > 0,
          });
          final qty = _n(v, 'product.qty');
          if (qty > 0 && created is Map && created['id'] != null) {
            await s.api.post('/api/products/${created['id']}/movements',
                {'type': 'IN', 'quantity': qty, 'unitValue': _n(v, 'product.cost')});
          }
          s.api.changed();
        },
        done: (v) => 'Pronto! Cadastrei: ${v['product.name']}',
        doneText: 'Para dar entrada ou baixa no estoque: Cadastros › Produtos › botão de setas ao lado do produto.'),
  ];
}

/// Cadastrar uma cliente: nome → telefone → salva.
List<GuideStep> customerSteps(Session s, {bool intro = true}) {
  const sec = 'Clientes';
  return [
    if (intro)
      const GuideInfo(sec,
          icon: Icons.people_rounded,
          title: 'Agora, uma cliente',
          text: 'Com o telefone dela, o app manda lembrete do horário pelo WhatsApp e guarda o histórico de tudo que ela fez.',
          tips: ['Quem agenda pelo seu link entra aqui sozinha', 'Na tela Clientes dá para puxar o contato da agenda do celular'],
          button: 'Cadastrar cliente'),
    GuideAsk(sec, key: 'customer.name', question: (_) => 'Qual o nome da cliente?', hint: 'Ex.: Juliana Souza'),
    GuideAsk(sec,
        key: 'customer.phone',
        kind: GuideKind.phone,
        question: (v) => 'Qual o WhatsApp de ${v['customer.name']!.split(' ').first}?',
        help: 'Com DDD.',
        hint: '11 98765-4321'),
    GuideSave(sec,
        save: (v) async {
          await s.api.post('/api/customers', {'name': v['customer.name'], 'phone': v['customer.phone']!.replaceAll(RegExp(r'\D'), '')});
          s.api.changed();
        },
        done: (v) => '${v['customer.name']!.split(' ').first} está nos seus clientes!',
        doneText: 'Toque no nome dela, na aba Clientes, para ver o histórico e chamar no WhatsApp.'),
  ];
}

/// Mandar o link de agendamento (e o catálogo) para as clientes.
List<GuideStep> inviteSteps(Session s) {
  const sec = 'Convide suas clientes';
  return [
    GuideCustom(sec, builder: (context, _, next) => _InvitePage(link: bookingLinkOf(s), next: next)),
  ];
}

class _InvitePage extends StatelessWidget {
  const _InvitePage({required this.link, required this.next});

  final String link;
  final VoidCallback next;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    return SafeArea(
      top: false,
      child: Column(children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Mande seu link para as clientes', style: text.headlineSmall),
              const SizedBox(height: 10),
              Text('Por ele, a cliente vê seus serviços, preços e produtos, escolhe o horário livre e agenda sozinha, '
                  'a qualquer hora. O horário cai direto na sua agenda.',
                  style: text.bodyLarge),
              const SizedBox(height: 20),
              BookingLinkCard(link: link),
              const SizedBox(height: 16),
              for (final t in const [
                'Toque em WhatsApp e mande para seus contatos ou ponha no status',
                'Coloque o link na bio do Instagram',
                'O link fica sempre na Agenda e em Ajustes',
              ])
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Icon(Icons.check_circle_rounded, color: Brand.rose, size: 20),
                    const SizedBox(width: 8),
                    Expanded(child: Text(t, style: text.bodyMedium)),
                  ]),
                ),
            ]),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
          child: GradientButton(label: 'Continuar', icon: Icons.arrow_forward_rounded, onPressed: next),
        ),
      ]),
    );
  }
}

/// O primeiro acesso inteiro: boas-vindas → serviço → quem atende → produto (opcional) → cliente → link → pronto.
List<GuideStep> firstSteps(Session s) => [
      GuideInfo('Boas-vindas',
          icon: Icons.waving_hand_rounded,
          title: 'Olá, ${firstNameOf(s)}! Que bom ter você aqui.',
          text: 'Vou te ensinar a usar o app enquanto a gente deixa seu salão pronto. É rapidinho: '
              'você responde uma pergunta por vez e eu cadastro tudo.',
          tips: const ['Seu primeiro serviço', 'Quem atende', 'Um produto (se quiser)', 'Sua primeira cliente', 'O link para as clientes agendarem sozinhas'],
          button: 'Vamos começar',
          skip: 'Já sei usar, pular tudo',
          skipEndsFlow: true),
      ...serviceSteps(s),
      ...professionalSteps(s),
      ...productSteps(s, optional: true),
      ...customerSteps(s),
      ...inviteSteps(s),
      GuideInfo('Tudo pronto',
          icon: Icons.celebration_rounded,
          title: 'Seu salão está pronto, ${firstNameOf(s)}!',
          text: 'Agora é só usar. Algumas dicas para o dia a dia:',
          tips: const [
            'Na Agenda, toque em + para marcar um horário',
            'Toque num horário para confirmar, começar ou finalizar o atendimento',
            'Em Cadastros você põe mais serviços, equipe e produtos',
            'Ficou com dúvida? Toque no ? no alto de cada tela',
          ],
          button: 'Ir para a agenda'),
    ];

// ---- primeiro acesso: só para quem está começando ----

String _doneKey(Session s) => 'guide_first_steps_done_${s.user.id}';

Future<int> _count(ApiClient api, String path) async {
  final json = await api.get(path);
  if (json is List) return json.length;
  if (json is Map) return (json['total'] as num?)?.toInt() ?? ((json['items'] as List?)?.length ?? 0);
  return 0;
}

/// Abre o passo a passo sozinho só na primeira vez de um salão novo: dona, sem serviço, cliente nem produto.
/// Quem já usa o app (tem qualquer cadastro) nunca vê; fica só o botão ? de cada tela.
Future<void> maybeStartFirstSteps(BuildContext context, Session s) async {
  if (!s.user.isOwner) return;
  final SharedPreferences prefs;
  try {
    prefs = await SharedPreferences.getInstance();
  } catch (_) {
    return;
  }
  if (prefs.getBool(_doneKey(s)) ?? false) return;
  try {
    final counts = await Future.wait([
      _count(s.api, '/api/services'),
      _count(s.api, '/api/customers'),
      _count(s.api, '/api/products'),
    ]);
    if (counts.any((c) => c > 0)) {
      await prefs.setBool(_doneKey(s), true);
      return;
    }
  } catch (_) {
    return; // sem internet: tenta de novo na próxima vez que abrir
  }
  // aparece uma vez só, mesmo que a pessoa feche no meio (depois, pelo ?)
  await prefs.setBool(_doneKey(s), true);
  if (!context.mounted) return;
  await showGuidedFlow(context, title: 'Primeiros passos', steps: firstSteps(s));
}
