import { esc } from '../core.js';
import { crud } from './crud.js';

export default async function (el) {
  await crud(el, {
    titulo: '🏭 Fornecedores',
    tabela: 'fornecedores',
    ordem: ['nome', true],
    campos: [
      { nome: 'nome', rotulo: 'Nome', obrig: true, largura: 'inteiro' },
      { nome: 'documento', rotulo: 'CNPJ / CPF' },
      { nome: 'contato', rotulo: 'Pessoa de contato' },
      { nome: 'telefone', rotulo: 'Telefone', tipo: 'tel' },
      { nome: 'email', rotulo: 'E-mail', tipo: 'email' },
    ],
    colunas: [
      { rotulo: 'Nome', v: (r) => `<b>${esc(r.nome)}</b>` },
      { rotulo: 'Contato', v: (r) => esc(r.contato || '') },
      { rotulo: 'Telefone', v: (r) => esc(r.telefone || '') },
      { rotulo: 'E-mail', v: (r) => esc(r.email || '') },
    ],
  });
}
