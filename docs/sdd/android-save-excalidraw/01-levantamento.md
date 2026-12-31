# Levantamento — salvar arquivos .excalidraw no Android

## Pedido e etapa

Clonar `https://github.com/Athus27/AndroidDraw` na Área de Trabalho e iniciar SDD para modificar o “Save to”, permitindo salvar o desenho pelo APK em um arquivo editável `.excalidraw`.

Etapa: levantamento inicial. Este documento registra o código atual, a lacuna e os pontos necessários à especificação. Não representa implementação nem validação do APK.

- Clone: `/home/athus/Desktop/AndroidDraw`.
- Base inspecionada: `master`, commit `0a761d0a82d137f70f498895c516c2c7e4bf0726`.
- Branch de trabalho: `feat/android-save-excalidraw`.
- Extensão interpretada: `.excalidraw`, formato existente no projeto; `.escalidraw` apareceu no pedido.
- Instruções consultadas: instruções fornecidas pelo usuário, `CLAUDE.md`, `CONTRIBUTING.md` e skill local `sdd`. Não foram encontrados arquivos `AGENTS.md` no clone.
- Limitação da skill: as referências `../../INICIO.md` e `../../templates/` não existem na instalação consultada. Foi usada uma estrutura própria de levantamento, sem atribuí-la a um template oficial.

## Objetivo confirmado e hipóteses

Confirmado: salvar pelo APK um arquivo `.excalidraw` a partir do fluxo “Save to...”. O resultado deve continuar sendo um desenho editável, não somente uma imagem.

Hipótese de experiência para a especificação: “Save to...” → “Save to file” abre o seletor de documentos do Android, permitindo escolher nome e destino. O pedido não definiu pasta fixa, sobrescrita automática nem persistência de acesso ao último arquivo.

Proposta de limite inicial: exportação de uma nova cópia `.excalidraw`, preservando os fluxos web, PNG, SVG e biblioteca existentes. Sobrescrita do último documento, associação de arquivos ao APK e sincronização em nuvem não foram solicitadas.

## Fluxo atual, da entrada à saída

Exemplo para acompanhar o fluxo: desenho chamado `Meu desenho`, contendo um retângulo, texto `Olá` e uma imagem já carregada.

1. `packages/excalidraw/locales/en.json` define `buttons.export` como “Save to...”. O diálogo correspondente é `packages/excalidraw/components/JSONExportDialog.tsx`; o cartão local aparece quando `exportOpts.saveFileToDisk` está habilitado.
2. O botão “Save to file” executa `actionSaveFileToDisk`, em `packages/excalidraw/actions/actionExport.tsx`.
3. A ação evita exportações concorrentes com `onExportInProgress`. `prepareDataForJSONExport` aguarda o callback opcional `onExport` e entrega elementos, estado e os arquivos de imagem mais recentes de `app.files`.
4. `saveAsJSON`, em `packages/excalidraw/data/json.ts`, recebe esses dados, o nome de `app.getName()` e `fileHandle: null`, pois esta ação solicita uma nova cópia.
5. `serializeAsJSON(..., "local")` produz JSON com `type`, `version`, `source`, `elements`, `appState` e `files`. Limpa o estado para exportação e inclui apenas arquivos referenciados por elementos não excluídos. O texto e a imagem permanecem dados editáveis da cena.
6. O JSON vira um `Blob` com MIME `application/vnd.excalidraw+json`. `fileSave`, em `packages/excalidraw/data/filesystem.ts`, constrói `Meu desenho.excalidraw` e delega a gravação a `browser-fs-access`.
7. Quando essa operação resolve, a ação fecha o diálogo e mostra “File saved.”. Quando rejeita, limpa o toast e registra o erro no console; atualmente não apresenta uma mensagem de erro de gravação ao usuário nessa ação.

O exemplo acima descreve o código inspecionado; não foi executado em navegador ou dispositivo.

## Contratos e fronteira Android

- `JSONExportData`: elementos, `AppState` e `BinaryFiles`; `saveAsJSON` aceita dados imediatos ou uma promessa desses dados.
- `BinaryFiles` é um `Record` de dados binários, não uma lista. A exportação mantém as imagens referenciadas no JSON local.
- `AppState.fileHandle` é `FileSystemFileHandle | null`. Uma URI Android não é um `FileSystemFileHandle` e não deve ser colocada nesse campo como se fosse o objeto web.
- `fileSave` recebe `Blob | Promise<Blob>` e opções de nome, extensão, descrição, MIME e handle opcional. É compartilhado com outras exportações; uma alteração genérica pode afetar PNG, SVG e bibliotecas.
- Dependências declaradas: Capacitor Android/Core/CLI `8.2.0` e `browser-fs-access` `0.38.0`. O projeto usa Yarn workspaces e declara `yarn@1.22.22`.
- `capacitor.config.ts` aponta para `excalidraw-app/build` e identifica o APK como `BenehimeDraw`, aplicação `com.edsonmatematico.benehimedraw`.
- `android/app/src/main/java/com/edsonmatematico/benehimedraw/MainActivity.java` apenas estende `BridgeActivity`. Não há plugin de salvamento próprio registrado ali nem dependência de plugin de arquivos declarada no `package.json` raiz.
- O manifesto possui um `FileProvider` e permissão de internet; isso não constitui, por si só, uma implementação da gravação solicitada pela interface web.
- Android configurado com `minSdkVersion = 24` e `compileSdkVersion/targetSdkVersion = 36`.

## Evidência, hipótese de causa e direção técnica

**Observado no código:** a geração do formato `.excalidraw` já existe, mas o caminho de gravação inspecionado delega ao mecanismo de navegador. Não foi encontrada uma ponte própria entre essa exportação e a criação de documentos no Android.

**Hipótese a reproduzir:** o caminho usado por `browser-fs-access` dentro do WebView não entrega o arquivo ao armazenamento acessível ao usuário. Não foi confirmado qual fallback a biblioteca executa nesse APK nem o sintoma exato no dispositivo.

**Direção proposta para a especificação:** usar uma ponte Capacitor restrita ao Android para criar o documento e gravar o conteúdo serializado. O Storage Access Framework oferece `ACTION_CREATE_DOCUMENT` para escolher nome e destino, sem permissão ampla de armazenamento. Essa ação cria uma nova cópia e não sobrescreve diretamente arquivos existentes. Fonte: [Android Developers — acesso a documentos](https://developer.android.com/training/data-storage/shared/documents-files).

A ponte deverá distinguir gravação concluída, cancelamento e erro. A mensagem de sucesso só poderá ocorrer depois da gravação. Detalhes como MIME aceito pelo provedor, preservação da extensão, limite de payload para imagens e retorno sem handle web precisam ser definidos e verificados na próxima etapa.

## Validação necessária para fechar a lacuna

Cenário principal a reproduzir: abrir o APK, criar retângulo, texto com acento e imagem, usar “Save to...” → “Save to file”, escolher destino e verificar o arquivo. Depois, reabri-lo no Excalidraw e conferir conteúdo editável e imagem.

Cenários relevantes à futura especificação:

- Nome final com extensão `.excalidraw` e conteúdo JSON compatível com o serializador existente.
- Cancelar o seletor sem mostrar sucesso, perder a cena ou bloquear nova tentativa.
- Erro de gravação com feedback visível e possibilidade de tentar novamente.
- Dois acionamentos rápidos sem gravações concorrentes.
- Arquivo com imagem, texto Unicode e nome com espaços.
- Mesmo nome já existente, conforme o comportamento do provedor de documentos.
- Exportação web e formatos existentes preservados.

Esses cenários são candidatos a critérios de aceite; ainda não são resultados de testes nem decisões adicionais aprovadas pelo usuário.

## Testes e ambiente

Há Vitest com `jsdom` em `vitest.config.mts`. `packages/excalidraw/tests/export.test.tsx` cobre serialização em imagens e reimportação; `packages/excalidraw/tests/excalidraw.test.tsx` contém cobertura de visibilidade do botão. Isso não comprova escrita em um provedor de documentos Android. Os testes Android presentes incluem exemplos gerados pelo Capacitor.

Impacto E2E: será necessário validar o fluxo completo no APK com seletor Android e reabertura do arquivo. Não foi localizada uma suíte E2E dedicada, configuração Playwright/Cypress ou ocorrência de `test.fail()` nos arquivos pesquisados. A etapa de plano deverá incluir o preparo de dispositivo/emulador e decidir se haverá automação Android adicional; testes em `jsdom` não substituem essa validação.

Estado verificado neste levantamento:

- Clone concluído e origem Git conferida; árvore limpa antes deste documento.
- Leitura estática dos arquivos citados e busca de integrações/testes existentes.
- Dependências não instaladas neste clone; `node_modules` ausente.
- `java` encontrado no PATH; `adb` e `yarn` não encontrados no PATH consultado. Isso não prova ausência de SDK ou instalações fora do PATH.
- Compilação web/Android, testes unitários, integração, navegador e dispositivo: não executados nesta etapa documental.
- APK novo, commit, push e PR: não realizados.

## Próxima etapa do SDD

Especificar o contrato da exportação Android e o comportamento de sucesso, cancelamento e erro, partindo do seletor nativo como proposta. A reprodução no APK deve confirmar o sintoma antes de atribuir a causa ao fallback do navegador. A implementação deverá reutilizar a serialização existente e manter tipos Android separados do handle web.
