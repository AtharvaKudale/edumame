import 'package:material_ui/material_ui.dart';

import '../core/session.dart';
import '../ui/common.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _isHidden = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  String? _checkEmail(String? value) =>
      (value ?? '').contains('@') ? null : 'Enter your email address';

  Future<void> _signIn() async {
    if (!_form.currentState!.validate()) return;
    await runAction(
      context,
      () => db.auth.signInWithPassword(email: _email.text.trim(), password: _password.text),
    );
  }

  Future<void> _recover() async {
    if (_checkEmail(_email.text) != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(const SnackBar(content: Text('Enter your email address first.')));
      return;
    }
    // The link in the email opens the website, where the new password is set.
    await runAction(
      context,
      () => db.auth.resetPasswordForEmail(_email.text.trim()),
      done: 'If this account exists, an email with a link is on its way.',
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 420),
            child: Form(
              key: _form,
              child: AutofillGroup(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Icon(Icons.school, size: 56, color: Theme.of(context).colorScheme.primary),
                    const SizedBox(height: 12),
                    Text(
                      'EduMame',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineMedium,
                    ),
                    const SizedBox(height: 4),
                    const Text(
                      'Sign in with the account your institute gave you.',
                      textAlign: TextAlign.center,
                    ),
                    const SizedBox(height: 32),
                    TextFormField(
                      key: const Key('email'),
                      controller: _email,
                      decoration: const InputDecoration(labelText: 'Email'),
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.username],
                      textInputAction: TextInputAction.next,
                      autocorrect: false,
                      validator: _checkEmail,
                    ),
                    const SizedBox(height: 16),
                    TextFormField(
                      key: const Key('password'),
                      controller: _password,
                      obscureText: _isHidden,
                      decoration: InputDecoration(
                        labelText: 'Password',
                        suffixIcon: IconButton(
                          tooltip: _isHidden ? 'Show password' : 'Hide password',
                          icon: Icon(_isHidden ? Icons.visibility : Icons.visibility_off),
                          onPressed: () => setState(() => _isHidden = !_isHidden),
                        ),
                      ),
                      autofillHints: const [AutofillHints.password],
                      onFieldSubmitted: (_) => _signIn(),
                      validator: (value) => (value ?? '').isEmpty ? 'Enter your password' : null,
                    ),
                    const SizedBox(height: 24),
                    BusyButton(label: 'Sign in', onPressed: _signIn),
                    TextButton(onPressed: _recover, child: const Text('Forgot password?')),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}
