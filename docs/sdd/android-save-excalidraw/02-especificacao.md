# Especificação — salvar, abrir e editar .excalidraw no Android

## Estado e referências

Etapa SDD: especificação funcional e contratos. Base relida: commit `0a761d0a82d137f70f498895c516c2c7e4bf0726`, branch `feat/android-save-excalidraw`, em `/home/athus/Desktop/AndroidDraw`.

Esta especificação complementa [o levantamento](01-levantamento.md). A escolha de nome e pasta deixou de ser hipótese. Reabrir para editar e salvar no mesmo arquivo passou a integrar o escopo confirmado. O levantamento permanece como registro da etapa anterior.

Foram consultadas a skill `sdd` e as instruções locais. As referências de roteiro e templates da instalação da skill continuam indisponíveis; este documento usa estrutura própria, sem se apresentar como template oficial. Nenhuma funcionalidade descrita aqui foi implementada ou validada em APK nesta etapa.

## Objetivo e requisitos confirmados

Permitir que o usuário crie e mantenha desenhos editáveis em arquivos `.excalidraw` pelo APK:

- **R1 — Salvar como:** escolher nome e pasta pelo seletor nativo de documentos do Android.
- **R2 — Abrir e editar:** reabrir um `.excalidraw` no próprio APK e continuar editando seus elementos e imagens.
- **R3 — Salvar:** gravar as alterações no mesmo arquivo aberto ou salvo anteriormente, sem pedir nome e pasta a cada gravação.
- **R4 — Nova cópia:** manter “Salvar como” disponível para escolher outro nome ou pasta, independentemente de já existir um arquivo ativo.

R3 e R4 foram confirmados explicitamente pelo usuário após a pergunta sobre o salvamento das edições.

## Comportamento da interface

As ações devem ser acessíveis por toque no APK. A disponibilidade no Android não pode depender exclusivamente do suporte à File System Access API do navegador. Manter os textos localizados e os controles de habilitação existentes do editor.

| Ação | Comportamento especificado |
| --- | --- |
| “Save to...” → “Save to file” | Equivale a “Salvar como”: abre o seletor nativo para criar uma cópia com nome e destino escolhidos. |
| “Salvar como” | Mesmo fluxo de criação de cópia; acessível mesmo quando já existe documento ativo. |
| “Salvar”, sem documento ativo | Abre o mesmo seletor de “Salvar como”. |
| “Salvar”, com documento ativo gravável | Atualiza esse documento; não abre seletor e não cria outro arquivo. |
| “Abrir” | Abre o seletor nativo; restaura a cena selecionada para edição e estabelece o documento ativo após leitura e validação bem-sucedidas. |

### Criar e salvar como

1. O usuário desenha e aciona “Salvar como” ou o fluxo local de “Save to...”.
2. O aplicativo prepara os dados pelo fluxo de exportação existente, inclusive a espera pelas imagens pendentes. O seletor oferece um nome baseado no nome atual do desenho ou documento, com extensão `.excalidraw`.
3. O usuário pode alterar o nome e navegar até uma pasta oferecida pelo provedor Android. Não há uma pasta fixa obrigatória nem um seletor próprio de caminhos.
4. O nome sugerido deve ter uma única extensão `.excalidraw`, preservando acentos e espaços. A integração deve conservar essa extensão ao criar o documento e verificar o nome efetivamente fornecido pelo provedor; não aceitar silenciosamente uma exportação `.json` ou `.txt` como cumprimento do requisito.
5. Após confirmação, o aplicativo grava o JSON completo em UTF-8. Só apresenta sucesso depois de concluir a escrita e o fechamento do recurso de saída sem erro.
6. A nova cópia torna-se o documento ativo somente após sucesso. Seu nome real passa a ser usado pela interface e em futuras sugestões de nome.
7. “Salvar como” não modifica o documento anterior. Colisões de nome seguem o seletor Android, que pode criar um nome numerado; isso não equivale ao comando “Salvar” no arquivo ativo.

### Abrir e continuar editando

1. O usuário aciona “Abrir”. Preservar a confirmação existente antes de substituir uma cena com elementos.
2. O seletor permite localizar `.excalidraw`, inclusive arquivos aos quais o provedor atribui MIME genérico ou JSON. Não filtrar somente pelo MIME específico do Excalidraw se isso ocultar arquivos válidos.
3. Ler o documento selecionado e validar/restaurar seu conteúdo pelo importador existente. A extensão ou o MIME, isoladamente, não comprovam que o arquivo é válido.
4. Somente depois da restauração bem-sucedida substituir a cena e vincular a referência nativa ao documento ativo. Preservar objetos, texto Unicode, imagens incorporadas e vínculos suportados pelo formato.
5. O usuário pode selecionar e modificar os objetos, alterar textos, mover imagens e adicionar ou remover elementos. A importação não pode achatar a cena em uma imagem.
6. O arquivo deve continuar disponível para reabertura pelo seletor após fechar e abrir o APK. Não é necessário reabrir automaticamente o último documento ao iniciar o aplicativo.

### Salvar alterações no documento ativo

1. Com um documento ativo, “Salvar” usa sua referência nativa e grava a cena atual no mesmo documento, independentemente de mudanças no título do desenho.
2. A escrita deve substituir todo o conteúdo anterior, inclusive quando o novo JSON for menor; não anexar conteúdo nem deixar bytes residuais.
3. O documento ativo permanece o mesmo após sucesso. Uma gravação posterior não deve criar cópias numeradas.
4. Após “Salvar como” bem-sucedido, os próximos comandos “Salvar” passam a atualizar a nova cópia.
5. Ao iniciar uma nova cena pela limpeza confirmada do quadro ou carregar outra cena sem vínculo a documento, remover o vínculo anterior. Desenhos novos não podem sobrescrever um arquivo antigo por engano.
6. Uma referência nativa não deve sobreviver isoladamente à restauração de uma cena diferente. Nesta entrega, não se exige persistência do documento ativo entre reinícios: após reiniciar, o usuário pode reabrir o arquivo para restabelecer o vínculo. Restaurar apenas a cena local não autoriza sobrescrever um documento antigo.

### Cancelamento, falha e acesso somente para leitura

- Cancelar um seletor mantém cena, nome e documento ativo anteriores; não mostra mensagem de sucesso nem erro de gravação.
- Falhar na abertura ou selecionar conteúdo inválido mantém a cena e o vínculo anteriores e apresenta erro compreensível.
- Falhar na gravação preserva a cena editável em memória e permite tentar novamente. Não confirmar sucesso, trocar o documento ativo ou descartar alterações.
- Se o documento puder ser lido, mas não gravado, permitir sua edição e oferecer “Salvar como”. “Salvar” deve explicar a indisponibilidade de gravação e permitir essa alternativa, sem fingir que atualizou o original.
- Se o documento ativo for removido, a permissão for revogada ou o provedor ficar indisponível, informar a falha e oferecer “Salvar como”, sem escolher outro destino silenciosamente.
- Impedir operações de abrir/salvar concorrentes que possam trocar o documento enquanto uma escrita está em andamento. Após sucesso, cancelamento ou erro, liberar uma nova tentativa.
- Se a gravação for interrompida, nunca reportar sucesso sem confirmação. Não prometer atomicidade universal: provedores de documentos podem deixar um arquivo parcial. Preservar a cena enquanto o processo estiver ativo e permitir recuperação por nova gravação.

## Contrato de dados e integração

### Conteúdo do arquivo

Reutilizar `serializeAsJSON(..., "local")`, em `packages/excalidraw/data/json.ts`, e o formato existente: `type: "excalidraw"`, versão definida pelo projeto, `source`, `elements`, `appState` exportável e `files`. `BinaryFiles` é um `Record`, e as imagens referenciadas são incorporadas ao arquivo. Não exportar apenas identificadores de imagens nem depender do cache do APK para reabertura.

O MIME preferencial é `application/vnd.excalidraw+json`. Ajustes de interoperabilidade com provedores não podem alterar o conteúdo ou a extensão exigida. O fluxo deve preservar a preparação de imagens de `excalidraw-app/App.tsx`; uma imagem referenciada sem dados disponíveis não pode resultar em confirmação de exportação completa sem informar a falha.

Na abertura, reutilizar a validação e restauração de `packages/excalidraw/data/blob.ts`. Preservar compatibilidade com arquivos `.excalidraw` aceitos pelo importador atual; esta entrega não modifica a versão do formato.

### Referência ao documento

O estado conceitual de um documento Android contém uma referência opaca à URI de conteúdo, nome real e capacidade de gravação verificada. A URI não é um caminho de filesystem nem um `FileSystemFileHandle`.

`AppState.fileHandle` é atualmente `FileSystemFileHandle | null`. A implementação deverá manter o contrato web e representar o documento Android separadamente, sem coerções de tipo que façam uma URI parecer um handle web. A referência nativa não integra o JSON exportado, dados enviados ao servidor ou links compartilhados.

O vínculo só muda por abertura válida, criação bem-sucedida de uma cópia ou desvinculação explícita da cena. Alterar o nome do desenho não muda a URI ativa.

### Operações conceituais da ponte

Os nomes abaixo descrevem responsabilidades, não uma assinatura de plugin já existente nem uma escolha definitiva de biblioteca.

| Operação | Entrada | Resultado de sucesso |
| --- | --- | --- |
| Criar documento | Nome sugerido, MIME, conteúdo serializado | Referência nativa e nome efetivo, depois de escrever e fechar o recurso. |
| Abrir documento | Solicitação de seleção de um arquivo | Referência, nome, capacidade de gravação e conteúdo para validação pelo editor. |
| Atualizar documento | Referência ativa e conteúdo serializado | Confirmação da substituição completa no mesmo documento. |

Todas as operações distinguem sucesso, cancelamento aplicável ao seletor e falha. A UI deve receber informação suficiente para apresentar erro e permitir nova tentativa. Na adaptação ao código existente, cancelamento pode ser convertido em `AbortError`; erros reais não podem ser reduzidos a cancelamento ou somente log.

A confirmação da abertura na camada nativa não vincula por si só o documento à cena: primeiro é necessário validar e restaurar o conteúdo na camada do editor.

### Uso do Android

Usar o Storage Access Framework: `ACTION_CREATE_DOCUMENT` para a cópia, `ACTION_OPEN_DOCUMENT` para abertura e escrita pela URI autorizada para atualizar o documento ativo. A seleção concede acesso ao documento; não exige permissão ampla de armazenamento. Respeitar as capacidades e permissões retornadas pelo provedor. Referência: [Android Developers — documentos e arquivos](https://developer.android.com/training/data-storage/shared/documents-files).

Não solicitar acesso a uma árvore inteira de diretórios apenas para salvar um arquivo. A escolha da pasta ocorre dentro do seletor de criação. O desenho pode ser salvo no armazenamento local sem conta ou conexão de rede; provedores externos seguem sua disponibilidade e não acrescentam sincronização própria ao APK.

## Compatibilidade e limites

- Aplicar a integração nativa somente quando executado no Android Capacitor. Manter o comportamento web, incluindo seus handles de arquivos.
- Preservar PNG, SVG, bibliotecas, importações já suportadas e controles de `UIOptions`; alterações em helpers compartilhados exigem regressão desses fluxos.
- Permanecem `minSdkVersion = 24` e `targetSdkVersion = 36`; a especificação não requer elevar versões de Android ou Capacitor.
- Manter o identificador do aplicativo e o nome atuais. Não incluir renomeação do APK nesta mudança.
- Fora de escopo: abrir por toque no gerenciador externo/associação de extensões, lista de documentos recentes, salvamento automático no documento, sincronização própria e restauração automática do vínculo após reinício.
- O mecanismo existente de recuperação local da cena não equivale a salvar alterações no arquivo escolhido.

## Critérios de aceite observáveis

Todos os critérios abaixo são requisitos a verificar na implementação, não testes já aprovados.

| ID | Dado / ação | Resultado esperado | Origem |
| --- | --- | --- | --- |
| AC01 | Cena nova; tocar em “Salvar” ou exportação local de “Save to...” | Seletor Android permite escolher pasta e nome; arquivo `.excalidraw` é criado no destino selecionado. | R1 |
| AC02 | Sugerir `Meu desenho` e depois `Meu desenho.excalidraw` | Nome sugerido tem uma única extensão; acentos e espaços são preservados. Nome efetivo é refletido após sucesso. | R1 |
| AC03 | Salvar cena com forma, seta vinculada, texto `Olá 😀` e imagem incorporada; reabri-la | Elementos continuam editáveis, vínculos e imagem são restaurados; arquivo é JSON Excalidraw válido. | R2 |
| AC04 | Fechar e abrir o APK; usar “Abrir” para selecionar o arquivo salvo | Cena é restaurada e pode ser editada; funciona com MIME específico ou genérico informado pelo provedor. | R2 |
| AC05 | Abrir arquivo, editar texto e remover elementos; tocar em “Salvar” | Mesmo documento é atualizado sem seletor nem cópia; reabrir mostra as alterações e JSON íntegro, inclusive se ficou menor. | R3 |
| AC06 | Documento A ativo; “Salvar como” cria B; editar e tocar em “Salvar” | B recebe as próximas alterações, A permanece com o conteúdo anterior. | R4 |
| AC07 | Cancelar “Abrir” ou “Salvar como”, inclusive com A ativo | Cena, nome e vínculo com A permanecem; não aparece sucesso; é possível tentar novamente. | Proteção de R1–R4 |
| AC08 | Abrir arquivo inválido ou provocar erro de leitura | Erro visível; cena e documento ativo anteriores permanecem intactos. | R2 |
| AC09 | Simular erro de escrita, documento removido ou permissão perdida | Sem falso sucesso; cena permanece editável e “Salvar como” permite recuperá-la em outro destino. | R3 |
| AC10 | Abrir documento sem capacidade de escrita e editá-lo | Edição permitida; tentativa de “Salvar” explica a limitação e oferece “Salvar como”. | R2–R4 |
| AC11 | Dois toques rápidos ou tentativa de abrir durante gravação | Não ocorrem gravações concorrentes nem troca indevida do documento ativo; controle é liberado após término. | Proteção de R1–R4 |
| AC12 | Com A ativo, confirmar limpeza do quadro, criar novo desenho e salvar | Seletor solicita destino; A não é sobrescrito pelo novo desenho. | Proteção de R3 |
| AC13 | Selecionar nome já existente em “Salvar como” | Comportamento de criação do provedor é respeitado e nome efetivo mostrado; atualização direta permanece restrita a “Salvar” no documento ativo. | R1, R3, R4 |
| AC14 | Exportar e reimportar no navegador; usar exportações PNG/SVG e biblioteca existentes | Comportamentos anteriores preservados; integração Android não é acionada no navegador. | Compatibilidade |
| AC15 | Gravação normal ou falha de gravação com imagens | Sucesso apenas após entrega completa dos dados e conclusão da escrita; falhas não são escondidas por mensagem de sucesso. | R1–R3 |

Fluxo central de validação: criar → “Salvar como” `Estudo.excalidraw` em pasta escolhida → encerrar e reabrir APK → abrir `Estudo.excalidraw` → editar texto e mover imagem → “Salvar” → reabrir e conferir → “Salvar como” `Estudo revisado.excalidraw` → conferir que original e cópia são independentes.

## Verificação necessária e decisões técnicas pendentes

**Impacto E2E e ambiente:** é necessário criar cobertura do ciclo nativo abrir/editar/salvar/salvar como e preparar dispositivo ou emulador com provedor de documentos; Vitest/jsdom isoladamente não valida o seletor Android. Não foi encontrada ocorrência de `test.fail()` na busca desta etapa.

O futuro plano deve prever testes automatizados do contrato, dos estados de cancelamento/erro e do vínculo ativo, além da execução real do fluxo central em APK. Deve verificar também nome/extensão no provedor, Unicode, imagens e um arquivo com conteúdo menor após edição. Registrar versão do Android, provedor, tamanho das cenas usadas e resultado observado; não anunciar compatibilidade universal de provedores a partir de um único dispositivo.

Não há decisão funcional pendente do usuário. Permanecem para a etapa técnica: desenho concreto da ponte, localização do estado nativo, estratégia de transporte de arquivos com imagens e teste de interrupção/arquivo parcial. Não há limite numérico de tamanho definido nem desempenho medido; não impor um corte arbitrário sem avaliar o ambiente. Uma limitação encontrada deve ser documentada e tratada como erro recuperável, sem truncar dados silenciosamente.

Verificação realizada nesta etapa: releitura dos contratos e fluxos de exportação/importação, menu, estado, limpeza da cena, integração Android e documentação oficial. Compilação, testes da aplicação, execução em navegador/dispositivo e geração de APK não foram realizados; esta entrega contém somente a especificação. Próxima etapa: plano de implementação baseado neste contrato.
