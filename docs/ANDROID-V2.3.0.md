# ClasseApp Android v2.3.0

## Arquitetura
O aplicativo utiliza Trusted Web Activity (TWA) e Android Browser Helper,
usando o site https://classeapp.discloud.app/ e o navegador Android compatível.
O ID do pacote é `com.mestreudk.classeapp`; Android API mínima 24 (Android 7),
SDK de compilação e target 36, versionCode 20300. O servidor web continua na
v2.2.34; a versão Android é independente.

O APK usa o PWA aprovado e não incorpora dados de alunos, Supabase, Flask,
senhas, chave de sessão ou JavaScript de negócio duplicado. O modo offline
continua dependendo de preparar a cópia local no navegador compatível.
O mesmo navegador/origem/perfil pode compartilhar seus dados existentes;
se o navegador ou perfil for diferente, baixe uma nova cópia. Não apague
dados que ainda tenham pendências. Na primeira abertura é necessária conexão.
Sem associação Digital Asset Links válida, o navegador poderá abrir como uma
Custom Tab com a barra de endereço visível. Não é um erro de assinatura.
Notificações push nativas não fazem parte desta versão.

## 1. Atualize o repositório
Envie o conteúdo do PATCH para o repositório ClasseApp mantendo as pastas
`android/`, `.github/workflows/`, `docs/` e os demais arquivos. Não use o ZIP
como um arquivo isolado dentro do repositório; os diretórios devem ficar na raiz.
O workflow de validação anterior continua intacto. A Discloud continua usando
o backend Flask (sem mudanças em sua configuração ou no banco).

## 2. Confira os secrets existentes
GitHub → repositório ClasseApp → Settings → Secrets and variables → Actions →
Repository secrets. Os quatro nomes esperados são:

| Secret | Conteúdo |
|---|---|
| CLASSEAPP_KEYSTORE_BASE64 | Texto Base64 do arquivo .jks (conteúdo completo do .jks.base64.txt, não o nome ou o caminho) |
| CLASSEAPP_KEYSTORE_PASSWORD | Senha da keystore |
| CLASSEAPP_KEY_ALIAS | Alias da chave usada ao gerar a keystore |
| CLASSEAPP_KEY_PASSWORD | Senha da chave/alias |

Se o alias foi criado como classeapp-release, use esse valor; caso contrário,
use o alias real. A senha da chave pode ser igual à da keystore. Não envie
senhas, JKS ou Base64 por chat, commit ou issue. Não confunda esses quatro
secrets com a SECRET_KEY do Flask, que permanece na Discloud. Use a mesma
keystore definitiva em todas as próximas atualizações do APK.

## 3. Compile o APK
1. Abra GitHub Actions → ClasseApp Android - APK assinado.
2. Clique em Run workflow; selecione a branch padrão (normalmente main).
3. Aguarde o sucesso da execução. A validação normal do ClasseApp é separada.
4. Nos Artifacts, baixe ClasseApp-Android-v2.3.0.
5. Extraia o ZIP. Ele deve conter:
   - ClasseApp-v2.3.0.apk (release assinada com seu JKS)
   - ClasseApp-v2.3.0.apk.sha256 (hash do arquivo APK)
   - assetlinks.json (associação pública baseada no certificado do APK)

O workflow compila sem segredos, assina usando os quatro secrets apenas
na etapa separada de assinatura e verifica o APK antes de liberar o artifact.
Não publica automaticamente na Play Store nem altera arquivos no GitHub.
Nenhuma chave privada é incluída no artifact. Se um secret estiver ausente,
a etapa falha com seu nome. Não é necessário Android Studio para esse fluxo.

## 4. Ative o modo aplicativo sem barra de endereço
Copie apenas o arquivo público `assetlinks.json` retirado do artifact para
`static/assetlinks.json` **na raiz do mesmo repositório**. Não edite seu
fingerprint e não confunda com o hash do APK. Faça rebuild na Discloud.
Abra https://classeapp.discloud.app/.well-known/assetlinks.json no navegador:
deve retornar HTTP 200 e JSON com package_name com.mestreudk.classeapp e o
SHA-256 do certificado público. Se o arquivo não existir, a rota retorna 404;
não há fingerprint falso nem associação a uma chave de teste.
A validação pode levar algum tempo; feche e reabra o aplicativo online.
Se a barra continuar, confira a origem HTTPS, pacote e certificado da assinatura.
Não desative a verificação de segurança do Android/Chrome.

## 5. Instale e teste
Instale o APK somente a partir do artifact produzido por você. Se necessário,
autorize temporariamente a instalação externa pelo aplicativo de arquivos,
depois desative essa autorização. Para atualizações futuras, preserve o
applicationId e o JKS, e incremente versionCode.

- Abrir com internet, conferir a identidade e entrar na conta.
- Abrir Configurações → Diagnóstico do dispositivo e confirmar os 12 recursos.
- Baixar uma cópia e desbloquear o cofre; sincronizar qualquer pendência.
- Desativar a conexão, fechar e reabrir o ClasseApp. Testar presença, notas
  parciais e diário; reconectar e sincronizar.
- Testar volta do Android, teclado, troca de orientação e links de recuperação.
- Exportar relatórios XLSX online e relatório offline, abrir o arquivo baixado.
- Verificar compartilhamento, notificações internas e troca de conta.
- Testar a atualização de uma versão futura sem desinstalar o APK.

## Limitações desta entrega
O projeto e o workflow são preparados para a compilação no GitHub; o ambiente
de criação do PATCH não tem SDK Android/Gradle nem acesso ao JKS definitivo.
A compilação, assinatura real, verificação de vínculo e teste em aparelho
dependem da primeira execução do workflow e da publicação do assetlinks.json.
Não existe APK assinado pronto dentro deste PATCH.

Documentação técnica:
- https://developer.chrome.com/docs/android/trusted-web-activity/quick-start
- https://developer.chrome.com/docs/android/trusted-web-activity/integration-guide
