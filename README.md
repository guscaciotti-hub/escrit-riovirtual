# Escritório Virtual da Evoluze

Sistema separado do painel, que lê o mesmo banco no Supabase e mostra a empresa inteira num lugar só. Tem duas páginas:

- **Cérebro**: a rede de áreas da empresa, com o total de registros de cada uma. Tocar numa área abre o conteúdo dela (registros dos chats, faturas, campanhas, leads, cartões atrasados…); a lista de tabelas com a contagem fica em "Detalhes técnicos". A busca no topo procura uma palavra nos registros, nos itens das salas, nos clientes e nas campanhas.
- **Salas**: as frentes de trabalho. Cada sala tem a própria página (`/salas/1`, `/salas/2`…), com resumo, o que existe, o que foi decidido, o que falta decidir, a linha do tempo e os links. Tudo se edita na tela, e o botão "Levar para a Direção" copia um resumo da sala.

A pasta `_antigo/` guarda o escritório anterior, que foi descartado. Nada de lá é usado.

## O que o sistema faz e não faz com o banco

- Só **lê** as tabelas que já existiam. Não altera nem apaga nada.
- Só **escreve** nas tabelas criadas para ele, e só nas colunas listadas em `src/lib/postgrest-escrita.ts`:
  - `cerebro_itens`: cria, edita e apaga itens das salas;
  - `cerebro_registros`: só cria (a decisão tomada na sala vira um registro do tipo decisão);
  - `cerebro_salas`: só muda o estado;
  - `cerebro_links`: cria e apaga links.
- Toda leitura acontece no servidor. A chave do banco fica em variável de ambiente e nunca vai para o navegador nem para este repositório.
- Sem entrar com a senha, nenhuma página e nenhum dado aparece.

## Variáveis de ambiente (na Vercel)

Em **Settings → Environment Variables**, para Production e Preview:

| Nome | O que é |
|---|---|
| `SUPABASE_URL` | Endereço do projeto no Supabase (Project Settings → Data API). |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de servidor do Supabase (Project Settings → API Keys). Marque como **Sensitive**. Nunca cole essa chave em conversa, e-mail ou arquivo do repositório. |
| `ESCRITORIO_SENHA_HASH` | Código gerado pela tela de primeira configuração. Não é a senha: é um código do qual não dá para voltar à senha. |

Depois de criar ou mudar uma variável, é preciso publicar de novo (**Deployments → Redeploy**). Variável nova só vale em publicação feita depois dela.

Enquanto faltar alguma, o site fica fechado e a tela de entrada diz, só pelo nome, o que falta.

### Criar a senha

1. Abra o endereço do site. Sem `ESCRITORIO_SENHA_HASH`, aparece a tela **Crie a senha do escritório**.
2. Digite a senha (mínimo de 12 caracteres) e clique em **Gerar código**. A senha é transformada em código no seu aparelho e não é enviada.
3. Copie o código, cole na variável `ESCRITORIO_SENHA_HASH` na Vercel e publique de novo.

### Trocar a senha

Apague a variável `ESCRITORIO_SENHA_HASH` na Vercel e publique de novo. O site volta para a tela de criar senha. Trocar a senha encerra todas as sessões abertas.

### Senha errada muitas vezes

Cinco senhas erradas seguidas bloqueiam novas tentativas daquele endereço por 15 minutos. Se muita gente de fora tentar ao mesmo tempo, quem nunca entrou espera um minuto. O aparelho em que você já entrou uma vez é contado à parte e não entra nessa fila.

## Quando algo não é lido

Se o banco não devolver uma tabela, o Cérebro mostra o resto e avisa quantas ficaram de fora do total. Área sem nenhuma tabela lida aparece com um traço, nunca com zero. Se nada for lido em cerca de 12 segundos, aparece a tela de falha com a hora da tentativa e o botão **Tentar de novo**. Quem volta a ela depois de um tempo não precisa tocar em nada: ela tenta de novo sozinha.

## Sem internet

Se a conexão cair com o escritório aberto, a tela fica como estava, com a última leitura, e o topo avisa **Sem internet**. O que for pedido nesse meio-tempo (outra página, uma leitura nova, entrar, sair) espera e acontece sozinho quando a conexão volta.

- **A conexão cai no meio de uma leitura:** os últimos números continuam na tela e a leitura é pedida de novo, sozinha. Se cair outra vez, a espera entre um pedido e outro vai aumentando, até 5 minutos. Com a aba escondida, nada é pedido.
- **Wi-Fi ligado, mas sem internet:** o aviso aparece quando um pedido falha ou quando a resposta passa de 15 segundos, e fica até ela chegar.
- **A conexão cai enquanto a página abre:** depois de 8 segundos aparece o botão **Recarregar**. Quem não tocar em nada também é atendido: aos 15 segundos a página tenta de novo.
- **Sair:** só acontece quando a internet volta, e só se a página continuar aberta. A tela avisa. Fechar antes deixa a sessão aberta naquele aparelho.
- **Abrir ou recarregar sem internet:** depende do navegador, que mostra o aviso dele.

Isso usa `useOffline`, uma opção experimental do Next, ligada em `next.config.ts`. Ao subir a versão do Next, rode `npm run test:e2e` inteiro para confirmar que continua valendo.

## Acrescentar uma tabela ou uma área ao Cérebro

Edite `config/cerebro-areas.json`. Cada tabela é uma linha:

```json
{ "tabela": "nome_tecnico_da_tabela", "nome": "Nome em português", "data": "created_at" }
```

- `tabela`: o nome da tabela no banco (letras minúsculas, números e sublinhado).
- `nome`: o que aparece na tela. No nome de uma área, prefira uma ou duas palavras: no celular, nome comprido quebra em linhas e a rede pode precisar rolar um pouco.
- `data`: a coluna com a data do registro. Use `null` se a tabela não tiver.
- `"grande": true` (opcional): para tabela muito grande. A contagem passa a ser a estimativa do banco, marcada com ≈ na tela.

Para criar uma área, acrescente um bloco com `id`, `nome` e a lista `tabelas`. O número de dias que define "vivo" é `vivoAteDias`, no topo do arquivo.

Se o arquivo ficar com erro, o Cérebro mostra uma mensagem dizendo qual linha corrigir, em vez de quebrar.

## Rodar na sua máquina

Precisa do Node 22.

```bash
npm install
npm run dev
```

Crie um arquivo `.env.local` com as três variáveis acima (esse arquivo não vai para o repositório).

## Conferir antes de publicar

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
```

- `npm test`: testes das regras (senha, sessão, leitura do banco, formato de data, desenho da rede).
- `npm run test:e2e`: abre o site já compilado num navegador de verdade, contra um banco de mentira, e percorre o caminho inteiro: criar senha, portaria, entrar, Cérebro, Salas, atualizar e sair. Também confere as falhas do banco, a queda da internet (inclusive cortada no meio de uma resposta) e o desenho em janelas de celular e notebook. Precisa do Playwright com Chromium instalado na máquina e de `npm run build` antes. Para rodar só uma parte: `npm run test:e2e -- janelas`.

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `config/cerebro-areas.json` | Áreas e tabelas do Cérebro. |
| `src/proxy.ts` | Portaria: sem sessão, tudo vai para a tela de entrada. |
| `src/server/` | O que só roda no servidor: variáveis, sessão, leitura do banco. |
| `src/lib/` | Regras sem tela: senha, token da sessão, consulta ao banco, datas. |
| `src/app/` | As páginas. |
| `src/components/` | As peças das telas. |
| `src/estilos/` | Estilos das telas, com as cores e fontes da marca. |
| `tests/` | Testes. |

## Escritório em pixel art (Etapa 3, em andamento)

- A planta é montada na hora por `src/lib/planta.ts`, com as peças de `Room_Builder_Office_32x32.png` e `Modern_Office_32x32.png` (pacote Modern Office da LimeZu): só existe mesa para quem existe, e cada sala cresce com o número de bonecos. As imagens não vão para o repositório: o `.gitignore` barra arquivos `.png`.
- Cada sala tem a luz da saúde (verde, amarela ou vermelha) e, em Financeiro, Clientes, Aquisição, Incubadora e Conteúdo, uma placa na porta com números reais do banco. O "i" ao lado do nome da sala explica a regra.
- Os bonecos vêm do Modern Interiors (pacote pago da LimeZu). A folha `Bonecos_32x32.png` tem um boneco por linha (você na primeira, depois um por sala, na ordem da página Salas), parado olhando para baixo e para cima. Cada boneco tem o nome sempre à mostra, com a bolinha de dias sem registro. A licença pede crédito, que aparece embaixo do mapa.
- A arte é comprada e a licença não deixa distribuir os arquivos. Por isso ela fica na pasta privada `escritorio-arte` do Supabase (Storage) e o site a entrega por `/arte/<arquivo>`, só para quem entrou.
