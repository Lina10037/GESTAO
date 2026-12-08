import { sb, q, esc, $, dataHora, modal, toast, erro, soNumeros, moeda, STATUS_OS } from '../core.js';
import { crud } from './crud.js';

export const CAMPOS_CLIENTE = [
  { nome: 'nome', rotulo: 'Nome / Razão social', obrig: true, largura: 'inteiro' },
  { nome: 'documento', rotulo: 'CPF / CNPJ' },
  { nome: 'telefone', rotulo: 'Telefone', tipo: 'tel' },
  { nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'tel' },
  { nome: 'email', rotulo: 'E-mail', tipo: 'email' },
  { nome: 'endereco', rotulo: 'Endereço (rua e nº)', largura: 'inteiro' },
  { nome: 'bairro', rotulo: 'Bairro' },
  { nome: 'cidade', rotulo: 'Cidade' },
  { nome: 'cep', rotulo: 'CEP' },
  { nome: 'origem', rotulo: 'Origem', tipo: 'select', vazio: false, padrao: 'manual',
    opcoes: [['manual', 'Cadastro manual'], ['whatsapp', 'WhatsApp'], ['site', 'Site'], ['indicacao', 'Indicação'], ['webgraficas', 'Web Gráficas']] },
  { nome: 'observacoes', rotulo: 'Observações', tipo: 'textarea' },
];

async function ficha(c) {
  const [inter, os] = await Promise.all([
    q(sb.from('crm_interacoes').select('*, perfis(nome)').eq('cliente_id', c.id).order('criado_em', { ascending: false }).limit(50)),
    q(sb.from('ordens_servico').select('numero, titulo, status, valor, criado_em').eq('cliente_id', c.id).order('criado_em', { ascending: false }).limit(20)),
  ]);
  const wa = soNumeros(c.whatsapp || c.telefone);
  const m = modal(c.nome, `
    <p class="cinza">${esc([c.telefone, c.email, c.documento].filter(Boolean).join(' · '))}<br>${esc([c.endereco, c.bairro, c.cidade].filter(Boolean).join(', '))}</p>
    ${wa ? `<a class="btn ok peq" target="_blank" href="https://wa.me/${wa.length <= 11 ? '55' + wa : wa}">💬 Abrir WhatsApp</a>` : ''}
    <h4 style="margin-top:1rem">Pedidos / O.S.</h4>
    ${os.length ? `<table><tbody>${os.map((o) => `<tr><td>${o.numero}</td><td>${esc(o.titulo)}</td><td><span class="etiqueta" style="--cor:${STATUS_OS[o.status].cor}">${STATUS_OS[o.status].nome}</span></td><td>${moeda(o.valor)}</td></tr>`).join('')}</tbody></table>` : '<p class="cinza">Nenhuma O.S.</p>'}
    <h4 style="margin-top:1rem">Histórico de atendimento</h4>
    <form id="f-int" style="display:flex;gap:.5rem;margin-bottom:.6rem">
      <select name="tipo" style="max-width:130px"><option value="nota">Nota</option><option value="ligacao">Ligação</option><option value="whatsapp">WhatsApp</option><option value="email">E-mail</option><option value="visita">Visita</option></select>
      <input name="descricao" placeholder="Registrar contato…" required><button class="btn primario">+</button>
    </form>
    <div>${inter.map((i) => `<p style="margin:.3rem 0"><b>${esc(i.tipo)}</b> — ${esc(i.descricao)}<br><small class="cinza">${esc(i.perfis?.nome || '')} · ${dataHora(i.criado_em)}</small></p>`).join('') || '<p class="cinza">Sem registros.</p>'}</div>`, { largo: true });
  $('#f-int', m.el).onsubmit = async (e) => {
    e.preventDefault();
    try {
      await q(sb.from('crm_interacoes').insert({ cliente_id: c.id, tipo: e.target.tipo.value, descricao: e.target.descricao.value }));
      toast('Registrado'); m.fechar(); ficha(c);
    } catch (er) { erro(er); }
  };
}

export default async function (el) {
  await crud(el, {
    titulo: '👥 Clientes',
    tabela: 'clientes',
    ordem: ['nome', true],
    campos: CAMPOS_CLIENTE,
    busca: (r) => `${r.nome} ${r.documento} ${r.telefone} ${r.whatsapp} ${r.email} ${r.cidade}`,
    colunas: [
      { rotulo: 'Nome', v: (r) => `<b>${esc(r.nome)}</b>` },
      { rotulo: 'Contato', v: (r) => esc(r.whatsapp || r.telefone || r.email || '—') },
      { rotulo: 'Cidade', v: (r) => esc(r.cidade || '') },
      { rotulo: 'Origem', v: (r) => esc(r.origem || '') },
    ],
    acoes: [{ rotulo: 'Ficha', fn: (r) => ficha(r) }],
  });
}
