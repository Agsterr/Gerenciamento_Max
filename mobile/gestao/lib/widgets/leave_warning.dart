import 'package:flutter/material.dart';
import 'package:salao_core/salao_core.dart';

/// Antes do "Sair": tenta enviar o que foi alterado sem internet; se sobrar algo, só sai com a confirmação de quem
/// está usando. Devolve true quando pode sair.
Future<bool> confirmLeaving(BuildContext context, ApiClient api) async {
  final cache = api.cache;
  if (cache == null || (await cache.outbox()).isEmpty) return true;
  await api.sync();
  final left = (await cache.outbox()).length;
  if (left == 0) return true;
  if (!context.mounted) return false;
  final message = left == 1
      ? '1 alteração feita sem internet ainda não foi enviada. Se sair agora, ela será perdida. '
          'Conecte à internet e espere o envio.'
      : '$left alterações feitas sem internet ainda não foram enviadas. Se sair agora, elas serão perdidas. '
          'Conecte à internet e espere o envio.';
  return confirmDialog(context, message, confirm: 'Sair mesmo assim', danger: true);
}
