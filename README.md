# GESTÃO

Sistema web + Android para gráfica: **ERP, CRM, Produção (O.S.), Almoxarifado, Compras, Financeiro e Expedição com rastreio em tempo real** (mapa OpenStreetMap, estilo 99).

| Área | Quem acessa |
|---|---|
| **Canal ADM** (`app.html`) | Administrador, Gerente e Operadores (cada um só nos setores liberados) |
| **Canal Entregador** (`entregador.html`) | Login de entregador, só com as O.S. de entrega dele, agrupadas em blocos |
| **Rastreio público** (`rastreio.html`) | Qualquer cliente, só com o código da encomenda |

## Módulos
- **Início**: painel em blocos com indicadores do dia
- **Ordens de Serviço**: quadro por etapa (arte → aprovação → impressão → acabamento → pronto → expedição → entregue), baixa de insumo, requisição de compra, criar entrega
- **Clientes + Funil CRM + Orçamentos** (orçamento aprovado vira O.S. e conta a receber)
- **Atendimento**: histórico de contatos (a caixa única de WhatsApp é a etapa 2)
- **Expedição**: cria a O.S. de entrega, gera o **código de rastreio**, atribui o entregador, mapa ao vivo
- **Almoxarifado**: estoque, entradas/saídas/ajustes, custo médio, alerta de mínimo
- **Compras**: requisições → pedido de compra → recebimento (entra no estoque e gera conta a pagar)
- **Financeiro**: contas a receber/pagar
- **Usuários e acessos**: cria logins por usuário+senha, define papel e setores
- **Importar Web Gráficas**: importa clientes e pedidos por planilha CSV

## Como colocar no ar (dá para fazer tudo pelo celular)

### 1. Banco de dados (Supabase)
1. Crie um projeto novo em supabase.com.
2. **SQL Editor → New query**: cole todo o arquivo `supabase/schema.sql` e toque em **Run**.
3. **Authentication → Sign In / Providers → Email**: desligue **Confirm email** (os logins por nome de usuário não têm e-mail de verdade).
4. **Authentication → URL Configuration**: em *Site URL* e *Redirect URLs* coloque `https://lina10037.github.io/gestao/` (para o login por link no e-mail).
5. **Project Settings → API**: copie a *Project URL* e a *anon public key*.

### 2. Configurar
Edite `web/js/config.js` aqui no GitHub e cole a URL e a chave. Pode trocar também o nome da empresa.

### 3. Primeiro acesso
O **primeiro usuário cadastrado vira Administrador**. Para criar: abra o site, mas como ainda não existe tela de cadastro público, crie o primeiro usuário no Supabase em **Authentication → Users → Add user** (e-mail + senha). Depois entre com esse e-mail e cadastre a equipe em **Usuários e acessos**.

### 4. Site e APK
- **Site**: publicado sozinho pelo GitHub Actions em `https://lina10037.github.io/gestao/`.
  Se a primeira publicação falhar, vá em **Settings → Pages → Source: GitHub Actions** e rode de novo.
- **APK Android**: aba **Actions → Gerar APK Android → último run → Artifacts → Gestao-APK**.

## Rastreio — como funciona
1. O operador cria a entrega no **Canal ADM** e o sistema gera um código (ex.: `GT7K2M9QXA`).
2. O cliente recebe o código/link (botão de WhatsApp na tela).
3. O entregador digita o código no app, e a entrega entra em **“Em entrega”** sozinha.
4. Com a **localização ligada** no app do entregador, o cliente vê a moto andando no mapa, atualizando a cada 5 segundos.
5. O entregador marca **Entregue** (com nome de quem recebeu) ou **Não entregue** (com motivo).

> O GPS só é enviado quando o entregador liga a chave de localização e só enquanto há entrega em curso. Mantenha o app aberto durante a rota (a tela fica acesa sozinha).

## Próximas etapas
- WhatsApp único com vários atendentes (API oficial da Meta ou Evolution API)
- Integração automática com o Web Gráficas (se ele oferecer API)
- GPS em segundo plano com a tela desligada (plugin nativo)
