# ClasseApp Android 2.3.0 — WebView com shell offline

- Atualize o repositório, faça rebuild na Discloud e execute novamente o workflow Android na branch padrão. Mantenha a assinatura JKS. versionCode 20301 permite atualizar o APK anterior.
- O APK não depende de uma TWA nem de assetlinks para abrir. O workflow ainda gera assetlinks por compatibilidade.
- Abra online, entre na conta, configure o cofre e baixe uma cópia dentro do aplicativo. O armazenamento do navegador externo é separado.
- Use Offline na barra superior, desligue a rede e reabra o aplicativo. O shell e scripts essenciais são empacotados; o cofre continua exigindo a senha conforme suas regras existentes. Nenhuma senha é armazenada em texto puro pelo APK.
- Use Online ao reconectar e sincronize as alterações pela central existente.
- Valide inicialização, cofre, persistência, notas, frequência, sincronização e retorno online no aparelho. Exportação de arquivos, seleção de arquivos e equivalência visual completa ainda precisam de integração/validação específica no WebView.
- Não é necessário SQL. Não apague dados do aplicativo durante os testes.
