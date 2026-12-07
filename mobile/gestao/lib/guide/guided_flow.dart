import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

/// Passo a passo guiado: uma pergunta por tela, a pessoa digita e aperta "próximo" no teclado.
/// As respostas ficam em [GuidedFlowState.values] (pela [GuideAsk.key]) e um [GuideSave] grava no servidor.
sealed class GuideStep {
  const GuideStep(this.section);

  /// Etapa a que o passo pertence ("Serviço", "Cliente"...): aparece no alto e "Pular" pula a etapa toda.
  final String section;
}

/// Tela de explicação (sem campo): título, texto e o botão para seguir.
class GuideInfo extends GuideStep {
  const GuideInfo(super.section,
      {required this.icon,
      required this.title,
      required this.text,
      this.button = 'Continuar',
      this.skip,
      this.skipEndsFlow = false,
      this.tips = const []});

  final IconData icon;
  final String title;
  final String text;
  final String button;

  /// Texto do botão que pula esta etapa (ex.: "Agora não"). Sem ele, não dá para pular.
  final String? skip;

  /// "Pular" fecha o passo a passo inteiro (ex.: "Já sei usar").
  final bool skipEndsFlow;

  /// Dicas curtas em lista, abaixo do texto.
  final List<String> tips;
}

enum GuideKind { text, money, number, phone }

/// Uma pergunta com um campo só.
class GuideAsk extends GuideStep {
  const GuideAsk(super.section,
      {required this.key,
      required this.question,
      this.help,
      this.hint,
      this.kind = GuideKind.text,
      this.suggestions = const [],
      this.required = true,
      this.initial,
      this.suffix});

  final String key;

  /// A pergunta pode usar o que já foi respondido (ex.: "Quanto custa o Corte?").
  final String Function(Map<String, String> values) question;
  final String? help;
  final String? hint;
  final GuideKind kind;

  /// Respostas prontas: tocar preenche e já vai para a próxima.
  final List<String> suggestions;
  final bool required;
  final String? Function(Map<String, String> values)? initial;
  final String? suffix;
}

/// Grava o que foi respondido (serviço, cliente...). Roda sozinho ao chegar e mostra "Pronto!".
class GuideSave extends GuideStep {
  const GuideSave(super.section, {required this.save, required this.done, this.doneText});

  final Future<void> Function(Map<String, String> values) save;
  final String Function(Map<String, String> values) done;
  final String? doneText;
}

/// Tela livre (ex.: enviar o link). [next] segue para o próximo passo.
class GuideCustom extends GuideStep {
  const GuideCustom(super.section, {required this.builder});

  final Widget Function(BuildContext context, Map<String, String> values, VoidCallback next) builder;
}

/// "R$ 1.500,50" → 1500.5; "45" → 45.
num? parseGuideNumber(String raw) {
  var s = raw.replaceAll(RegExp(r'[^0-9,\.]'), '');
  if (s.contains(',')) s = s.replaceAll('.', '').replaceAll(',', '.');
  return num.tryParse(s);
}

/// Abre o passo a passo em tela cheia. Retorna true se chegou ao fim.
Future<bool> showGuidedFlow(BuildContext context, {required String title, required List<GuideStep> steps}) async {
  final done = await Navigator.of(context).push<bool>(MaterialPageRoute(
    fullscreenDialog: true,
    builder: (_) => GuidedFlow(title: title, steps: steps),
  ));
  return done ?? false;
}

class GuidedFlow extends StatefulWidget {
  const GuidedFlow({super.key, required this.title, required this.steps, this.startAt = 0});

  final String title;
  final List<GuideStep> steps;
  final int startAt;

  @override
  State<GuidedFlow> createState() => GuidedFlowState();
}

class GuidedFlowState extends State<GuidedFlow> {
  late int _i = widget.startAt;
  final values = <String, String>{};
  final _field = TextEditingController();
  final _focus = FocusNode();
  final _history = <int>[];
  String? _error;

  // passo de gravar
  bool _saving = false;
  Object? _saveError;
  bool _saved = false;

  GuideStep get _step => widget.steps[_i];

  @override
  void initState() {
    super.initState();
    _enter();
  }

  @override
  void dispose() {
    _field.dispose();
    _focus.dispose();
    super.dispose();
  }

  void _enter() {
    _error = null;
    final s = _step;
    if (s is GuideAsk) {
      _field.text = values[s.key] ?? s.initial?.call(values) ?? '';
      _field.selection = TextSelection.collapsed(offset: _field.text.length);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _focus.requestFocus();
      });
    } else {
      _focus.unfocus();
    }
    if (s is GuideSave) _runSave();
  }

  Future<void> _runSave() async {
    final s = _step as GuideSave;
    setState(() {
      _saving = true;
      _saved = false;
      _saveError = null;
    });
    try {
      await s.save(values);
      if (mounted) setState(() => _saved = true);
    } catch (e) {
      if (mounted) setState(() => _saveError = e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _go(int to) {
    if (to >= widget.steps.length) {
      Navigator.pop(context, true);
      return;
    }
    setState(() {
      _history.add(_i);
      _i = to;
      _enter();
    });
  }

  void next() => _go(_i + 1);

  /// Pula a etapa inteira (vai para o primeiro passo da próxima).
  void _skipSection() {
    var j = _i + 1;
    while (j < widget.steps.length && widget.steps[j].section == _step.section) {
      j++;
    }
    _go(j);
  }

  void _back() {
    if (_history.isEmpty) return;
    setState(() {
      _i = _history.removeLast();
      // voltar para um "gravar" já feito repetiria o cadastro: volta mais um
      while (_step is GuideSave && _history.isNotEmpty) {
        _i = _history.removeLast();
      }
      _enter();
    });
  }

  void _answer([String? value]) {
    final s = _step as GuideAsk;
    final raw = (value ?? _field.text).trim();
    if (value != null) _field.text = value;
    String? error;
    if (raw.isEmpty && s.required) {
      error = 'Escreva uma resposta para continuar';
    } else if (raw.isNotEmpty && (s.kind == GuideKind.money || s.kind == GuideKind.number) && parseGuideNumber(raw) == null) {
      error = 'Digite só o número. Ex.: ${s.kind == GuideKind.money ? '50,00' : '30'}';
    } else if (raw.isNotEmpty && s.kind == GuideKind.phone && raw.replaceAll(RegExp(r'\D'), '').length < 10) {
      error = 'Digite o telefone com DDD. Ex.: 11 98765-4321';
    }
    if (error != null) {
      setState(() => _error = error);
      _focus.requestFocus();
      return;
    }
    values[s.key] = raw;
    next();
  }

  Future<void> _close() async {
    final leave = await confirmDialog(context, 'Sair do passo a passo? O que já foi salvo continua salvo. Dá para voltar pelo botão ? de cada tela.',
        confirm: 'Sair');
    if (leave && mounted) Navigator.pop(context, false);
  }

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final total = widget.steps.length;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        if (_history.isNotEmpty && _step is! GuideSave) {
          _back();
        } else {
          _close();
        }
      },
      child: Scaffold(
        body: Column(children: [
          GradientHeader(
            gradient: Brand.nightGradient,
            bottomPadding: 14,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(widget.title,
                        maxLines: 1, overflow: TextOverflow.ellipsis, style: text.bodyMedium?.copyWith(color: Colors.white70)),
                    Text(_step.section, style: text.titleLarge?.copyWith(color: Colors.white)),
                  ]),
                ),
                IconButton(
                  tooltip: 'Sair do passo a passo',
                  onPressed: _close,
                  icon: const Icon(Icons.close_rounded, color: Colors.white),
                ),
              ]),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: TweenAnimationBuilder<double>(
                  tween: Tween(end: (_i + 1) / total),
                  duration: const Duration(milliseconds: 300),
                  builder: (_, v, _) => LinearProgressIndicator(
                    value: v,
                    minHeight: 8,
                    backgroundColor: Colors.white.withValues(alpha: 0.15),
                    valueColor: AlwaysStoppedAnimation(Brand.pink),
                  ),
                ),
              ),
            ]),
          ),
          Expanded(
            child: AnimatedSwitcher(
              duration: const Duration(milliseconds: 250),
              transitionBuilder: (child, a) => FadeTransition(
                opacity: a,
                child: SlideTransition(position: Tween(begin: const Offset(0.06, 0), end: Offset.zero).animate(a), child: child),
              ),
              child: KeyedSubtree(key: ValueKey(_i), child: _body(context)),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _body(BuildContext context) {
    final s = _step;
    return switch (s) {
      GuideInfo() => _info(context, s),
      GuideAsk() => _ask(context, s),
      GuideSave() => _save(context, s),
      GuideCustom() => s.builder(context, values, next),
    };
  }

  Widget _info(BuildContext context, GuideInfo s) {
    final text = Theme.of(context).textTheme;
    return _Page(
      bottom: [
        GradientButton(label: s.button, icon: Icons.arrow_forward_rounded, onPressed: next),
        if (s.skip != null)
          TextButton(onPressed: s.skipEndsFlow ? () => Navigator.pop(context, false) : _skipSection, child: Text(s.skip!)),
        if (s.skip == null && _history.isNotEmpty) TextButton(onPressed: _back, child: const Text('Voltar')),
      ],
      children: [
        Container(
          width: 72,
          height: 72,
          decoration: BoxDecoration(gradient: Brand.gradient, borderRadius: BorderRadius.circular(24)),
          child: Icon(s.icon, color: Colors.white, size: 38),
        ),
        const SizedBox(height: 20),
        Text(s.title, style: text.headlineSmall),
        const SizedBox(height: 10),
        Text(s.text, style: text.bodyLarge),
        if (s.tips.isNotEmpty) ...[
          const SizedBox(height: 16),
          for (final t in s.tips)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(Icons.check_circle_rounded, color: Brand.rose, size: 20),
                const SizedBox(width: 8),
                Expanded(child: Text(t, style: text.bodyMedium)),
              ]),
            ),
        ],
      ],
    );
  }

  Widget _ask(BuildContext context, GuideAsk s) {
    final text = Theme.of(context).textTheme;
    final numeric = s.kind == GuideKind.money || s.kind == GuideKind.number;
    return _Page(
      bottom: [
        GradientButton(label: 'Próximo', icon: Icons.arrow_forward_rounded, onPressed: _answer),
        Row(children: [
          if (_history.isNotEmpty) TextButton.icon(onPressed: _back, icon: const Icon(Icons.arrow_back_rounded, size: 18), label: const Text('Voltar')),
          const Spacer(),
          if (!s.required) TextButton(onPressed: () => _answer(''), child: const Text('Deixar em branco')),
        ]),
      ],
      children: [
        Text(s.question(values), style: text.headlineSmall),
        if (s.help != null) ...[
          const SizedBox(height: 8),
          Text(s.help!, style: text.bodyMedium?.copyWith(color: Brand.muted)),
        ],
        const SizedBox(height: 20),
        TextField(
          controller: _field,
          focusNode: _focus,
          style: text.titleLarge,
          textInputAction: TextInputAction.next,
          textCapitalization: numeric || s.kind == GuideKind.phone ? TextCapitalization.none : TextCapitalization.sentences,
          keyboardType: switch (s.kind) {
            GuideKind.money => const TextInputType.numberWithOptions(decimal: true),
            GuideKind.number => TextInputType.number,
            GuideKind.phone => TextInputType.phone,
            GuideKind.text => TextInputType.text,
          },
          onChanged: (_) {
            if (_error != null) setState(() => _error = null);
          },
          onSubmitted: (_) => _answer(),
          decoration: InputDecoration(
            hintText: s.hint,
            errorText: _error,
            prefixText: s.kind == GuideKind.money ? r'R$ ' : null,
            suffixText: s.suffix,
          ),
        ),
        const SizedBox(height: 8),
        Row(children: [
          Icon(Icons.keyboard_return_rounded, size: 16, color: Brand.muted),
          const SizedBox(width: 6),
          Expanded(
            child: Text('Digite e toque na seta do teclado para seguir', style: text.bodySmall?.copyWith(color: Brand.muted)),
          ),
        ]),
        if (s.suggestions.isNotEmpty) ...[
          const SizedBox(height: 16),
          Text('Ou toque numa opção:', style: text.bodySmall?.copyWith(color: Brand.muted)),
          const SizedBox(height: 6),
          Wrap(spacing: 8, runSpacing: 6, children: [
            for (final o in s.suggestions) ActionChip(label: Text(o), onPressed: () => _answer(o)),
          ]),
        ],
      ],
    );
  }

  Widget _save(BuildContext context, GuideSave s) {
    final text = Theme.of(context).textTheme;
    if (_saving || (!_saved && _saveError == null)) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_saveError != null) {
      return _Page(
        bottom: [
          GradientButton(label: 'Tentar de novo', icon: Icons.refresh_rounded, onPressed: _runSave),
          Row(children: [
            TextButton.icon(onPressed: _back, icon: const Icon(Icons.edit_rounded, size: 18), label: const Text('Corrigir')),
            const Spacer(),
            TextButton(onPressed: next, child: const Text('Pular')),
          ]),
        ],
        children: [
          const Icon(Icons.error_outline_rounded, size: 56, color: Color(0xFFBE123C)),
          const SizedBox(height: 16),
          Text('Não deu para salvar', style: text.headlineSmall),
          const SizedBox(height: 8),
          Text(_saveError is ApiException ? (_saveError as ApiException).message : 'Confira a internet e tente de novo.',
              style: text.bodyLarge),
        ],
      );
    }
    return _Page(
      bottom: [GradientButton(label: 'Continuar', icon: Icons.arrow_forward_rounded, onPressed: next)],
      children: [
        TweenAnimationBuilder<double>(
          tween: Tween(begin: 0.6, end: 1),
          duration: const Duration(milliseconds: 400),
          curve: Curves.elasticOut,
          builder: (_, v, child) => Transform.scale(scale: v, alignment: Alignment.centerLeft, child: child),
          child: Container(
            width: 72,
            height: 72,
            decoration: const BoxDecoration(color: Color(0xFFDCFCE7), shape: BoxShape.circle),
            child: const Icon(Icons.check_rounded, color: Brand.success, size: 44),
          ),
        ),
        const SizedBox(height: 20),
        Text(s.done(values), style: text.headlineSmall),
        if (s.doneText != null) ...[
          const SizedBox(height: 10),
          Text(s.doneText!, style: text.bodyLarge),
        ],
      ],
    );
  }
}

/// Conteúdo rolável em cima e os botões fixos embaixo (sobem junto com o teclado).
class _Page extends StatelessWidget {
  const _Page({required this.children, required this.bottom});

  final List<Widget> children;
  final List<Widget> bottom;

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Column(children: [
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: bottom),
        ),
      ]),
    );
  }
}
