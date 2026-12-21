# ClasseApp Android — v2.3.1: autonomia local
Atualize a instalação existente usando o APK assinado pelo mesmo JKS (versionCode 20302). Não é necessário SQL nem alteração de Secrets.

## O que mudou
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
- Atualização por cima da versão anterior (sem limpar dados).
- Modo avião com encerramento forçado e reinício, senha incorreta e correta, preferência de conta e tema.
- Frequência, notas parciais, diário, pendências e troca de ano.
- Reconexão, comparação e envio confirmado. Teste também a abertura com servidor indisponível.
- No próximo estágio, integração de arquivos com Android (exportações, backup/importação) e ampliação dos módulos que ainda exigem servidor. A interface não é uma reprodução integral de todas as páginas autenticadas.
