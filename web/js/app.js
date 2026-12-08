import { sb, configurado, EMPRESA, perfilAtual, sair, esc, $, $$, PAPEIS, SETORES, telaNaoConfigurado, erro } from './core.js';

import { ROTAS, podeRota } from './rotas.js';

const carregadores = {
  inicio: () => import('./mod/inicio.js'),
  os: () => import('./mod/os.js'),
  clientes: () => import('./mod/clientes.js'),
  crm: () => import('./mod/crm.js'),
  orcamentos: () => import('./mod/orcamentos.js'),
  atendimento: () => import('./mod/atendimento.js'),
  expedicao: () => import('./mod/expedicao.js'),
  almoxarifado: () => import('./mod/almoxarifado.js'),
  compras: () => import('./mod/compras.js'),
  fornecedores: () => import('./mod/fornecedores.js'),
  financeiro: () => import('./mod/financeiro.js'),
  usuarios: () => import('./mod/usuarios.js'),
  importar: () => import('./mod/importar.js'),
};

let perfil;
let limpar = null;

async function iniciar() {
  if (!configurado) return telaNaoConfigurado();
  perfil = await perfilAtual();
  if (!perfil) { location.href = 'index.html'; return; }
  if (perfil.papel === 'entregador') { location.href = 'entregador.html'; return; }
  if (perfil.papel === 'pendente' || !perfil.ativo) { await sair(); return; }

  $('#marca').textContent = EMPRESA.nome;
  $('#usuario').innerHTML = `${esc(perfil.nome)}<small>${esc(PAPEIS[perfil.papel])}${perfil.papel === 'operador'
    ? ' · ' + perfil.setores.map((s) => SETORES[s]?.nome || s).join(', ') : ''}</small>`;
  $('#sair').onclick = sair;
  $('#menu-btn').onclick = () => $('#lateral').classList.toggle('aberta');

  // menu lateral agrupado
  let grupo = '';
  let html = '';
  for (const r of ROTAS.filter((r) => podeRota(perfil, r))) {
    if (r.grupo !== grupo) { grupo = r.grupo; html += `<div class="grupo">${esc(grupo)}</div>`; }
    html += `<a href="#/${r.id}" data-id="${r.id}"><span>${r.icone}</span>${esc(r.nome)}</a>`;
  }
  $('#lateral').innerHTML = html;

  window.addEventListener('hashchange', rotear);
  sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') location.href = 'index.html'; });
  rotear();
}

async function rotear() {
  const id = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'inicio';
  const rota = ROTAS.find((r) => r.id === id) || ROTAS[0];
  $$('#lateral a').forEach((a) => a.classList.toggle('ativo', a.dataset.id === rota.id));
  $('#lateral').classList.remove('aberta');
  const el = $('#conteudo');
  if (typeof limpar === 'function') { try { limpar(); } catch { /* */ } }
  limpar = null;
  if (!podeRota(perfil, rota)) { el.innerHTML = '<div class="vazio">Você não tem acesso a este módulo.</div>'; return; }
  el.innerHTML = '<div class="vazio">Carregando…</div>';
  try {
    const mod = await carregadores[rota.id]();
    limpar = await mod.default(el, { perfil, rota });
  } catch (e) {
    erro(e);
    el.innerHTML = `<div class="vazio">Erro ao abrir o módulo: ${esc(e.message)}</div>`;
  }
}

iniciar();
