# ClasseApp Android — v2.3.4: consolidação acadêmica
Atualize a instalação existente usando o APK assinado pelo mesmo JKS (versionCode 20305). Não é necessário SQL nem alteração de Secrets.

## O que mudou
- v2.3.2: navegação por seção e contexto fixo da turma. Abra a turma e alterne entre Alunos, Frequência, Notas, Diário e Estatísticas; os seletores desses módulos respeitam a turma escolhida. Volte para Turmas ou use o menu principal para acessar todas as turmas. Consulte as disciplinas das turmas baixadas; o cadastro e a edição de disciplinas continuam online.
- A consulta de alunos permite abrir os detalhes já presentes na cópia. Busca tolerante a acentos; contador de pendências e atalho de sincronização.
- v2.3.1: autonomia local (mantida).
- WebView tem caminhos próprios e exclusivos para o shell e os arquivos offline da versão compilada. Não depende do Service Worker da PWA para abrir. Mantém a mesma origem HTTPS para preservar IndexedDB, cofre e pendências.
- O modo Offline não solicita recursos externos. A preferência de modo é lembrada entre aberturas. Se a rede falhar durante uma navegação principal ou o servidor responder 5xx, o APK tenta abrir a interface empacotada. A perda de rede durante um formulário não causa troca automática enquanto o professor está editando.
- Online continua usando o site real. Se a sessão remota expirar, será necessário autenticar novamente.
- No offline a última conta desbloqueada é pré-selecionada; a senha continua sendo exigida conforme o prazo do cofre. A senha nunca é salva. Preferências de tema, cor e estilo da conta desbloqueada são reutilizadas.
- A tela offline oferece atalhos de preparação, navegação compacta e explicações de sincronização. Não há sincronização automática de dados.

## Primeira configuração
1. Entre online no APK, ative o cofre em Configurações com sua senha de login.
2. Em Sincronização, escolha e baixe as turmas. Não é preciso fazer isso de novo se a cópia anterior estiver íntegra e disponível.
3. Toque Offline, desbloqueie se solicitado. Desative internet, feche o APK, abra novamente, consulte e edite os registros.
4. Reconecte-se e toque Online. Use a central de sincronização para comparar e confirmar as alterações.

## Teste em aparelho
- Abra duas turmas distintas offline e alterne entre as cinco seções; confirme que não há registros misturados. Teste também a consulta geral e o filtro de disciplina.
- Atualização por cima da versão anterior (sem limpar dados).
- Modo avião com encerramento forçado e reinício, senha incorreta e correta, preferência de conta e tema.
- Frequência, notas parciais, diário, pendências e troca de ano.
- Reconexão, comparação e envio confirmado. Teste também a abertura com servidor indisponível.
- No próximo estágio, integração de arquivos com Android (exportações, backup/importação) e ampliação dos módulos que ainda exigem servidor. A interface não é uma reprodução integral de todas as páginas autenticadas.

## v2.3.3

Dentro do APK, sair e entrar novamente com a senha da conta online também prepara/desbloqueia o cofre local, sem senha adicional quando a sessão temporária ainda está válida. Se existir um cofre com senha antiga diferente, use Configurações para migrar sem perda de dados. O prazo zero não permite reuso entre páginas.

Na barra Android, selecione Offline. Se houver uma sessão de cofre válida e cópia, a interface real de Turmas abre automaticamente; caso contrário, faça a autenticação local. Alunos permite editar existentes; Disciplinas mostra as vinculadas à cópia. Gerenciar abre a área acadêmica já existente, com retorno à interface principal. Não há sincronização automática.

Build local: instalar Python 3 e Jinja2 (`python3 -m pip install Jinja2==3.1.6`) antes do Gradle. O workflow já instala a dependência. Não é necessário mudar SQL ou Secrets.

## v2.3.4

No modo offline, abra uma turma pela interface principal. A frequência, as estatísticas e o diário já usam os templates do site. A chamada aceita somente datas do ano baixado; falta não é ausência de marcação. As estatísticas consideram pendências locais e não consultam a rede. O diário permite criar, editar e desfazer exclusões pendentes. Use a Central para envio após revisão.

Avaliações, lançamento de notas e exportações continuam acessíveis pelo espaço offline anterior. Apagar a chamada do dia, alterar vínculos e compartilhar turmas ainda são operações online. A independência total é gradual.
