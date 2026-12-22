<div align="center">

# 📚 ClasseApp

**Gestão de turmas, alunos, avaliações e frequência escolar em um só lugar.**

Aplicação web responsiva, com recursos offline e compartilhamento controlado, voltada à rotina de professores.

**Versão:** `2.3.4` · **Idioma:** Português (Brasil) · **Licença:** MIT

</div>

---

## ✨ Funcionalidades

| Área | Recursos |
| --- | --- |
| **Turmas e alunos** | Cadastro, edição, vínculo de alunos a turmas, disciplinas e busca. |
| **Frequência** | Chamada por data, histórico e estatísticas, incluindo marcação offline. |
| **Avaliações e notas** | Avaliações, lançamento de notas, recuperação e cálculo de rendimento. |
| **Diário de Bordo** | Registros de aula, edição e exclusão, com suporte a alterações locais. |
| **Relatórios** | Exportações de frequência, notas e mapa final de rendimento escolar. |
| **Compartilhamento** | Compartilhamento de turmas por código, permissões de visualização e cópia seletiva. |
| **Sincronização** | Central de comparação entre cópia local e nuvem, resolução de conflitos e envio de pendências. |
| **Histórico local** | Pacotes nomeados das alterações ainda não enviadas, com retenção configurável de 3 a 10 versões. |
| **Notificações** | Aniversários dos alunos (7 ou 30 dias), idade a completar quando o ano é conhecido e avisos sem ano; indicador no sino do menu. |
| **Personalização** | Temas claro/escuro/automático, layouts Clássico/Estúdio e cores de destaque. |

Há ainda uma **demonstração pública com dados fictícios**, separada das contas reais.

## 🔔 Como funcionam os aniversários

1. No cadastro ou edição do aluno, informe **dia e mês**. O **ano é opcional**: quando informado, o aviso mostra a idade que o aluno completará; sem ano, o aviso mostra somente o aniversário.
2. Abra **🔔 Notificações** para consultar os aniversários de hoje e dos próximos **7 ou 30 dias**.
3. Quando houver aniversários nos próximos 7 dias, o sino no menu mostra um **contador**.
4. É possível **dispensar** um aviso para o ano corrente neste dispositivo. O aviso volta a ser gerado no próximo ano.

Os aniversários são calculados segundo o fuso da escola (`APP_TIMEZONE`, por padrão `America/Fortaleza`). O caso de nascimento em **29/02** é considerado em **28/02** nos anos não bissextos. Cada usuário consulta apenas os alunos vinculados à própria conta. Alunos sem dia e mês cadastrados não geram avisos. O campo `data_nascimento` continua sendo uma data completa; o aniversário sem ano é armazenado separadamente em `alunos.aniversario_dia_mes` (formato `MM-DD`).

**Limite atual:** são **avisos dentro do ClasseApp**, consultados ao acessar o sistema; não são notificações push do Android nem mensagens enviadas fora do aplicativo. O contador é atualizado periodicamente e não exige manter a página de Notificações aberta.

### Migração de banco necessária na v2.2.28.1

Antes de publicar esta versão, execute no **Supabase → SQL Editor** o arquivo
`migracao-v2.2.28.1-aniversario-sem-ano.sql`, que adiciona a coluna opcional
`aniversario_dia_mes` à tabela `public.alunos`. Não modifica as datas de
nascimento já existentes. Execute o SQL **antes do deploy** para evitar falha
na busca de aniversários.

## 🔐 Privacidade e uso offline

- O login e a autenticação utilizam **Supabase Auth**; dados escolares são acessados pelas APIs Flask.
- Cópias e pendências offline ficam **no navegador/dispositivo**, organizadas por conta e protegidas por criptografia AES-GCM com chave derivada da senha configurada para acesso offline.
- Para ativar o acesso local, utilize a **mesma senha de login**; a senha em texto puro não é salva. Quem usava uma senha local antiga precisa migrar o cofre uma vez.
- A sincronização com a nuvem é **separada** do histórico de pacotes: restaurar um pacote altera apenas o estado local pendente.
- Conflitos de revisão exigem análise; o aplicativo não deve sobrescrever silenciosamente alterações mais recentes.
- O Service Worker mantém recursos estáticos necessários ao modo offline, **não** armazena páginas autenticadas nem respostas privadas da API no cache.

> **Atenção:** não limpe os dados do site, não desinstale o navegador e não apague o armazenamento local enquanto houver alterações offline pendentes sem backup e sincronização. O acesso offline não substitui o login online.

## 🧰 Tecnologias

- **Backend:** Python, Flask, Flask-Login e Gunicorn.
- **Autenticação e banco:** Supabase Auth, PostgreSQL e SDK Python do Supabase.
- **Interface:** HTML, CSS e JavaScript sem framework, adaptada para celular.
- **Offline:** PWA, Service Worker, IndexedDB e Web Crypto API.
- **Relatórios:** OpenPyXL e renderização de relatórios na aplicação.

## 🚀 Execução local (desenvolvimento)

**Pré-requisitos:** Python 3 compatível com as dependências, pip e um projeto Supabase **já configurado com o esquema de tabelas e as políticas RLS utilizadas pelo ClasseApp**. Instalar as dependências não cria automaticamente esse esquema.

```bash
# Criar ambiente virtual
python -m venv .venv

# Ativar no Windows
.venv\Scripts\activate

# No Linux/macOS, use: source .venv/bin/activate
pip install -r requirements.txt
```

Crie um arquivo `.env` **somente no ambiente local** (não publique no GitHub):

```dotenv
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_KEY=SUA_CHAVE_PUBLICAVEL_OU_ANON
SECRET_KEY=SUA_CHAVE_ALEATORIA_ESTAVEL_DO_FLASK
APP_PUBLIC_URL=http://localhost:8080
# Opcional: APP_TIMEZONE=America/Fortaleza
```

Gere uma `SECRET_KEY` para o Flask com:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Inicie localmente:

```bash
python app.py
```

Abra `http://localhost:8080` (porta padrão do `app.py`). Para testar com servidor WSGI, execute:

```bash
gunicorn --bind 0.0.0.0:8080 --workers 1 --threads 4 --timeout 60 --max-requests 300 --max-requests-jitter 50 --graceful-timeout 30 app:app
```

> No Windows, use o Flask para testes locais; o Gunicorn é indicado para hospedagem Linux. Nunca publique os segredos no código-fonte. Evite usar uma chave Supabase `service_role` para o fluxo normal de usuários; mantenha RLS ativada e testada no projeto Supabase.

## ☁️ Publicação na Discloud

O repositório possui `discloud.config`, contendo um comando `START` com **Gunicorn**, além de `AUTORESTART` e a memória atribuída à aplicação. A configuração atualmente prevista é de **1024 MB**; ajuste de acordo com os recursos disponíveis.

1. Conecte o repositório GitHub à aplicação na Discloud.
2. No painel da Discloud, configure as variáveis `SUPABASE_URL`, `SUPABASE_KEY`, `SECRET_KEY` e `APP_PUBLIC_URL` (URL pública HTTPS da aplicação).
3. Atualize os arquivos no GitHub e faça o rebuild/deploy.
4. Confirme o endpoint `/health`, efetue login e teste os módulos essenciais.
5. Monitore uso de **RAM/CPU**, respostas HTTP e logs da Discloud durante o uso.

O arquivo `.env`, chaves JKS e segredos do Android **não** devem ser enviados ao repositório. A `SECRET_KEY` do Flask **não** é a chave de assinatura do APK.

## 🧪 Testes

```bash
python -m pytest -q
```

Alguns testes de interface e lógica offline podem ser executados com Node.js, sem navegador, a partir da pasta do projeto:

```bash
node tests/test_pacotes_offline.js
node tests/test_tela_senha_offline.js
node tests/test_notificacoes.js
node tests/test_data_aniversario.js
```

Os testes automatizados não substituem testes reais no dispositivo: valide login, frequências, dados offline, sincronização e permissões usando contas de teste antes de liberar uma versão.

## 📁 Estrutura resumida

```text
ClasseApp-main/
├── app.py                   # Aplicação Flask e registro de rotas
├── routes/                  # APIs e páginas (Auth, alunos, notas, etc.)
├── modules/                 # Regras de negócio, relatórios e aniversários
├── templates/               # Páginas HTML/Jinja2
├── static/
│   ├── js/                  # Interface, cofre offline e sincronização
│   ├── sw.js                # Service Worker
│   └── manifest.json        # Manifesto PWA
├── tests/                   # Testes automatizados
├── requirements.txt         # Dependências Python
├── discloud.config          # Hospedagem
└── README.md
```

## 🗺️ Próximas etapas

- Estabilização e acompanhamento de consumo de RAM em produção.
- Revisão das políticas **RLS** e testes de acesso entre contas.
- Melhorias contínuas na experiência móvel e na sincronização offline.
- Preparação do **APK Android** e assinatura por keystore JKS (etapa futura).

## 📄 Licença

Distribuído sob a licença **MIT**. Consulte [`LICENSE`](LICENSE). Autor original: **MestreUDK**.

### Diagnóstico de recursos (v2.2.29)

O servidor encerra os transportes HTTP do Supabase ao final de cada requisição,
inclusive em falhas, sem revogar a sessão. A renovação de tokens ocorre sob demanda.
O download e a comparação consultam a frequência anual em páginas de até 500
registros e executam uma consulta de coleta por vez. O download pode ser cancelado
antes da gravação, preservando a cópia anterior. O Gunicorn recicla o worker após
300–350 requisições como proteção adicional, não como prova de correção de vazamento.

Nos logs, procure `classeapp_perf` (tempo, status, RSS do processo, threads e
memória do cgroup quando disponível), `auth_session_failed` e os eventos de
reciclagem do Gunicorn. Compare o mesmo PID antes e depois de downloads repetidos.
A coleta não registra conteúdo de requisições nem credenciais. Não há migração SQL
para esta versão. Mantenha a RAM em 1024 MB até validar em produção.

### Anos letivos e arquivamento (v2.2.30)

- Execute a migração SQL de anos letivos antes do deploy. Turmas existentes recebem o ano de criação, editável posteriormente.
- O painel inicia no ano atual e nas turmas ativas. Alterne ano/situação e use a busca para consultar o histórico. Os indicadores contam alunos distintos vinculados e frequência do ano da turma.
- Arquivar apenas muda a situação da turma; não exclui nem bloqueia edições. Reative quando desejar.
- Duplicar cria uma turma ativa, com novo identificador, ano e nome, podendo reaproveitar vínculos de alunos existentes. Não copia notas, avaliações, chamadas ou diário.
- A API sem filtros continua retornando todos os anos para compatibilidade com cópias e pendências offline. A v2.2.31 permite selecionar turmas de vários anos, inclusive arquivadas. Cada turma tem seu ano de frequência na cópia. O comparador respeita a seleção original, e as pendências de todos os anos continuam disponíveis para envio. Uma nova cópia substitui a atual, preservando o histórico criptografado. Alunos não vinculados e diário sem turma são opcionais. Cópias antigas continuam utilizáveis com o ano de frequência original; baixe novamente para utilizar a seleção por turma.

### Download seletivo (v2.2.31)

Na Central de Sincronização, carregue a lista, filtre os anos e a situação, marque as turmas desejadas e baixe a seleção. A frequência é coletada pelo ano letivo de cada turma (2000–2100), em páginas de até 500 registros. A opção de dados gerais inclui todos os alunos e o diário sem turma. O comparador consulta o recorte original; turmas novas ou não selecionadas exigem novo download para integrar a cópia. A sincronização de pendências continua abrangendo toda a conta, independentemente da seleção. Não há nova migração SQL.

### Segurança HTTP (v2.2.32)

- Operações de escrita e formulários exigem um token CSRF vinculado à sessão. Abas abertas antes do deploy precisam ser recarregadas. O logout usa POST.
- O Service Worker não grava respostas `private` ou `no-store`; as cópias offline criptografadas continuam independentes do cache HTTP.
- Configure `APP_PUBLIC_URL` com a URL HTTPS de produção e use apenas a chave anon/publicável do Supabase. A proteção RLS e as permissões de RPC precisam ser verificadas no banco real.
- O log de acesso do Gunicorn omite a query string e os caminhos com códigos de compartilhamento; logs externos da hospedagem podem ter regras próprias.


### Compartilhamento entre contas (v2.2.32.1)

Antes de atualizar, revise os códigos antigos e desative os que perderam a finalidade.
Qualquer pessoa com conta autenticada e código válido pode consultar o conteúdo liberado.
Os novos códigos têm 16 caracteres. Os antigos de 8 continuam válidos até vencerem ou serem desativados.

1. Faça um backup. Após o reforço de permissões da v2.2.32, execute o arquivo separado
   `ClasseApp-v2.2.32.1-Supabase-compartilhamentos.sql` inteiro no SQL Editor como postgres.
   Mantenha o esquema `classeapp_privado` fora dos esquemas expostos pela Data API.
2. Publique os arquivos da atualização, faça o rebuild e recarregue as abas abertas.
   Mantenha a configuração atual da chave pública e da sessão. Nenhuma chave de serviço é necessária.
3. Na conta A, crie uma turma fictícia, um aluno e um código de consulta sem cópia.
   Na conta B, abra o link, faça login e confira as seções disponíveis.
4. Na conta A, habilite a cópia e escolha os conjuntos permitidos. Na conta B, atualize a página
   e copie somente os alunos. Verifique se repetir o pedido abre a mesma turma.
5. Desative o código na conta A e tente abri-lo novamente na conta B. A consulta deve ser bloqueada
   e a cópia deve continuar independente. Confira também um código expirado.

O proprietário escolhe alunos, frequência, notas e diário. Sem a opção de alunos, os resumos usam
rótulos numéricos e o diário omite o nome vinculado. Revise os textos livres antes de compartilhar,
pois títulos, descrições e anotações podem conter nomes. A validade usa o horário de Belém.

Uma cópia por conta e código fica registrada no histórico. A cópia mantém o ano original e cria
uma turma ativa. Na v2.2.32.1 original, a disciplina ficava sem vínculo. Para importar notas ou frequência é preciso importar
também os alunos. O cadastro copiado inclui nome e aniversário, sem matrícula, telefone, e-mail
ou observações. Sem importar alunos, as anotações do diário ficam sem vínculo individual.
A exclusão do código remove o histórico desse código e preserva as turmas copiadas.


### Correção da cópia de disciplina (v2.2.32.1.1)

Após o SQL da v2.2.32.1, execute `ClasseApp-v2.2.32.1.1-Supabase-disciplina.sql`
antes do deploy. A disciplina vinculada à turma passa a ser incluída na cópia,
mesmo quando apenas a turma é selecionada. Reutiliza uma disciplina da conta
de destino com o mesmo nome (desconsiderando caixa e espaços externos) ou
cria uma disciplina própria com nome, cor e descrição da original.
Os dados da disciplina existente na conta de destino são preservados.
Turmas sem disciplina permanecem sem vínculo. Cópias anteriores permanecem
inalteradas e podem receber a disciplina pela edição normal da turma.

### Soma das atividades (v2.2.32.2)

Execute o SQL separado `ClasseApp-v2.2.32.2-Supabase-soma-atividades.sql` após a
migração da disciplina, antes de publicar a atualização. O SQL ajusta a consulta por código.
As atividades regulares do tipo Avaliação são somadas: 5 + em branco = 5 (parcial),
5 + 0 = 5 (completa), 5 + 4 = 9. Se o total máximo de todos os itens supera 10,
a soma é convertida proporcionalmente à escala de 0 a 10; se o máximo é menor ou
igual a 10, os pontos são mantidos. Nenhum lançamento fica alterado no banco.
Pesos individuais continuam armazenados para compatibilidade e para bimestre,
trimestre e semestre, que mantêm a média ponderada anterior. Os pesos anuais
2/3/2/3, recuperação automática/manual e critérios de aprovação não mudam.
Os resumos compartilhados exibem notas originais e recuperações separadas.
Recarregue o PWA online após atualizar para receber a nova lógica offline.

### Aviso de notas parciais (v2.2.32.2.1)

A prévia de rendimento, as estatísticas, a consulta compartilhada e a prévia
offline destacam em amarelo as notas com atividades ainda não lançadas,
indicando quantas estão preenchidas (por exemplo, Parcial · 1/2).
Uma nota zero registrada conta como lançamento; campos em branco não contam.
O aviso desaparece quando todas as atividades do período estão lançadas.
A média da turma nas estatísticas também sinaliza lançamentos pendentes.
Sem alteração nos cálculos, recuperações, exportações ou no banco de dados.

### Revisão visual e experiência mobile (v2.2.33)

- Barra de navegação com seis destinos visíveis em telas estreitas, seleção ativa
  nos modos Clássico e Estúdio e ícones consistentes na barra de ferramentas.
- Busca acessível, alvos de toque de 44 px nas ações comuns, foco de teclado,
  link para acessar o conteúdo e suporte à ampliação do navegador.
- Formulários, ações de turma, listas e tabelas adaptados para telas pequenas;
  tabelas largas conservam rolagem horizontal local.
- Ajustes de autenticação e espaço offline. Preferências de layout, tema e cor
  existentes são mantidas.
- Nenhuma migração SQL, regra de nota/frequência ou mudança no armazenamento.
  Recarregue o PWA online após publicar.

A validação pré-APK (v2.2.34) e a abertura do Android (v2.3.0) foram concluídas. A v2.3.1 melhora a autonomia local.


### Release Candidate pré-APK (v2.2.34)

- Service Worker com cache restrito aos recursos públicos essenciais do modo
  offline. Downloads do shell não incluem cookies. A nova versão ativa
  somente após completar a preparação dos recursos; endpoints de API nunca
  recebem a página offline como resposta. Falhas de rede em navegações
  normais continuam oferecendo o Espaço offline.
- Configurações → Diagnóstico do dispositivo: verificação voluntária do
  servidor, das APIs necessárias e da versão/recursos do Service Worker.
  Recursos prontos não significam que os dados de uma conta foram baixados.
- `/health` informa a versão em uso sem cache e não consulta o banco.
- Manifesto PWA com identidade e escopo explícitos, mantendo o endereço inicial.
- Testes de regressão e workflow do GitHub Actions (sem segredos e sem deploy).
  O roteiro completo está em [Validação pré-APK](docs/VALIDACAO-PRE-APK.md).

Nenhuma migração SQL. Recarregue online para atualizar o PWA. A versão Android
ainda não foi criada; não apague o armazenamento dos navegadores existentes.


### ClasseApp Android (v2.3.4)

O projeto Android utiliza WebView própria, com shell offline empacotado e origem HTTPS compartilhada entre os modos online e offline dentro do aplicativo. A versão Web e Android é 2.3.4 (versionCode Android 20305). A primeira configuração exige internet, login e download da cópia offline dentro do APK. O armazenamento do Chrome não é importado automaticamente. Compile pelo workflow manual existente com os mesmos Secrets. Consulte [Android — guia de uso](docs/ANDROID-V2.3.0.md).

Na v2.3.1, o shell Android utiliza caminhos exclusivos da versão empacotada, restaura o modo escolhido e pré-seleciona a última conta local desbloqueada. Tema e cor seguem as preferências da conta. A sincronização continua manual. A integração de exportações e importações com o Android será validada em etapa posterior.

Na v2.3.2, o painel offline tem menu principal por seção, visão geral da cópia, atalhos de turma com alunos, frequência, notas, diário e estatísticas no mesmo contexto, busca por nome/matrícula/descrição/disciplina e consulta das disciplinas vinculadas às turmas baixadas. O cadastro de turmas, alunos, disciplinas e a alteração de vínculos continuam online. Não há mudança de banco ou sincronização.

### Novidades da v2.3.3 — Android | interface compartilhada e login integrado

- Login confirmado pelo servidor também desbloqueia o cofre existente com a mesma senha ou prepara um novo cofre no APK (opcional no navegador). Nenhuma senha é gravada. O prazo de desbloqueio configurado continua válido.
- Turmas, Alunos e Disciplinas são renderizados a partir dos templates e estilos reais do site durante o build Android. A camada local usa somente a cópia criptografada, sem acesso à rede e sem enviar alterações automaticamente.
- A área acadêmica anterior continua disponível: frequência, notas, diário e relatórios. Cadastros, compartilhamento e outras operações exclusivamente online não foram migrados nesta versão.
- Primeiro login e download da cópia exigem internet; depois, o uso local não depende da disponibilidade da Discloud. Ao expirar o cofre, bloquear ou reiniciar sem sessão, use a senha da conta novamente.

### v2.3.4 — Consolidação acadêmica da interface Android

- A tela de gerenciamento da turma, Frequência, Estatísticas e Diário de Bordo passam a ser os templates originais do site, empacotados no APK. A camada local usa a cópia criptografada e sobrepõe pendências sem acessar a rede.
- Chamada com histórico, data limitada ao ano da cópia, revisão original, marcação P/F e estados distintos para não marcada/pendente/conflito. O APK mantém o envio manual das pendências pela Central de Sincronização, inclusive quando volta ao modo online.
- Estatísticas por período de frequência, notas por avaliação (soma), demais períodos (média ponderada) e recuperação pelo motor de rendimento offline existente. Notas parciais permanecem sinalizadas.
- Diário: criação, edição, exclusão pendente e desfazer, geral ou por turma. Identificadores e revisões seguem a fila acadêmica já usada pela sincronização.
- A criação de turmas/alunos, vínculos, compartilhamento e exclusão da chamada inteira ainda exigem conexão. Notas/avaliações e exportações locais permanecem no espaço offline anterior nesta versão. A primeira autenticação e download exigem internet. Não houve alteração de SQL.
