import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

import '../session.dart';
import 'flows.dart';
import 'guided_flow.dart';

/// Ajuda de cada tela (botão ? no alto): o que dá para fazer ali e atalhos para fazer passo a passo.
enum HelpTopic { agenda, customers, catalog, panel, settings }

class _Help {
  const _Help(this.title, this.intro, this.tips);

  final String title;
  final String intro;
  final List<(IconData, String)> tips;
}

const _topics = {
  HelpTopic.agenda: _Help('Como usar a Agenda', 'Aqui ficam os horários de cada dia, de toda a equipe.', [
    (Icons.add_circle_outline_rounded, 'Toque em + para marcar um horário: escolha a cliente, o serviço e a hora.'),
    (Icons.touch_app_outlined, 'Toque num horário para confirmar, começar, finalizar (com o valor recebido) ou cancelar.'),
    (Icons.chevron_right_rounded, 'Use as setas e o calendário do alto para trocar de dia ou de semana.'),
    (Icons.link_rounded, 'A faixa rosa é o seu link: mande para as clientes agendarem sozinhas.'),
    (Icons.notifications_none_rounded, 'O sino mostra os avisos: agendamento novo, cancelamento, cliente que confirmou.'),
  ]),
  HelpTopic.customers: _Help('Como usar Clientes', 'Todas as suas clientes, com telefone e histórico.', [
    (Icons.person_add_alt_1_rounded, 'Botão "Cliente": cadastra uma nova. Dá para puxar o contato da agenda do celular.'),
    (Icons.search_rounded, 'Busque pelo nome ou pelo telefone.'),
    (Icons.history_rounded, 'Toque na cliente para ver tudo o que ela já fez e quanto gastou.'),
    (Icons.chat_rounded, 'O botão verde chama a cliente no WhatsApp.'),
    (Icons.auto_awesome_rounded, 'Quem agenda pelo seu link entra aqui sozinha.'),
  ]),
  HelpTopic.catalog: _Help('Como usar Cadastros', 'Os serviços que você oferece, quem atende e os produtos.', [
    (Icons.content_cut_rounded, 'Serviços: nome, preço e tempo. É o que a cliente escolhe ao agendar.'),
    (Icons.badge_outlined, 'Equipe: cada profissional tem a própria agenda e a comissão dela.'),
    (Icons.inventory_2_outlined, 'Produtos: estoque, custo e preço de venda. O botão de setas dá entrada ou baixa no estoque.'),
    (Icons.more_vert_rounded, 'Toque no item para editar; os três pontinhos têm editar e excluir.'),
  ]),
  HelpTopic.panel: _Help('Como usar o Painel', 'Os números do salão, para você decidir com calma.', [
    (Icons.event_available_rounded, 'Atendimentos: quantos foram feitos, cancelados e as faltas, por período.'),
    (Icons.payments_outlined, 'Financeiro: entradas, saídas, comissões e o lucro.'),
    (Icons.picture_as_pdf_outlined, 'Relatório PDF: escolha o período e mande para quem quiser.'),
  ]),
  HelpTopic.settings: _Help('Como usar Ajustes', 'Dados do salão, horários de funcionamento, plano e sua conta.', [
    (Icons.link_rounded, 'O seu link de agendamento fica aqui também.'),
    (Icons.schedule_rounded, 'Horário de funcionamento: os dias e horas em que dá para agendar.'),
    (Icons.workspace_premium_outlined, 'Plano: veja o teste grátis e a assinatura.'),
  ]),
};

/// Atalhos "fazer passo a passo" de cada tela.
List<(IconData, String, List<GuideStep> Function(Session))> _actions(HelpTopic t) => switch (t) {
      HelpTopic.agenda => [
          (Icons.content_cut_rounded, 'Cadastrar um serviço', (s) => serviceSteps(s, intro: false)),
          (Icons.send_rounded, 'Mandar meu link para as clientes', inviteSteps),
        ],
      HelpTopic.customers => [
          (Icons.person_add_alt_1_rounded, 'Cadastrar uma cliente', (s) => customerSteps(s, intro: false)),
          (Icons.send_rounded, 'Convidar clientes pelo link', inviteSteps),
        ],
      HelpTopic.catalog => [
          (Icons.content_cut_rounded, 'Cadastrar um serviço', (s) => serviceSteps(s, intro: false)),
          (Icons.badge_outlined, 'Cadastrar uma profissional', (s) => professionalSteps(s, intro: false, startWithMe: false)),
          (Icons.inventory_2_outlined, 'Cadastrar um produto', (s) => productSteps(s, intro: false)),
        ],
      HelpTopic.panel => const [],
      HelpTopic.settings => [
          (Icons.send_rounded, 'Mandar meu link para as clientes', inviteSteps),
        ],
    };

/// Abre a ajuda da tela, com os atalhos passo a passo e "Refazer os primeiros passos".
Future<void> showHelp(BuildContext context, Session session, HelpTopic topic) async {
  final h = _topics[topic]!;
  final owner = session.user.isOwner;
  final actions = owner ? _actions(topic) : const <(IconData, String, List<GuideStep> Function(Session))>[];
  final chosen = await showModalBottomSheet<List<GuideStep> Function(Session)>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    showDragHandle: true,
    builder: (context) {
      final text = Theme.of(context).textTheme;
      return SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(h.title, style: text.titleLarge),
          const SizedBox(height: 4),
          Text(h.intro, style: text.bodyMedium?.copyWith(color: Brand.muted)),
          const SizedBox(height: 16),
          for (final (icon, tip) in h.tips)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(color: Brand.rose.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
                  child: Icon(icon, size: 19, color: Brand.rose),
                ),
                const SizedBox(width: 12),
                Expanded(child: Padding(padding: const EdgeInsets.only(top: 6), child: Text(tip, style: text.bodyMedium))),
              ]),
            ),
          if (actions.isNotEmpty || owner) ...[
            const SizedBox(height: 8),
            Text('Fazer passo a passo comigo', style: text.titleSmall),
            const SizedBox(height: 8),
            for (final (icon, label, steps) in actions)
              Padding(
                padding: const EdgeInsets.only(bottom: 8),
                child: OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    alignment: Alignment.centerLeft,
                    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                  ),
                  onPressed: () => Navigator.pop(context, steps),
                  icon: Icon(icon),
                  label: Text(label),
                ),
              ),
            if (owner)
              TextButton.icon(
                onPressed: () => Navigator.pop(context, firstSteps),
                icon: const Icon(Icons.replay_rounded),
                label: const Text('Ver os primeiros passos de novo'),
              ),
          ],
        ]),
      );
    },
  );
  if (chosen == null || !context.mounted) return;
  await showGuidedFlow(context, title: chosen == firstSteps ? 'Primeiros passos' : 'Passo a passo', steps: chosen(session));
}

/// Botão ? para o cabeçalho escuro das telas.
class HelpButton extends StatelessWidget {
  const HelpButton({super.key, required this.session, required this.topic});

  final Session session;
  final HelpTopic topic;

  @override
  Widget build(BuildContext context) => Tooltip(
        message: 'Como usar esta tela',
        child: Material(
          color: Colors.white.withValues(alpha: 0.14),
          borderRadius: BorderRadius.circular(14),
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: () => showHelp(context, session, topic),
            child: const Padding(padding: EdgeInsets.all(8), child: Icon(Icons.help_outline_rounded, color: Colors.white)),
          ),
        ),
      );
}
