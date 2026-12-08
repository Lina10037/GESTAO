-- =====================================================================
--  GESTÃO — ERP + CRM + Almoxarifado + Compras + Expedição/Rastreio
--  Cole TUDO no Supabase: SQL Editor > New query > Run.
--  Pode rodar de novo sem problema (usa IF NOT EXISTS / OR REPLACE).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- PERFIS (quem é quem)
--   papel: admin | gerente | operador | entregador | pendente
--   setores: vendas, atendimento, producao, expedicao, almoxarifado,
--            compras, financeiro
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  id          uuid primary key references auth.users(id) on delete cascade,
  nome        text not null default '',
  usuario     text unique,
  email       text,
  telefone    text,
  papel       text not null default 'pendente'
              check (papel in ('admin','gerente','operador','entregador','pendente')),
  setores     text[] not null default '{}',
  funcao      text,
  ativo       boolean not null default true,
  criado_em   timestamptz not null default now()
);

-- Funções de permissão ---------------------------------------------------
create or replace function public.meu_papel() returns text
language sql stable security definer set search_path = public as $$
  select papel from perfis where id = auth.uid() and ativo
$$;

create or replace function public.eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel = 'admin' from perfis where id = auth.uid() and ativo), false)
$$;

create or replace function public.eh_interno() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel in ('admin','gerente','operador') from perfis
                   where id = auth.uid() and ativo), false)
$$;

-- admin e gerente acessam tudo; operador só os setores dele
create or replace function public.pode(p_setor text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select papel in ('admin','gerente')
                       or (papel = 'operador' and p_setor = any(setores))
                   from perfis where id = auth.uid() and ativo), false)
$$;

-- Novo usuário => cria perfil. O PRIMEIRO usuário do sistema vira admin.
create or replace function public.novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfis (id, nome, usuario, email, papel)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'nome', split_part(new.email,'@',1)),
    nullif(lower(new.raw_user_meta_data->>'usuario'), ''),
    new.email,
    case when exists (select 1 from perfis where papel = 'admin') then 'pendente' else 'admin' end
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists trg_novo_usuario on auth.users;
create trigger trg_novo_usuario after insert on auth.users
  for each row execute function public.novo_usuario();

alter table public.perfis enable row level security;
drop policy if exists perfis_ver on public.perfis;
create policy perfis_ver on public.perfis for select
  using (id = auth.uid() or public.eh_interno());
drop policy if exists perfis_admin on public.perfis;
create policy perfis_admin on public.perfis for update
  using (public.eh_admin()) with check (public.eh_admin());

-- Login por NOME DE USUÁRIO: descobre o e-mail interno (não revela nada além disso)
create or replace function public.email_do_usuario(p_usuario text) returns text
language sql stable security definer set search_path = public as $$
  select email from perfis where usuario = lower(trim(p_usuario)) and ativo limit 1
$$;
grant execute on function public.email_do_usuario(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- CRM / VENDAS
-- ---------------------------------------------------------------------
create table if not exists public.clientes (
  id           uuid primary key default gen_random_uuid(),
  nome         text not null,
  documento    text,
  telefone     text,
  whatsapp     text,
  email        text,
  endereco     text,
  bairro       text,
  cidade       text,
  cep          text,
  origem       text default 'manual',      -- manual | webgraficas | whatsapp | site
  ref_externa  text,                       -- código do cliente no Web Gráficas
  observacoes  text,
  criado_em    timestamptz not null default now()
);

create table if not exists public.crm_oportunidades (
  id           uuid primary key default gen_random_uuid(),
  cliente_id   uuid references public.clientes(id) on delete set null,
  titulo       text not null,
  valor        numeric(12,2) default 0,
  etapa        text not null default 'lead'
               check (etapa in ('lead','contato','orcamento','negociacao','ganho','perdido')),
  responsavel  uuid references public.perfis(id) on delete set null,
  previsao     date,
  observacoes  text,
  criado_em    timestamptz not null default now()
);

create table if not exists public.crm_interacoes (
  id          uuid primary key default gen_random_uuid(),
  cliente_id  uuid references public.clientes(id) on delete cascade,
  tipo        text default 'nota',   -- nota | ligacao | whatsapp | email | visita
  descricao   text not null,
  usuario     uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em   timestamptz not null default now()
);

create table if not exists public.orcamentos (
  id          uuid primary key default gen_random_uuid(),
  numero      bigint generated always as identity,
  cliente_id  uuid references public.clientes(id) on delete set null,
  descricao   text not null,
  quantidade  numeric(12,2) default 1,
  total       numeric(12,2) default 0,
  status      text not null default 'aberto' check (status in ('aberto','aprovado','recusado')),
  validade    date,
  criado_em   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- PRODUÇÃO — ORDENS DE SERVIÇO
-- ---------------------------------------------------------------------
create table if not exists public.ordens_servico (
  id           uuid primary key default gen_random_uuid(),
  numero       bigint generated always as identity (start with 1000),
  cliente_id   uuid references public.clientes(id) on delete set null,
  orcamento_id uuid references public.orcamentos(id) on delete set null,
  titulo       text not null,
  descricao    text,
  quantidade   numeric(12,2) default 1,
  valor        numeric(12,2) default 0,
  status       text not null default 'arte'
               check (status in ('arte','aprovacao','impressao','acabamento','pronto','expedicao','entregue','cancelado')),
  prioridade   text default 'normal' check (prioridade in ('baixa','normal','alta','urgente')),
  prazo        date,
  origem       text default 'manual',   -- manual | webgraficas
  ref_externa  text,                    -- nº do pedido no Web Gráficas
  criado_por   uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em    timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- FINANCEIRO
-- ---------------------------------------------------------------------
create table if not exists public.fornecedores (
  id         uuid primary key default gen_random_uuid(),
  nome       text not null,
  documento  text,
  contato    text,
  telefone   text,
  email      text,
  criado_em  timestamptz not null default now()
);

create table if not exists public.financeiro (
  id            uuid primary key default gen_random_uuid(),
  tipo          text not null check (tipo in ('receber','pagar')),
  descricao     text not null,
  valor         numeric(12,2) not null default 0,
  vencimento    date,
  pago          boolean not null default false,
  cliente_id    uuid references public.clientes(id) on delete set null,
  fornecedor_id uuid references public.fornecedores(id) on delete set null,
  os_id         uuid references public.ordens_servico(id) on delete set null,
  criado_em     timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- ALMOXARIFADO
-- ---------------------------------------------------------------------
create table if not exists public.almox_itens (
  id              uuid primary key default gen_random_uuid(),
  codigo          text unique,
  nome            text not null,
  categoria       text,           -- papel, tinta, lona, vinil, acabamento...
  unidade         text default 'un',
  estoque_atual   numeric(14,3) not null default 0,
  estoque_minimo  numeric(14,3) not null default 0,
  custo_medio     numeric(12,4) default 0,
  localizacao     text,
  criado_em       timestamptz not null default now()
);

create table if not exists public.almox_movimentos (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.almox_itens(id) on delete cascade,
  tipo        text not null check (tipo in ('entrada','saida','ajuste')),
  quantidade  numeric(14,3) not null,
  custo_unit  numeric(12,4),
  os_id       uuid references public.ordens_servico(id) on delete set null,
  motivo      text,
  usuario     uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em   timestamptz not null default now()
);

create or replace function public.aplica_movimento() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.tipo = 'entrada' then
    update almox_itens set
      custo_medio = case when new.custo_unit is null or estoque_atual + new.quantidade <= 0 then custo_medio
                         else ((estoque_atual * coalesce(custo_medio,0)) + new.quantidade * new.custo_unit)
                              / (estoque_atual + new.quantidade) end,
      estoque_atual = estoque_atual + new.quantidade
    where id = new.item_id;
  elsif new.tipo = 'saida' then
    update almox_itens set estoque_atual = estoque_atual - new.quantidade where id = new.item_id;
  else -- ajuste: quantidade = novo saldo
    update almox_itens set estoque_atual = new.quantidade where id = new.item_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_mov on public.almox_movimentos;
create trigger trg_mov after insert on public.almox_movimentos
  for each row execute function public.aplica_movimento();

-- ---------------------------------------------------------------------
-- COMPRAS
-- ---------------------------------------------------------------------
create table if not exists public.compras_requisicoes (
  id           uuid primary key default gen_random_uuid(),
  numero       bigint generated always as identity,
  item_id      uuid references public.almox_itens(id) on delete set null,
  descricao    text not null,
  quantidade   numeric(14,3) not null default 1,
  status       text not null default 'aberta'
               check (status in ('aberta','cotacao','aprovada','comprada','recebida','cancelada')),
  solicitante  uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em    timestamptz not null default now()
);

create table if not exists public.compras_pedidos (
  id             uuid primary key default gen_random_uuid(),
  numero         bigint generated always as identity,
  fornecedor_id  uuid references public.fornecedores(id) on delete set null,
  requisicao_id  uuid references public.compras_requisicoes(id) on delete set null,
  item_id        uuid references public.almox_itens(id) on delete set null,
  descricao      text not null,
  quantidade     numeric(14,3) not null default 1,
  valor_unit     numeric(12,4) not null default 0,
  status         text not null default 'emitido' check (status in ('emitido','recebido','cancelado')),
  previsao       date,
  criado_em      timestamptz not null default now()
);

-- Receber pedido de compra => entrada no estoque + conta a pagar
create or replace function public.receber_pedido(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare p compras_pedidos;
begin
  if not pode('compras') and not pode('almoxarifado') then
    raise exception 'Sem permissão';
  end if;
  select * into p from compras_pedidos where id = p_id for update;
  if p.id is null then raise exception 'Pedido não encontrado'; end if;
  if p.status <> 'emitido' then raise exception 'Pedido já %', p.status; end if;
  update compras_pedidos set status = 'recebido' where id = p_id;
  if p.item_id is not null then
    insert into almox_movimentos (item_id, tipo, quantidade, custo_unit, motivo)
    values (p.item_id, 'entrada', p.quantidade, p.valor_unit, 'Pedido de compra #' || p.numero);
  end if;
  if p.requisicao_id is not null then
    update compras_requisicoes set status = 'recebida' where id = p.requisicao_id;
  end if;
  insert into financeiro (tipo, descricao, valor, vencimento, fornecedor_id)
  values ('pagar', 'Pedido de compra #' || p.numero || ' — ' || p.descricao,
          p.quantidade * p.valor_unit, current_date + 30, p.fornecedor_id);
end $$;

-- ---------------------------------------------------------------------
-- EXPEDIÇÃO — ENTREGAS + RASTREIO
-- ---------------------------------------------------------------------
create or replace function public.gerar_codigo_rastreio() returns text
language plpgsql as $$
declare
  alfabeto text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c text;
begin
  loop
    c := 'GT';
    for i in 1..8 loop
      c := c || substr(alfabeto, 1 + floor(random() * length(alfabeto))::int, 1);
    end loop;
    exit when not exists (select 1 from public.entregas where codigo = c);
  end loop;
  return c;
end $$;

create table if not exists public.entregas (
  id                  uuid primary key default gen_random_uuid(),
  codigo              text unique not null,
  os_id               uuid references public.ordens_servico(id) on delete set null,
  cliente_id          uuid references public.clientes(id) on delete set null,
  destinatario        text not null,
  telefone            text,
  endereco            text not null,
  dest_lat            double precision,
  dest_lng            double precision,
  entregador_id       uuid references public.perfis(id) on delete set null,
  status              text not null default 'criada'
                      check (status in ('criada','atribuida','em_curso','entregue','falhou','cancelada')),
  bloco               text default 'Geral',    -- agrupamento no canal do entregador (rota/turno/região)
  observacoes         text,
  rastreio_ativo      boolean not null default false,
  ultima_lat          double precision,
  ultima_lng          double precision,
  ultima_precisao     double precision,
  ultima_atualizacao  timestamptz,
  recebedor           text,
  motivo_falha        text,
  criado_por          uuid references public.perfis(id) on delete set null default auth.uid(),
  criado_em           timestamptz not null default now(),
  iniciada_em         timestamptz,
  finalizada_em       timestamptz
);

alter table public.entregas alter column codigo set default public.gerar_codigo_rastreio();

create table if not exists public.entrega_eventos (
  id          bigint generated always as identity primary key,
  entrega_id  uuid not null references public.entregas(id) on delete cascade,
  status      text not null,
  descricao   text,
  criado_em   timestamptz not null default now()
);

-- registra evento sempre que o status muda
create or replace function public.evento_entrega() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- definiu entregador numa entrega recém-criada => vira "atribuida"
  if new.status = 'criada' and new.entregador_id is not null then
    new.status := 'atribuida';
  end if;
  return new;
end $$;

create or replace function public.evento_entrega_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status <> 'criada' then
    insert into entrega_eventos (entrega_id, status, descricao)
    values (new.id, 'criada', 'Pedido registrado para entrega');
  end if;
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into entrega_eventos (entrega_id, status, descricao)
    values (new.id, new.status, case new.status
      when 'criada'    then 'Pedido registrado para entrega'
      when 'atribuida' then 'Entregador definido'
      when 'em_curso'  then 'Saiu para entrega'
      when 'entregue'  then 'Entregue' || coalesce(' a ' || new.recebedor, '')
      when 'falhou'    then 'Tentativa sem sucesso' || coalesce(': ' || new.motivo_falha, '')
      when 'cancelada' then 'Entrega cancelada'
    end);
  end if;
  return new;
end $$;

drop trigger if exists trg_entrega_status on public.entregas;
create trigger trg_entrega_status before insert or update on public.entregas
  for each row execute function public.evento_entrega();
drop trigger if exists trg_entrega_log on public.entregas;
create trigger trg_entrega_log after insert or update on public.entregas
  for each row execute function public.evento_entrega_log();

-- ---- Ações do ENTREGADOR (só por estas funções) ------------------------

-- Entregador digita o código => entrega entra em curso
create or replace function public.iniciar_entrega(p_codigo text) returns public.entregas
language plpgsql security definer set search_path = public as $$
declare e entregas;
begin
  if meu_papel() <> 'entregador' then raise exception 'Apenas entregadores'; end if;
  select * into e from entregas where codigo = upper(trim(p_codigo)) for update;
  if e.id is null then raise exception 'Código não encontrado'; end if;
  if e.entregador_id is not null and e.entregador_id <> auth.uid() then
    raise exception 'Esta entrega está com outro entregador';
  end if;
  if e.status in ('entregue','cancelada') then raise exception 'Entrega já %', e.status; end if;
  update entregas set entregador_id = auth.uid(), status = 'em_curso',
         iniciada_em = coalesce(iniciada_em, now()), rastreio_ativo = true
   where id = e.id returning * into e;
  return e;
end $$;

-- GPS do celular do entregador: atualiza todas as entregas em curso dele
create or replace function public.enviar_posicao(p_lat double precision, p_lng double precision,
                                                 p_precisao double precision default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if meu_papel() <> 'entregador' then raise exception 'Apenas entregadores'; end if;
  update entregas set ultima_lat = p_lat, ultima_lng = p_lng, ultima_precisao = p_precisao,
         ultima_atualizacao = now()
   where entregador_id = auth.uid() and status = 'em_curso' and rastreio_ativo;
  get diagnostics n = row_count;
  return n;
end $$;

-- Liga/desliga o compartilhamento de localização
create or replace function public.definir_rastreio(p_ativo boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'entregador' then raise exception 'Apenas entregadores'; end if;
  update entregas set rastreio_ativo = p_ativo
   where entregador_id = auth.uid() and status = 'em_curso';
end $$;

create or replace function public.finalizar_entrega(p_codigo text, p_ok boolean,
                                                    p_recebedor text default null,
                                                    p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if meu_papel() <> 'entregador' then raise exception 'Apenas entregadores'; end if;
  update entregas set
     status = case when p_ok then 'entregue' else 'falhou' end,
     recebedor = p_recebedor, motivo_falha = p_motivo,
     finalizada_em = now(), rastreio_ativo = false
   where codigo = upper(trim(p_codigo)) and entregador_id = auth.uid() and status = 'em_curso';
  if not found then raise exception 'Entrega não está em curso com você'; end if;
  update ordens_servico set status = 'entregue'
   where p_ok and id = (select os_id from entregas where codigo = upper(trim(p_codigo)));
end $$;

-- ---- ÁREA PÚBLICA: busca encomenda pelo código -------------------------
create or replace function public.rastrear(p_codigo text) returns json
language plpgsql stable security definer set search_path = public as $$
declare e entregas; nome_ent text;
begin
  select * into e from entregas where codigo = upper(trim(p_codigo));
  if e.id is null then return null; end if;
  select split_part(nome, ' ', 1) into nome_ent from perfis where id = e.entregador_id;
  return json_build_object(
    'codigo', e.codigo,
    'status', e.status,
    'destinatario', split_part(e.destinatario, ' ', 1),
    'endereco', e.endereco,
    'destino', case when e.dest_lat is null then null
                    else json_build_object('lat', e.dest_lat, 'lng', e.dest_lng) end,
    'entregador', nome_ent,
    'ao_vivo', (e.status = 'em_curso' and e.rastreio_ativo and e.ultima_lat is not null),
    'posicao', case when e.status = 'em_curso' and e.rastreio_ativo and e.ultima_lat is not null
                    then json_build_object('lat', e.ultima_lat, 'lng', e.ultima_lng,
                                           'em', e.ultima_atualizacao) end,
    'eventos', (select coalesce(json_agg(json_build_object('status', status, 'descricao', descricao,
                                                           'em', criado_em) order by criado_em), '[]')
                  from entrega_eventos where entrega_id = e.id)
  );
end $$;
grant execute on function public.rastrear(text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- RLS (segurança por linha) das tabelas de negócio
-- ---------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in select * from (values
      ('clientes',            'vendas'),
      ('crm_oportunidades',   'vendas'),
      ('crm_interacoes',      'vendas'),
      ('orcamentos',          'vendas'),
      ('ordens_servico',      'producao'),
      ('fornecedores',        'compras'),
      ('financeiro',          'financeiro'),
      ('almox_itens',         'almoxarifado'),
      ('almox_movimentos',    'almoxarifado'),
      ('compras_requisicoes', 'compras'),
      ('compras_pedidos',     'compras'),
      ('entregas',            'expedicao')
    ) as x(tabela, setor)
  loop
    execute format('alter table public.%I enable row level security', t.tabela);
    execute format('drop policy if exists ler on public.%I', t.tabela);
    execute format('drop policy if exists gravar on public.%I', t.tabela);
    -- toda a equipe interna enxerga; só quem tem o setor grava
    execute format('create policy ler on public.%I for select using (public.eh_interno())', t.tabela);
    execute format('create policy gravar on public.%I for all using (public.pode(%L)) with check (public.pode(%L))',
                   t.tabela, t.setor, t.setor);
  end loop;
end $$;

-- exceções úteis
drop policy if exists gravar_atend on public.clientes;
create policy gravar_atend on public.clientes for all
  using (public.pode('atendimento')) with check (public.pode('atendimento'));
drop policy if exists gravar_atend on public.crm_interacoes;
create policy gravar_atend on public.crm_interacoes for all
  using (public.pode('atendimento')) with check (public.pode('atendimento'));
drop policy if exists gravar_prod on public.almox_movimentos;
create policy gravar_prod on public.almox_movimentos for insert
  with check (public.pode('producao'));          -- produção dá baixa de insumo na O.S.
drop policy if exists gravar_almox on public.compras_requisicoes;
create policy gravar_almox on public.compras_requisicoes for insert
  with check (public.pode('almoxarifado') or public.pode('producao'));
drop policy if exists gravar_exp on public.ordens_servico;
create policy gravar_exp on public.ordens_servico for update
  using (public.pode('expedicao')) with check (public.pode('expedicao'));

-- entregador vê só as entregas dele
drop policy if exists entregador_ver on public.entregas;
create policy entregador_ver on public.entregas for select
  using (entregador_id = auth.uid());

alter table public.entrega_eventos enable row level security;
drop policy if exists ler on public.entrega_eventos;
create policy ler on public.entrega_eventos for select
  using (public.eh_interno()
         or exists (select 1 from public.entregas e where e.id = entrega_id and e.entregador_id = auth.uid()));

-- entregador também precisa ver o nome do cliente das entregas dele
drop policy if exists entregador_clientes on public.clientes;
create policy entregador_clientes on public.clientes for select
  using (exists (select 1 from public.entregas e where e.cliente_id = clientes.id and e.entregador_id = auth.uid()));

-- Tempo real para o painel de expedição
do $$ begin
  alter publication supabase_realtime add table public.entregas;
exception when others then null; end $$;

-- Índices
create index if not exists idx_entregas_entregador on public.entregas (entregador_id, status);
create index if not exists idx_os_status on public.ordens_servico (status);
create index if not exists idx_mov_item on public.almox_movimentos (item_id);
