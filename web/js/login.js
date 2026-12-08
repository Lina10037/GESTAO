import { sb, configurado, EMPRESA, emailDeUsuario, toast, erro, $, $$, telaNaoConfigurado } from './core.js';

if (!configurado) telaNaoConfigurado();
else iniciar();

function destino(perfil, canal) {
  if (!perfil) return null;
  if (perfil.papel === 'entregador') return 'entregador.html';
  if (perfil.papel === 'pendente') return 'pendente';
  if (canal === 'entregador') return 'nao-entregador';
  return 'app.html';
}

async function seguir(canal) {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  const { data: perfil } = await sb.from('perfis').select('*').eq('id', session.user.id).single();
  const d = destino(perfil, canal);
  if (d === 'pendente') {
    toast('Sua conta ainda não foi liberada pelo administrador.', 'erro');
    await sb.auth.signOut();
  } else if (d === 'nao-entregador') {
    toast('Este login não é de entregador. Use a aba Equipe.', 'erro');
    await sb.auth.signOut();
  } else if (perfil && !perfil.ativo) {
    toast('Usuário desativado.', 'erro');
    await sb.auth.signOut();
  } else if (d) {
    location.href = d;
  }
}

function iniciar() {
  $('#nome-empresa').textContent = EMPRESA.nome;
  $('#sub-empresa').textContent = EMPRESA.subtitulo;
  let canal = localStorage.getItem('gestao-canal') || 'equipe';

  const marcar = () => {
    $$('#abas button').forEach((b) => b.classList.toggle('ativo', b.dataset.canal === canal));
    $('#titulo-login').textContent = canal === 'entregador' ? 'Canal do entregador' : 'Entrar no sistema';
    $('#dica-login').textContent = canal === 'entregador'
      ? 'Entre para ver suas O.S. de entrega e ativar o rastreio.'
      : 'Use seu nome de usuário ou e-mail.';
  };
  $$('#abas button').forEach((b) => b.onclick = () => { canal = b.dataset.canal; localStorage.setItem('gestao-canal', canal); marcar(); });
  marcar();

  // já logado? (inclusive voltando do link mágico)
  seguir(canal);

  $('#form-senha').onsubmit = async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = $('button[type=submit]', f);
    btn.disabled = true;
    try {
      let login = f.login.value.trim();
      let email = login;
      if (!login.includes('@')) {
        const { data } = await sb.rpc('email_do_usuario', { p_usuario: login });
        email = data || emailDeUsuario(login);
      }
      const { error } = await sb.auth.signInWithPassword({ email, password: f.senha.value });
      if (error) throw new Error(error.message.includes('Invalid') ? 'Usuário ou senha incorretos' : error.message);
      await seguir(canal);
    } catch (er) { erro(er); }
    btn.disabled = false;
  };

  $('#btn-magico').onclick = () => { $('#form-senha').hidden = true; $('#form-magico').hidden = false; };
  $('#btn-voltar').onclick = () => { $('#form-senha').hidden = false; $('#form-magico').hidden = true; };
  $('#form-magico').onsubmit = async (e) => {
    e.preventDefault();
    const { error } = await sb.auth.signInWithOtp({
      email: e.target.email.value.trim(),
      options: { shouldCreateUser: false, emailRedirectTo: location.href },
    });
    if (error) erro(error); else toast('Link enviado! Abra seu e-mail neste aparelho.');
  };
}
