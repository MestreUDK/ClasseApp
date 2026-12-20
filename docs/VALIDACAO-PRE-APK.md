# ClasseApp v2.2.34 — Release Candidate (pré-APK)

## Atualização
1. Sincronize pendências locais e faça backup pelo fluxo existente antes do deploy.
2. Substitua os arquivos do PATCH, conservando os diretórios, inclusive `.github/workflows`.
3. Não execute novas migrações SQL: esta versão não altera tabelas, RPC, RLS, dados ou regras de cálculo.
4. Rebuild na Discloud. Acesse `/health` e confirme status online e versão 2.2.34.
   O campo `database_checked: false` informa que a checagem não consultou o Supabase.
5. Abra online, confirme a versão no rodapé. Em Configurações, use **Diagnóstico do dispositivo → Verificar agora**.
   O esperado é servidor online na versão atual, APIs do navegador compatíveis, recursos prontos 12/12.
   Se a atualização estiver pendente, aguarde alguns segundos e recarregue online; não limpe os dados do site.

## Aceitação em produção (usar turmas e contas fictícias)

| Teste | Resultado esperado | Resultado observado |
|---|---|---|
| Entrar, sair e recuperar senha | Login e logout corretos; e-mail de teste de recuperação | |
| Duas contas independentes | A não consulta registros privados de B | |
| Ano letivo, arquivamento e duplicação | Histórico preservado; turma duplicada sem registros de aulas anteriores | |
| Frequência e diário | Criar, editar, consultar e exportar; dados consistentes | |
| Notas parciais | 5 + em branco = 5 parcial; 5 + 0 = 5 completa; 5 + 4 = 9 | |
| Recuperação e Mapa Final | Pesos e critérios consolidados; Excel abre normalmente | |
| Compartilhamento | Consulta/cópia limitadas às permissões; disciplina vinculada; revogação funciona | |
| Sincronização e conflitos | Comparador unificado detecta divergências; conflitos exigem decisão; nenhum dado duplicado | |
| Pacotes locais | Histórico configurável; restaurar pacote não altera a nuvem | |
| Offline | Baixar cópia online; desligar conexão; fechar e reabrir PWA; desbloquear pela senha local configurada; lançar frequência e notas | |
| Reconexão | Revisar e enviar pendências; resultado corresponde ao esperado na nuvem | |
| Notificações | Aniversários com e sem ano; idade opcional | |
| Atualização do PWA | Cópia, histórico e pendências preservados após atualização; cache corresponde à versão | |
| RAM | Registrar RSS/memória, PID e operações repetidas, incluindo download cancelado e frequências | |

## Preparação Android (próxima etapa)

- Preservar a URL HTTPS pública e confirmar a estratégia de empacotamento antes de definir o projeto Android.
- O APK terá identidade de aplicativo estável e assinatura própria. A chave JKS e as senhas de assinatura já geradas devem permanecer privadas.
- A SECRET_KEY do Flask continuará exclusivamente na hospedagem. As chaves privadas, tokens, senhas e dados escolares não entram no repositório nem no APK.
- Confirmar que o empacotamento suporta HTTPS, IndexedDB, Web Crypto, Service Worker e armazenamento persistente.
- A cópia offline de um navegador pode não aparecer no aplicativo Android porque o armazenamento pode ficar isolado. Sincronize pendências antes de migrar; teste novo download no APK.
- Verificar autenticação, recuperação de senha, exportações Excel, botão voltar, teclado, telefonia sem internet, ciclo de vida e atualizações assinadas em aparelho real.
- As notificações atuais são internas; push nativo será avaliado separadamente se desejado.

## Critério para avançar
Testes automáticos verdes e validação manual nas contas de teste, no PWA e no ambiente Discloud. Não considere os testes locais uma auditoria de segurança do Supabase em produção. O workflow de CI não publica nem assina APK; apenas executa testes sem credenciais reais.

O próximo marco, após aprovação, é a v2.3.0 Android.
