# Plano de implementação — documentos .excalidraw no Android

## Base, escopo e estado

Este plano executará a [especificação](02-especificacao.md): escolher nome e pasta no seletor Android, abrir o arquivo para editar, salvar alterações no mesmo documento e usar “Salvar como” para criar outra cópia.

Base relida: commit `0a761d0a82d137f70f498895c516c2c7e4bf0726`, branch `feat/android-save-excalidraw`, clone `/home/athus/Desktop/AndroidDraw`. Os documentos anteriores são alterações locais ainda não commitadas e devem ser preservados. Instruções consideradas: pedido do usuário, `CLAUDE.md` e skill `sdd`; não foram encontrados `AGENTS.md` no clone. O roteiro e os templates referidos pela skill seguem ausentes nesta instalação; a estrutura deste plano é própria.

**Estado desta entrega:** planejamento concluído; tarefas abaixo ainda não executadas. Não há mudança de código, instalação de dependências, teste de aplicação ou novo APK nesta etapa. Execução prevista no agente principal, sem delegação.

## Decisões de implementação

1. **Ponte local em Java:** criar um plugin Capacitor dentro do aplicativo Android, mantendo a linguagem atual de `MainActivity`. A ponte usará o Storage Access Framework para abrir/criar documentos e `ContentResolver` para ler/substituir conteúdo. Seguir as APIs da versão 8 instalada, não exemplos exclusivos da versão mais recente. Referências: [plugins Android no Capacitor 8](https://capacitorjs.com/docs/v8/plugins/android) e [documentos no Android](https://developer.android.com/training/data-storage/shared/documents-files).
2. **Adaptador injetado no editor:** declarar uma capacidade opcional de documentos em `ExcalidrawProps`, encaminhá-la em `packages/excalidraw/index.tsx` e fornecê-la por `excalidraw-app/App.tsx` somente no Android nativo. O pacote do editor continuará sem importar Capacitor. Sem adaptador, as ações manterão o caminho web atual.
3. **Estado separado do handle web:** adicionar um descritor de documento de sessão, conceitualmente `{ id, name, writable } | null`, separado de `AppState.fileHandle`. `id` é opaco para o editor; a camada Android resolve sua URI autorizada. Não persistir esse descritor no armazenamento local, JSON, servidor ou histórico de desfazer/refazer.
4. **Reutilização do formato:** conservar `serializeAsJSON(..., "local")`, `loadFromBlob` e a restauração de elementos existentes. Alterar o despacho das ações, não substituir genericamente `fileSave`, usado também por imagens e bibliotecas.
5. **Operações exclusivas por editor:** coordenar abrir/salvar/salvar como desde o início da preparação até o resultado final. A troca de cena invalida conclusões antigas; um resultado atrasado não pode vincular um arquivo à cena errada. Proteger também a ponte contra dois seletores simultâneos.
6. **Transporte inicial mensurável:** enviar o JSON como texto, sem outra camada de Base64; para leitura de arquivos, transportar bytes em Base64 quando necessário para manter importação binária compatível com PNG/SVG existentes, convertendo para `File` no adaptador. Medir custo com imagens antes de fechar a solução. Se o transporte integral não suportar as amostras, resolver a transferência em blocos/arquivo temporário dentro desta entrega e registrar a decisão; não truncar dados nem anunciar suporte ilimitado.

Essas decisões detalham os contratos aprovados. Se uma descoberta exigir mudar comportamento ou reduzir escopo, atualizar a especificação e este plano antes de implementar a mudança de contrato.

## Pontos confirmados no código

- `actionSaveToActiveFile` só fica habilitada com `appState.fileHandle`; `actionSaveFileToDisk` sempre solicita novo arquivo e oculta seu botão quando `nativeFileSystemSupported` é falso. Ambos precisam reconhecer a capacidade nativa sem alterar a regra web.
- `onExportInProgress` é uma variável de módulo que cobre as duas gravações, mas não `actionLoadScene`. Será necessário controlar a concorrência também na abertura e na substituição de cena.
- `prepareDataForJSONExport` captura erros de `onExport` e segue com os dados originais. Apenas lançar erro no callback não impede a gravação de uma cena incompleta: a integração nativa precisa conferir as imagens referenciadas depois da preparação.
- `restoreAppState` pode herdar campos do estado local quando ausentes na entrada. Adicionar o descritor com persistência desabilitada não basta: a restauração de outra cena precisa limpar explicitamente o vínculo anterior.
- O menu da aplicação usa `MainMenu.DefaultItems.LoadScene`, `SaveToActiveFile` e `Export`; há confirmação para substituir uma cena ao abrir. Preservar essa confirmação.
- Há Vitest/jsdom e testes Android de exemplo. `ExampleInstrumentedTest.java` espera `com.getcapacitor.app`, enquanto o identificador atual é `com.edsonmatematico.benehimedraw`: a divergência foi observada por leitura; o teste não foi executado.
- O build gerado do Capacitor exige Java 21. O PATH consultado oferece Java 27, e não encontrou `yarn` ou `adb`; o clone está sem `node_modules`. Será necessário preparar o ambiente, sem concluir que SDKs ou outras versões estejam ausentes fora do PATH.

## Sequência de tarefas

Os caminhos marcados como **novos** são propostas de criação. Os demais foram encontrados no clone. Cada tarefa comportamental começa por um teste que reproduza sua lacuna, seguido da implementação e da repetição do teste.

### T0 — Preparar o ambiente e registrar a linha de base

**Dependências:** nenhuma. **Critérios:** pré-requisito de AC01–AC15.

**Arquivos:** consultar `package.json`, `yarn.lock`, `excalidraw-app/package.json`, `android/build.gradle`, `android/variables.gradle`, `android/gradle/wrapper/gradle-wrapper.properties` e `capacitor.config.ts`. Criar configuração local ignorada do SDK apenas se necessária; não editar `android/app/capacitor.build.gradle`, que é gerado.

**Trabalho e resultado:** localizar ou preparar Yarn 1.22.22, Node compatível com as dependências efetivas, JDK 21, SDK 36, ADB e dispositivo/emulador. Selecionar ferramentas por sessão/projeto, sem trocar o Java padrão global. Tentar instalação pelo lockfile e registrar inconsistências antes de qualquer atualização. Compilar a base e reproduzir “Save to...” no APK de desenvolvimento. Separar falhas anteriores da mudança e o sintoma real de exportação.

**Validação:** registrar versões, comandos, status de build web/Android, testes de exportação/importação existentes e comportamento do seletor. Usar emulador ou instalação de teste sem apagar dados pessoais; uma instalação com assinatura incompatível não justifica desinstalar o aplicativo do usuário.

### T1 — Fixar o contrato tipado e o ciclo do documento

**Dependências:** T0 para executar os testes. **Critérios:** AC06–AC12, AC14.

**Arquivos:** `packages/excalidraw/types.ts`, `packages/excalidraw/index.tsx`, `packages/excalidraw/appState.ts`, `packages/excalidraw/data/restore.ts`, `packages/excalidraw/components/App.tsx`; **novos:** `packages/excalidraw/data/sceneDocument.ts` e `packages/excalidraw/tests/sceneDocument.test.tsx`. Estender `packages/excalidraw/tests/appState.test.tsx` e `packages/excalidraw/tests/data/restore.test.ts`.

**Trabalho e resultado:** definir o adaptador opcional e o descritor de sessão; inicializar o descritor como nulo e configurar todas as persistências como falsas. O contrato distinguirá criação, leitura e atualização; cancelamento do seletor será adaptado para `AbortError`, e falhas terão códigos próprios. A leitura retorna arquivo e descritor candidato, ainda não ativo. A criação/atualização só resolve após escrita concluída. Encaminhar a nova prop até `App` e manter seu comportamento opcional.

Criar a coordenação por instância das operações e o mecanismo para invalidar resultados de uma cena substituída. O descritor só será confirmado junto com a cena validada ou após gravação bem-sucedida. Não adicionar URI às propriedades observadas pelo histórico em `packages/element/src/store.ts`.

**Validação:** adaptador ausente conserva o fluxo web; descritor não aparece no JSON nem na persistência; restauração não aceita vínculo inserido em arquivo importado nem herda o anterior; cancelar/falhar não muda o documento; duas instâncias do editor não bloqueiam uma à outra; resultado antigo não se associa a uma cena nova.

### T2 — Implementar o plugin Android e o adaptador da aplicação

**Dependências:** T1. **Critérios:** AC01, AC02, AC04, AC05, AC07, AC09, AC10, AC13, AC15.

**Arquivos:** `android/app/src/main/java/com/edsonmatematico/benehimedraw/MainActivity.java`, `excalidraw-app/App.tsx` e, se necessário para declarar a dependência direta, `excalidraw-app/package.json` e `yarn.lock`. **Novos:** `android/app/src/main/java/com/edsonmatematico/benehimedraw/SceneDocumentsPlugin.java`, `android/app/src/main/java/com/edsonmatematico/benehimedraw/SceneDocumentIO.java`, `excalidraw-app/native/sceneDocuments.ts`, `excalidraw-app/tests/sceneDocuments.test.ts` e `android/app/src/androidTest/java/com/edsonmatematico/benehimedraw/SceneDocumentIOTest.java`.

**Trabalho e resultado:** registrar o plugin local e implementar seleção para criação/abertura, metadados, leitura e atualização da URI autorizada. Manter IDs de sessão associados somente a documentos selecionados pelo usuário. Pedir leitura e escrita quando disponíveis, admitindo abertura somente para leitura. Verificar permissões/capacidade na operação, sem confiar apenas em informação antiga do descritor.

Na criação, sugerir uma extensão única e verificar o nome retornado. Se o provedor mudar a extensão, tentar correção suportada; se não for possível, retornar erro recuperável sem sucesso falso. Qualquer limpeza de documento criado e incompleto deve se limitar à nova cópia daquela operação; nunca apagar o documento ativo anterior.

Usar callbacks de atividade do Capacitor para obter o resultado do seletor. Executar I/O fora da thread de interface e fechar recursos em todos os caminhos. Atualizar por escrita com truncamento explícito, validada no provedor; não abrir o seletor de criação para simular sobrescrita. Resolver a chamada somente após o fechamento sem erro; tratar seletor ausente, URI ausente, cancelamento, acesso negado, stream indisponível e falha de escrita. Liberar a operação pendente também quando houver interrupção do ciclo da atividade.

O adaptador TypeScript será habilitado somente no Android Capacitor; o build web não executará o plugin. Abertura deve admitir MIME genérico e preservar bytes para importações já suportadas. Documentos de imagem importados não se tornam alvos de sobrescrita com JSON `.excalidraw`.

**Validação:** testes do adaptador com respostas simuladas da ponte; testes instrumentados de UTF-8, nome/extensão, arquivo menor após atualização, leitura somente, falhas de stream e fechamento. Comparar conteúdo antes/depois por leitura real do documento. Medir transferência com cenas sintéticas com imagens em tamanhos crescentes e registrar tempo, tamanho e falhas; valores medidos serão evidência, não promessa universal.

### T3 — Integrar “Salvar” e “Salvar como” com a serialização atual

**Dependências:** T1 e T2. **Critérios:** AC01–AC03, AC05–AC07, AC09–AC11, AC13, AC15.

**Arquivos:** `packages/excalidraw/actions/actionExport.tsx`, `packages/excalidraw/data/json.ts` e o módulo novo `packages/excalidraw/data/sceneDocument.ts`; consultar `excalidraw-app/App.tsx` e `excalidraw-app/data/fileStatusStore.ts`. **Novos:** `packages/excalidraw/tests/sceneDocumentSave.test.tsx`. Estender `packages/excalidraw/tests/export.test.tsx`.

**Trabalho e resultado:** nas ações JSON, usar o adaptador quando presente: “Salvar” sem documento cria; com documento atualiza; “Salvar como” sempre cria. Reutilizar a preparação e serialização atuais, conferindo dados das imagens referenciadas antes de acionar a escrita nativa. Uma falha de imagem não pode ser ignorada só porque o callback de preparação terminou.

Atualizar descritor, nome e toast somente no sucesso correspondente à cena da operação. Ao criar B a partir de A, conservar A até B estar completamente gravado. Cancelamento não mostra erro; falha real mostra mensagem localizada e mantém a cena. Um erro de permissão oferece explicitamente “Salvar como”, sem gravar uma cópia automaticamente. Preservar o caminho web existente e a exportação de imagem; não transformar `fileSave` em um salvador universal Android.

**Validação:** testes das ações com promessas controladas: sucesso tardio, falha ao gravar/fechar, cancelamento, A → B → salvar, arquivo sem vínculo, somente leitura, imagem ausente, clique duplo e liberação após erro. Conferir JSON completo e novo nome; nenhum toast antecipado ou troca prematura de vínculo.

### T4 — Integrar abertura, edição e desvinculação segura

**Dependências:** T1–T3. **Critérios:** AC03–AC05, AC07, AC08, AC10–AC12, AC14.

**Arquivos:** `packages/excalidraw/actions/actionExport.tsx`, `packages/excalidraw/actions/actionCanvas.tsx`, `packages/excalidraw/data/blob.ts`, `packages/excalidraw/data/restore.ts`, `packages/excalidraw/components/App.tsx` e `excalidraw-app/App.tsx`. **Novos:** `packages/excalidraw/tests/sceneDocumentOpen.test.tsx`. Estender `packages/excalidraw/tests/appState.test.tsx` e `packages/excalidraw/tests/data/restore.test.ts`.

**Trabalho e resultado:** abrir pelo adaptador, converter o conteúdo em `File`, executar o importador existente e só então aplicar cena, arquivos, nome e descritor candidato juntos. Preservar a confirmação de substituição. Para arquivos suportados de outros formatos, manter importação sem vincular uma imagem como destino JSON.

Limpar o vínculo em `clearCanvas`, `resetScene` e substituições por importação/drop/link que tragam uma cena sem documento; não limpar durante edição normal ou inserção de uma imagem. Confirmar os pontos de substituição da aplicação, inclusive restauração local e entrada de cena externa. Invalidar conclusões assíncronas antigas nesses pontos. Cancelamento ou arquivo inválido preserva o vínculo anterior.

**Validação:** abrir/editar/salvar preserva objetos, setas, Unicode e imagens; arquivo inválido deixa A intacto; limpar e desenhar novamente exige seletor; substituir cena por drop/link remove o vínculo; inserir imagem e editar texto não o remove; desfazer/refazer não ressuscita uma URI antiga. Reabrir o APK começa sem vínculo automático, e abrir pelo seletor permite restabelecê-lo.

### T5 — Disponibilizar os comandos e mensagens no APK

**Dependências:** T3 e T4. **Critérios:** AC01, AC06–AC10, AC14, AC15.

**Arquivos:** `packages/excalidraw/components/main-menu/DefaultItems.tsx`, `packages/excalidraw/components/JSONExportDialog.tsx`, `packages/excalidraw/actions/actionExport.tsx`, `excalidraw-app/components/AppMainMenu.tsx`, `packages/excalidraw/locales/en.json`, `packages/excalidraw/locales/pt-BR.json` e `packages/excalidraw/tests/excalidraw.test.tsx`.

**Trabalho e resultado:** tornar “Salvar” disponível no Android mesmo sem handle web e apresentar “Salvar como” por toque. O cartão local de “Save to...” terá o mesmo comportamento de criação de cópia. Manter os nomes efetivos retornados pelo provedor, os textos localizados e o controle de acesso por `UIOptions`/modo de visualização. Incluir feedback para leitura, gravação, somente leitura e acesso perdido, com acesso claro ao comando “Salvar como”.

**Validação:** testes de menu em formato de telefone, com/sem adaptador, com/sem documento e com ações desabilitadas. Conferir que cancelar não exibe erro, erro não exibe sucesso e “Salvar como” continua acessível após falha. Inspecionar o APK real para legibilidade e funcionamento por toque; snapshots não substituem essa verificação.

### T6 — Preparar e executar os testes Android de ponta a ponta

**Dependências:** T0 para preparar; T2–T5 para executar o ciclo completo. **Critérios:** AC01–AC15, conforme matriz abaixo.

**Arquivos:** `android/app/build.gradle`, `android/app/src/androidTest/java/com/getcapacitor/myapp/ExampleInstrumentedTest.java`. **Novos:** `android/app/src/androidTest/java/com/edsonmatematico/benehimedraw/SceneDocumentsFlowTest.java`, `android/app/src/androidTest/java/com/edsonmatematico/benehimedraw/TestDocumentsProvider.java`, `android/app/src/androidTest/AndroidManifest.xml`, fixtures sintéticas em `android/app/src/androidTest/assets/` e `docs/sdd/android-save-excalidraw/roteiro-validacao.md`.

**Trabalho e resultado:** corrigir a expectativa de application ID do teste gerado e configurar somente dependências Android de teste necessárias. Usar automação de interface do WebView e UI Automator para o seletor externo, com versões compatíveis verificadas no ambiente. Criar um provedor exclusivamente no APK de testes para MIME genérico, somente leitura, acesso negado e escrita interrompida; nada desse provedor deve entrar no APK de produção.

Executar o ciclo real com provedor local do sistema: importar/criar uma cena sintética com forma, seta, texto e imagem → escolher pasta/nome → encerrar/reabrir → abrir → editar texto/mover imagem → salvar no mesmo documento → reabrir → salvar como B → conferir independência de A e B. Conferir os bytes persistidos, não apenas o toast. Exercitar cancelamento, nome repetido, truncamento, rotação/retorno do seletor e erros com o provedor de testes.

Cobrir uma API Android recente e a API mínima 24 quando disponíveis. Registrar dispositivo, Android/WebView, provedor, fixtures e resultados. Se faltar dispositivo/SDK ou alguma matriz não puder ser executada, manter a validação correspondente pendente, mesmo com unitários verdes. Não mascarar falhas com testes ignorados. Não foi encontrado `test.fail()` na busca atual; verificar novamente na execução e remover qualquer marca de falha esperada relacionada ao bug efetivamente corrigido.

**Validação:** suíte instrumentada executada em dispositivo/emulador e roteiro do seletor real concluído. Testes de provedor e da ponte, isoladamente, não contam como ciclo E2E. Confirmar que o provedor sintético não está presente no manifesto de produção.

### T7 — Regressão, build do APK e registro da validação

**Dependências:** T1–T6. **Critérios:** AC01–AC15.

**Arquivos:** testes novos e existentes citados; `packages/excalidraw/tests/scene/export.test.ts`, `packages/excalidraw/tests/library.test.tsx` e testes de imagem/importação conforme mudanças. Atualizar `README.md` apenas com uso/build que mudou. **Novo, nesta etapa futura:** `docs/sdd/android-save-excalidraw/04-validacao.md`.

**Trabalho e resultado:** executar tipos, lint, formatação, testes relevantes e suíte completa; compilar web, sincronizar Capacitor e compilar Android. Conferir o diff após comandos geradores e evitar mudanças incidentais. Fazer regressão no navegador de salvar/abrir JSON, PNG/SVG e biblioteca. Registrar o hash usado, comandos, resultados e limitações em entradas separadas para unitários, integração, E2E, navegador e build.

Produzir um APK de desenvolvimento identificado como tal, com checksum e resultado de instalação no ambiente de teste. Não confundir debug com release assinada. Se houver intenção de commit, executar também `yarn test:update`, conforme `CLAUDE.md`, e revisar cada alteração de snapshot. Apresentar o registro de validação para revisão; commit, push, PR e publicação não fazem parte deste plano autorizado.

**Validação:** todos os critérios têm evidência associada ou pendência explícita; nenhum critério de seletor/armazenamento é fechado apenas por mocks. Um build bem-sucedido não equivale a fluxo funcional validado.

## Matriz de cobertura e dependências

| Critérios | Implementação principal | Evidência requerida |
| --- | --- | --- |
| AC01, AC02, AC13 | T2, T3, T5 | Nome/pasta/extensão no seletor real; bytes e nome efetivos do documento. |
| AC03, AC04 | T2, T4 | Cena editável e imagem reaberta após reinício; arquivo com MIME genérico. |
| AC05, AC06 | T2–T4 | Mesma URI atualizada, truncamento correto e cópia B independente de A. |
| AC07, AC08 | T1–T5 | Testes de estado e cancelamento/erro real sem perda da cena anterior. |
| AC09, AC10 | T2–T5 | Falha/permissão/somente leitura no provedor de testes e recuperação por “Salvar como”. |
| AC11, AC12 | T1, T3, T4 | Concorrência, resultado atrasado e limpeza sem sobrescrita do documento anterior. |
| AC14 | T1–T5, T7 | Testes existentes e regressão real no navegador. |
| AC15 | T2, T3, T5 | Escrita/fechamento concluídos antes do sucesso e imagens completas; erro recuperável. |

Ordem de execução: T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7. A preparação do ambiente de T6 pode começar durante T0, mas o aceite E2E depende da integração completa. As tarefas não autorizam execução paralela por agentes.

## Comandos previstos para execução

Os comandos abaixo são roteiro, não evidência de execução. Partem da raiz do clone com ferramentas preparadas em T0. Os testes novos só poderão ser invocados depois de criados.

```bash
yarn install --frozen-lockfile
# Instala as dependências respeitando o lockfile; investigar falhas antes de alterá-lo.
yarn test:app --run packages/excalidraw/tests/export.test.tsx packages/excalidraw/tests/appState.test.tsx packages/excalidraw/tests/data/restore.test.ts
# Executa a linha de base de exportação, estado e restauração existente.
yarn test:app --run packages/excalidraw/tests/sceneDocument.test.tsx packages/excalidraw/tests/sceneDocumentSave.test.tsx packages/excalidraw/tests/sceneDocumentOpen.test.tsx excalidraw-app/tests/sceneDocuments.test.ts
# Executa os testes comportamentais novos depois que seus arquivos forem implementados.
yarn test:typecheck
# Verifica os contratos TypeScript de todos os pontos afetados.
yarn test:code
# Executa o lint previsto pelo projeto.
yarn test:other
# Confere a formatação usando o script existente.
yarn test:app --run
# Executa a suíte Vitest completa sem atualizar snapshots automaticamente.
yarn build
# Gera a aplicação web em excalidraw-app/build.
yarn cap sync android
# Usa a CLI local do Capacitor para sincronizar o build e as dependências nativas.
./android/gradlew -p android testDebugUnitTest assembleDebug
# Executa os unitários Android e compila o APK de desenvolvimento.
./android/gradlew -p android connectedDebugAndroidTest
# Executa testes instrumentados em um dispositivo ou emulador conectado.
yarn test:update
# Exigido por CLAUDE.md antes de eventual commit; revisar as alterações de snapshots.
git diff --check
# Identifica erros de whitespace nas alterações rastreadas; conferir também os arquivos novos.
```

## Condição de conclusão

O trabalho estará implementado quando o ciclo nativo confirmado pelo usuário funcionar, a cena permanecer editável, “Salvar” atualizar o documento correto e “Salvar como” criar uma cópia independente. Será considerado validado somente com resultados reais dos testes e do APK, mantendo qualquer limitação explícita.

Nesta etapa foram realizados apenas leitura do código/configuração/testes, consulta às referências oficiais e conferência deste plano. Nenhuma aprovação de implementação, compreensão do usuário ou resultado de teste foi presumido.
