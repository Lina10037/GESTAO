// =====================================================================
//  CONFIGURAÇÃO — troque pelos dados do SEU projeto Supabase
//  Supabase > Project Settings > API:
//    - Project URL           -> SUPABASE_URL
//    - anon / public key     -> SUPABASE_ANON_KEY   (essa chave pode ficar pública)
// =====================================================================
export const SUPABASE_URL = 'COLE_AQUI_A_URL_DO_SUPABASE';
export const SUPABASE_ANON_KEY = 'COLE_AQUI_A_ANON_KEY';

export const EMPRESA = {
  nome: 'GESTÃO',
  subtitulo: 'ERP • CRM • Produção • Expedição',
  // WhatsApp da empresa (só números, com DDI 55) — usado nos botões "enviar rastreio"
  whatsapp: '',
};

// endereço público do site (GitHub Pages) — usado nos links de rastreio enviados ao cliente
export const SITE_PUBLICO = 'https://lina10037.github.io/gestao/';

// domínio interno usado quando o usuário entra só com NOME DE USUÁRIO
export const DOMINIO_USUARIO = 'gestao.example.com';
