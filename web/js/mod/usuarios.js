import { sb, sbCadastro, q, esc, PAPEIS, SETORES, emailDeUsuario, toast, abrirForm } from '../core.js';
import { crud } from './crud.js';

const opPapeis = Object.entries(PAPEIS);
const opSetores = Object.entries(SETORES).map(([k, v]) => [k, `${v.icone} ${v.nome}`]);

const camposAcesso = [
  { nome: 'nome', rotulo: 'Nome completo', obrig: true, largura: 'inteiro' },
  { nome: 'papel', rotulo: 'Tipo de acesso', tipo: 'select', vazio: false, opcoes: opPapeis, padrao: 'operador' },
  { nome: 'funcao', rotulo: 'Função / cargo', placeholder: 'Ex.: Impressor, Vendedor, Motoboy' },
  { nome: 'telefone', rotulo: 'Telefone', tipo: 'tel' },
  { nome: 'setores', rotulo: 'Setores liberados (para Operador)', tipo: 'multi', opcoes: opSetores },
  { nome: 'ativo', rotulo: 'Usuário ativo', tipo: 'checkbox', padrao: true },
];

export default async function (el, { perfil }) {
  await crud(el, {
    titulo: '🔐 Usuários e acessos',
    tabela: 'perfis',
    ordem: ['nome', true],
    editar: false,
    antesTabela: `<div class="cartao" style="margin-bottom:1rem"><b>Como funciona:</b>
      <b>Administrador</b> vê tudo e cadastra usuários · <b>Gerente</b> vê e edita todos os setores ·
      <b>Operador</b> só os setores marcados · <b>Entregador</b> entra no canal do entregador (só as O.S. de entrega dele).
      Quem se cadastrar sozinho fica <b>Pendente</b> até você liberar.</div>`,
    topo: [{ rotulo: '+ Novo usuário', classe: 'primario', fn: (rec) => novo(rec) }],
    busca: (r) => `${r.nome} ${r.usuario} ${r.email} ${r.funcao}`,
    colunas: [
      { rotulo: 'Nome', v: (r) => `<b>${esc(r.nome)}</b>${r.ativo ? '' : ' <span class="etiqueta" style="--cor:#94a3b8">inativo</span>'}` },
      { rotulo: 'Login', v: (r) => esc(r.usuario || r.email || '') },
      { rotulo: 'Acesso', v: (r) => `<span class="etiqueta" style="--cor:${{ admin: '#0e5f76', gerente: '#7c3aed', operador: '#2563eb', entregador: '#dc2626', pendente: '#f59e0b' }[r.papel]}">${esc(PAPEIS[r.papel])}</span>` },
      { rotulo: 'Setores', v: (r) => r.papel === 'operador' ? (r.setores || []).map((s) => SETORES[s]?.icone || s).join(' ') : (r.papel === 'entregador' ? '🛵' : 'todos') },
      { rotulo: 'Função', v: (r) => esc(r.funcao || '') },
    ],
    acoes: [{
      rotulo: 'Editar acesso', fn: (r, rec) => {
        abrirForm('Acesso — ' + r.nome, camposAcesso, r, async (d) => {
          if (r.id === perfil.id && (d.papel !== 'admin' || !d.ativo)) throw new Error('Você não pode tirar o seu próprio acesso de administrador.');
          await q(sb.from('perfis').update(d).eq('id', r.id));
          toast('Acesso atualizado'); rec();
        });
      },
    }],
  });

  async function novo(recarregar) {
    abrirForm('Novo usuário', [
      { nome: 'usuario', rotulo: 'Nome de usuário (login)', obrig: true, placeholder: 'ex.: joao.silva' },
      { nome: 'email', rotulo: 'E-mail (opcional — permite login por link)', tipo: 'email' },
      { nome: 'senha', rotulo: 'Senha inicial (mín. 6)', obrig: true },
      ...camposAcesso,
    ], { papel: 'operador', ativo: true }, async (d) => {
      const usuario = d.usuario.trim().toLowerCase().replace(/\s+/g, '.');
      if (!/^[a-z0-9._-]{3,}$/.test(usuario)) throw new Error('Usuário: use letras, números, ponto ou traço (mín. 3).');
      const email = d.email || emailDeUsuario(usuario);
      const { data: r, error } = await sbCadastro().auth.signUp({
        email, password: d.senha, options: { data: { nome: d.nome, usuario } },
      });
      if (error) throw error;
      if (!r.user) throw new Error('Não foi possível criar o usuário.');
      await q(sb.from('perfis').update({
        nome: d.nome, usuario, papel: d.papel, setores: d.setores, funcao: d.funcao, telefone: d.telefone, ativo: d.ativo,
      }).eq('id', r.user.id));
      toast(`Usuário ${usuario} criado`);
      recarregar();
    });
  }
}
