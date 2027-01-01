import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:material_ui/material_ui.dart';

import '../core/errors.dart';
import '../core/format.dart';
import 'theme.dart';

/// Shows loading, an error with a retry, or the data. Pulling down reloads. When
/// a reload fails, the data stays, so that nobody loses what they were writing.
class AsyncList<T> extends ConsumerWidget {
  const AsyncList({
    super.key,
    required this.provider,
    required this.refresh,
    required this.builder,
  });

  final ProviderListenable<AsyncValue<T>> provider;
  final Refreshable<Future<T>> refresh;
  final List<Widget> Function(BuildContext context, T data) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(provider);
    Future<void> reload() async {
      try {
        final _ = await ref.refresh(refresh);
      } catch (_) {
        // The provider holds the error, and the screen shows it.
      }
    }

    final hasFailed = value.hasError && !value.isLoading;
    final List<Widget> children;
    if (value.hasValue) {
      children = builder(context, value.requireValue);
    } else if (hasFailed) {
      children = [ErrorNotice(message: describeError(value.error!), onRetry: reload)];
    } else {
      children = const [
        Padding(
          padding: EdgeInsets.all(48),
          child: Center(child: CircularProgressIndicator()),
        ),
      ];
    }
    return Column(
      children: [
        // Always one child here, so that the list below keeps its state.
        if (hasFailed && value.hasValue)
          MaterialBanner(
            content: Text('Not up to date. ${describeError(value.error!)}'),
            actions: [TextButton(onPressed: reload, child: const Text('Try again'))],
          )
        else
          const SizedBox(),
        Expanded(
          child: RefreshIndicator(
            onRefresh: reload,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
              children: children,
            ),
          ),
        ),
      ],
    );
  }
}

class ErrorNotice extends StatelessWidget {
  const ErrorNotice({super.key, required this.message, this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(32),
    child: Column(
      children: [
        const Icon(Icons.error_outline, size: 40),
        const SizedBox(height: 12),
        Text(message, textAlign: TextAlign.center),
        if (onRetry != null) ...[
          const SizedBox(height: 16),
          FilledButton.tonal(onPressed: onRetry, child: const Text('Try again')),
        ],
      ],
    ),
  );
}

class EmptyNotice extends StatelessWidget {
  const EmptyNotice(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 24),
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
    ),
  );
}

/// A titled card with rows in it.
class Section extends StatelessWidget {
  const Section({super.key, this.title, required this.children, this.padded = false});

  final String? title;
  final List<Widget> children;

  /// Adds side space, for content that is not a ListTile.
  final bool padded;

  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 16),
    clipBehavior: Clip.antiAlias,
    child: Padding(
      padding: EdgeInsets.symmetric(vertical: 12, horizontal: padded ? 16 : 0),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null)
            Padding(
              padding: EdgeInsets.fromLTRB(padded ? 0 : 16, 4, padded ? 0 : 16, 8),
              child: Semantics(
                header: true,
                child: Text(title!, style: Theme.of(context).textTheme.titleMedium),
              ),
            ),
          ...children,
        ],
      ),
    ),
  );
}

class LabelValue extends StatelessWidget {
  const LabelValue(this.label, this.value, {super.key, this.isStrong = false});
  final String label, value;
  final bool isStrong;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: isStrong ? const TextStyle(fontWeight: FontWeight.w600) : null,
          ),
        ),
      ],
    ),
  );
}

/// A status in words. The color only repeats what the word says.
class StatusChip extends StatelessWidget {
  const StatusChip(this.status, {super.key});
  final String status;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final states = Theme.of(context).extension<StateColors>()!;
    final (background, text, icon) = switch (status) {
      'absent' ||
      'overdue' ||
      'failed' ||
      'voided' ||
      'rejected' => (colors.errorContainer, colors.onErrorContainer, Icons.cancel_outlined),
      'late' ||
      'pending' ||
      'partly_paid' ||
      'in_progress' ||
      'coming' => (states.waiting, states.onWaiting, Icons.schedule),
      'present' ||
      'paid' ||
      'passed' ||
      'submitted' ||
      'done' ||
      'marked' ||
      'approved' ||
      'solved' ||
      'open' => (states.good, states.onGood, Icons.check_circle_outline),
      _ => (colors.surfaceContainerHighest, colors.onSurface, Icons.circle_outlined),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(color: background, borderRadius: BorderRadius.circular(12)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: text),
          const SizedBox(width: 4),
          Text(humanize(status), style: TextStyle(color: text, fontSize: 12)),
        ],
      ),
    );
  }
}

/// Runs a change, and shows its result at the bottom of the screen.
Future<bool> runAction(BuildContext context, Future<void> Function() action, {String? done}) async {
  final messenger = ScaffoldMessenger.of(context);
  void show(String text) => messenger
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text)));
  try {
    await action();
    if (done != null) show(done);
    return true;
  } catch (error) {
    show(describeError(error));
    return false;
  }
}

Future<bool> confirm(BuildContext context, String title, String text, String label) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(text),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: Text(label)),
        ],
      ),
    ) ??
    false;

/// A button that shows progress and cannot be pressed twice.
class BusyButton extends StatefulWidget {
  const BusyButton({super.key, required this.label, required this.onPressed});
  final String label;
  final Future<void> Function()? onPressed;

  @override
  State<BusyButton> createState() => _BusyButtonState();
}

class _BusyButtonState extends State<BusyButton> {
  bool _isBusy = false;

  @override
  Widget build(BuildContext context) => FilledButton(
    onPressed: _isBusy || widget.onPressed == null
        ? null
        : () async {
            setState(() => _isBusy = true);
            try {
              await widget.onPressed!();
            } finally {
              if (mounted) setState(() => _isBusy = false);
            }
          },
    child: _isBusy
        ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2))
        : Text(widget.label),
  );
}

/// Like AsyncList, for a part of a screen that loads on its own.
class AsyncPart<T> extends ConsumerWidget {
  const AsyncPart({
    super.key,
    required this.provider,
    required this.onRetry,
    required this.builder,
  });

  final ProviderListenable<AsyncValue<T>> provider;
  final VoidCallback onRetry;
  final Widget Function(T data) builder;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final value = ref.watch(provider);
    if (value.hasValue) return builder(value.requireValue);
    if (value.hasError && !value.isLoading) {
      return ErrorNotice(message: describeError(value.error!), onRetry: onRetry);
    }
    return const Padding(
      padding: EdgeInsets.all(24),
      child: Center(child: CircularProgressIndicator()),
    );
  }
}
