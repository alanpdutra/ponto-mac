# Publicacao

Este app deve ser tratado como um lembrete local de ponto. Ele nao deve registrar ponto automaticamente nem simular integracao com sistemas corporativos.

## Distribuicao fora da Mac App Store

O script `npm run pack` gera um app sem assinatura para desenvolvimento local. Isso e intencional enquanto nao houver certificado configurado.

1. Configure um icone `.icns` proprio em `package.json`.
2. Configure certificados Apple Developer ID no ambiente de build.
3. Remova ou sobrescreva `mac.identity: null` para o build de release.
4. Gere o pacote com `npm run dist`.
5. Notarize o app antes de distribuir publicamente.
6. Publique politica de privacidade informando que os registros ficam locais no Mac do usuario.

## Mac App Store

1. Configure certificados `3rd Party Mac Developer Application` e `3rd Party Mac Developer Installer`.
2. Configure provisioning profile com App Sandbox.
3. Gere target `mas` pelo `electron-builder`.
4. Valide o app sandboxed em uma maquina limpa.
5. Remova qualquer permissao de `Info.plist` que nao seja usada pelo app.
6. Prepare nome, icone, screenshots, descricao e politica de privacidade no App Store Connect.

## Checklist de produto

- O app abre apenas URL configurada pelo usuario.
- O app deixa claro que nao registra ponto oficialmente.
- O alarme em tela cheia e configuravel, com padrao inicial ligado.
- Registros locais devem ter exportacao antes de uma versao publica mais ampla.
